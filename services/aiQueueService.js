const crypto = require('crypto');
const { execFile } = require('child_process');
const aiService = require('./aiService');
const AiHintUsage = require('../models/AiHintUsage');

const AI_HINT_CACHE_TTL_MS = 10 * 60 * 1000;      // 10 minutos
const STUDENT_HISTORY_TTL_MS = 45 * 60 * 1000;    // 45 minutos para dicas progressivas
const PASSED_CASES_TTL_MS = 30 * 60 * 1000;       // 30 minutos para casos aprovados recentes
const FINISHED_JOB_TTL_MS = 10 * 60 * 1000;       // 10 minutos para leitura do resultado da fila
const RESTART_DEBOUNCE_MS = 60 * 1000;            // Evita tempestade de reinícios consecutivos
const MAX_CONCURRENCY = 1;

const aiHintCache = new Map();
const studentHistories = new Map();
const studentExerciseGateMap = new Map();
const activeStreakMap = new Map();
const recentPassedCases = new Map();

const jobsById = new Map();
const pendingQueue = [];
let activeJob = null;
let lastRestartTriggeredAt = 0;
let customRestartHandler = null;

function getWarnMs() {
    const val = Number(process.env.OLLAMA_WARN_MS);
    return Number.isFinite(val) && val >= 1000 ? val : 120000;
}

function getHardTimeoutMs() {
    const val = Number(process.env.OLLAMA_HARD_TIMEOUT_MS);
    return Number.isFinite(val) && val >= 2000 ? val : 300000;
}

function getDefaultMaxHints() {
    const val = parseInt(process.env.OLLAMA_DEFAULT_MAX_HINTS, 10);
    if (!Number.isFinite(val)) return 5;
    return Math.min(Math.max(val, 1), 200);
}

function normalizarMaxHints(valor) {
    const parsed = parseInt(valor, 10);
    if (!Number.isFinite(parsed)) return getDefaultMaxHints();
    return Math.min(Math.max(parsed, 1), 200);
}

function normalizarMaxWarmthLevel(valor) {
    const n = parseInt(valor, 10);
    return (n === 1 || n === 2 || n === 3) ? n : 2;
}

function limparExpirados(now = Date.now()) {
    for (const [key, entry] of aiHintCache.entries()) {
        if (!entry || entry.expiresAt <= now) aiHintCache.delete(key);
    }
    for (const [hKey, entry] of studentHistories.entries()) {
        if (!entry || (now - entry.updatedAt) > STUDENT_HISTORY_TTL_MS) {
            studentHistories.delete(hKey);
        }
    }
    for (const [gKey, entry] of studentExerciseGateMap.entries()) {
        if (!entry || (now - entry.updatedAt) > STUDENT_HISTORY_TTL_MS) {
            studentExerciseGateMap.delete(gKey);
        }
    }
    for (const [sKey, entry] of activeStreakMap.entries()) {
        if (!entry || (now - entry.updatedAt) > STUDENT_HISTORY_TTL_MS) {
            activeStreakMap.delete(sKey);
        }
    }
    for (const [pKey, entry] of recentPassedCases.entries()) {
        if (!entry || (now - entry.updatedAt) > PASSED_CASES_TTL_MS) {
            recentPassedCases.delete(pKey);
        }
    }
    for (const [id, job] of jobsById.entries()) {
        if (job.finishedAt && (now - job.finishedAt) > FINISHED_JOB_TTL_MS) {
            jobsById.delete(id);
        }
    }
}

function getCachedHint(cacheKey) {
    const now = Date.now();
    if (aiHintCache.size > 500) limparExpirados(now);
    const entry = aiHintCache.get(cacheKey);
    if (entry && entry.expiresAt > now) {
        return entry.data;
    }
    if (entry) aiHintCache.delete(cacheKey);
    return null;
}

function setCachedHint(cacheKey, data) {
    aiHintCache.set(cacheKey, {
        expiresAt: Date.now() + AI_HINT_CACHE_TTL_MS,
        data
    });
}

