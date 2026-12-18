const fs = require('fs');
const v8 = require('v8');
const judgeService = require('./judgeService');
const aiQueueService = require('./aiQueueService');

const DEFAULT_INTERVAL_MS = 30000;
const MIN_INTERVAL_MS = 5000;
const DEFAULT_SOFT_THRESHOLD_PCT = 70;
const DEFAULT_HARD_THRESHOLD_PCT = 80;
const LOG_DEBOUNCE_MS = 60000;
const MAX_CGROUP_REASONABLE_BYTES = 64 * 1024 * 1024 * 1024; // > 64 GiB geralmente indica ilimitado no host

let monitorInterval = null;
let lastPressureLogAt = 0;

function lerNumeroEnv(nome, fallback, min, max) {
    const raw = Number(process.env[nome]);
    if (!Number.isFinite(raw)) return fallback;
    return Math.min(Math.max(raw, min), max);
}

function detectarLimiteContainerBytes() {
    const envLimitMb = Number(process.env.MEMORY_LIMIT_MB);
    if (Number.isFinite(envLimitMb) && envLimitMb >= 64) {
        return Math.round(envLimitMb * 1024 * 1024);
    }

    if (process.platform !== 'linux') {
        return null;
    }

    const caminhos = [
        '/sys/fs/cgroup/memory.max',
        '/sys/fs/cgroup/memory/memory.limit_in_bytes'
    ];

    for (const caminho of caminhos) {
        try {
            const bruto = fs.readFileSync(caminho, 'utf8').trim();
            if (!bruto || bruto === 'max') continue;
            const bytes = Number(bruto);
            if (Number.isFinite(bytes) && bytes > 0 && bytes <= MAX_CGROUP_REASONABLE_BYTES) {
                return bytes;
            }
        } catch {
            // Ambiente fora de container ou sem cgroup montado
        }
    }

    return null;
}

function bytesParaMb(bytes) {
    return Math.round((Number(bytes || 0) / (1024 * 1024)) * 10) / 10;
}

function obterResumoMemoria() {
    const mem = process.memoryUsage();
    const heapStats = v8.getHeapStatistics();
    const heapLimitBytes = Number(heapStats?.heap_size_limit || 0);
    const containerLimitBytes = detectarLimiteContainerBytes();

    const heapPct = heapLimitBytes > 0
        ? Math.round((mem.heapUsed / heapLimitBytes) * 1000) / 10
        : 0;
    const rssPct = containerLimitBytes && containerLimitBytes > 0
        ? Math.round((mem.rss / containerLimitBytes) * 1000) / 10
        : null;
    const usoMaxPct = rssPct !== null ? Math.max(heapPct, rssPct) : heapPct;

    return {
        rssMb: bytesParaMb(mem.rss),
        heapUsedMb: bytesParaMb(mem.heapUsed),
        heapTotalMb: bytesParaMb(mem.heapTotal),
        externalMb: bytesParaMb(mem.external),
        heapLimitMb: bytesParaMb(heapLimitBytes),
        containerLimitMb: containerLimitBytes ? bytesParaMb(containerLimitBytes) : null,
        heapPct,
        rssPct,
        usoMaxPct,
        softThresholdPct: lerNumeroEnv('MEMORY_SOFT_THRESHOLD_PCT', DEFAULT_SOFT_THRESHOLD_PCT, 40, 95),
        hardThresholdPct: lerNumeroEnv('MEMORY_HARD_THRESHOLD_PCT', DEFAULT_HARD_THRESHOLD_PCT, 50, 98)
    };
}

function verificarMemoriaAgora(opcoes = {}) {
    const forcarAgressivo = Boolean(opcoes && opcoes.forcarAgressivo);
    const resumoAntes = obterResumoMemoria();

    const softPct = resumoAntes.softThresholdPct;
    const hardPct = Math.max(resumoAntes.hardThresholdPct, softPct + 1);
    const acimaHard = forcarAgressivo || resumoAntes.usoMaxPct >= hardPct;
    const acimaSoft = acimaHard || resumoAntes.usoMaxPct >= softPct;

    if (!acimaSoft) {
        return {
            acao: 'none',
            antes: resumoAntes,
            depois: resumoAntes,
            removidos: null
        };
    }

    const agressivo = acimaHard;
    const resJudge = typeof judgeService.limparCachesMemoria === 'function'
        ? judgeService.limparCachesMemoria({ agressivo })
        : {};
    const resAi = typeof aiQueueService.limparCachesMemoria === 'function'
        ? aiQueueService.limparCachesMemoria({ agressivo })
        : {};

    let gcExecutado = false;
    if (agressivo && typeof global.gc === 'function') {
        try {
            global.gc();
            gcExecutado = true;
        } catch { }
    }

    const resumoDepois = obterResumoMemoria();
    const agora = Date.now();
    if (agressivo && (agora - lastPressureLogAt) >= LOG_DEBOUNCE_MS) {
        lastPressureLogAt = agora;
        console.warn(
            `[MEM][PRESSURE] Uso=${resumoAntes.usoMaxPct}% (Heap ${resumoAntes.heapUsedMb}/${resumoAntes.heapLimitMb} MB` +
            (resumoAntes.containerLimitMb ? ` | RSS ${resumoAntes.rssMb}/${resumoAntes.containerLimitMb} MB` : ` | RSS ${resumoAntes.rssMb} MB`) +
            `). Limpeza agressiva executada -> Uso após limpeza=${resumoDepois.usoMaxPct}%` +
            (gcExecutado ? ' (GC)' : '')
        );
    }

    return {
        acao: agressivo ? 'aggressive' : 'soft',
        gcExecutado,
        antes: resumoAntes,
        depois: resumoDepois,
        removidos: {
            judge: resJudge,
            aiQueue: resAi
        }
    };
}

function iniciarMonitorMemoria() {
    if (monitorInterval) return;
    const intervalMs = lerNumeroEnv('MEMORY_CHECK_INTERVAL_MS', DEFAULT_INTERVAL_MS, MIN_INTERVAL_MS, 3600000);
    monitorInterval = setInterval(() => {
        try {
            verificarMemoriaAgora();
        } catch (err) {
            console.warn('[MEM] Aviso no monitor de memória:', err?.message || err);
        }
    }, intervalMs);
    if (typeof monitorInterval.unref === 'function') {
        monitorInterval.unref();
    }
}

function pararMonitorMemoria() {
    if (!monitorInterval) return;
    clearInterval(monitorInterval);
    monitorInterval = null;
}

module.exports = {
    iniciarMonitorMemoria,
    pararMonitorMemoria,
    verificarMemoriaAgora,
    obterResumoMemoria
};
