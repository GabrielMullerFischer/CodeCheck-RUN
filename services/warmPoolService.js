const { k8sApi, k8sNetworkingApi, k8sExec, namespace } = require('../config/kubernetes');
const stream = require('stream');
const zlib = require('zlib');
const { CancelamentoError, isCancelamento } = require('./jobControl');

// Teto de Pods trabalhadores: controlado por MAX_CONCURRENT_COMPILATIONS.
const MAX_WARM_PODS = Math.max(1, parseInt(process.env.MAX_CONCURRENT_COMPILATIONS, 10) || 6);
const MIN_WARM_PODS = Math.min(MAX_WARM_PODS, Math.max(1, parseInt(process.env.K8S_MIN_WARM_PODS, 10) || 1)); // 1 pod base sempre pronto e ativo
const IDLE_TIMEOUT_MS = parseInt(process.env.K8S_POD_IDLE_TIMEOUT_MS, 10) || (5 * 60 * 1000); // 5 minutos para pods extras
const TARGET_NS = process.env.K8S_NAMESPACE || namespace || 'default';

const RUNNER_C = `
#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <grp.h>
#include <signal.h>
#include <sys/wait.h>
#include <sys/resource.h>
#include <sys/types.h>
#include <sys/prctl.h>
#include <sched.h>

static pid_t child_pid = 0;

static void sig_handler(int sig) {
    if (child_pid > 0) {
        kill(child_pid, SIGKILL);
    }
    if (sig == SIGTERM || sig == SIGALRM) {
        fprintf(stderr, "Tempo limite de execucao excedido [HARD_TIME_LIMIT]\\n");
        fflush(stderr);
        _exit(124);
    }
    _exit(128 + sig);
}

int main(int argc, char *argv[]) {
    if (argc < 3) return 1;

    signal(SIGTERM, sig_handler);
    signal(SIGINT, sig_handler);
    signal(SIGALRM, sig_handler);
    signal(SIGHUP, sig_handler);

    child_pid = fork();
    if (child_pid < 0) return 1;
    if (child_pid == 0) {
        // Encerra imediatamente o filho caso o processo pai (runner) seja finalizado
        prctl(PR_SET_PDEATHSIG, SIGKILL);
        cpu_set_t avail;
        CPU_ZERO(&avail);
        if (sched_getaffinity(0, sizeof(avail), &avail) == 0) {
            int chosen_cpu = sched_getcpu();
            if (chosen_cpu < 0 || !CPU_ISSET(chosen_cpu, &avail)) {
                chosen_cpu = -1;
                for (int c = 0; c < CPU_SETSIZE; c++) {
                    if (CPU_ISSET(c, &avail)) {
                        chosen_cpu = c;
                        break;
                    }
                }
            }
            if (chosen_cpu >= 0) {
                cpu_set_t pinned;
                CPU_ZERO(&pinned);
                CPU_SET(chosen_cpu, &pinned);
                sched_setaffinity(0, sizeof(pinned), &pinned);
            }
        }
        struct rlimit fsize_lim = { 524288, 524288 };
        setrlimit(RLIMIT_FSIZE, &fsize_lim);
        struct rlimit core_lim = { 0, 0 };
        setrlimit(RLIMIT_CORE, &core_lim);
        setgroups(0, NULL);
        if (setgid(65534) != 0 || setuid(65534) != 0) _exit(1);
        clearenv();
        char cwd[4096];
        const char *work_dir = getcwd(cwd, sizeof(cwd)) ? cwd : "/sandbox";
        setenv("PATH", "/usr/local/bin:/usr/bin:/bin", 1);
        setenv("HOME", work_dir, 1);
        setenv("USER", "nobody", 1);
        setenv("TMPDIR", work_dir, 1);
        execv(argv[1], &argv[1]);
        _exit(1);
    } else {
        int status;
        struct rusage usage;
        if (wait4(child_pid, &status, 0, &usage) < 0) return 1;
        
        double user_time = usage.ru_utime.tv_sec + (usage.ru_utime.tv_usec / 1000000.0);
        double sys_time  = usage.ru_stime.tv_sec + (usage.ru_stime.tv_usec / 1000000.0);
        
        FILE *f = fopen(argv[2], "w");
        if (f) {
            fprintf(f, "%.6f\\n", user_time + sys_time);
            fclose(f);
        }
        
        if (WIFEXITED(status)) return WEXITSTATUS(status);
        if (WIFSIGNALED(status)) {
            int sig = WTERMSIG(status);
            if (sig == SIGSEGV) fprintf(stderr, "Segmentation fault (core dumped) [SIGSEGV]\\n");
            else if (sig == SIGFPE) fprintf(stderr, "Floating point exception (core dumped) [SIGFPE]\\n");
            else if (sig == SIGABRT) fprintf(stderr, "Aborted (core dumped) [SIGABRT]\\n");
            else if (sig == SIGBUS) fprintf(stderr, "Bus error (core dumped) [SIGBUS]\\n");
            else if (sig == SIGILL) fprintf(stderr, "Illegal instruction [SIGILL]\\n");
            else if (sig == SIGXFSZ) fprintf(stderr, "File size limit exceeded [SIGXFSZ]\\n");
            else if (sig == SIGKILL) fprintf(stderr, "Killed (process memory limit exceeded or OOM-Killer) [SIGKILL]\\n");
            else fprintf(stderr, "Terminated by signal %d\\n", sig);
            fflush(stderr);
            return 128 + sig;
        }
        return 1;
    }
}
`;

const B64_RUNNER = Buffer.from(RUNNER_C, 'utf-8').toString('base64');