function montarChaveExercicioAluno(userId, activityId, exerciseId) {
    if (!userId || !activityId || !exerciseId) return '';
    return `${String(userId)}|${String(activityId)}|${String(exerciseId)}`;
}

function recordCompilationUnlock({ userId, activityId, exerciseId }) {
    const key = montarChaveExercicioAluno(userId, activityId, exerciseId);
    if (!key) return null;
    const now = Date.now();
    const token = crypto.randomUUID();
    const existente = studentExerciseGateMap.get(key);
    studentExerciseGateMap.set(key, {
        lastHintAtMs: existente?.lastHintAtMs || 0,
        lastCompileAtMs: now,
        compileUnlockToken: token,
        compileUnlocked: true,
        updatedAt: now
    });
    return token;
}

function checkCompilationUnlock({ userId, activityId, exerciseId, compileUnlockToken = null }) {
    const key = montarChaveExercicioAluno(userId, activityId, exerciseId);
    if (!key) {
        return { allowed: false };
    }
    const entry = studentExerciseGateMap.get(key);
    if (!entry || entry.compileUnlocked !== true) {
        return { allowed: false };
    }
    if ((entry.lastCompileAtMs || 0) <= (entry.lastHintAtMs || 0)) {
        return { allowed: false };
    }
    if (compileUnlockToken && entry.compileUnlockToken && entry.compileUnlockToken !== compileUnlockToken) {
        return { allowed: false };
    }
    return { allowed: true };
}

function consumeCompilationUnlock({ userId, activityId, exerciseId }) {
    const key = montarChaveExercicioAluno(userId, activityId, exerciseId);
    if (!key) return;
    const now = Date.now();
    const existente = studentExerciseGateMap.get(key);
    studentExerciseGateMap.set(key, {
        lastHintAtMs: now,
        lastCompileAtMs: existente?.lastCompileAtMs || 0,
        compileUnlockToken: null,
        lastCompileUnlockToken: existente?.compileUnlockToken || existente?.lastCompileUnlockToken || null,
        compileUnlocked: false,
        updatedAt: now
    });
}

function restoreCompilationUnlock({ userId, activityId, exerciseId }) {
    const key = montarChaveExercicioAluno(userId, activityId, exerciseId);
    if (!key) return;
    const entry = studentExerciseGateMap.get(key);
    if (!entry || !entry.lastCompileAtMs) return;
    entry.compileUnlocked = true;
    if (!entry.compileUnlockToken) {
        entry.compileUnlockToken = entry.lastCompileUnlockToken || crypto.randomUUID();
    }
    entry.lastHintAtMs = Math.min(entry.lastHintAtMs || 0, entry.lastCompileAtMs - 1);
    entry.updatedAt = Date.now();
    studentExerciseGateMap.set(key, entry);
}

function clearCompilationUnlock({ userId, activityId, exerciseId }) {
    const key = montarChaveExercicioAluno(userId, activityId, exerciseId);
    if (!key) return;
    studentExerciseGateMap.delete(key);
}

function getActiveStreakHints({ userId, activityId, exerciseId, maxWarmthLevel = 2 }) {
    const key = montarChaveExercicioAluno(userId, activityId, exerciseId);
    if (!key) return [];
    const entry = activeStreakMap.get(key);
    if (!entry || (Date.now() - entry.updatedAt) > STUDENT_HISTORY_TTL_MS) {
        if (entry) activeStreakMap.delete(key);
        return [];
    }
    const teto = normalizarMaxWarmthLevel(maxWarmthLevel);
    const hints = Array.isArray(entry.hints) ? entry.hints : [];
    return hints.slice(-teto).map(h => ({
        foco_erro: String(h.foco_erro || ''),
        temperatura: normalizarMaxWarmthLevel(h.temperatura),
        resumo_orientacao: String(h.resumo_orientacao || '')
    }));
}

