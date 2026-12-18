const crypto = require('crypto');
const mongoose = require('mongoose');

const estadoServicos = {
    mongodb: { ok: true, lastOkAt: null, lastErrorAt: null, lastError: null, lastIncidentId: null },
    minio: { ok: true, lastOkAt: null, lastErrorAt: null, lastError: null, lastIncidentId: null },
    kubernetes: { ok: true, lastOkAt: null, lastErrorAt: null, lastError: null, lastIncidentId: null }
};

function gerarIncidentId() {
    return 'ERR-' + crypto.randomBytes(2).toString('hex').toUpperCase();
}

function registrarSucessoServico(servico) {
    const entry = estadoServicos[servico];
    if (!entry) return;
    const now = new Date().toISOString();
    entry.lastOkAt = now;
    if (entry.ok === false) {
        entry.ok = true;
        console.log(`[INFRA][RECUPERADO] Serviço ${servico.toUpperCase()} voltou a responder (${now})`);
    }
}

function registrarFalhaServico(servico, contexto, err, incidentId = gerarIncidentId()) {
    const now = new Date().toISOString();
    const codigo = err?.code || err?.name || 'UNKNOWN';
    const detalhe = err?.message || String(err || 'Erro desconhecido');
    const entry = estadoServicos[servico];

    if (entry) {
        entry.ok = false;
        entry.lastErrorAt = now;
        entry.lastError = `${codigo}: ${detalhe}`;
        entry.lastIncidentId = incidentId;
        console.error(
            `[INFRA][QUEDA] [${incidentId}] servico=${servico.toUpperCase()} contexto=${contexto} codigo=${codigo} detalhe=${detalhe}`
        );
    } else {
        console.error(
            `[INFRA][ERRO_INTERNO] [${incidentId}] servico=${String(servico || 'server').toUpperCase()} contexto=${contexto} codigo=${codigo} detalhe=${detalhe}`
        );
    }

    return incidentId;
}

function isErroMinioNaoEncontrado(err) {
    if (!err) return false;
    return err.code === 'NoSuchKey' || err.code === 'NotFound' || err.code === 'PreviewIgnored';
}

function detectarServicoFalha(err, servicoSugerido = null) {
    if (err?.infraService) return err.infraService;
    if (servicoSugerido) return servicoSugerido;
    if (!err) return null;

    const nome = String(err.name || '');
    const codigo = String(err.code || '');
    const msg = String(err.message || '');
    const minioPort = Number(process.env.MINIO_PORT || 9000);

    if (
        /^Mongo/i.test(nome) ||
        /Mongoose/i.test(nome) ||
        /mongo|buffering timed out|topology is closed|server selection/i.test(msg)
    ) {
        return 'mongodb';
    }

    if (
        nome === 'S3Error' ||
        ['NoSuchBucket', 'AccessDenied', 'InvalidAccessKeyId', 'SignatureDoesNotMatch', 'SlowDown', 'ServiceUnavailable', 'InternalError'].includes(codigo) ||
        Number(err.port) === minioPort ||
        /minio|bucket|\bs3\b/i.test(msg)
    ) {
        return 'minio';
    }

    if (/HTTP-Code|apiVersion|Kubernetes|\bk8s\b|WebSocket|Orquestrador|Tempo esgotado aguardando|\bPod\b/i.test(msg)) {
        return 'kubernetes';
    }

    const ehErroRede = [
        'ECONNREFUSED',
        'ENOTFOUND',
        'ETIMEDOUT',
        'ECONNRESET',
        'EHOSTUNREACH',
        'EAI_AGAIN'
    ].includes(codigo) || /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET|EHOSTUNREACH|EAI_AGAIN/.test(msg);

    if (ehErroRede && mongoose.connection && mongoose.connection.readyState !== 1) {
        return 'mongodb';
    }

    if (ehErroRede) {
        return 'server';
    }

    return null;
}

function construirMensagemUsuario(servico, incidentId) {
    switch (servico) {
        case 'minio':
            return `O serviço de armazenamento de códigos está temporariamente indisponível. Seu código continua seguro no editor; tente novamente em instantes ou avise o professor (Ref.: ${incidentId}).`;
        case 'mongodb':
            return `O banco de dados do sistema está temporariamente indisponível. Seu código continua seguro no editor; aguarde alguns instantes e tente novamente ou avise o professor (Ref.: ${incidentId}).`;
        case 'kubernetes':
            return `O ambiente de compilação e execução está temporariamente indisponível no servidor. Tente novamente em instantes ou avise o professor (Ref.: ${incidentId}).`;
        default:
            return `Ocorreu uma instabilidade temporária no servidor. Seu código continua seguro no editor; tente novamente em instantes ou avise o professor (Ref.: ${incidentId}).`;
    }
}

function reportarErroInfra(err, contexto = 'desconhecido', servicoSugerido = null) {
    const msg = String(err?.message || '');
    const ehErroNegocio =
        err?.code === 'SUBMISSION_QUEUE_FULL' ||
        (err?.statusCode && err.statusCode >= 400 && err.statusCode < 500) ||
        msg.includes('Tempo limite de espera na fila de compilação excedido');

    if (ehErroNegocio) {
        return {
            statusHttp: err.statusCode || (err.code === 'SUBMISSION_QUEUE_FULL' ? 503 : 400),
            payload: {
                success: false,
                error: msg || 'Requisição não pôde ser processada.'
            }
        };
    }

    const servico = detectarServicoFalha(err, servicoSugerido) || 'server';
    const incidentId = registrarFalhaServico(servico, contexto, err);
    const statusHttp = (servico === 'minio' || servico === 'mongodb' || servico === 'kubernetes') ? 503 : 500;
    const mensagemUsuario = construirMensagemUsuario(servico, incidentId);

    return {
        statusHttp,
        payload: {
            success: false,
            error: mensagemUsuario,
            serviceDown: servico,
            incidentId
        }
    };
}

function obterStatusInfra() {
    const mongoConectado = mongoose.connection ? mongoose.connection.readyState === 1 : estadoServicos.mongodb.ok;
    const mongoOk = Boolean(estadoServicos.mongodb.ok && mongoConectado);
    const minioOk = Boolean(estadoServicos.minio.ok);
    const k8sOk = Boolean(estadoServicos.kubernetes.ok);

    return {
        status: (mongoOk && minioOk) ? 'ok' : 'degraded',
        services: {
            mongodb: { ok: mongoOk },
            minio: { ok: minioOk },
            kubernetes: { ok: k8sOk }
        }
    };
}

module.exports = {
    registrarSucessoServico,
    registrarFalhaServico,
    isErroMinioNaoEncontrado,
    detectarServicoFalha,
    reportarErroInfra,
    obterStatusInfra
};
