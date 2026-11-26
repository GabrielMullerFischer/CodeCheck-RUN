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

    const payload = {
        success: statusJob.status !== 'failed' && statusJob.status !== 'cancelled',
        jobId: statusJob.jobId,
        status: statusJob.status,
        position: statusJob.position,
        totalInQueue: statusJob.totalInQueue,
        elapsedSeconds: statusJob.elapsedSeconds,
        warnThresholdReached: statusJob.warnThresholdReached,
        result: statusJob.result,
        error: statusJob.error,
        hintsUsed: statusJob.hintsUsed,
        maxHints: statusJob.maxHints,
        quota: statusJob.quota
    };

    if (statusJob.status === 'completed' && statusJob.result) {
        if (Array.isArray(statusJob.result.testes)) {
            payload.testes = statusJob.result.testes;
        }
        if (statusJob.result.dica || statusJob.result.dica_didatica) {
            payload.linhas_suspeitas = statusJob.result.linhas_suspeitas;
            payload.dica = statusJob.result.dica || statusJob.result.dica_didatica;
            payload.exemplo_ou_estrutura = statusJob.result.exemplo_ou_estrutura || null;
        }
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