function updateActiveStreakHints({
    userId,
    activityId,
    exerciseId,
    mesmoFocoAnterior = false,
    focoErro = '',
    resumoOrientacao = '',
    maxWarmthLevel = 2
}) {
    const key = montarChaveExercicioAluno(userId, activityId, exerciseId);
    const teto = normalizarMaxWarmthLevel(maxWarmthLevel);
    const focoLimpo = String(focoErro || 'erro_nao_especificado').trim().slice(0, 120);
    const resumoLimpo = String(resumoOrientacao || '').trim().slice(0, 240);

    if (!key) {
        return {
            temperaturaAtual: 1,
            activeStreakHints: [{ foco_erro: focoLimpo, temperatura: 1, resumo_orientacao: resumoLimpo }]
        };
    }

    const now = Date.now();
    const entry = activeStreakMap.get(key);
    const streakAtual = (entry && (now - entry.updatedAt) <= STUDENT_HISTORY_TTL_MS && Array.isArray(entry.hints))
        ? entry.hints
        : [];

    let temperaturaAtual = 1;
    let novaStreak;

    if (mesmoFocoAnterior === true && streakAtual.length > 0) {
        temperaturaAtual = Math.min(streakAtual.length + 1, teto);
        novaStreak = [
            ...streakAtual,
            {
                foco_erro: focoLimpo,
                temperatura: temperaturaAtual,
                resumo_orientacao: resumoLimpo
            }
        ].slice(-teto);
    } else {
        temperaturaAtual = 1;
        novaStreak = [{
            foco_erro: focoLimpo,
            temperatura: 1,
            resumo_orientacao: resumoLimpo
        }];
    }

    activeStreakMap.set(key, {
        updatedAt: now,
        hints: novaStreak
    });

    return {
        temperaturaAtual,
        activeStreakHints: novaStreak.map(h => ({ ...h }))
    };
}

function clearActivityAiState(activityId) {
    const act = String(activityId || '');
    if (!act) return;
    const token = `|${act}|`;
    for (const key of studentExerciseGateMap.keys()) {
        if (key.includes(token)) studentExerciseGateMap.delete(key);
    }
    for (const key of activeStreakMap.keys()) {
        if (key.includes(token)) activeStreakMap.delete(key);
    }
}

async function getHintUsageCount({ userId, activityId, exerciseId }) {
    if (!userId || !activityId || !exerciseId) return 0;
    try {
        const doc = await AiHintUsage.findOne({
            userId: String(userId),
            activityId: String(activityId),
            exerciseId
        }).select('count').lean();
        return doc && typeof doc.count === 'number' ? doc.count : 0;
    } catch (err) {
        console.warn('[AIQueue] Falha ao consultar uso de dicas:', err?.message || err);
        return 0;
    }
}

async function incrementHintUsage({ userId, activityId, exerciseId }) {
    if (!userId || !activityId || !exerciseId) return 0;
    try {
        const doc = await AiHintUsage.findOneAndUpdate(
            {
                userId: String(userId),
                activityId: String(activityId),
                exerciseId
            },
            {
                $inc: { count: 1 },
                $set: { updatedAt: new Date() }
            },
            { upsert: true, new: true }
        ).lean();
        return doc && typeof doc.count === 'number' ? doc.count : 1;
    } catch (err) {
        console.warn('[AIQueue] Falha ao incrementar uso de dicas:', err?.message || err);
        return 0;
    }
}

function salvarCasosAprovadosRecentes(userId, exerciseId, casos = []) {
    if (!userId || !exerciseId) return;
    const key = `${String(userId)}|${String(exerciseId)}`;
    const limpos = Array.isArray(casos)
        ? casos
            .filter(c => c && typeof c === 'object')
            .slice(0, 3)
            .map(c => ({
                entrada: String(c.entrada ?? c.input ?? ''),
                saidaEsperada: String(c.saidaEsperada ?? c.expected ?? c.output ?? '')
            }))
        : [];
    recentPassedCases.set(key, {
        updatedAt: Date.now(),
        casos: limpos
    });
}

function obterCasosAprovadosRecentes(userId, exerciseId) {
    if (!userId || !exerciseId) return [];
    const key = `${String(userId)}|${String(exerciseId)}`;
    const entry = recentPassedCases.get(key);
    if (!entry || (Date.now() - entry.updatedAt) > PASSED_CASES_TTL_MS) {
        if (entry) recentPassedCases.delete(key);
        return [];
    }
    return entry.casos || [];
}

