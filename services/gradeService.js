const StudentListGrade = require('../models/StudentListGrade');

function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
}

function round2(val) {
    return Math.round((Number(val) + Number.EPSILON) * 100) / 100;
}

function obterPesoExercicio(exerciseWeights, exerciseId) {
    if (!exerciseWeights || typeof exerciseWeights !== 'object' || !exerciseId) {
        return 1;
    }
    const raw = exerciseWeights instanceof Map
        ? exerciseWeights.get(String(exerciseId))
        : exerciseWeights[String(exerciseId)];
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
        return 1;
    }
    return round2(clamp(parsed, 0.1, 100));
}

function normalizarPesosLista(exerciseIds = [], rawWeights = {}) {
    const out = {};
    const ids = Array.isArray(exerciseIds) ? exerciseIds : [];
    for (const rawId of ids) {
        if (!rawId) continue;
        const id = String(rawId._id || rawId);
        out[id] = obterPesoExercicio(rawWeights, id);
    }
    return out;
}

/**
 * Calcula a nota consolidada ponderada da lista na escala 0.0 a 10.0.
 * Exercícios ainda não corrigidos entram como 0 no cálculo enquanto mantêm
 * seu peso no denominador. Se nenhum exercício foi corrigido ainda, retorna null.
 */
function calcularNotaConsolidada(exerciseIds = [], exerciseWeights = {}, exerciseGrades = []) {
    const ids = (Array.isArray(exerciseIds) ? exerciseIds : [])
        .filter(Boolean)
        .map(id => String(id._id || id));
    const normalizedWeights = normalizarPesosLista(ids, exerciseWeights);

    const gradeMap = new Map();
    if (Array.isArray(exerciseGrades)) {
        for (const item of exerciseGrades) {
            if (!item || !item.exerciseId) continue;
            const g = Number(item.grade);
            if (Number.isFinite(g)) {
                gradeMap.set(String(item.exerciseId), round2(clamp(g, 0, 10)));
            }
        }
    }

    if (ids.length === 0) {
        return {
            consolidatedGrade: null,
            gradedCount: 0,
            totalExercises: 0,
            totalWeight: 0,
            normalizedWeights
        };
    }

    let totalWeight = 0;
    let weightedSum = 0;
    let gradedCount = 0;

    for (const exId of ids) {
        const w = normalizedWeights[exId] || 1;
        totalWeight += w;
        if (gradeMap.has(exId)) {
            gradedCount++;
            weightedSum += gradeMap.get(exId) * w;
        }
    }

    const consolidatedGrade = gradedCount > 0 && totalWeight > 0
        ? round2(clamp(weightedSum / totalWeight, 0, 10))
        : null;

    return {
        consolidatedGrade,
        gradedCount,
        totalExercises: ids.length,
        totalWeight: round2(totalWeight),
        normalizedWeights
    };
}

function extrairContextoAgsDoToken(token) {
    if (!token || !token.platformContext || !token.platformContext.endpoint) {
        return null;
    }
    const ep = token.platformContext.endpoint;
    const lineitem = ep.lineitem ? String(ep.lineitem).trim() : '';
    const lineitems = ep.lineitems ? String(ep.lineitems).trim() : '';
    if (!lineitem && !lineitems) {
        return null;
    }
    if (!token.iss || !token.clientId) {
        return null;
    }

    return {
        iss: String(token.iss),
        clientId: String(token.clientId),
        lineitem: lineitem || null,
        lineitems: lineitems || null,
        resourceLinkId: token.platformContext?.resource?.id ? String(token.platformContext.resource.id) : null,
        contextId: token.platformContext?.context?.id ? String(token.platformContext.context.id) : null,
        updatedAt: new Date()
    };
}

function construirTokenAgsEfetivo(liveToken, fallbackContext) {
    if (
        liveToken &&
        liveToken.iss &&
        liveToken.clientId &&
        liveToken.platformContext?.endpoint &&
        (liveToken.platformContext.endpoint.lineitem || liveToken.platformContext.endpoint.lineitems)
    ) {
        return liveToken;
    }

    if (
        fallbackContext &&
        fallbackContext.iss &&
        fallbackContext.clientId &&
        (fallbackContext.lineitem || fallbackContext.lineitems)
    ) {
        return {
            iss: String(fallbackContext.iss),
            clientId: String(fallbackContext.clientId),
            user: liveToken?.user || undefined,
            platformContext: {
                endpoint: {
                    lineitem: fallbackContext.lineitem || undefined,
                    lineitems: fallbackContext.lineitems || undefined
                },
                resource: fallbackContext.resourceLinkId ? { id: String(fallbackContext.resourceLinkId) } : undefined,
                context: fallbackContext.contextId ? { id: String(fallbackContext.contextId) } : undefined
            }
        };
    }

    return null;
}

/**
 * Publica a nota consolidada de um aluno no Moodle via LTI 1.3 AGS (ltijs Grade).
 * Nunca lança exceção em falhas de vínculo individual para preservar envios em lote.
 */