const LEAK_WRAP_C = `
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <unistd.h>

void *__real_malloc(size_t size);
void *__real_calloc(size_t nmemb, size_t size);
void *__real_realloc(void *ptr, size_t size);
void __real_free(void *ptr);

#define __CC_GUARD_SIZE 16
#define __CC_GUARD_BYTE 0xAB
#define __CC_HASH_BUCKETS 1024

typedef struct __cc_alloc_node {
    void *user_ptr;
    unsigned char *raw_ptr;
    size_t size;
    struct __cc_alloc_node *next;
} __cc_alloc_node;

static __cc_alloc_node *__cc_buckets[__CC_HASH_BUCKETS];
static size_t __cc_active_blocks = 0;
static size_t __cc_active_bytes = 0;
static int __cc_in_exit = 0;

static unsigned int __cc_hash(void *p) {
    return (unsigned int)(((uintptr_t)p >> 4) & (__CC_HASH_BUCKETS - 1));
}

static void __cc_fill_guards(unsigned char *raw, size_t user_size) {
    memset(raw, __CC_GUARD_BYTE, __CC_GUARD_SIZE);
    memset(raw + __CC_GUARD_SIZE + user_size, __CC_GUARD_BYTE, __CC_GUARD_SIZE);
}

static void __cc_check_guards_or_abort(const __cc_alloc_node *node) {
    if (!node || !node->raw_ptr) return;
    const unsigned char *front = node->raw_ptr;
    const unsigned char *back = node->raw_ptr + __CC_GUARD_SIZE + node->size;
    for (size_t i = 0; i < __CC_GUARD_SIZE; i++) {
        if (front[i] != __CC_GUARD_BYTE) {
            fprintf(stderr, "[HEAP_OVERFLOW] type=underflow size=%zu\\n", node->size);
            fflush(stderr);
            _exit(43);
        }
    }
    for (size_t i = 0; i < __CC_GUARD_SIZE; i++) {
        if (back[i] != __CC_GUARD_BYTE) {
            fprintf(stderr, "[HEAP_OVERFLOW] type=overflow size=%zu\\n", node->size);
            fflush(stderr);
            _exit(43);
        }
    }
}

static __cc_alloc_node *__cc_track_find(void *user_ptr) {
    unsigned int h = __cc_hash(user_ptr);
    __cc_alloc_node *curr = __cc_buckets[h];
    while (curr) {
        if (curr->user_ptr == user_ptr) return curr;
        curr = curr->next;
    }
    return NULL;
}

static void __cc_track_add(void *user_ptr, unsigned char *raw_ptr, size_t sz) {
    if (!user_ptr || __cc_in_exit) return;
    __cc_alloc_node *n = (__cc_alloc_node *)__real_malloc(sizeof(__cc_alloc_node));
    if (!n) return;
    unsigned int h = __cc_hash(user_ptr);
    n->user_ptr = user_ptr;
    n->raw_ptr = raw_ptr;
    n->size = sz;
    n->next = __cc_buckets[h];
    __cc_buckets[h] = n;
    __cc_active_blocks++;
    __cc_active_bytes += sz;
}

static __cc_alloc_node *__cc_track_detach(void *user_ptr) {
    if (!user_ptr || __cc_in_exit) return NULL;
    unsigned int h = __cc_hash(user_ptr);
    __cc_alloc_node **curr = &__cc_buckets[h];
    while (*curr) {
        if ((*curr)->user_ptr == user_ptr) {
            __cc_alloc_node *found = *curr;
            *curr = found->next;
            __cc_active_blocks--;
            __cc_active_bytes -= found->size;
            return found;
        }
        curr = &(*curr)->next;
    }
    return NULL;
}

__attribute__((destructor))
static void __cc_check_leaks(void) {
    __cc_in_exit = 1;
    for (int i = 0; i < __CC_HASH_BUCKETS; i++) {
        __cc_alloc_node *curr = __cc_buckets[i];
        while (curr) {
            __cc_check_guards_or_abort(curr);
            curr = curr->next;
        }
    }
    if (__cc_active_blocks > 0) {
        fprintf(stderr, "[MEMORY_LEAK] blocks=%zu bytes=%zu\\n", __cc_active_blocks, __cc_active_bytes);
        fflush(stderr);
        _exit(42);
    }
}

void *__wrap_malloc(size_t size) {
    if (__cc_in_exit) return __real_malloc(size);
    if (size > SIZE_MAX - (2 * __CC_GUARD_SIZE)) return NULL;
    unsigned char *raw = (unsigned char *)__real_malloc(size + (2 * __CC_GUARD_SIZE));
    if (!raw) return NULL;
    __cc_fill_guards(raw, size);
    void *user_ptr = (void *)(raw + __CC_GUARD_SIZE);
    __cc_track_add(user_ptr, raw, size);
    return user_ptr;
}

void *__wrap_calloc(size_t nmemb, size_t size) {
    if (__cc_in_exit) return __real_calloc(nmemb, size);
    if (nmemb != 0 && size > SIZE_MAX / nmemb) return NULL;
    size_t total = nmemb * size;
    if (total > SIZE_MAX - (2 * __CC_GUARD_SIZE)) return NULL;
    unsigned char *raw = (unsigned char *)__real_malloc(total + (2 * __CC_GUARD_SIZE));
    if (!raw) return NULL;
    if (total > 0) memset(raw + __CC_GUARD_SIZE, 0, total);
    __cc_fill_guards(raw, total);
    void *user_ptr = (void *)(raw + __CC_GUARD_SIZE);
    __cc_track_add(user_ptr, raw, total);
    return user_ptr;
}

void *__wrap_realloc(void *ptr, size_t size) {
    if (__cc_in_exit) return __real_realloc(ptr, size);
    if (ptr == NULL) return __wrap_malloc(size);
    if (size == 0) {
        __wrap_free(ptr);
        return NULL;
    }
    __cc_alloc_node *old_node = __cc_track_find(ptr);
    if (!old_node) {
        return __real_realloc(ptr, size);
    }
    __cc_check_guards_or_abort(old_node);
    if (size > SIZE_MAX - (2 * __CC_GUARD_SIZE)) return NULL;
    unsigned char *new_raw = (unsigned char *)__real_malloc(size + (2 * __CC_GUARD_SIZE));
    if (!new_raw) return NULL;
    size_t copy_len = old_node->size < size ? old_node->size : size;
    if (copy_len > 0) memcpy(new_raw + __CC_GUARD_SIZE, old_node->user_ptr, copy_len);
    __cc_fill_guards(new_raw, size);

    __cc_alloc_node *detached = __cc_track_detach(ptr);
    if (detached) {
        __real_free(detached->raw_ptr);
        __real_free(detached);
    }

    void *new_user = (void *)(new_raw + __CC_GUARD_SIZE);
    __cc_track_add(new_user, new_raw, size);
    return new_user;
}

void __wrap_free(void *ptr) {
    if (!ptr) return;
    if (__cc_in_exit) {
        __real_free(ptr);
        return;
    }
    __cc_alloc_node *node = __cc_track_detach(ptr);
    if (node) {
        __cc_check_guards_or_abort(node);
        __real_free(node->raw_ptr);
        __real_free(node);
        return;
    }
    __real_free(ptr);
}
`;

const B64_LEAK_WRAP = Buffer.from(LEAK_WRAP_C, 'utf-8').toString('base64');

// Estado interno do pool em memória:
// podMap: podName -> { name, status: 'starting' | 'idle' | 'busy', lastUsedAt, idleTimer, isExtra }
const podMap = new Map();
const filaEsperaExecucao = [];

function sanitizarJobId(jobId) {
    return String(jobId || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '_');
}
let loopManutencao = null;
let inicializando = false;
const ORPHAN_TIMEOUT_SEC = parseInt(process.env.K8S_ORPHAN_TIMEOUT_SEC, 10) || (15 * 60); // 15 minutos sem sinal da aplicação principal = auto-desligamento

function gerarManifestoWarmPod(podName) {
    const cpuReq = process.env.K8S_CPU_REQUEST || '1000m';
    const cpuLim = process.env.K8S_CPU_LIMIT || '1000m';
    const memReq = process.env.K8S_MEMORY_REQUEST || '512Mi';
    const memLim = process.env.K8S_MEMORY_LIMIT || '512Mi';
    const image = process.env.K8S_IMAGE || 'gcc:latest';

    // Script de inicialização do contêiner (com root filesystem somente leitura):
    // Compila o runner.c uma única vez para /judge/bin/runner (volume em memória),
    // trava /dev/shm contra escrita de nobody, sinaliza prontidão em /judge/state/runner_ready
    // e mantém vigília de heartbeat (Dead-Man's Switch):
    // Se a aplicação principal morrer e nunca mais voltar (sem atualizar /judge/state/app_heartbeat por ORPHAN_TIMEOUT_SEC),
    // o próprio contêiner se encerra sozinho (exit 0 com restartPolicy: Never).
    const startupScript = `#!/usr/bin/env bash
export TMPDIR="/judge/tmp"
mkdir -p /judge/bin /judge/lib /judge/state /judge/tmp /sandbox
chmod 711 /judge /sandbox
chmod 755 /judge/bin /judge/lib
chmod 700 /judge/state /judge/tmp
chmod 755 /dev/shm 2>/dev/null || true
mkdir -p /judge/tmp/runner_build && cd /judge/tmp/runner_build
echo "${B64_RUNNER}" | base64 -d > runner.c
gcc -O2 runner.c -o /judge/bin/runner
chmod 555 /judge/bin/runner
cd / && rm -rf /judge/tmp/runner_build
touch /judge/state/runner_v9_ready /judge/state/runner_ready /judge/state/app_heartbeat
while true; do
    sleep 30
    NOW=$(date +%s)
    LAST=$(stat -c %Y /judge/state/app_heartbeat 2>/dev/null || echo $NOW)
    if [ $((NOW - LAST)) -gt ${ORPHAN_TIMEOUT_SEC} ]; then
        echo "[OrphanGuard] Aplicacao principal ausente ha mais de ${ORPHAN_TIMEOUT_SEC}s. Encerrando pod orfao..."
        exit 0
    fi
done
`;
    const b64Startup = Buffer.from(startupScript, 'utf-8').toString('base64');

    return {
        apiVersion: 'v1',
        kind: 'Pod',
        metadata: {
            name: podName,
            namespace: TARGET_NS,
            labels: {
                app: 'codecheck-worker',
                role: 'judge-sandbox'
            }
        },
        spec: {
            restartPolicy: 'Never',
            automountServiceAccountToken: false,
            enableServiceLinks: false,
            ...(process.env.K8S_WORKER_NODE ? {
                nodeSelector: {
                    'kubernetes.io/hostname': process.env.K8S_WORKER_NODE
                }
            } : {}),
            dnsPolicy: 'None',
            dnsConfig: {
                nameservers: ['127.0.0.1']
            },
            volumes: [
                {
                    name: 'sandbox-vol',
                    emptyDir: { medium: 'Memory', sizeLimit: '50Mi' }
                },
                {
                    name: 'judge-vol',
                    emptyDir: { medium: 'Memory', sizeLimit: '32Mi' }
                }
            ],
            containers: [
                {
                    name: 'runner',
                    image: image,
                    imagePullPolicy: process.env.K8S_IMAGE_PULL_POLICY || 'IfNotPresent',
                    securityContext: {
                        readOnlyRootFilesystem: true
                    },
                    volumeMounts: [
                        { name: 'sandbox-vol', mountPath: '/sandbox' },
                        { name: 'judge-vol', mountPath: '/judge' }
                    ],
                    command: ['/bin/bash', '-c'],
                    args: [`echo "${b64Startup}" | base64 -d | /bin/bash`],
                    readinessProbe: {
                        exec: {
                            command: ['cat', '/judge/state/runner_ready']
                        },
                        initialDelaySeconds: 1,
                        periodSeconds: 1,
                        failureThreshold: 30
                    },
                    resources: {
                        requests: { cpu: cpuReq, memory: memReq },
                        limits: { cpu: cpuLim, memory: memLim }
                    }
                }
            ]
        }
    };
}