function obterContextoProgressivo(userId, exerciseId, contextoAtual = {}) {
    const now = Date.now();
    const key = `${String(userId)}|${String(exerciseId)}`;
    const entry = studentHistories.get(key);
    if (!entry || (now - entry.updatedAt) > STUDENT_HISTORY_TTL_MS) {
        if (entry) studentHistories.delete(key);
        return { nivelAjuda: 1, dicasAnteriores: [] };
    }

    const tentativas = Array.isArray(entry.tentativas) ? entry.tentativas : [];
    if (tentativas.length === 0) {
        return { nivelAjuda: 1, dicasAnteriores: [] };
    }

    const ultima = tentativas[tentativas.length - 1];
    const pctAtual = typeof contextoAtual.percentage === 'number' && !isNaN(contextoAtual.percentage)
        ? contextoAtual.percentage
        : null;

    let maxPctAnterior = null;
    for (const t of tentativas) {
        if (typeof t.percentage === 'number' && !isNaN(t.percentage)) {
            if (maxPctAnterior === null || t.percentage > maxPctAnterior) {
                maxPctAnterior = t.percentage;
            }
        }
    }

    const melhorouPercentual = (pctAtual !== null && maxPctAnterior !== null && pctAtual > maxPctAnterior);

    let nivelAjuda;
    if (melhorouPercentual) {
        nivelAjuda = 1;
    } else {
        nivelAjuda = Math.min(5, (ultima.nivelAjuda || 1) + 1);
    }

    const dicasAnteriores = tentativas.slice(-4).map(t => ({
        tipoErro: t.tipoErro,
        linhas: t.linhas || [],
        dica: t.dica || ''
    }));

    return { nivelAjuda, dicasAnteriores };
}

function registrarHistoricoProgressivo(userId, exerciseId, registro) {
    const now = Date.now();
    const key = `${String(userId)}|${String(exerciseId)}`;
    let entry = studentHistories.get(key);
    if (!entry || (now - entry.updatedAt) > STUDENT_HISTORY_TTL_MS) {
        entry = { updatedAt: now, tentativas: [] };
    }
    entry.updatedAt = now;
    entry.tentativas.push({
        tipoErro: registro.tipoErro || 'logic',
        linhas: Array.isArray(registro.linhas) ? registro.linhas : [],
        dica: String(registro.dica || ''),
        nivelAjuda: registro.nivelAjuda || 1,
        percentage: typeof registro.percentage === 'number' && !isNaN(registro.percentage) ? registro.percentage : null,
        timestamp: now
    });
    if (entry.tentativas.length > 6) {
        entry.tentativas = entry.tentativas.slice(-6);
    }
    studentHistories.set(key, entry);
}

function executarComandoAssincrono(cmd, args) {
    return new Promise((resolve) => {
        execFile(cmd, args, { timeout: 15000 }, (err, stdout, stderr) => {
            resolve({
                ok: !err,
                stdout: String(stdout || '').trim(),
                stderr: String(stderr || '').trim(),
                error: err
            });
        });
    });
}

/**
 * Aciona de forma não bloqueante a reinicialização do Deployment do Ollama
 * (ollama-cpu-worker ou ollama-gpu-worker) no namespace do cluster Kubernetes.
 */