async function publicarNotaMoodleLti({
    ltiProvider,
    idtoken,
    fallbackAgsContext,
    studentId,
    scoreGiven,
    listTitle = 'CodeCheck-RUN',
    listId = '',
    comment = ''
}) {
    const uid = String(studentId || '').trim();
    if (!uid || uid === 'preview_user' || uid === 'professor_test') {
        return {
            ok: false,
            skipped: true,
            reason: 'Aluno sem vínculo LTI ativo (usuário de teste/preview).'
        };
    }

    const numericScore = Number(scoreGiven);
    if (!Number.isFinite(numericScore)) {
        return {
            ok: false,
            skipped: true,
            reason: 'Aluno ainda não possui nota consolidada calculada.'
        };
    }

    const effectiveToken = construirTokenAgsEfetivo(idtoken, fallbackAgsContext);
    if (!effectiveToken || (!effectiveToken.platformContext?.endpoint?.lineitem && !effectiveToken.platformContext?.endpoint?.lineitems)) {
        return {
            ok: false,
            skipped: true,
            reason: 'Atividade sem linha de nota LTI 1.3 AGS vinculada no Moodle.'
        };
    }

    if (!ltiProvider || !ltiProvider.Grade) {
        return {
            ok: false,
            skipped: false,
            reason: 'Serviço LTI 1.3 AGS não inicializado no servidor.'
        };
    }

    const scoreObj = {
        userId: uid,
        scoreGiven: round2(clamp(numericScore, 0, 10)),
        scoreMaximum: 10,
        activityProgress: 'Completed',
        gradingProgress: 'FullyGraded'
    };
    if (comment && String(comment).trim()) {
        scoreObj.comment = String(comment).trim().slice(0, 1000);
    }

    const autoCreateItem = {
        scoreMaximum: 10,
        label: String(listTitle || 'CodeCheck-RUN').slice(0, 255),
        resourceId: String(listId || effectiveToken.platformContext?.resource?.id || 'codecheck-list').slice(0, 255),
        tag: 'codecheck-run'
    };

    try {
        let lineItemId = effectiveToken.platformContext?.endpoint?.lineitem || null;
        let resolvedScoreMaximum = 10;

        if (!lineItemId && effectiveToken.platformContext?.endpoint?.lineitems && typeof ltiProvider.Grade.getLineItems === 'function') {
            try {
                const resItems = await ltiProvider.Grade.getLineItems(effectiveToken, { resourceLinkId: true });
                const listItems = Array.isArray(resItems?.lineItems) ? resItems.lineItems : [];
                if (listItems.length > 0 && listItems[0]?.id) {
                    lineItemId = listItems[0].id;
                    if (Number.isFinite(Number(listItems[0].scoreMaximum)) && Number(listItems[0].scoreMaximum) > 0) {
                        resolvedScoreMaximum = Number(listItems[0].scoreMaximum);
                    }
                } else if (typeof ltiProvider.Grade.createLineItem === 'function') {
                    const created = await ltiProvider.Grade.createLineItem(effectiveToken, autoCreateItem, { resourceLinkId: true });
                    if (created && created.id) {
                        lineItemId = created.id;
                        resolvedScoreMaximum = Number(created.scoreMaximum) || 10;
                    }
                }
            } catch {
                // fallback abaixo para scorePublish
            }
        }

        if (lineItemId && typeof ltiProvider.Grade.submitScore === 'function') {
            if (resolvedScoreMaximum !== 10 && resolvedScoreMaximum > 0) {
                scoreObj.scoreMaximum = resolvedScoreMaximum;
                scoreObj.scoreGiven = round2((scoreObj.scoreGiven / 10) * resolvedScoreMaximum);
            }
            await ltiProvider.Grade.submitScore(effectiveToken, lineItemId, scoreObj);
            return { ok: true, lineItemId };
        }

        if (typeof ltiProvider.Grade.scorePublish === 'function') {
            const pubRes = await ltiProvider.Grade.scorePublish(effectiveToken, scoreObj, {
                userId: uid,
                resourceLinkId: true,
                autoCreate: autoCreateItem
            });
            if (pubRes && Array.isArray(pubRes.success) && pubRes.success.length > 0) {
                return { ok: true, lineItemId: pubRes.success[0]?.lineitem || lineItemId || null };
            }
            const firstErr = Array.isArray(pubRes?.failure) && pubRes.failure[0]?.error
                ? pubRes.failure[0].error
                : 'Nenhuma linha de nota LTI AGS aceitou a pontuação.';
            return { ok: false, skipped: false, reason: firstErr };
        }

        return { ok: false, skipped: false, reason: 'Método de publicação AGS indisponível no provedor LTI.' };
    } catch (err) {
        return {
            ok: false,
            skipped: false,
            reason: err?.message || 'Erro ao comunicar nota com o Moodle.'
        };
    }
}

async function recalcularNotasLista({ activityId, listId, exerciseIds, exerciseWeights }) {
    if (!activityId || !listId) return 0;

    const docs = await StudentListGrade.find({
        activityId: String(activityId),
        listId
    });

    let updated = 0;
    for (const doc of docs) {
        const calc = calcularNotaConsolidada(exerciseIds, exerciseWeights, doc.exerciseGrades);
        doc.consolidatedGrade = calc.consolidatedGrade;
        doc.gradedCount = calc.gradedCount;
        doc.totalExercises = calc.totalExercises;
        doc.updatedAt = new Date();

        if (doc.gradedCount === 0) {
            doc.moodleSyncStatus = 'none';
        } else if (doc.moodleSyncStatus === 'synced' && doc.lastSyncedGrade !== doc.consolidatedGrade) {
            doc.moodleSyncStatus = 'pending';
        } else if (doc.moodleSyncStatus === 'none' && doc.gradedCount > 0) {
            doc.moodleSyncStatus = 'pending';
        }

        await doc.save();
        updated++;
    }
    return updated;
}

module.exports = {
    obterPesoExercicio,
    normalizarPesosLista,
    calcularNotaConsolidada,
    extrairContextoAgsDoToken,
    construirTokenAgsEfetivo,
    publicarNotaMoodleLti,
    recalcularNotasLista
};