async function apiCreatePod(manifest) {
    try {
        return await k8sApi.createNamespacedPod({
            namespace: TARGET_NS,
            body: manifest
        });
    } catch (err) {
        if (err.message && err.message.includes('Required parameter')) {
            return await k8sApi.createNamespacedPod(TARGET_NS, manifest);
        }
        throw err;
    }
}

async function apiDeletePod(podName) {
    try {
        try {
            await k8sApi.deleteNamespacedPod({
                name: podName,
                namespace: TARGET_NS,
                gracePeriodSeconds: 0
            });
        } catch {
            await k8sApi.deleteNamespacedPod(podName, TARGET_NS, undefined, undefined, 0);
        }
    } catch (err) {
        // Se já não existir (404), ignora silenciosamente
    }
}

async function apiListWorkerPods() {
    try {
        let res;
        try {
            res = await k8sApi.listNamespacedPod({
                namespace: TARGET_NS,
                labelSelector: 'app=codecheck-worker'
            });
        } catch {
            res = await k8sApi.listNamespacedPod(TARGET_NS, undefined, undefined, undefined, undefined, 'app=codecheck-worker');
        }
        const body = res?.body || res;
        return body?.items || [];
    } catch {
        return [];
    }
}

async function apiReadPodStatus(podName) {
    try {
        let res;
        try {
            res = await k8sApi.readNamespacedPodStatus({ name: podName, namespace: TARGET_NS });
        } catch {
            res = await k8sApi.readNamespacedPodStatus(podName, TARGET_NS);
        }
        return res?.body || res;
    } catch {
        return null;
    }
}

function isPodReady(podObj) {
    if (!podObj || !podObj.status) return false;
    if (podObj.metadata?.deletionTimestamp) return false;
    if (podObj.status.phase !== 'Running') return false;

    // Garante que os contêineres estejam ativos e não terminados/em erro
    const containerStatuses = podObj.status.containerStatuses || [];
    if (containerStatuses.length === 0) return false;
    for (const cs of containerStatuses) {
        if (!cs.ready) return false;
        if (cs.state?.terminated || cs.state?.waiting) return false;
    }

    const conditions = podObj.status.conditions || [];
    const readyCond = conditions.find(c => c.type === 'Ready');
    return readyCond && (readyCond.status === 'True' || readyCond.status === true);
}

async function aguardarPodFicarPronto(podName, timeoutMs = 45000) {
    const inicio = Date.now();
    while (Date.now() - inicio < timeoutMs) {
        const podObj = await apiReadPodStatus(podName);
        if (isPodReady(podObj)) {
            return true;
        }
        if (podObj?.status?.phase === 'Failed') {
            throw new Error(`Pod ${podName} falhou durante a inicialização.`);
        }
        await new Promise(r => setTimeout(r, 400));
    }
    throw new Error(`Tempo esgotado aguardando prontidão do Pod ${podName} (${timeoutMs}ms).`);
}