function reiniciarOllamaKubernetesNaoBloqueante() {
    const now = Date.now();
    if (now - lastRestartTriggeredAt < RESTART_DEBOUNCE_MS) {
        return;
    }
    lastRestartTriggeredAt = now;

    const namespace = (process.env.OLLAMA_K8S_NAMESPACE || process.env.K8S_NAMESPACE || 'codecheck').trim();
    const deployments = ['ollama-cpu-worker', 'ollama-gpu-worker'];

    if (typeof customRestartHandler === 'function') {
        Promise.resolve()
            .then(() => customRestartHandler({ namespace, deployments }))
            .catch(err => console.warn('[AIQueue] Erro no handler customizado de restart:', err?.message || err));
        return;
    }

    setImmediate(async () => {
        console.warn(`[AIQueue] Timeout rígido atingido. Acionando auto-recuperação do Ollama no namespace '${namespace}'...`);
        let reiniciadoViaApi = false;

        try {
            const { k8sAppsApi } = require('../config/kubernetes');
            if (k8sAppsApi && typeof k8sAppsApi.patchNamespacedDeployment === 'function') {
                const patchBody = {
                    spec: {
                        template: {
                            metadata: {
                                annotations: {
                                    'kubectl.kubernetes.io/restartedAt': new Date().toISOString()
                                }
                            }
                        }
                    }
                };
                for (const depName of deployments) {
                    try {
                        await k8sAppsApi.patchNamespacedDeployment(
                            depName,
                            namespace,
                            patchBody,
                            undefined,
                            undefined,
                            undefined,
                            undefined,
                            undefined,
                            { headers: { 'Content-Type': 'application/strategic-merge-patch+json' } }
                        );
                        console.warn(`[AIQueue] Deployment '${depName}' reiniciado via Kubernetes API.`);
                        reiniciadoViaApi = true;
                    } catch {
                        // Deployment específico pode não existir (ex.: apenas CPU ou apenas GPU está ativo)
                    }
                }
            }
        } catch (err) {
            console.warn('[AIQueue] Fallback para CLI kubectl ao reiniciar Ollama:', err?.message || err);
        }

        if (reiniciadoViaApi) return;

        for (const depName of deployments) {
            let res = await executarComandoAssincrono('kubectl', ['rollout', 'restart', `deployment/${depName}`, '-n', namespace]);
            if (!res.ok) {
                res = await executarComandoAssincrono('microk8s', ['kubectl', 'rollout', 'restart', `deployment/${depName}`, '-n', namespace]);
            }
            if (res.ok) {
                console.warn(`[AIQueue] Deployment '${depName}' reiniciado via kubectl rollout restart.`);
            }
        }
    });
}

function getTotalInQueue() {
    return pendingQueue.length + (activeJob ? 1 : 0);
}

function getQueueSummary() {
    const queued = pendingQueue.length;
    const processing = activeJob ? 1 : 0;
    const totalInQueue = queued + processing;
    return {
        busy: totalInQueue > 0,
        processing,
        queued,
        totalInQueue
    };
}

function obterPosicaoJob(job) {
    if (!job || job.status !== 'queued') return null;
    const idx = pendingQueue.findIndex(j => j.id === job.id);
    return idx === -1 ? null : idx + 1;
}

/**
 * Relógio de timeout/aviso conta EXCLUSIVAMENTE enquanto o job está em 'processing'
 * (ou já finalizou após ter iniciado). Enquanto estiver 'queued', elapsedSeconds é 0
 * e warnThresholdReached é false — tempo de fila nunca desconta do timeout de execução.
 */
function calcularMetricasTempoJob(job, now = Date.now()) {
    if (!job || !job.startedAt || job.status === 'queued') {
        return {
            elapsedSeconds: 0,
            warnThresholdReached: false
        };
    }
    const referenciaFim = job.finishedAt || now;
    const elapsedMs = Math.max(0, referenciaFim - job.startedAt);
    return {
        elapsedSeconds: Math.floor(elapsedMs / 1000),
        warnThresholdReached: elapsedMs >= getWarnMs()
    };
}

function findActiveJobForDedup(userId, dedupKey) {
    const uid = String(userId || '');
    const key = String(dedupKey || '');
    if (!uid || !key) return null;

    if (activeJob && activeJob.userId === uid && activeJob.dedupKey === key && activeJob.status === 'processing') {
        return activeJob;
    }

    const queued = pendingQueue.find(j => j.userId === uid && j.dedupKey === key && j.status === 'queued');
    return queued || null;
}

function serializarResumoEnfileiramento(job, deduplicated = false) {
    return {
        jobId: job.id,
        status: job.status,
        position: obterPosicaoJob(job),
        totalInQueue: getTotalInQueue(),
        totalQueue: getTotalInQueue(),
        hintsUsed: job.hintsUsed,
        maxHints: job.maxHints,
        deduplicated
    };
}

