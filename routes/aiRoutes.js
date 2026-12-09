const express = require('express');
const router = express.Router();
const aiService = require('../services/aiService');
const aiQueueService = require('../services/aiQueueService');

function obterUsuarioAuth(req) {
    const auth = req.auth || req.session || {};
    if (!auth.userId && auth.isProfessor !== true) {
        return null;
    }
    return {
        userId: String(auth.userId || 'preview_user'),
        isProfessor: auth.isProfessor === true
    };
}

router.get('/ai-quota', async (req, res) => {
    const user = obterUsuarioAuth(req);
    if (!user) {
        return res.status(401).json({
            success: false,
            error: 'Não autorizado: faça login pelo Moodle.'
        });
    }

    const status = await aiService.getQuotaStatus();
    const queue = aiQueueService.getQueueSummary();
    if (!user.isProfessor) {
        return res.json({
            available: !!status.available,
            busy: !!queue.busy,
            queued: queue.queued,
            totalInQueue: queue.totalInQueue
        });
    }

    return res.json({
        ...status,
        ...queue,
        queue
    });
});

router.get('/ai-job/status/:jobId', async (req, res) => {
    const user = obterUsuarioAuth(req);
    if (!user) {
        return res.status(401).json({
            success: false,
            error: 'Não autorizado: faça login pelo Moodle.'
        });
    }

    const statusJob = await aiQueueService.getJobStatus(req.params.jobId, user.userId);
    if (!statusJob) {
        return res.status(404).json({
            success: false,
            status: 'not_found',
            error: 'Solicitação na fila não encontrada ou expirada.'
        });
    }

    if (statusJob.status === 'completed' && statusJob.result && (statusJob.result.dica || statusJob.result.dica_didatica)) {
        return res.json({
            dica: statusJob.result.dica || statusJob.result.dica_didatica,
            linhas_suspeitas: Array.isArray(statusJob.result.linhas_suspeitas) ? statusJob.result.linhas_suspeitas : [],
            exemplo_ou_estrutura: statusJob.result.exemplo_ou_estrutura || null,
            hintsUsed: statusJob.hintsUsed,
            maxHints: statusJob.maxHints,
            ...(user.isProfessor && statusJob.result._professorAiWarmth
                ? { professorAiWarmth: statusJob.result._professorAiWarmth }
                : {})
        });
    }

    const payload = {
        success: statusJob.status !== 'failed' && statusJob.status !== 'cancelled',
        jobId: statusJob.jobId,
        status: statusJob.status,
        position: statusJob.position,
        totalInQueue: statusJob.totalInQueue,
        elapsedSeconds: statusJob.elapsedSeconds,
        warnThresholdReached: statusJob.warnThresholdReached,
        error: statusJob.error,
        hintsUsed: statusJob.hintsUsed,
        maxHints: statusJob.maxHints,
        quota: user.isProfessor
            ? statusJob.quota
            : {
                available: !!statusJob.quota?.available,
                busy: !!statusJob.quota?.busy,
                queued: statusJob.quota?.queued || 0,
                totalInQueue: statusJob.quota?.totalInQueue || 0
            }
    };

    if (statusJob.status === 'completed' && statusJob.result && Array.isArray(statusJob.result.testes)) {
        payload.result = statusJob.result;
        payload.testes = statusJob.result.testes;
    }

    return res.json(payload);
});

router.post('/ai-job/cancelar/:jobId', (req, res) => {
    const user = obterUsuarioAuth(req);
    if (!user) {
        return res.status(401).json({
            success: false,
            error: 'Não autorizado: faça login pelo Moodle.'
        });
    }

    const ok = aiQueueService.cancelJob(req.params.jobId, user.userId);
    return res.json({
        success: ok,
        status: ok ? 'cancelled' : 'not_found'
    });
});

module.exports = router;
