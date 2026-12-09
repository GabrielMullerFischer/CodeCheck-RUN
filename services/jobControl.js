/**
 * Controle de cancelamento cooperativo de jobs do juiz.
 *
 * Cada submissão/execução recebe um token que atravessa todas as camadas
 * (rota -> judgeService -> warmPoolService). Ao cancelar, o token dispara os
 * "handlers" registrados pela camada em que o job se encontra naquele momento:
 *   - remove o job da fila de espera (judgeService ou warm pool), ou
 *   - aborta o exec em andamento e mata os processos do job dentro do Pod.
 */

const JOB_CANCELLED_CODE = 'JOB_CANCELLED';

class CancelamentoError extends Error {
    constructor(message = 'Execução cancelada pelo aluno.') {
        super(message);
        this.name = 'CancelamentoError';
        this.code = JOB_CANCELLED_CODE;
        this.statusCode = 200;
    }
}

function isCancelamento(err) {
    return Boolean(err && (err.code === JOB_CANCELLED_CODE || err instanceof CancelamentoError));
}

function criarTokenCancelamento(meta = {}) {
    const handlers = new Set();
    const token = {
        ...meta,
        cancelled: false,
        phase: 'preparing', // preparing | queued | waiting_pod | running | finished
        podName: null,
        createdAt: Date.now(),

        /** Registra uma ação a ser executada se o job for cancelado. Retorna função para desregistrar. */
        onCancel(fn) {
            if (typeof fn !== 'function') return () => { };
            if (token.cancelled) {
                try { fn(); } catch { }
                return () => { };
            }
            handlers.add(fn);
            return () => handlers.delete(fn);
        },

        cancel() {
            if (token.cancelled || token.phase === 'finished') return false;
            token.cancelled = true;
            for (const fn of Array.from(handlers)) {
                try { fn(); } catch { }
            }
            handlers.clear();
            return true;
        },

        throwIfCancelled() {
            if (token.cancelled) throw new CancelamentoError();
        },

        setPhase(phase) {
            if (!token.cancelled) token.phase = phase;
        }
    };
    return token;
}

module.exports = {
    JOB_CANCELLED_CODE,
    CancelamentoError,
    isCancelamento,
    criarTokenCancelamento
};