async function processarProximoDaFila() {
    if (activeJob || pendingQueue.length === 0) return;

    const job = pendingQueue.shift();
    if (!job || job.status === 'cancelled') {
        if (pendingQueue.length > 0) setImmediate(processarProximoDaFila);
        return;
    }

    const abortController = new AbortController();
    const hardTimeoutMs = getHardTimeoutMs();

    activeJob = job;
    job.status = 'processing';
    job.startedAt = Date.now();
    job.abortController = abortController;

    let hardTimeoutTimer = setTimeout(() => {
        if (job.status !== 'processing') return;
        job.timedOutHard = true;
        job.status = 'failed';
        job.error = job.isProfessor
            ? 'O tempo limite de 5 minutos foi excedido. A IA foi reiniciada, tente novamente.'
            : 'O tempo limite de 5 minutos foi excedido. Tente gerar a dica novamente.';
        job.finishedAt = Date.now();
        if (job.jobType === 'student_hint') {
            restoreCompilationUnlock({
                userId: job.userId,
                activityId: job.activityId,
                exerciseId: job.exerciseId
            });
        }
        try {
            abortController.abort('HARD_TIMEOUT');
        } catch { }
        reiniciarOllamaKubernetesNaoBloqueante();
    }, hardTimeoutMs);

    try {
        const resultado = await job.executor({
            signal: abortController.signal,
            timeoutMs: hardTimeoutMs
        });

        if (job.status === 'cancelled' || job.timedOutHard) return;

        if (typeof job.onCompleted === 'function') {
            const atualizado = await job.onCompleted(resultado);
            if (typeof atualizado === 'number') {
                job.hintsUsed = atualizado;
            }
        }

        if (job.jobType === 'student_hint') {
            consumeCompilationUnlock({
                userId: job.userId,
                activityId: job.activityId,
                exerciseId: job.exerciseId
            });
        }

        job.status = 'completed';
        job.result = resultado;
        job.finishedAt = Date.now();
    } catch (err) {
        if (job.status === 'cancelled' || err?.code === 'AI_CANCELLED') {
            job.status = 'cancelled';
            if (!job.finishedAt) job.finishedAt = Date.now();
            return;
        }

        if (job.timedOutHard || err?.code === 'AI_HARD_TIMEOUT') {
            job.status = 'failed';
            job.error = job.isProfessor
                ? 'O tempo limite de 5 minutos foi excedido. A IA foi reiniciada, tente novamente.'
                : 'O tempo limite de 5 minutos foi excedido. Tente gerar a dica novamente.';
            if (!job.finishedAt) job.finishedAt = Date.now();
            if (job.jobType === 'student_hint') {
                restoreCompilationUnlock({
                    userId: job.userId,
                    activityId: job.activityId,
                    exerciseId: job.exerciseId
                });
            }
            return;
        }

        console.warn('[AIQueue] Job local falhou:', err?.message || err);
        job.status = 'failed';
        if (job.jobType === 'student_hint') {
            restoreCompilationUnlock({
                userId: job.userId,
                activityId: job.activityId,
                exerciseId: job.exerciseId
            });
        }
        if (job.isProfessor) {
            job.error = err?.code === 'AI_OFFLINE'
                ? 'O serviço local de IA (Ollama) está offline no momento. Utilize as saídas exibidas abaixo para depurar seu código.'
                : (err?.code === 'AI_TIMEOUT'
                    ? 'A análise local excedeu o tempo limite de processamento. Utilize as saídas exibidas abaixo para depurar seu código.'
                    : 'Não foi possível obter a dica da IA neste momento. Utilize as saídas exibidas abaixo para depurar seu código.');
        } else {
            job.error = err?.code === 'AI_OFFLINE'
                ? 'O serviço de dicas está indisponível no momento. Utilize as saídas exibidas abaixo para depurar seu código.'
                : (err?.code === 'AI_TIMEOUT'
                    ? 'O tempo limite para gerar a dica foi excedido. Utilize as saídas exibidas abaixo para depurar seu código.'
                    : 'Não foi possível gerar a dica neste momento. Utilize as saídas exibidas abaixo para depurar seu código.');
        }
        job.finishedAt = Date.now();
    } finally {
        if (hardTimeoutTimer) {
            clearTimeout(hardTimeoutTimer);
            hardTimeoutTimer = null;
        }
        job.abortController = null;
        if (activeJob && activeJob.id === job.id) {
            activeJob = null;
        }
        if (jobsById.size > 300) limparExpirados();
        if (pendingQueue.length > 0) {
            setImmediate(processarProximoDaFila);
        }
    }
}