async function criarPodWorker(isExtra = false) {
    const sufixo = `${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const podName = `codecheck-worker-${sufixo}`;

    const podEntry = {
        name: podName,
        status: 'starting',
        createdAt: Date.now(),
        lastUsedAt: Date.now(),
        idleTimer: null,
        isExtra: isExtra
    };

    podMap.set(podName, podEntry);

    try {
        const manifest = gerarManifestoWarmPod(podName);
        await apiCreatePod(manifest);
        await aguardarPodFicarPronto(podName);
        podEntry.status = 'idle';
        console.log(`[WarmPool] Pod ${podName} criado e PRONTO para compilações`);
        return podEntry;
    } catch (err) {
        console.error(`[WarmPool] Falha ao criar Pod ${podName}:`, err.message);
        podMap.delete(podName);
        await apiDeletePod(podName);
        throw err;
    }
}

async function destruirPod(podName, motivo = 'ocioso') {
    const entry = podMap.get(podName);
    if (entry && entry.idleTimer) {
        clearTimeout(entry.idleTimer);
        entry.idleTimer = null;
    }
    podMap.delete(podName);
    console.log(`[WarmPool] Destruindo Pod ${podName} (motivo: ${motivo}). Total restante: ${podMap.size}`);
    await apiDeletePod(podName);
}

function programarDesalocacaoSeExtra(entry) {
    if (!entry) return;
    if (entry.idleTimer) {
        clearTimeout(entry.idleTimer);
        entry.idleTimer = null;
    }

    // Apenas pods extras (> MIN_WARM_PODS) são desalocados por ociosidade (após 5 minutos).
    // O pod principal mantido pelo pool nunca morre por ociosidade, ficando sempre pronto.
    if (podMap.size > MIN_WARM_PODS) {
        entry.idleTimer = setTimeout(async () => {
            if (entry.status === 'idle' && podMap.size > MIN_WARM_PODS) {
                console.log(`[WarmPool] Pod extra ${entry.name} permaneceu ocioso por ${IDLE_TIMEOUT_MS / 60000} minutos. Desalocando...`);
                await destruirPod(entry.name, 'timeout_ocioso_5min');
            }
        }, IDLE_TIMEOUT_MS);
    }
}

async function adquirirPod(token = null) {
    // 1. Tenta encontrar um pod 'idle' no pool existente
    for (const entry of podMap.values()) {
        if (entry.status === 'idle') {
            if (entry.idleTimer) {
                clearTimeout(entry.idleTimer);
                entry.idleTimer = null;
            }
            entry.status = 'busy';
            entry.lastUsedAt = Date.now();
            return entry.name;
        }
    }

    // 2. Se todos os pods estiverem ocupados e não atingiu o máximo, cria pod extra sob demanda
    if (podMap.size < MAX_WARM_PODS) {
        console.log(`[WarmPool] Todos os ${podMap.size} pods ocupados. Criando novo pod worker sob demanda...`);
        const novoPod = await criarPodWorker(true);
        novoPod.status = 'busy';
        novoPod.lastUsedAt = Date.now();
        return novoPod.name;
    }

    // 3. Se atingiu o limite máximo de concorrência, aguarda na fila de espera (removível por cancelamento)
    return new Promise((resolve, reject) => {
        let desregistrar = () => { };
        const resolver = (podName) => {
            desregistrar();
            resolve(podName);
        };
        filaEsperaExecucao.push(resolver);
        if (token) {
            desregistrar = token.onCancel(() => {
                const idx = filaEsperaExecucao.indexOf(resolver);
                if (idx !== -1) {
                    filaEsperaExecucao.splice(idx, 1);
                    reject(new CancelamentoError());
                }
            });
        }
    });
}

function liberarPod(podName, teveErroGrave = false) {
    const entry = podMap.get(podName);
    if (!entry) return;

    if (teveErroGrave) {
        console.warn(`[WarmPool] Pod ${podName} reportou falha grave/timeout. Reciclando contêiner...`);
        destruirPod(podName, 'erro_execucao').finally(() => {
            // Garante que o pool mantenha pelo menos o mínimo de pods
            if (podMap.size < MIN_WARM_PODS) {
                criarPodWorker(false).catch(err => console.error('[WarmPool] Erro ao repor pod:', err.message));
            }
        });

        // Se houver alguém na fila, cria outro ou atende com o próximo
        if (filaEsperaExecucao.length > 0) {
            adquirirPod().then(pName => {
                const next = filaEsperaExecucao.shift();
                if (next) next(pName);
            }).catch(() => { });
        }
        return;
    }

    // Se há processos na fila de espera, passa o pod diretamente para o próximo
    if (filaEsperaExecucao.length > 0) {
        const next = filaEsperaExecucao.shift();
        entry.status = 'busy';
        entry.lastUsedAt = Date.now();
        next(entry.name);
        return;
    }

    // Marca como ocioso e agenda desalocação caso seja excedente (> MIN_WARM_PODS)
    entry.status = 'idle';
    entry.lastUsedAt = Date.now();
    programarDesalocacaoSeExtra(entry);
}

/**
 * Encerra imediatamente todos os processos de um job dentro do Pod e limpa as pastas temporárias.
 * Cria também um marcador de cancelamento para o caso de o script ainda não ter começado a rodar.
 * Retorna true se a limpeza foi confirmada pelo Pod.
 */
async function matarJobNoPod(podName, jobId) {
    const id = sanitizarJobId(jobId);
    const script = `
mkdir -p /judge/state 2>/dev/null
PID_FILE="/judge/state/job_${id}.pid"
CANCEL_FLAG="/judge/state/cancel_${id}"
touch "$CANCEL_FLAG"
kill_tree() {
    local p="$1"
    kill -STOP "$p" 2>/dev/null
    for c in $(pgrep -P "$p" 2>/dev/null); do kill_tree "$c"; done
    kill -9 "$p" 2>/dev/null
}
if [ -f "$PID_FILE" ]; then
    P=$(cat "$PID_FILE" 2>/dev/null)
    if [ -n "$P" ] && [ "$P" != "1" ]; then kill_tree "$P"; fi
fi
pkill -9 -u 65534 2>/dev/null || true
ipcrm -a 2>/dev/null || true
rm -rf "/sandbox/job_${id}" "/judge/ctrl_${id}" "/judge/exec_${id}" "$PID_FILE"
find /dev/shm -mindepth 1 -user 65534 -exec rm -rf {} + 2>/dev/null || true
find /judge/state -maxdepth 1 -name 'cancel_*' -mmin +10 -delete 2>/dev/null || true
echo "CANCEL_OK"
`;
    try {
        const res = await executarComandoNoPod(podName, script, 10000);
        const ok = String(res.stdout || '').includes('CANCEL_OK');
        console.log(`[WarmPool] Job ${id} cancelado no Pod ${podName} (limpeza ${ok ? 'confirmada' : 'não confirmada'}).`);
        return ok;
    } catch (err) {
        console.warn(`[WarmPool] Falha ao encerrar job ${id} no Pod ${podName}: ${err.message}`);
        return false;
    }
}

function executarComandoNoPod(podName, scriptBash, timeoutMs, token = null) {
    return new Promise((resolveOrig, rejectOrig) => {
        let stdout = '';
        let stderr = '';
        let isDone = false;
        let wsConn = null;
        let stdoutTamanhoBytes = 0;
        let stderrTamanhoBytes = 0;
        const MAX_BUFFER_OUTPUT_BYTES = 5 * 1024 * 1024; // Teto de 5 MB por execução para proteção de RAM
        let desregistrarCancelamento = () => { };
        let outStream = null;
        let errStream = null;
        const encerrarStreams = () => {
            try { if (outStream && !outStream.destroyed) outStream.destroy(); } catch { }
            try { if (errStream && !errStream.destroyed) errStream.destroy(); } catch { }
        };
        const resolve = (v) => { desregistrarCancelamento(); encerrarStreams(); resolveOrig(v); };
        const reject = (e) => { desregistrarCancelamento(); encerrarStreams(); rejectOrig(e); };
        const abortarPorEstouroBuffer = () => {
            if (isDone) return;
            isDone = true;
            clearTimeout(timer);
            if (wsConn && typeof wsConn.close === 'function') {
                try { wsConn.close(); } catch { }
            }
            resolve({
                stdout: 'STATUS:COMPILED_OK\n---STEP---\nINDEX:0\nSTATUS:OUTPUT_LIMIT_EXCEEDED\nGOT_B64:\n',
                stderr: '',
                status: null
            });
        };

        outStream = new stream.Writable({
            write(chunk, encoding, callback) {
                if (isDone) {
                    callback();
                    return;
                }
                if (stdoutTamanhoBytes + chunk.length > MAX_BUFFER_OUTPUT_BYTES) {
                    abortarPorEstouroBuffer();
                    callback();
                    return;
                }
                stdoutTamanhoBytes += chunk.length;
                stdout += chunk.toString('utf-8');
                callback();
            }
        });

        errStream = new stream.Writable({
            write(chunk, encoding, callback) {
                if (isDone) {
                    callback();
                    return;
                }
                if (stderrTamanhoBytes + chunk.length > MAX_BUFFER_OUTPUT_BYTES) {
                    abortarPorEstouroBuffer();
                    callback();
                    return;
                }
                stderrTamanhoBytes += chunk.length;
                stderr += chunk.toString('utf-8');
                callback();
            }
        });

        const timer = setTimeout(() => {
            if (!isDone) {
                isDone = true;
                if (wsConn && typeof wsConn.close === 'function') {
                    try { wsConn.close(); } catch { }
                }
                reject(new Error(`Timeout na execução dentro do Pod (${timeoutMs}ms)`));
            }
        }, timeoutMs);

        // Cancelamento pelo aluno: derruba o canal de exec imediatamente.
        // (A morte dos processos dentro do Pod é feita por matarJobNoPod, chamada pelo executor do job.)
        if (token) {
            desregistrarCancelamento = token.onCancel(() => {
                if (isDone) return;
                isDone = true;
                clearTimeout(timer);
                if (wsConn && typeof wsConn.close === 'function') {
                    try { wsConn.close(); } catch { }
                }
                encerrarStreams();
                rejectOrig(new CancelamentoError());
            });
        }

        const cmd = ['/bin/bash', '-c', scriptBash];

        k8sExec.exec(
            TARGET_NS,
            podName,
            'runner',
            cmd,
            outStream,
            errStream,
            null,
            false,
            (status) => {
                if (isDone) return;
                isDone = true;
                clearTimeout(timer);
                resolve({ stdout, stderr, status });
            }
        ).then(connection => {
            wsConn = connection;
            if (wsConn && isDone) {
                // Job já foi finalizado/cancelado antes de o canal abrir
                try { wsConn.close(); } catch { }
                return;
            }
            if (wsConn) {
                wsConn.on('error', (err) => {
                    if (!isDone) {
                        isDone = true;
                        clearTimeout(timer);
                        reject(err);
                    }
                });
                wsConn.on('close', () => {
                    if (isDone) return;
                    setTimeout(() => {
                        if (!isDone) {
                            isDone = true;
                            clearTimeout(timer);
                            resolve({ stdout, stderr, status: null });
                        }
                    }, 50);
                });
            }
        }).catch(err => {
            if (!isDone) {
                isDone = true;
                clearTimeout(timer);
                reject(err);
            }
        });
    });
}

const MAX_OUTPUT_BYTES = 256 * 1024; // 262.144 bytes (256 KiB)

/**
 * Gera o bloco Bash compartilhado de execução dos casos de teste (Warm Pool e Pod efêmero),
 * aplicando isolamento de disco (ulimit -f 512), canal oficial via FD 3 em $CTRL_DIR (fora de $WORK_DIR)
 * e validação estrita de tamanho (256 KiB) antes de ler ou copiar qualquer saída.
 */
function gerarDefinicoesTestesSandbox(tests, timeoutAlunoMs, useOfficialOut = false) {
    const limitSec = timeoutAlunoMs / 1000;
    const totalTests = Array.isArray(tests) && tests.length > 0 ? tests.length : 1;
    const firstTimeoutSec = totalTests === 1
        ? Math.max(1, Number(limitSec.toFixed(2)))
        : Math.max(1, Number((limitSec * 0.85).toFixed(2)));
    const firstTimeoutMs = Math.max(100, Math.round(firstTimeoutSec * 1000));
    const flagOfficialOut = useOfficialOut ? '1' : '0';

    let scriptTestes = `
START_TIME_MS=$(date +%s%3N)
HAD_TIMEOUT=0
TIMEOUT_COUNT=0
ABORT_TESTS=0
USE_OFFICIAL_OUT=${flagOfficialOut}
MAX_OUT_BYTES=${MAX_OUTPUT_BYTES}

stat_file_size() {
    local f="$1"
    if [ -f "$f" ]; then
        stat -c %s "$f" 2>/dev/null || wc -c < "$f" 2>/dev/null || echo 0
    else
        echo 0
    fi
}

format_got() {
    local f="$1"
    if [ -f "$f" ]; then
        local sz
        sz=$(stat_file_size "$f")
        if [ "$sz" -gt "$MAX_OUT_BYTES" ]; then
            echo -n ""
        else
            base64 -w 0 < "$f"
        fi
    else
        echo -n ""
    fi
}

run_step() {
    local i="$1"
    local b64In="$2"
    echo "---STEP---"
    echo "INDEX:\${i}"

    if [ "$ABORT_TESTS" -eq 1 ]; then
        echo "TIME:0.000000"
        echo "STATUS:OUTPUT_LIMIT_EXCEEDED"
        echo "GOT_B64:"
        return
    fi

    NOW_MS=$(date +%s%3N)
    ELAPSED_TOTAL=$(( NOW_MS - START_TIME_MS ))
    if [ $ELAPSED_TOTAL -ge ${timeoutAlunoMs} ]; then
        HAD_TIMEOUT=1
    fi

    if [ $TIMEOUT_COUNT -ge 3 ]; then
        echo "TIME:0.000000"
        echo "STATUS:HARD_TIME_LIMIT"
        echo "GOT_B64:"
    else
        if [ $HAD_TIMEOUT -eq 1 ]; then
            STEP_TIMEOUT="0.15s"
            STEP_TIMEOUT_MS=150
        else
            STEP_TIMEOUT="${firstTimeoutSec}s"
            STEP_TIMEOUT_MS=${firstTimeoutMs}
        fi

        find "$WORK_DIR" -mindepth 1 -delete 2>/dev/null || true
        cd "$WORK_DIR"
        echo "$b64In" | base64 -d > "$CTRL_DIR/in_\${i}.txt"

        rm -f "$CTRL_DIR/time_\${i}.txt" "$CTRL_DIR/err_\${i}.txt" "$CTRL_DIR/got_\${i}.txt" "$CTRL_DIR/official_\${i}.txt"
        STEP_START_MS=$(date +%s%3N)
        (
            ulimit -c 0
            ulimit -f 512
            ulimit -u 50
            if [ "$USE_OFFICIAL_OUT" = "1" ]; then
                exec timeout -k 0.5s $STEP_TIMEOUT stdbuf -o0 -e0 /judge/bin/runner "$BIN_DIR/prog" "$CTRL_DIR/time_\${i}.txt" < "$CTRL_DIR/in_\${i}.txt" > "$CTRL_DIR/got_\${i}.txt" 2> "$CTRL_DIR/err_\${i}.txt" 3> "$CTRL_DIR/official_\${i}.txt"
            else
                exec timeout -k 0.5s $STEP_TIMEOUT stdbuf -o0 -e0 /judge/bin/runner "$BIN_DIR/prog" "$CTRL_DIR/time_\${i}.txt" < "$CTRL_DIR/in_\${i}.txt" > "$CTRL_DIR/got_\${i}.txt" 2> "$CTRL_DIR/err_\${i}.txt"
            fi
        )
        EXIT_CODE=$?
        STEP_END_MS=$(date +%s%3N)
        STEP_ELAPSED_MS=$(( STEP_END_MS - STEP_START_MS ))
        NOW_MS=$(date +%s%3N)
        ELAPSED_TOTAL=$(( NOW_MS - START_TIME_MS ))
        pkill -9 -u 65534 2>/dev/null || true
        ipcrm -a 2>/dev/null || true

        STDOUT_SZ=$(stat_file_size "$CTRL_DIR/got_\${i}.txt")
        STDERR_SZ=$(stat_file_size "$CTRL_DIR/err_\${i}.txt")
        OFFICIAL_SZ=0
        if [ "$USE_OFFICIAL_OUT" = "1" ]; then
            OFFICIAL_SZ=$(stat_file_size "$CTRL_DIR/official_\${i}.txt")
        fi

        ERR_HEAD=$(head -c 4096 "$CTRL_DIR/err_\${i}.txt" 2>/dev/null || echo "")

        IS_OUTPUT_LIMIT=0
        if [ "$OFFICIAL_SZ" -gt "$MAX_OUT_BYTES" ] || [ "$STDOUT_SZ" -gt "$MAX_OUT_BYTES" ] || [ "$STDERR_SZ" -gt "$MAX_OUT_BYTES" ]; then
            IS_OUTPUT_LIMIT=1
        elif [ $EXIT_CODE -eq 153 ] || echo "$ERR_HEAD" | grep -qE '\\[SIGXFSZ\\]|File size limit exceeded'; then
            IS_OUTPUT_LIMIT=1
        fi

        if [ "$IS_OUTPUT_LIMIT" -eq 0 ] && [ "$USE_OFFICIAL_OUT" = "1" ]; then
            if [ -f "$CTRL_DIR/official_\${i}.txt" ]; then
                cp -f "$CTRL_DIR/official_\${i}.txt" "$CTRL_DIR/got_\${i}.txt"
            else
                : > "$CTRL_DIR/got_\${i}.txt"
            fi
        fi

        find "$WORK_DIR" -mindepth 1 -delete 2>/dev/null || true

        CPUTIME=$(cat "$CTRL_DIR/time_\${i}.txt" 2>/dev/null || echo "0.000000")
        echo "TIME:$CPUTIME"

        if [ "$IS_OUTPUT_LIMIT" -eq 1 ]; then
            ABORT_TESTS=1
            echo "STATUS:OUTPUT_LIMIT_EXCEEDED"
            echo "GOT_B64:"
        else
            IS_TIMEOUT=0
            if [ $EXIT_CODE -eq 124 ]; then
                IS_TIMEOUT=1
            elif echo "$ERR_HEAD" | grep -q "HARD_TIME_LIMIT"; then
                IS_TIMEOUT=1
            elif [ $ELAPSED_TOTAL -ge ${timeoutAlunoMs} ]; then
                IS_TIMEOUT=1
            elif [ $STEP_ELAPSED_MS -ge $(( STEP_TIMEOUT_MS - 250 )) ] && [ $EXIT_CODE -eq 137 ]; then
                IS_TIMEOUT=1
            elif [ $HAD_TIMEOUT -eq 1 ] || [ $TIMEOUT_COUNT -gt 0 ]; then
                IS_TIMEOUT=1
            fi

            if [ $IS_TIMEOUT -eq 1 ]; then
                HAD_TIMEOUT=1
                TIMEOUT_COUNT=$(( TIMEOUT_COUNT + 1 ))
                echo "STATUS:HARD_TIME_LIMIT"
                echo "GOT_B64:$(format_got "$CTRL_DIR/got_\${i}.txt")"
            elif [ $EXIT_CODE -eq 137 ]; then
                echo "STATUS:RUNTIME_ERROR"
                echo "GOT_B64:$(format_got "$CTRL_DIR/got_\${i}.txt")"
                if ! echo "$ERR_HEAD" | grep -q "SIGKILL"; then
                    ERR_HEAD=$(printf 'Killed (process memory limit exceeded or OOM-Killer) [SIGKILL]\\n%s' "$ERR_HEAD")
                fi
                echo "ERR_B64:$(printf '%s' "$ERR_HEAD" | head -c "$MAX_OUT_BYTES" | base64 -w 0)"
            elif [ $EXIT_CODE -ne 0 ]; then
                echo "STATUS:RUNTIME_ERROR"
                echo "GOT_B64:$(format_got "$CTRL_DIR/got_\${i}.txt")"
                echo "ERR_B64:$(head -c "$MAX_OUT_BYTES" "$CTRL_DIR/err_\${i}.txt" 2>/dev/null | base64 -w 0)"
            else
                echo "STATUS:OK"
                echo "GOT_B64:$(format_got "$CTRL_DIR/got_\${i}.txt")"
            fi
        fi
        rm -f "$CTRL_DIR/in_\${i}.txt" "$CTRL_DIR/got_\${i}.txt" "$CTRL_DIR/err_\${i}.txt" "$CTRL_DIR/time_\${i}.txt" "$CTRL_DIR/official_\${i}.txt"
    fi
}
`;

    return scriptTestes;
}

function gerarBlocoTestesSandbox(tests, timeoutAlunoMs, useOfficialOut = false) {
    let scriptTestes = gerarDefinicoesTestesSandbox(tests, timeoutAlunoMs, useOfficialOut);

    tests.forEach((t, i) => {
        const b64In = Buffer.from(t.input || '', 'utf-8').toString('base64');
        scriptTestes += `run_step ${i} "${b64In}"\n`;
    });

    return scriptTestes;
}

const GCC_QUALITY_FLAGS = '-Wuninitialized -Wreturn-type -Wunused-variable -Wsign-compare -Wshadow';

function montarScriptJob(code, tests, timeoutAlunoMs, jobId, useOfficialOut = false, options = {}) {
    const b64Code = Buffer.from(code, 'utf-8').toString('base64');
    const compileTimeoutMs = Number(process.env.COMPILE_TIMEOUT) || 30000;
    const compileTimeoutSec = Math.max(1, Math.ceil(compileTimeoutMs / 1000));
    const safeJobId = sanitizarJobId(jobId);
    const scriptTestes = gerarBlocoTestesSandbox(tests, timeoutAlunoMs, useOfficialOut);
    const isLeakCheck = Boolean(options && options.leakCheck);
    const hasHarness = Boolean(options && typeof options.harnessCode === 'string' && options.harnessCode.trim());
    const harnessObjPath = hasHarness ? `/judge/exec_${safeJobId}/harness.o` : '';
    const gccCmd = isLeakCheck
        ? `gcc -Wall ${GCC_QUALITY_FLAGS} main.c ${harnessObjPath ? `${harnessObjPath} ` : ''}/judge/lib/cc_leak_wrap.o -o prog -Wl,--wrap=malloc,--wrap=calloc,--wrap=realloc,--wrap=free -lm`
        : `gcc -O1 -Wall ${GCC_QUALITY_FLAGS} main.c ${harnessObjPath ? `${harnessObjPath} ` : ''}-o prog -lm`;
    const setupHarness = hasHarness
        ? `
echo "${Buffer.from(options.harnessCode, 'utf-8').toString('base64')}" | base64 -d > "$CTRL_DIR/harness.c"
gcc -O2 -c "$CTRL_DIR/harness.c" -o "$BIN_DIR/harness.o"
chmod 644 "$BIN_DIR/harness.o"
rm -f "$CTRL_DIR/harness.c"`
        : '';
    const setupLeakWrap = isLeakCheck
        ? `
if [ ! -f /judge/lib/cc_leak_wrap.o ] || [ ! -f /judge/state/leak_wrap_v2_ready ]; then
    mkdir -p /judge/lib && chmod 755 /judge/lib
    echo "${B64_LEAK_WRAP}" | base64 -d > "$CTRL_DIR/leak_wrap.c"
    gcc -O2 -c "$CTRL_DIR/leak_wrap.c" -o /judge/lib/cc_leak_wrap.o
    chmod 644 /judge/lib/cc_leak_wrap.o
    rm -f "$CTRL_DIR/leak_wrap.c"
    touch /judge/state/leak_wrap_v2_ready
fi`
        : '';

    return `#!/usr/bin/env bash
export TMPDIR="/judge/tmp"
export http_proxy="http://127.0.0.1:0"
export https_proxy="http://127.0.0.1:0"
export HTTP_PROXY="http://127.0.0.1:0"
export HTTPS_PROXY="http://127.0.0.1:0"
export all_proxy="http://127.0.0.1:0"
unset $(env | cut -d= -f1 | grep -E '^(CODECHECK|KUBERNETES|MONGO|MINIO|LTI|AWS|SECRET|TOKEN|KEY|PASS)') 2>/dev/null || true

CTRL_DIR="/judge/ctrl_${safeJobId}"
BIN_DIR="/judge/exec_${safeJobId}"
WORK_DIR="/sandbox/job_${safeJobId}"
PID_FILE="/judge/state/job_${safeJobId}.pid"
CANCEL_FLAG="/judge/state/cancel_${safeJobId}"

# Job cancelado antes mesmo de começar: não toca em nada (nem nos processos de outro job)
if [ -f "$CANCEL_FLAG" ]; then rm -f "$CANCEL_FLAG"; exit 0; fi
mkdir -p /judge/state /judge/tmp 2>/dev/null
echo $$ > "$PID_FILE"
touch /judge/state/app_heartbeat 2>/dev/null || true

limpar_ambiente() {
    pkill -9 -u 65534 2>/dev/null || true
    ipcrm -a 2>/dev/null || true
    cd /
    rm -rf "$CTRL_DIR" "$BIN_DIR" "$WORK_DIR"
    rm -f "$PID_FILE" "$CANCEL_FLAG"
    find /dev/shm /tmp /var/tmp -mindepth 1 -user 65534 -exec rm -rf {} + 2>/dev/null || true
}
trap limpar_ambiente EXIT

# Esteriliza processos, memória compartilhada IPC (System V) e arquivos residuais antes de iniciar a submissão
pkill -9 -u 65534 2>/dev/null || true
ipcrm -a 2>/dev/null || true
find /dev/shm /tmp /var/tmp -mindepth 1 -user 65534 -exec rm -rf {} + 2>/dev/null || true

mkdir -p /judge/bin /judge/lib /judge/state /judge/tmp /sandbox
chmod 711 /judge /sandbox
chmod 755 /judge/bin /judge/lib
chmod 700 /judge/state /judge/tmp
chmod 755 /dev/shm 2>/dev/null || true
mkdir -p "$CTRL_DIR" && chmod 700 "$CTRL_DIR"
mkdir -p "$BIN_DIR" && chmod 755 "$BIN_DIR"
mkdir -p "$WORK_DIR" && chown 65534:65534 "$WORK_DIR" && chmod 700 "$WORK_DIR"

# Garante que o binário do runner esteja presente e atualizado (inclusive em Warm Pods adotados)
if [ ! -f /judge/bin/runner ] || [ ! -f /judge/state/runner_v9_ready ]; then
    echo "${B64_RUNNER}" | base64 -d > "$CTRL_DIR/runner.c"
    gcc -O2 "$CTRL_DIR/runner.c" -o /judge/bin/runner
    chmod 555 /judge/bin/runner
    rm -f "$CTRL_DIR/runner.c"
    touch /judge/state/runner_v9_ready
fi
${setupLeakWrap}
${setupHarness}

cd "$WORK_DIR"
echo "${b64Code}" | base64 -d > main.c
chown 65534:65534 main.c
chmod 600 main.c

set +e
COMPILE_START_MS=$(date +%s%3N)
COMPILE_ERR=$(timeout -k 1s ${compileTimeoutSec}s setpriv --reuid=65534 --regid=65534 --clear-groups bash -c 'export TMPDIR="'"$WORK_DIR"'"; ulimit -u 50; ulimit -f 50000; exec ${gccCmd}' 2>&1)
COMPILE_STATUS=$?

if [ $COMPILE_STATUS -ne 0 ]; then
    if [ $COMPILE_STATUS -eq 124 ] || [ $COMPILE_STATUS -eq 137 ]; then
        COMPILE_ERR="main.c:1:1: error: Falha na compilação: tempo limite excedido (${compileTimeoutSec}s) ou esgotamento de memória ao processar o código-fonte (verifique diretivas #include ou macros infinitas como #include </dev/zero>)."
    fi
    echo "STATUS:COMPILATION_ERROR"
    echo "ERR_B64:$(echo -n "$COMPILE_ERR" | head -c ${MAX_OUTPUT_BYTES} | base64 -w 0)"
    exit 0
fi
if [ -n "$COMPILE_ERR" ]; then
    echo "WARN_B64:$(echo -n "$COMPILE_ERR" | head -c ${MAX_OUTPUT_BYTES} | base64 -w 0)"
fi

echo "STATUS:COMPILED_OK"
if [ -f "$CANCEL_FLAG" ]; then exit 0; fi

mv "$WORK_DIR/prog" "$BIN_DIR/prog"
chown 0:0 "$BIN_DIR/prog"
chmod 555 "$BIN_DIR/prog"
rm -f "$WORK_DIR/main.c"

${scriptTestes}

echo "STATUS:ALL_PASSED"
`;
}

async function executarJobNoPool(code, tests, timeoutAlunoMs, jobId = Date.now(), tentativa = 1, useOfficialOut = false, options = {}) {
    const token = (options && options.token) || null;
    if (token) {
        token.throwIfCancelled();
        token.setPhase('waiting_pod');
    }
    const podName = await adquirirPod(token);
    if (token && token.cancelled) {
        // Cancelado no exato instante em que recebeu o Pod: devolve sem executar nada
        liberarPod(podName, false);
        throw new CancelamentoError();
    }
    if (token) {
        token.podName = podName;
        token.setPhase('running');
    }
    let teveErroGrave = false;
    const inicioJobMs = Date.now();

    try {
        const scriptJob = montarScriptJob(code, tests, timeoutAlunoMs, jobId, useOfficialOut, options);
        const b64GzScript = zlib.gzipSync(Buffer.from(scriptJob, 'utf-8')).toString('base64');
        const comando = `echo "${b64GzScript}" | base64 -d | gzip -d | /bin/bash`;

        // Teto de execução: tempo limite configurado para o teste + margem de compilação do .env (COMPILE_TIMEOUT) + folga de rede/segurança
        const compileTimeoutMs = Number(process.env.COMPILE_TIMEOUT) || 30000;
        const timeoutExecMs = Math.max(timeoutAlunoMs + compileTimeoutMs + 15000, 45000);

        const resultado = await executarComandoNoPod(podName, comando, timeoutExecMs, token);
        let outputStr = (resultado.stdout || resultado.stderr || '').toString();

        // Se o output foi interrompido sem emitir STATUS:, o contêiner ou processo sofreu morte abrupta (ex: OOM-Killer do kernel/K8s)
        if (!outputStr.includes('STATUS:')) {
            teveErroGrave = true;
            try {
                const podStatus = await apiReadPodStatus(podName);
                const isOom = podStatus?.status?.containerStatuses?.some(cs => 
                    cs.state?.terminated?.reason === 'OOMKilled' || 
                    cs.lastState?.terminated?.reason === 'OOMKilled'
                );
                const compilarOk = outputStr.includes('STATUS:COMPILED_OK');
                const tempoTotalDecorrido = Date.now() - inicioJobMs;

                if (!compilarOk) {
                    const msgComp = (isOom || tempoTotalDecorrido < compileTimeoutMs)
                        ? "main.c:1:1: error: Falha na compilação: limite de memória excedido (512 MiB) durante o processamento do código-fonte (verifique diretivas #include ou macros infinitas como #include </dev/zero>)."
                        : `main.c:1:1: error: Falha na compilação: tempo limite de compilação excedido (${Math.ceil(compileTimeoutMs / 1000)}s) ou esgotamento de recursos ao compilar.`;
                    outputStr = `STATUS:COMPILATION_ERROR\nERR_B64:${Buffer.from(msgComp).toString('base64')}\n`;
                } else if (tempoTotalDecorrido >= timeoutAlunoMs) {
                    outputStr = `---STEP---\nINDEX:0\nSTATUS:HARD_TIME_LIMIT\nGOT_B64:\n`;
                } else {
                    outputStr = `---STEP---\nINDEX:0\nSTATUS:RUNTIME_ERROR\nERR_B64:${Buffer.from('O processo foi encerrado abruptamente pelo sistema (possível esgotamento do limite de memória de 512 MiB ou OOM-Killer). [SIGKILL]').toString('base64')}\n`;
                }
            } catch {
                const compilarOk = outputStr.includes('STATUS:COMPILED_OK');
                const tempoTotalDecorrido = Date.now() - inicioJobMs;
                if (!compilarOk) {
                    const msgComp = tempoTotalDecorrido < compileTimeoutMs
                        ? "main.c:1:1: error: Falha na compilação: limite de memória excedido (512 MiB) durante o processamento do código-fonte (verifique diretivas #include ou macros infinitas como #include </dev/zero>)."
                        : `main.c:1:1: error: Falha na compilação: tempo limite de compilação excedido (${Math.ceil(compileTimeoutMs / 1000)}s) ou esgotamento de recursos ao compilar.`;
                    outputStr = `STATUS:COMPILATION_ERROR\nERR_B64:${Buffer.from(msgComp).toString('base64')}\n`;
                } else if (tempoTotalDecorrido >= timeoutAlunoMs) {
                    outputStr = `---STEP---\nINDEX:0\nSTATUS:HARD_TIME_LIMIT\nGOT_B64:\n`;
                } else {
                    outputStr = `---STEP---\nINDEX:0\nSTATUS:RUNTIME_ERROR\nERR_B64:${Buffer.from('O processo foi encerrado abruptamente pelo sistema (possível esgotamento do limite de memória de 512 MiB ou OOM-Killer). [SIGKILL]').toString('base64')}\n`;
                }
            }
        }

        return outputStr;
    } catch (err) {
        if (isCancelamento(err)) {
            // Mata os processos do job dentro do Pod e limpa /sandbox/job_{id}; se a limpeza não for
            // confirmada, o Pod é reciclado por segurança (nunca reaproveita um Pod "sujo").
            const limpo = await matarJobNoPod(podName, jobId);
            teveErroGrave = !limpo;
            throw err;
        }
        teveErroGrave = true;
        // Se foi a 1ª tentativa e o pod falhou na comunicação (ex: pod parado externamente no Docker/K8s),
        // recicla imediatamente e tenta uma nova execução com outro pod de forma transparente
        if (tentativa === 1 && !(token && token.cancelled)) {
            console.warn(`[WarmPool] Pod ${podName} indisponível ou parado (${err.message}). Auto-recuperando e tentando novamente...`);
            liberarPod(podName, true);
            return await executarJobNoPool(code, tests, timeoutAlunoMs, jobId, 2, useOfficialOut, options);
        }
        throw err;
    } finally {
        if (podMap.has(podName)) {
            liberarPod(podName, teveErroGrave);
        }
    }
}

async function verificarEManterPool() {
    try {
        const podsCluster = await apiListWorkerPods();
        const podsAtivosNoCluster = new Set();

        for (const pod of podsCluster) {
            const name = pod.metadata?.name;
            if (!name) continue;

            const isHealthy = isPodReady(pod);
            const isDeleting = !!pod.metadata?.deletionTimestamp;
            const phase = pod.status?.phase;
            const isFailedOrSucceeded = phase === 'Failed' || phase === 'Succeeded';

            // Se o pod falhou, terminou (ex: auto-desligamento órfão), está sendo terminado ou não está saudável, descarta do cluster
            if (!isHealthy && (isDeleting || isFailedOrSucceeded || podMap.has(name))) {
                if (podMap.has(name) && podMap.get(name).status !== 'starting') {
                    console.log(`[WarmPool] Detectado pod inativo/parado no cluster: ${name}. Removendo...`);
                    await destruirPod(name, 'pod_inativo_ou_falho');
                } else if (!podMap.has(name) && isFailedOrSucceeded && !isDeleting) {
                    await apiDeletePod(name);
                }
                continue;
            }

            if (isHealthy) {
                podsAtivosNoCluster.add(name);

                // Adota pods saudáveis que já estejam no cluster (ex: após reboot da app)
                if (!podMap.has(name)) {
                    const isHardened = pod.spec?.containers?.[0]?.securityContext?.readOnlyRootFilesystem === true;
                    if (!isHardened) {
                        console.log(`[WarmPool] Pod legado ${name} sem readOnlyRootFilesystem. Substituindo por pod endurecido...`);
                        await apiDeletePod(name);
                        continue;
                    }
                    const criacao = pod.metadata?.creationTimestamp ? new Date(pod.metadata.creationTimestamp).getTime() : Date.now();
                    const novaEntrada = {
                        name,
                        status: 'idle',
                        createdAt: criacao,
                        lastUsedAt: Date.now(),
                        lastHeartbeatAt: 0,
                        idleTimer: null,
                        isExtra: podMap.size >= MIN_WARM_PODS
                    };
                    podMap.set(name, novaEntrada);
                    console.log(`[WarmPool] Pod existente ${name} adotado no pool (Idade: ${Math.round((Date.now() - criacao) / 3600000)}h).`);
                    programarDesalocacaoSeExtra(novaEntrada);
                }

                // Envia sinal de vida (heartbeat) periódico a cada ~2 min para renovar o Dead-Man's Switch interno do pod (15 min)
                const entry = podMap.get(name);
                if (entry && entry.status === 'idle' && (Date.now() - (entry.lastHeartbeatAt || 0) > 120000)) {
                    entry.lastHeartbeatAt = Date.now();
                    executarComandoNoPod(name, 'touch /judge/state/app_heartbeat 2>/dev/null || true', 5000).catch(() => { });
                }
            }
        }

        // Limpa referências locais de pods que sumiram do cluster
        for (const [name, entry] of podMap.entries()) {
            if (!podsAtivosNoCluster.has(name) && entry.status !== 'starting') {
                if (entry.idleTimer) clearTimeout(entry.idleTimer);
                podMap.delete(name);
            }
        }

        // Se estiver abaixo do mínimo de pods (MIN_WARM_PODS), sobe os que faltam
        const podsValidos = podMap.size;
        if (podsValidos < MIN_WARM_PODS) {
            const faltam = MIN_WARM_PODS - podsValidos;
            console.log(`[WarmPool] Iniciando ${faltam} pod(s) que faltam (Ativos: ${podsValidos} | Teto MAX_CONCURRENT_COMPILATIONS: ${MAX_WARM_PODS})...`);
            for (let i = 0; i < faltam; i++) {
                criarPodWorker(false).catch(err => {
                    console.warn('[WarmPool] Aviso ao criar pod de reposição:', err.message);
                });
            }
        }

        // Teto dinâmico: se MAX_CONCURRENT_COMPILATIONS foi reduzido (ou pods antigos foram adotados),
        // desaloca os pods ociosos excedentes.
        let excedentes = podMap.size - MAX_WARM_PODS;
        if (excedentes > 0) {
            for (const entry of Array.from(podMap.values())) {
                if (excedentes <= 0) break;
                if (entry.status === 'idle') {
                    await destruirPod(entry.name, 'acima_do_teto_MAX_CONCURRENT_COMPILATIONS');
                    excedentes--;
                }
            }
        }
    } catch (err) {
        // Ignora erros de checagem periódica
    }
}

async function garantirIsolamentoRede() {
    try {
        const netPolicyManifest = {
            apiVersion: 'networking.k8s.io/v1',
            kind: 'NetworkPolicy',
            metadata: {
                name: 'isolate-judge-sandbox',
                namespace: TARGET_NS,
                labels: {
                    app: 'codecheck-judge',
                    role: 'judge-sandbox'
                }
            },
            spec: {
                podSelector: {
                    matchLabels: {
                        role: 'judge-sandbox'
                    }
                },
                policyTypes: ['Ingress', 'Egress'],
                ingress: [],
                egress: []
            }
        };

        try {
            await k8sNetworkingApi.createNamespacedNetworkPolicy({
                namespace: TARGET_NS,
                body: netPolicyManifest
            });
            console.log(`[Segurança] NetworkPolicy de isolamento total aplicada com sucesso (${TARGET_NS}).`);
        } catch (createErr) {
            if (createErr.statusCode === 409 || (createErr.message && (createErr.message.includes('already exists') || createErr.message.includes('Conflict')))) {
                // Já existe
            } else if (createErr.message && createErr.message.includes('Required parameter')) {
                await k8sNetworkingApi.createNamespacedNetworkPolicy(TARGET_NS, netPolicyManifest);
                console.log(`[Segurança] NetworkPolicy de isolamento total aplicada com sucesso (${TARGET_NS}).`);
            }
        }
    } catch (e) {
        // CNI sem suporte ou sem permissão de cluster; silencioso
    }
}

async function garantirNamespace() {
    if (!TARGET_NS || TARGET_NS === 'default') return;
    try {
        try {
            await k8sApi.readNamespace({ name: TARGET_NS });
        } catch (readErr) {
            const nsObj = { metadata: { name: TARGET_NS } };
            try {
                await k8sApi.createNamespace({ body: nsObj });
                console.log(`[Kubernetes] Namespace "${TARGET_NS}" criado automaticamente.`);
            } catch (createErr) {
                if (createErr.statusCode !== 409) {
                    try {
                        await k8sApi.createNamespace(nsObj);
                        console.log(`[Kubernetes] Namespace "${TARGET_NS}" criado automaticamente.`);
                    } catch { }
                }
            }
        }
    } catch (e) { }
}

async function inicializarPool() {
    if (inicializando) return;
    inicializando = true;
    console.log(`[WarmPool] Configuração: ${MAX_WARM_PODS} pod(s) worker máximo(s) (MAX_CONCURRENT_COMPILATIONS, mínimo ${MIN_WARM_PODS}).`);

    try {
        await garantirNamespace();
        await garantirIsolamentoRede();
        await verificarEManterPool();

        // Inicia manutenção periódica a cada 10 segundos para rápida auto-recuperação
        if (!loopManutencao) {
            loopManutencao = setInterval(verificarEManterPool, 10000);
        }
    } catch (err) {
        console.warn('[WarmPool] Não foi possível conectar ao Kubernetes na inicialização:', err.message);
    }
}

async function encerrarPool() {
    if (loopManutencao) {
        clearInterval(loopManutencao);
        loopManutencao = null;
    }
    const nomes = Array.from(podMap.keys());
    if (nomes.length > 0) {
        console.log(`[WarmPool] Encerrando ${nomes.length} pod(s) worker ativos antes de desligar a aplicação...`);
        await Promise.allSettled(nomes.map(name => destruirPod(name, 'shutdown_aplicacao')));
    }
}

module.exports = {
    inicializarPool,
    encerrarPool,
    executarJobNoPool,
    adquirirPod,
    liberarPod,
    gerarBlocoTestesSandbox,
    sanitizarJobId,
    MAX_OUTPUT_BYTES,
    MAX_FAST_PODS: MAX_WARM_PODS,
    GCC_QUALITY_FLAGS,
    B64_RUNNER,
    B64_LEAK_WRAP
};