function enqueueJob({
    userId,
    activityId = '',
    exerciseId = '',
    dedupKey = '',
    isProfessor = false,
    priority = 'normal',
    jobType = 'student_hint',
    hintsUsed = 0,
    maxHints = null,
    executor,
    onCompleted = null
}) {
    const uid = String(userId);
    const now = Date.now();
    const prioNorm = priority === 'high' ? 'high' : 'normal';
    const typeNorm = String(jobType || 'student_hint');
    limparExpirados(now);

    if (dedupKey) {
        const existente = findActiveJobForDedup(uid, dedupKey);
        if (existente) {
            return serializarResumoEnfileiramento(existente, true);
        }
    }

    // Remove eventual solicitação antiga do mesmo usuário e mesmo tipo que ainda estava aguardando na fila
    for (let i = pendingQueue.length - 1; i >= 0; i--) {
        if (pendingQueue[i].userId === uid && pendingQueue[i].jobType === typeNorm) {
            const antigo = pendingQueue.splice(i, 1)[0];
            antigo.status = 'cancelled';
            antigo.finishedAt = now;
        }
    }

    // Se o próprio usuário já tinha uma dica em processamento ('student_hint') e disparou uma nova,
    // aborta imediatamente a anterior na GPU para não deixar inferência órfã rodando.
    if (typeNorm === 'student_hint' && activeJob && activeJob.userId === uid && activeJob.jobType === 'student_hint' && activeJob.status === 'processing') {
        const jobAnterior = activeJob;
        activeJob = null;
        jobAnterior.status = 'cancelled';
        jobAnterior.finishedAt = now;
        if (jobAnterior.abortController) {
            try {
                jobAnterior.abortController.abort('CANCELLED');
            } catch { }
        }
    }

    const job = {
        id: crypto.randomUUID(),
        userId: uid,
        activityId: String(activityId || ''),
        exerciseId: String(exerciseId || ''),
        dedupKey: String(dedupKey || ''),
        isProfessor: !!isProfessor,
        priority: prioNorm,
        jobType: typeNorm,
        status: 'queued',
        createdAt: now,
        startedAt: null,
        finishedAt: null,
        timedOutHard: false,
        abortController: null,
        hintsUsed,
        maxHints,
        executor,
        onCompleted,
        result: null,
        error: null
    };

    if (job.jobType === 'student_hint') {
        consumeCompilationUnlock({
            userId: uid,
            activityId: job.activityId,
            exerciseId: job.exerciseId
        });
    }

    jobsById.set(job.id, job);

    // Prioridade docente ('high'): insere à frente de todos os jobs 'normal' aguardando,
    // mantendo ordem FIFO entre jobs de mesma prioridade e sem interromper activeJob em execução.
    if (prioNorm === 'high') {
        const firstNormalIdx = pendingQueue.findIndex(j => j.priority !== 'high');
        if (firstNormalIdx === -1) {
            pendingQueue.push(job);
        } else {
            pendingQueue.splice(firstNormalIdx, 0, job);
        }
    } else {
        pendingQueue.push(job);
    }

    // Se a fila estiver livre, inicia imediatamente a transição para 'processing'
    if (!activeJob && MAX_CONCURRENCY >= 1) {
        processarProximoDaFila();
    }

    return serializarResumoEnfileiramento(job, false);
}

async function getJobStatus(jobId, userId) {
    const job = jobsById.get(String(jobId || ''));
    if (!job || job.userId !== String(userId || '')) {
        return null;
    }

    const { elapsedSeconds, warnThresholdReached } = calcularMetricasTempoJob(job);
    const statusLocal = await aiService.getQuotaStatus();
    const queueSummary = getQueueSummary();

    return {
        jobId: job.id,
        status: job.status,
        position: obterPosicaoJob(job),
        totalInQueue: queueSummary.totalInQueue,
        totalQueue: queueSummary.totalInQueue,
        elapsedSeconds,
        warnThresholdReached,
        result: job.result,
        error: job.error,
        hintsUsed: job.hintsUsed,
        maxHints: job.maxHints,
        quota: {
            ...statusLocal,
            ...queueSummary,
            queue: queueSummary
        }
    };
}

function cancelJob(jobId, userId) {
    const uid = String(userId || '');
    const idAlvo = String(jobId || '');

    let job = jobsById.get(idAlvo);
    if (!job || job.userId !== uid) {
        // Fallback: se o jobId for 'active' ou não for encontrado, procura qualquer job ativo/na fila deste usuário
        if (activeJob && activeJob.userId === uid && activeJob.status === 'processing') {
            job = activeJob;
        } else {
            job = pendingQueue.find(j => j.userId === uid && j.status === 'queued') || null;
        }
    }

    if (!job || job.userId !== uid) {
        return false;
    }

    if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
        return false;
    }

    if (job.jobType === 'student_hint') {
        restoreCompilationUnlock({
            userId: uid,
            activityId: job.activityId,
            exerciseId: job.exerciseId
        });
    }

    const wasProcessing = job.status === 'processing';
    job.status = 'cancelled';
    job.finishedAt = Date.now();

    const idx = pendingQueue.findIndex(j => j.id === job.id);
    if (idx !== -1) {
        pendingQueue.splice(idx, 1);
    }

    if (wasProcessing && job.abortController) {
        try {
            job.abortController.abort('CANCELLED');
        } catch { }
    }

    if (activeJob && activeJob.id === job.id) {
        activeJob = null;
        if (pendingQueue.length > 0) {
            setImmediate(processarProximoDaFila);
        }
    }

    return true;
}

function estaProcessandoOuComFila() {
    return !!activeJob || pendingQueue.length > 0;
}

function _setRestartHandlerForTest(fn) {
    customRestartHandler = typeof fn === 'function' ? fn : null;
    lastRestartTriggeredAt = 0;
}

function _resetStateForTest() {
    for (const job of jobsById.values()) {
        if (job.abortController) {
            try { job.abortController.abort('CANCELLED'); } catch { }
        }
    }
    aiHintCache.clear();
    studentHistories.clear();
    studentExerciseGateMap.clear();
    activeStreakMap.clear();
    recentPassedCases.clear();
    jobsById.clear();
    pendingQueue.length = 0;
    activeJob = null;
    lastRestartTriggeredAt = 0;
    customRestartHandler = null;
}

module.exports = {
    MAX_CONCURRENCY,
    getWarnMs,
    getHardTimeoutMs,
    getDefaultMaxHints,
    normalizarMaxHints,
    normalizarMaxWarmthLevel,
    getCachedHint,
    setCachedHint,
    recordCompilationUnlock,
    checkCompilationUnlock,
    consumeCompilationUnlock,
    restoreCompilationUnlock,
    clearCompilationUnlock,
    getActiveStreakHints,
    updateActiveStreakHints,
    clearActivityAiState,
    getHintUsageCount,
    incrementHintUsage,
    salvarCasosAprovadosRecentes,
    obterCasosAprovadosRecentes,
    obterContextoProgressivo,
    registrarHistoricoProgressivo,
    findActiveJobForDedup,
    enqueueJob,
    enfileirarAnalise: enqueueJob,
    getJobStatus,
    obterStatusJob: getJobStatus,
    cancelJob,
    cancelarJob: cancelJob,
    getQueueSummary,
    estaProcessandoOuComFila,
    _setRestartHandlerForTest,
    _resetStateForTest
};
