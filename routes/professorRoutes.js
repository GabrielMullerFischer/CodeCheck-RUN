const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');

const Exercise = require('../models/Exercise');
const ExerciseList = require('../models/ExerciseList');
const ActivityConfig = require('../models/ActivityConfig');
const Submission = require('../models/Submission');
const ActivityAttempt = require('../models/ActivityAttempt');
const AiHintUsage = require('../models/AiHintUsage');
const StudentListGrade = require('../models/StudentListGrade');
const minioService = require('../services/minioService');
const aiService = require('../services/aiService');
const aiQueueService = require('../services/aiQueueService');
const gradeService = require('../services/gradeService');
const judgeService = require('../services/judgeService');
const { lti } = require('../controllers/ltiController');
const FuncaoC = require('../public/js/funcaoC');

const MAX_TIME_LIMIT_MS = parseInt(process.env.MAX_EXECUTION_TIME_LIMIT_MS, 10) || 120000;
const DEFAULT_TIME_LIMIT_MS = parseInt(process.env.DEFAULT_TIME_LIMIT_MS || process.env.DEFAULT_EXECUTION_TIME_LIMIT_MS, 10) || 5000;
const MAX_TESTS_PER_EXERCISE = 1000;
const MAX_TEST_IO_CHARS = 5000;

function obterContextoAuth(req) {
    const auth = req.auth || req.session || {};
    const isProfessor = auth.isProfessor === true;
    return {
        auth,
        isProfessor,
        userId: auth.userId || null,
        userName: auth.userName || null,
        activityId: auth.activityId ? String(auth.activityId) : '',
        rawActivityId: auth.rawActivityId ? String(auth.rawActivityId) : '',
        courseId: auth.courseId ? String(auth.courseId) : ''
    };
}

function construirFiltroDisciplina(courseId) {
    if (courseId) {
        return { courseId: String(courseId) };
    }
    return { $or: [{ courseId: null }, { courseId: '' }, { courseId: { $exists: false } }] };
}

function ehObjectIdValido(id) {
    return typeof id === 'string' && /^[a-fA-F0-9]{24}$/.test(id);
}

function normalizarModoExercicio(mode) {
    if (mode === 'main_custom' || mode === 'function') return mode;
    return 'main_default';
}

function normalizarWarmthLevel(val) {
    const n = parseInt(val, 10);
    return (n === 1 || n === 2 || n === 3) ? n : 2;
}

function normalizarEnableSyntaxGuide(val) {
    if (val === undefined || val === null) return true;
    return val === true || val === 'true';
}

function normalizarEnableQualityWarnings(val) {
    if (val === undefined || val === null) return true;
    return val === true || val === 'true';
}

function normalizarPastaExercicio(folder) {
    if (typeof folder !== 'string') return 'Outros';
    const limpo = folder.trim().slice(0, 80);
    return limpo || 'Outros';
}

function extrairAssinaturaDeTextoC(texto) {
    if (!texto || typeof texto !== 'string') return null;
    const res = FuncaoC.parsearAssinatura(texto);
    if (res.valido) return res;
    if (res.isVoid) return { isVoid: true };
    if (res.invalidParam) return { invalidParam: res.invalidParam };
    return null;
}

function validarConfiguracaoModoExercicio(body = {}) {
    const mode = normalizarModoExercicio(body.exerciseMode || body.modo);

    if (mode === 'main_custom') {
        const rawTpl = typeof (body.templateCode ?? body.codigoBase) === 'string'
            ? (body.templateCode ?? body.codigoBase).replace(/\r/g, '')
            : '';
        if (!rawTpl.trim()) {
            return {
                error: "No modo Main Personalizada, o código-base (template) é obrigatório."
            };
        }
        const linhas = rawTpl.split('\n');
        const linhasComHash = linhas.filter(l => /^\s*###/.test(l));
        const temPrintOficial = linhasComHash.some(l => /\bprintf\s*\(/.test(l));
        if (!temPrintOficial) {
            return {
                error: "No modo Main Personalizada, é obrigatório incluir pelo menos uma linha iniciada com ### contendo printf para avaliação do juiz."
            };
        }
        const hashSemPrintf = linhasComHash.find(l => !/\bprintf\s*\(/.test(l));
        if (hashSemPrintf) {
            return {
                error: `O marcador ### é exclusivo para comandos printf de avaliação. A linha "${hashSemPrintf.trim()}" não possui printf. Para travar outras linhas (como variáveis ou chamadas), utilize o marcador ***.`
            };
        }
        return {
            exerciseMode: 'main_custom',
            templateCode: rawTpl,
            functionSignature: null,
            floatPrecision: 2
        };
    }

    if (mode === 'function') {
        const rawTpl = typeof (body.templateCode ?? body.codigoBase) === 'string'
            ? (body.templateCode ?? body.codigoBase).replace(/\r/g, '')
            : '';
        const rawSigInput = typeof (body.functionSignature ?? body.assinaturaFuncao) === 'string'
            ? (body.functionSignature ?? body.assinaturaFuncao).trim()
            : '';

        const fonteAssinatura = rawTpl.trim() ? rawTpl : rawSigInput;
        if (!fonteAssinatura) {
            return {
                error: "No Modo Função, preencha o código-base da função (ex: ***int somar(int a, int b) { ... })."
            };
        }

        const extraido = extrairAssinaturaDeTextoC(fonteAssinatura) || (rawSigInput ? extrairAssinaturaDeTextoC(rawSigInput) : null);
        if (!extraido) {
            return {
                error: "Não foi possível identificar o cabeçalho da função no código-base. Declare no formato: tipo nomeDaFuncao(tipo param1, tipo param2) — ex: int somar(int a, int b)."
            };
        }
        if (extraido.isVoid || extraido.returnType === 'void') {
            return {
                error: "No Modo Função, a função deve possuir um tipo de retorno (ex: int, float, double, char). Para funções do tipo void que alteram valores por referência, utilize o Modo Main Personalizada."
            };
        }
        if (extraido.invalidParam) {
            return {
                error: `Parâmetro inválido na declaração da função: "${extraido.invalidParam}". Use tipos simples (int a, float b), vetores (int v[]), textos (char s[]) ou matrizes (int m[][3], int **m). O tamanho das colunas deve ser um número.`
            };
        }
        if (!extraido.params || extraido.params.length === 0) {
            return {
                error: "No Modo Função, declare pelo menos um parâmetro entre os parênteses da função (ex: int calcular(int n))."
            };
        }
        if (rawTpl.trim() && /^\s*###/m.test(rawTpl)) {
            return {
                error: "No Modo Função, o marcador ### não é utilizado. Utilize *** para travar a linha do cabeçalho da função avaliada."
            };
        }
        if (rawTpl.trim() && !extraido.isLocked) {
            return {
                error: "No Modo Função, é obrigatório travar com *** a linha do cabeçalho da função principal avaliada (ex: ***int somar(int a, int b) {). Isso define qual função será chamada pelo juiz e impede que o aluno altere a assinatura."
            };
        }

        let prec = parseInt(body.floatPrecision ?? body.casasDecimais, 10);
        if (isNaN(prec) || prec < 0) prec = 2;
        if (prec > 10) prec = 10;

        const templateFinal = rawTpl.trim()
            ? rawTpl
            : `***${extraido.cleanSignature} {\n    ${extraido.returnType} resultado = 0;\n    // Espaco livre para o aluno programar\n    \n***    return resultado;\n***}`;

        return {
            exerciseMode: 'function',
            templateCode: templateFinal,
            functionSignature: extraido.cleanSignature,
            floatPrecision: prec
        };
    }

    return {
        exerciseMode: 'main_default',
        templateCode: null,
        functionSignature: null,
        floatPrecision: 2
    };
}

function resolverActivityIdProfessor(req, candidateId) {
    const ctx = obterContextoAuth(req);
    if (ctx.activityId) {
        const cand = candidateId ? String(candidateId) : '';
        if (cand && cand !== 'preview' && cand !== String(ctx.activityId) && cand !== String(ctx.rawActivityId)) {
            return {
                error: "Acesso negado: você não tem permissão para gerenciar outra atividade.",
                status: 403
            };
        }
        return { activityId: ctx.activityId, courseId: ctx.courseId, rawActivityId: ctx.rawActivityId };
    }
    return { activityId: candidateId ? String(candidateId) : '', courseId: ctx.courseId, rawActivityId: ctx.rawActivityId };
}

function sanitizarExercicioModoAluno(ex) {
    if (!ex) return null;
    const rawTests = Array.isArray(ex.tests) ? ex.tests : [];
    let testesPublicos = [];
    if (rawTests.length > 0) {
        const visiveis = rawTests.filter(t => t && t.isVisible === true);
        if (visiveis.length > 0) {
            testesPublicos = visiveis.slice(0, 3).map(t => ({ input: t.input, output: t.output, isVisible: true }));
        } else {
            testesPublicos = [{ input: rawTests[0].input, output: rawTests[0].output, isVisible: true }];
        }
    }

    return {
        _id: ex._id,
        title: ex.title,
        description: ex.description || '',
        timeLimit: ex.timeLimit || DEFAULT_TIME_LIMIT_MS,
        exerciseMode: normalizarModoExercicio(ex.exerciseMode),
        templateCode: ex.templateCode || null,
        functionSignature: ex.functionSignature || null,
        floatPrecision: typeof ex.floatPrecision === 'number' ? ex.floatPrecision : 2,
        enableQualityWarnings: ex.enableQualityWarnings !== false,
        tests: testesPublicos
    };
}

// Rota para consulta dos exercícios da atividade (acessível por alunos e professores)
router.get('/atividade/exercicios', async (req, res) => {
    try {
        const { activityId, listId, exerciseId } = req.query;
        const ctx = obterContextoAuth(req);
        const isProfessor = ctx.isProfessor;

        if (!ctx.userId && !isProfessor) {
            return res.status(401).json({
                success: false,
                error: "Não autorizado: faça login pelo Moodle."
            });
        }

        if (!isProfessor && (exerciseId || listId)) {
            return res.status(403).json({
                success: false,
                error: "Acesso não autorizado a exercícios ou listas avulsas."
            });
        }

        const userId = isProfessor ? (ctx.userId || 'preview_user') : ctx.userId;
        const effectiveActivityId = isProfessor
            ? (ctx.activityId || activityId || 'preview')
            : ctx.activityId;

        if (!isProfessor && (!effectiveActivityId || effectiveActivityId === 'preview')) {
            return res.status(403).json({
                success: false,
                error: "Atividade inválida ou não vinculada ao Moodle."
            });
        }

        if (isProfessor && exerciseId) {
            if (!ehObjectIdValido(String(exerciseId))) {
                return res.status(400).json({ success: false, error: "ID de exercício inválido." });
            }
            const exercicioIndividual = await Exercise.findById(exerciseId)
                .select('_id title description authorId isPublic timeLimit exerciseMode templateCode functionSignature floatPrecision enableQualityWarnings tests')
                .lean();
            if (exercicioIndividual) {
                const meuId = String(ctx.userId || 'preview_user');
                let permitido = exercicioIndividual.isPublic !== false || meuId === 'preview_user' || String(exercicioIndividual.authorId) === meuId;
                if (!permitido) {
                    const emListaAcessivel = await ExerciseList.exists({
                        exercises: exercicioIndividual._id,
                        $or: [{ isPublic: { $ne: false } }, { authorId: meuId }]
                    });
                    if (emListaAcessivel) permitido = true;
                }
                if (!permitido && ctx.activityId) {
                    const cfgAtual = await ActivityConfig.findOne({ activityId: ctx.activityId })
                        .select('listId')
                        .populate({ path: 'listId', select: 'exercises' })
                        .lean();
                    const idsVinculados = (cfgAtual?.listId?.exercises || []).map(id => String(id._id || id));
                    if (idsVinculados.includes(String(exercicioIndividual._id))) permitido = true;
                }
                if (!permitido) {
                    return res.status(403).json({
                        success: false,
                        error: "Sem permissão para visualizar este exercício privado."
                    });
                }

                const exObj = sanitizarExercicioModoAluno(exercicioIndividual);
                const streakEx = aiQueueService.getActiveStreakHints({
                    userId,
                    activityId: effectiveActivityId,
                    exerciseId: exObj._id,
                    maxWarmthLevel: 3
                });
                const currentByExercise = {};
                if (streakEx.length > 0) {
                    currentByExercise[String(exObj._id)] = Math.min(streakEx[streakEx.length - 1].temperatura, 3);
                }
                return res.json({
                    success: true,
                    aiSyntaxHints: true,
                    aiLogicHints: true,
                    aiLimitHintsEnabled: false,
                    aiMaxHintsPerExercise: null,
                    enableSyntaxGuide: true,
                    language: 'c',
                    professorAiWarmth: {
                        current: currentByExercise[String(exObj._id)] || null,
                        max: 3,
                        isLinkedList: false,
                        currentByExercise
                    },
                    lista: {
                        _id: 'individual_preview',
                        title: `Teste: ${exObj.title}`,
                        exercises: [exObj]
                    }
                });
            }
        }

        let targetListId = isProfessor ? listId : null;
        let config = null;
        if (effectiveActivityId && effectiveActivityId !== 'preview') {
            config = await ActivityConfig.findOne({ activityId: effectiveActivityId })
                .select('listId hasTimeLimit timeLimitMinutes aiSyntaxHints aiLogicHints aiLimitHintsEnabled aiMaxHintsPerExercise aiMaxWarmthLevel enableSyntaxGuide useGradingSystem')
                .lean();
            if (!targetListId && config) {
                targetListId = config.listId;
            }
        }

        if (!targetListId || !ehObjectIdValido(String(targetListId))) {
            return res.status(404).json({
                success: false,
                error: "Nenhuma lista de exercícios foi vinculada a esta atividade ainda."
            });
        }

        // Se a atividade for cronometrada e o aluno ainda não iniciou a tentativa,
        // NÃO liberamos a lista com enunciados para impedir leitura antecipada via F12/Network.
        if (!isProfessor && config && config.hasTimeLimit && effectiveActivityId && effectiveActivityId !== 'preview') {
            const attempt = await ActivityAttempt.exists({ userId, activityId: effectiveActivityId });
            if (!attempt) {
                return res.json({
                    success: true,
                    timerRequired: true,
                    hasTimeLimit: true,
                    timeLimitMinutes: config.timeLimitMinutes || 0,
                    aiSyntaxHints: !!config.aiSyntaxHints,
                    aiLogicHints: !!config.aiLogicHints,
                    aiLimitHintsEnabled: !!config.aiLimitHintsEnabled,
                    aiMaxHintsPerExercise: config.aiLimitHintsEnabled ? aiQueueService.normalizarMaxHints(config.aiMaxHintsPerExercise) : null,
                    enableSyntaxGuide: config.enableSyntaxGuide !== false,
                    useGradingSystem: Boolean(config.useGradingSystem),
                    language: 'c',
                    lista: {
                        _id: targetListId,
                        title: "Atividade Cronometrada",
                        exercises: []
                    }
                });
            }
        }

        const listaCompleta = await ExerciseList.findById(targetListId)
            .select('_id title authorId isPublic language exercises exerciseWeights')
            .populate({
                path: 'exercises',
                select: '_id title description timeLimit exerciseMode templateCode functionSignature floatPrecision enableQualityWarnings tests'
            })
            .lean();
        if (!listaCompleta) {
            return res.status(404).json({
                success: false,
                error: "A lista vinculada não foi encontrada no banco de dados."
            });
        }

        const isListaVinculadaAtiv = Boolean(config && config.listId && String(config.listId) === String(listaCompleta._id));

        if (isProfessor && listId) {
            const meuId = String(ctx.userId || 'preview_user');
            if (listaCompleta.isPublic === false && meuId !== 'preview_user' && String(listaCompleta.authorId) !== meuId && !isListaVinculadaAtiv) {
                return res.status(403).json({
                    success: false,
                    error: "Sem permissão para visualizar esta lista privada."
                });
            }
        }

        const showQuestionPoints = Boolean(config && config.useGradingSystem && isListaVinculadaAtiv);
        const exerciciosRaw = Array.isArray(listaCompleta.exercises) ? listaCompleta.exercises.filter(Boolean) : [];
        const exerciciosIds = exerciciosRaw.map(ex => String(ex._id));
        const weightsMap = showQuestionPoints
            ? gradeService.normalizarPesosLista(exerciciosIds, listaCompleta.exerciseWeights)
            : {};
        const totalWeight = showQuestionPoints
            ? exerciciosIds.reduce((acc, id) => acc + (weightsMap[id] || 1), 0)
            : 0;

        const listaObj = {
            _id: listaCompleta._id,
            title: listaCompleta.title,
            exercises: exerciciosRaw.map(ex => {
                const sanitizado = sanitizarExercicioModoAluno(ex);
                if (showQuestionPoints && totalWeight > 0) {
                    const w = weightsMap[String(ex._id)] || 1;
                    sanitizado.pointsValue = Math.round(((w / totalWeight) * 10 + Number.EPSILON) * 100) / 100;
                } else {
                    sanitizado.pointsValue = null;
                }
                return sanitizado;
            })
        };

        let aiHintsUsedByExercise = {};
        if (!isProfessor && effectiveActivityId && effectiveActivityId !== 'preview' && userId) {
            const usos = await AiHintUsage.find({
                userId: String(userId),
                activityId: String(effectiveActivityId)
            }).select('exerciseId count').lean();
            usos.forEach(u => {
                if (u && u.exerciseId) {
                    aiHintsUsedByExercise[String(u.exerciseId)] = typeof u.count === 'number' ? u.count : 0;
                }
            });
        }

        const aiLimitEnabledAluno = !isProfessor && !!(config && config.aiLimitHintsEnabled);
        const enableSyntaxGuideEfetivo = config ? (config.enableSyntaxGuide !== false) : true;
        let professorAiWarmthPayload;
        if (isProfessor) {
            const maxWarmthProfessor = isListaVinculadaAtiv
                ? aiQueueService.normalizarMaxWarmthLevel(config.aiMaxWarmthLevel)
                : 3;
            const currentByExercise = {};
            for (const ex of listaObj.exercises) {
                const streakEx = aiQueueService.getActiveStreakHints({
                    userId,
                    activityId: effectiveActivityId,
                    exerciseId: ex._id,
                    maxWarmthLevel: maxWarmthProfessor
                });
                if (streakEx.length > 0) {
                    const ultimaTemp = streakEx[streakEx.length - 1].temperatura;
                    currentByExercise[String(ex._id)] = Math.min(ultimaTemp, maxWarmthProfessor);
                }
            }
            professorAiWarmthPayload = {
                current: null,
                max: maxWarmthProfessor,
                isLinkedList: isListaVinculadaAtiv,
                currentByExercise
            };
        }

        res.json({
            success: true,
            aiSyntaxHints: isProfessor ? true : (config ? !!config.aiSyntaxHints : true),
            aiLogicHints: isProfessor ? true : (config ? !!config.aiLogicHints : true),
            aiLimitHintsEnabled: aiLimitEnabledAluno,
            aiMaxHintsPerExercise: aiLimitEnabledAluno ? aiQueueService.normalizarMaxHints(config?.aiMaxHintsPerExercise) : null,
            aiHintsUsedByExercise,
            enableSyntaxGuide: enableSyntaxGuideEfetivo,
            useGradingSystem: showQuestionPoints,
            language: listaCompleta.language || 'c',
            ...(isProfessor ? { professorAiWarmth: professorAiWarmthPayload } : {}),
            lista: listaObj
        });
    } catch (e) {
        console.error("❌ [Erro /atividade/exercicios]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno no servidor ao carregar os exercícios." });
    }
});

// Middleware de proteção: TODAS as rotas abaixo exigem privilégios de professor e sessão ativa (cookie/LTI)
function verificarProfessor(req, res, next) {
    const ctx = obterContextoAuth(req);
    if (!ctx.userId) {
        return res.status(401).json({
            success: false,
            error: "Acesso não autorizado: sessão não encontrada. Faça login pelo Moodle."
        });
    }
    if (!ctx.isProfessor) {
        return res.status(403).json({
            success: false,
            error: "Acesso não autorizado: rota restrita a professores."
        });
    }
    return next();
}


function validarEntradasModoFuncao(configModo, testes) {
    if (!configModo || configModo.exerciseMode !== 'function' || !Array.isArray(testes)) return null;
    const sig = FuncaoC.parsearAssinatura(configModo.templateCode || configModo.functionSignature || '');
    if (!sig.valido || !sig.temArrays) return null;
    for (let i = 0; i < testes.length; i++) {
        const conv = FuncaoC.converterParaStdin(testes[i].input || '', sig);
        if (!conv.ok) {
            return `Caso de teste #${i + 1}: ${conv.erro}.`;
        }
    }
    return null;
}

function processarTestesExercicio(tests) {
    if (!Array.isArray(tests)) return [];
    const processados = tests
        .filter(t => t && typeof t === 'object' && (('output' in t) || ('input' in t) || ('saida' in t) || ('entrada' in t)))
        .map(t => {
            let inp = String(t.input !== undefined && t.input !== null ? t.input : (t.entrada || ''));
            let out = String(t.output !== undefined && t.output !== null ? t.output : (t.saida || ''));
            if (inp.length > MAX_TEST_IO_CHARS) inp = inp.substring(0, MAX_TEST_IO_CHARS);
            if (out.length > MAX_TEST_IO_CHARS) out = out.substring(0, MAX_TEST_IO_CHARS);
            return {
                input: inp,
                output: out,
                isVisible: t.isVisible === true || t.isVisible === 'true'
            };
        });

    const visiveisCount = processados.filter(t => t.isVisible).length;
    if (processados.length > 0 && visiveisCount === 0) {
        processados[0].isVisible = true;
    }
    return processados;
}

router.post('/exercicio', verificarProfessor, async (req, res) => {
    try {
        const { title, description, tests, isPrivate, timeLimit, folder, enableQualityWarnings } = req.body;
        const ctx = obterContextoAuth(req);
        const authorId = ctx.userId || 'preview_user';
        const authorName = ctx.userName || 'Professor';

        const tituloFormatado = (title || '').trim();
        const filtroCurso = construirFiltroDisciplina(ctx.courseId);
        const existe = await Exercise.exists({ title: tituloFormatado, authorId, ...filtroCurso, isArchived: { $ne: true } });
        if (existe) {
            return res.status(400).json({ success: false, error: "Você já possui um exercício cadastrado com este título nesta disciplina." });
        }

        if (!Array.isArray(tests) || tests.length === 0) {
            return res.status(400).json({ success: false, error: "Informe ao menos um caso de teste válido." });
        }
        if (tests.length > MAX_TESTS_PER_EXERCISE) {
            return res.status(400).json({
                success: false,
                error: `O número máximo de casos de teste por exercício é ${MAX_TESTS_PER_EXERCISE}.`
            });
        }
        const temExcedenteIO = tests.some(t => {
            const inp = String(t?.input !== undefined && t?.input !== null ? t.input : (t?.entrada || ''));
            const out = String(t?.output !== undefined && t?.output !== null ? t.output : (t?.saida || ''));
            return inp.length > MAX_TEST_IO_CHARS || out.length > MAX_TEST_IO_CHARS;
        });
        if (temExcedenteIO) {
            return res.status(400).json({
                success: false,
                error: `O tamanho máximo permitido por entrada ou saída de caso de teste é de ${MAX_TEST_IO_CHARS} caracteres.`
            });
        }

        const testesFormatados = processarTestesExercicio(tests);
        if (testesFormatados.length === 0) {
            return res.status(400).json({ success: false, error: "Informe ao menos um caso de teste válido." });
        }
        const visiveisCount = testesFormatados.filter(t => t.isVisible).length;
        if (visiveisCount === 0) {
            return res.status(400).json({ success: false, error: "Pelo menos 1 caso de teste deve ser marcado como visível para o aluno." });
        }
        if (visiveisCount > 3) {
            return res.status(400).json({ success: false, error: "No máximo 3 casos de teste podem ser marcados como visíveis." });
        }

        let timeLimitVal = (timeLimit !== null && timeLimit !== undefined && timeLimit !== '') ? parseInt(timeLimit, 10) : DEFAULT_TIME_LIMIT_MS;
        if (timeLimitVal !== null) {
            if (isNaN(timeLimitVal) || timeLimitVal < 100) {
                return res.status(400).json({ success: false, error: "O tempo limite deve ser de pelo menos 100 ms." });
            }
            if (timeLimitVal > MAX_TIME_LIMIT_MS) {
                const minutos = (MAX_TIME_LIMIT_MS / 60000).toFixed(1).replace('.0', '');
                return res.status(400).json({
                    success: false,
                    error: `O tempo limite não pode exceder o teto máximo do servidor de ${MAX_TIME_LIMIT_MS} ms (${minutos} min).`
                });
            }
        }

        const configModo = validarConfiguracaoModoExercicio(req.body);
        if (configModo.error) {
            return res.status(400).json({ success: false, error: configModo.error });
        }
        const erroEntradasFuncao = validarEntradasModoFuncao(configModo, testesFormatados);
        if (erroEntradasFuncao) {
            return res.status(400).json({ success: false, error: erroEntradasFuncao });
        }

        const exercicio = await Exercise.create({
            title: tituloFormatado,
            description,
            tests: testesFormatados,
            authorId,
            authorName,
            courseId: ctx.courseId || null,
            folder: normalizarPastaExercicio(folder),
            isPublic: !isPrivate,
            timeLimit: timeLimitVal,
            exerciseMode: configModo.exerciseMode,
            templateCode: configModo.templateCode,
            functionSignature: configModo.functionSignature,
            floatPrecision: configModo.floatPrecision,
            enableQualityWarnings: normalizarEnableQualityWarnings(enableQualityWarnings)
        });
        res.json({ success: true, exercicio: formatarExercicioResumo(exercicio, true) });
    } catch (e) {
        console.error("❌ [Erro POST /exercicio]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno no servidor ao criar o exercício." });
    }
});

router.put('/exercicio/:id', verificarProfessor, async (req, res) => {
    try {
        const { id } = req.params;
        const { title, description, tests, isPrivate, timeLimit, folder, enableQualityWarnings } = req.body;
        const ctx = obterContextoAuth(req);
        const meuId = String(ctx.userId || 'preview_user');

        const ex = await Exercise.findById(id);
        if (!ex) return res.status(404).json({ success: false, error: "Exercício não encontrado." });

        if (ex.authorId === 'codecheck_oficial') {
            return res.status(403).json({ success: false, error: "Itens oficiais do CodeCheck-RUN não podem ser editados. Clique em 'Importar' para criar sua própria cópia." });
        }

        if (String(ex.authorId) !== meuId && meuId !== 'preview_user') {
            return res.status(403).json({ success: false, error: "Sem permissão para alterar este exercício." });
        }

        if (!Array.isArray(tests) || tests.length === 0) {
            return res.status(400).json({ success: false, error: "Informe ao menos um caso de teste válido." });
        }
        if (tests.length > MAX_TESTS_PER_EXERCISE) {
            return res.status(400).json({
                success: false,
                error: `O número máximo de casos de teste por exercício é ${MAX_TESTS_PER_EXERCISE}.`
            });
        }
        const temExcedenteIO = tests.some(t => {
            const inp = String(t?.input !== undefined && t?.input !== null ? t.input : (t?.entrada || ''));
            const out = String(t?.output !== undefined && t?.output !== null ? t.output : (t?.saida || ''));
            return inp.length > MAX_TEST_IO_CHARS || out.length > MAX_TEST_IO_CHARS;
        });
        if (temExcedenteIO) {
            return res.status(400).json({
                success: false,
                error: `O tamanho máximo permitido por entrada ou saída de caso de teste é de ${MAX_TEST_IO_CHARS} caracteres.`
            });
        }

        const testesFormatados = processarTestesExercicio(tests);
        if (testesFormatados.length === 0) {
            return res.status(400).json({ success: false, error: "Informe ao menos um caso de teste válido." });
        }
        const visiveisCount = testesFormatados.filter(t => t.isVisible).length;
        if (visiveisCount === 0) {
            return res.status(400).json({ success: false, error: "Pelo menos 1 caso de teste deve ser marcado como visível para o aluno." });
        }
        if (visiveisCount > 3) {
            return res.status(400).json({ success: false, error: "No máximo 3 casos de teste podem ser marcados como visíveis." });
        }

        let timeLimitVal = (timeLimit !== null && timeLimit !== undefined && timeLimit !== '') ? parseInt(timeLimit, 10) : DEFAULT_TIME_LIMIT_MS;
        if (timeLimitVal !== null) {
            if (isNaN(timeLimitVal) || timeLimitVal < 100) {
                return res.status(400).json({ success: false, error: "O tempo limite deve ser de pelo menos 100 ms." });
            }
            if (timeLimitVal > MAX_TIME_LIMIT_MS) {
                const minutos = (MAX_TIME_LIMIT_MS / 60000).toFixed(1).replace('.0', '');
                return res.status(400).json({
                    success: false,
                    error: `O tempo limite não pode exceder o teto máximo do servidor de ${MAX_TIME_LIMIT_MS} ms (${minutos} min).`
                });
            }
        }

        const configModo = validarConfiguracaoModoExercicio(req.body);
        if (configModo.error) {
            return res.status(400).json({ success: false, error: configModo.error });
        }
        const erroEntradasFuncao = validarEntradasModoFuncao(configModo, testesFormatados);
        if (erroEntradasFuncao) {
            return res.status(400).json({ success: false, error: erroEntradasFuncao });
        }

        // Proteção entre disciplinas: se o exercício pertencer a outra disciplina,
        // clona uma cópia exclusiva para a disciplina atual para nunca alterar enunciados de outra turma!
        const deveClonarParaDisciplina = !!(ctx.courseId && String(ex.courseId || '') !== String(ctx.courseId));

        if (deveClonarParaDisciplina) {
            const novoEx = await Exercise.create({
                title: (title || ex.title).trim(),
                description,
                tests: testesFormatados,
                authorId: meuId,
                authorName: ctx.userName || ex.authorName || 'Professor',
                courseId: ctx.courseId,
                folder: normalizarPastaExercicio(folder !== undefined ? folder : ex.folder),
                isPublic: !isPrivate,
                timeLimit: timeLimitVal,
                exerciseMode: configModo.exerciseMode,
                templateCode: configModo.templateCode,
                functionSignature: configModo.functionSignature,
                floatPrecision: configModo.floatPrecision,
                enableQualityWarnings: enableQualityWarnings !== undefined
                    ? normalizarEnableQualityWarnings(enableQualityWarnings)
                    : (ex.enableQualityWarnings !== false)
            });
            await ExerciseList.updateMany(
                { authorId: meuId, courseId: ctx.courseId, exercises: ex._id },
                { $set: { "exercises.$": novoEx._id } }
            );
            return res.json({ success: true, exercicio: formatarExercicioResumo(novoEx, true), cloned: true });
        }

        ex.title = (title || '').trim();
        ex.description = description;
        ex.tests = testesFormatados;
        ex.folder = normalizarPastaExercicio(folder !== undefined ? folder : ex.folder);
        ex.isPublic = !isPrivate;
        ex.timeLimit = timeLimitVal;
        ex.exerciseMode = configModo.exerciseMode;
        ex.templateCode = configModo.templateCode;
        ex.functionSignature = configModo.functionSignature;
        ex.floatPrecision = configModo.floatPrecision;
        if (enableQualityWarnings !== undefined) {
            ex.enableQualityWarnings = normalizarEnableQualityWarnings(enableQualityWarnings);
        }
        await ex.save();

        res.json({ success: true, exercicio: formatarExercicioResumo(ex, true) });
    } catch (e) {
        console.error("❌ [Erro PUT /exercicio/:id]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno no servidor ao atualizar o exercício." });
    }
});

async function removerExercicioDasListasERecalcular(filtroLista, objId, exIdStr) {
    const listasAfetadas = await ExerciseList.find(filtroLista)
        .select('_id exercises exerciseWeights')
        .lean();
    if (!listasAfetadas || listasAfetadas.length === 0) return [];

    await ExerciseList.updateMany(filtroLista, {
        $pull: { exercises: objId },
        $unset: { [`exerciseWeights.${exIdStr}`]: 1 }
    });

    for (const l of listasAfetadas) {
        const remainingIds = (l.exercises || []).map(e => String(e)).filter(e => e !== exIdStr);
        const remainingWeights = gradeService.normalizarPesosLista(remainingIds, l.exerciseWeights);
        const configs = await ActivityConfig.find({ listId: l._id }).select('activityId').lean();
        for (const cfg of configs) {
            await gradeService.recalcularNotasLista({
                activityId: cfg.activityId,
                listId: l._id,
                exerciseIds: remainingIds,
                exerciseWeights: remainingWeights
            }).catch(() => { });
        }
    }

    return listasAfetadas.map(l => String(l._id));
}

router.delete('/exercicio/:id', verificarProfessor, async (req, res) => {
    try {
        const { id } = req.params;
        if (!ehObjectIdValido(id)) {
            return res.status(400).json({ success: false, error: "ID de exercício inválido." });
        }
        const { removeFromAllLists } = req.query;
        const ctx = obterContextoAuth(req);
        const meuId = String(ctx.userId || 'preview_user');

        const ex = await Exercise.findById(id);
        if (!ex) return res.status(404).json({ success: false, error: "Exercício não encontrado." });

        const objId = new mongoose.Types.ObjectId(id);

        // Se for exercício oficial (codecheck_oficial), de outro autor, ou de outra disciplina:
        // O original permanece intacto para não afetar outras turmas, sendo apenas removido das listas da disciplina atual.
        if (
            ex.authorId === 'codecheck_oficial' ||
            (String(ex.authorId) !== meuId && meuId !== 'preview_user') ||
            (ctx.courseId && String(ex.courseId || '') !== String(ctx.courseId))
        ) {
            const filtroLista = ctx.courseId
                ? { authorId: meuId, courseId: ctx.courseId, exercises: objId }
                : { authorId: meuId, exercises: objId };
            const affectedListIds = await removerExercicioDasListasERecalcular(filtroLista, objId, String(id));
            return res.json({
                success: true,
                message: "Exercício removido das listas desta disciplina com sucesso.",
                affectedListIds
            });
        }

        let affectedListIds = [];
        if (removeFromAllLists === 'true') {
            const usadoPorOutroProfessor = await ExerciseList.exists({
                exercises: objId,
                authorId: { $ne: meuId }
            });
            affectedListIds = await removerExercicioDasListasERecalcular(
                { authorId: meuId, exercises: objId },
                objId,
                String(id)
            );
            if (usadoPorOutroProfessor) {
                ex.isArchived = true;
                await ex.save();
            } else {
                await Exercise.findByIdAndDelete(objId);
                await minioService.removerRascunhoProfessor(meuId, objId);
            }
        } else {
            ex.isArchived = true;
            await ex.save();
        }

        res.json({ success: true, affectedListIds });
    } catch (e) {
        console.error("❌ [Erro ao excluir exercício]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno no servidor ao excluir o exercício." });
    }
});

router.post('/lista', verificarProfessor, async (req, res) => {
    try {
        const { title, exercises, exerciseWeights, isPrivate } = req.body;
        const ctx = obterContextoAuth(req);
        const authorId = ctx.userId || 'preview_user';
        const authorName = ctx.userName || 'Professor';

        if (!Array.isArray(exercises) || exercises.length === 0) {
            return res.status(400).json({ success: false, error: "Selecione pelo menos um exercício válido." });
        }

        const idsValidos = exercises.filter(id => ehObjectIdValido(String(id)));
        if (idsValidos.length !== exercises.length) {
            return res.status(400).json({ success: false, error: "Um ou mais IDs de exercícios são inválidos." });
        }

        const exerciciosEncontrados = await Exercise.find({ _id: { $in: idsValidos } }).select('_id authorId isPublic').lean();
        if (exerciciosEncontrados.length !== new Set(idsValidos.map(String)).size) {
            return res.status(404).json({ success: false, error: "Um ou mais exercícios selecionados não foram encontrados." });
        }

        if (String(authorId) !== 'preview_user') {
            const temPrivadoAlheio = exerciciosEncontrados.some(ex => ex.isPublic === false && String(ex.authorId) !== String(authorId));
            if (temPrivadoAlheio) {
                return res.status(403).json({ success: false, error: "Sem permissão para incluir exercícios privados de outro docente." });
            }
        }

        const tituloFormatado = (title || '').trim();
        const filtroCurso = construirFiltroDisciplina(ctx.courseId);
        const existe = await ExerciseList.exists({ title: tituloFormatado, authorId, ...filtroCurso });
        if (existe) {
            return res.status(400).json({ success: false, error: "Você já possui uma lista cadastrada com este título nesta disciplina." });
        }

        const pesosNorm = gradeService.normalizarPesosLista(idsValidos, exerciseWeights);

        const lista = await ExerciseList.create({
            title: tituloFormatado,
            exercises: idsValidos,
            exerciseWeights: pesosNorm,
            authorId,
            authorName,
            courseId: ctx.courseId || null,
            isPublic: !isPrivate
        });
        res.json({ success: true, lista });
    } catch (e) {
        console.error("❌ [Erro POST /lista]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno no servidor ao criar a lista." });
    }
});

router.post('/lista-ia', verificarProfessor, async (req, res) => {
    try {
        const { title, titulo, exercises, exercicios, isPrivate } = req.body;
        const ctx = obterContextoAuth(req);
        const authorId = ctx.userId || 'preview_user';
        const authorName = ctx.userName || 'Professor';
        const filtroCurso = construirFiltroDisciplina(ctx.courseId);

        const rawTitulo = (title || titulo || '').trim();
        const rawExercicios = exercises || exercicios;

        if (!Array.isArray(rawExercicios) || rawExercicios.length === 0) {
            return res.status(400).json({
                success: false,
                error: "Formato inválido: a lista deve conter ao menos um exercício."
            });
        }

        if (!rawTitulo) {
            return res.status(400).json({
                success: false,
                error: "O nome da lista é obrigatório."
            });
        }

        const listaTitulo = rawTitulo;

        const exerciciosCriadosIds = [];
        const avisos = [];

        for (let i = 0; i < rawExercicios.length; i++) {
            const rawEx = rawExercicios[i];
            if (!rawEx) continue;

            const exTitulo = (rawEx.title || rawEx.titulo || `Exercício ${i + 1}`).trim();
            const exDescricao = (rawEx.description || rawEx.descricao || '').trim();
            const rawTestes = rawEx.tests || rawEx.testes || [];

            if (!exDescricao) {
                avisos.push(`Exercício #${i + 1} ("${exTitulo}") foi ignorado por não possuir descrição.`);
                continue;
            }

            // Normaliza testes
            // Regra mandatória: 1º teste é visível (isVisible = true), demais são ocultos (isVisible = false)
            // Aplica teto de segurança contra exaustão de pool e DoS
            const testesValidos = [];
            if (Array.isArray(rawTestes)) {
                const rawTestesLimitados = rawTestes.slice(0, MAX_TESTS_PER_EXERCISE);
                rawTestesLimitados.forEach((t, tIdx) => {
                    if (!t || typeof t !== 'object') return;
                    const temChave = ('output' in t) || ('saida' in t) || ('input' in t) || ('entrada' in t);
                    if (!temChave) return;

                    let out = (t.output !== undefined && t.output !== null) ? String(t.output) :
                        ((t.saida !== undefined && t.saida !== null) ? String(t.saida) : '');
                    let inp = (t.input !== undefined && t.input !== null) ? String(t.input) :
                        ((t.entrada !== undefined && t.entrada !== null) ? String(t.entrada) : '');

                    if (inp.length > MAX_TEST_IO_CHARS) inp = inp.substring(0, MAX_TEST_IO_CHARS);
                    if (out.length > MAX_TEST_IO_CHARS) out = out.substring(0, MAX_TEST_IO_CHARS);

                    testesValidos.push({
                        input: inp,
                        output: out,
                        isVisible: (tIdx === 0)
                    });
                });
            }

            if (testesValidos.length === 0) {
                avisos.push(`Exercício #${i + 1} ("${exTitulo}") foi ignorado por não possuir testes.`);
                continue;
            }

            // Garante que o 1º teste é visível e os outros falsos
            testesValidos[0].isVisible = true;
            for (let k = 1; k < testesValidos.length; k++) {
                testesValidos[k].isVisible = false;
            }

            // Evita erro de duplicação de título no mesmo autor dentro da mesma disciplina
            let tituloFinal = exTitulo;
            let counter = 1;
            while (await Exercise.exists({ title: tituloFinal, authorId, ...filtroCurso, isArchived: { $ne: true } })) {
                tituloFinal = `${exTitulo} (${counter})`;
                counter++;
            }

            let configModoIA = validarConfiguracaoModoExercicio(rawEx);
            if (configModoIA.error) {
                configModoIA = {
                    exerciseMode: 'main_default',
                    templateCode: null,
                    functionSignature: null,
                    floatPrecision: 2
                };
            }

            // Cria o exercício:
            // Regra: timeLimit = DEFAULT_TIME_LIMIT_MS (5000ms padrão do sistema)
            // Regra: isPublic = true (público por padrão)
            const novoEx = await Exercise.create({
                title: tituloFinal,
                description: exDescricao,
                tests: testesValidos,
                authorId,
                authorName,
                courseId: ctx.courseId || null,
                folder: normalizarPastaExercicio(rawEx.folder || rawEx.pasta || listaTitulo),
                isPublic: true,
                timeLimit: DEFAULT_TIME_LIMIT_MS,
                exerciseMode: configModoIA.exerciseMode,
                templateCode: configModoIA.templateCode,
                functionSignature: configModoIA.functionSignature,
                floatPrecision: configModoIA.floatPrecision
            });

            exerciciosCriadosIds.push(novoEx._id);
        }

        if (exerciciosCriadosIds.length === 0) {
            return res.status(400).json({
                success: false,
                error: "Nenhum exercício válido pôde ser criado a partir do JSON fornecido.",
                avisos
            });
        }

        // Evita colisão de título na lista para o mesmo autor na mesma disciplina
        let tituloListaFinal = listaTitulo;
        let listCounter = 1;
        while (await ExerciseList.exists({ title: tituloListaFinal, authorId, ...filtroCurso })) {
            tituloListaFinal = `${listaTitulo} (${listCounter})`;
            listCounter++;
        }

        // Cria a lista: pública por padrão (isPublic: !isPrivate)
        const novaLista = await ExerciseList.create({
            title: tituloListaFinal,
            exercises: exerciciosCriadosIds,
            authorId,
            authorName,
            courseId: ctx.courseId || null,
            isPublic: isPrivate === true ? false : true
        });

        res.json({
            success: true,
            lista: novaLista,
            totalExercicios: exerciciosCriadosIds.length,
            avisos: avisos.length > 0 ? avisos : undefined
        });
    } catch (e) {
        console.error("Erro na criação de lista com IA:", e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno no servidor ao processar os exercícios via IA." });
    }
});

router.put('/lista/:id', verificarProfessor, async (req, res) => {
    try {
        const { id } = req.params;
        const { title, exercises, exerciseWeights, isPrivate } = req.body;
        const ctx = obterContextoAuth(req);
        const meuId = String(ctx.userId || 'preview_user');

        const lista = await ExerciseList.findById(id);
        if (!lista) return res.status(404).json({ success: false, error: "Lista não encontrada." });

        if (!Array.isArray(exercises) || exercises.length === 0) {
            return res.status(400).json({ success: false, error: "Selecione pelo menos um exercício válido." });
        }

        const idsValidos = exercises.filter(exId => ehObjectIdValido(String(exId)));
        if (idsValidos.length !== exercises.length) {
            return res.status(400).json({ success: false, error: "Um ou mais IDs de exercícios são inválidos." });
        }

        const idsOriginais = new Set((lista.exercises || []).map(e => String(e._id || e)));
        const exerciciosEncontrados = await Exercise.find({ _id: { $in: idsValidos } }).select('_id authorId isPublic').lean();
        if (meuId !== 'preview_user') {
            const temPrivadoAlheio = exerciciosEncontrados.some(ex =>
                ex.isPublic === false &&
                String(ex.authorId) !== meuId &&
                !idsOriginais.has(String(ex._id))
            );
            if (temPrivadoAlheio) {
                return res.status(403).json({ success: false, error: "Sem permissão para incluir exercícios privados de outro docente." });
            }
        }

        const pesosNorm = gradeService.normalizarPesosLista(
            idsValidos,
            exerciseWeights !== undefined ? exerciseWeights : lista.exerciseWeights
        );

        // Verifica se a lista é oficial, de outro docente ou de outra disciplina
        const deveClonarLista = lista.authorId === 'codecheck_oficial' ||
            (String(lista.authorId) !== meuId && meuId !== 'preview_user') ||
            (ctx.courseId && String(lista.courseId || '') !== String(ctx.courseId));

        if (deveClonarLista) {
            const novaLista = await ExerciseList.create({
                title: (title || lista.title).trim(),
                authorId: meuId,
                authorName: ctx.userName || 'Professor',
                courseId: ctx.courseId || null,
                exercises: idsValidos,
                exerciseWeights: pesosNorm,
                isPublic: !isPrivate
            });

            if (ctx.activityId) {
                await ActivityConfig.updateOne({ activityId: ctx.activityId, listId: lista._id }, { $set: { listId: novaLista._id } });
            }
            return res.json({ success: true, lista: novaLista, cloned: true });
        }

        const idsNovosSet = new Set(idsValidos.map(e => String(e)));
        const exerciciosAlterados = idsOriginais.size !== idsNovosSet.size || [...idsNovosSet].some(exId => !idsOriginais.has(exId));

        lista.title = (title || '').trim();
        lista.exercises = idsValidos;
        lista.exerciseWeights = pesosNorm;
        lista.markModified('exerciseWeights');
        lista.isPublic = !isPrivate;
        lista.updatedAt = new Date();
        await lista.save();

        const configsVinculadas = await ActivityConfig.find({ listId: lista._id }).select('activityId').lean();
        const activityIdsParaRecalcular = new Set(configsVinculadas.map(c => String(c.activityId)));
        if (ctx.activityId) {
            activityIdsParaRecalcular.add(String(ctx.activityId));
        }
        for (const aid of activityIdsParaRecalcular) {
            await gradeService.recalcularNotasLista({
                activityId: aid,
                listId: lista._id,
                exerciseIds: idsValidos,
                exerciseWeights: pesosNorm
            }).catch(() => { });
        }

        const activeListAffected = Boolean(
            ctx.activityId && configsVinculadas.some(c => String(c.activityId) === String(ctx.activityId))
        );

        res.json({ success: true, lista, exerciciosAlterados, activeListAffected });
    } catch (e) {
        console.error("❌ [Erro PUT /lista/:id]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno no servidor ao atualizar a lista." });
    }
});

router.delete('/lista/:id', verificarProfessor, async (req, res) => {
    try {
        const { id } = req.params;
        if (!ehObjectIdValido(id)) {
            return res.status(400).json({ success: false, error: "ID de lista inválido." });
        }
        const ctx = obterContextoAuth(req);
        const meuId = String(ctx.userId || 'preview_user');

        const lista = await ExerciseList.findById(id);
        if (!lista) return res.status(404).json({ success: false, error: "Lista não encontrada." });

        const objId = new mongoose.Types.ObjectId(id);

        // Se for lista oficial, de outro docente ou de outra disciplina:
        // Mantém o original intacto e apenas desvincula da atividade atual
        if (
            lista.authorId === 'codecheck_oficial' ||
            (String(lista.authorId) !== meuId && meuId !== 'preview_user') ||
            (ctx.courseId && lista.courseId && String(lista.courseId) !== String(ctx.courseId))
        ) {
            if (ctx.activityId) {
                await ActivityConfig.updateOne({ activityId: ctx.activityId, listId: objId }, { $unset: { listId: "" } });
            }
            return res.json({ success: true, message: "Lista desvinculada com sucesso." });
        }

        await ExerciseList.findByIdAndDelete(objId);
        if (ctx.courseId) {
            await ActivityConfig.updateMany({ listId: objId, $or: [{ courseId: ctx.courseId }, { activityId: ctx.activityId }] }, { $unset: { listId: "" } });
        } else {
            await ActivityConfig.updateMany({ listId: objId }, { $unset: { listId: "" } });
        }

        res.json({ success: true });
    } catch (e) {
        console.error("❌ [Erro ao excluir lista]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno no servidor ao excluir a lista." });
    }
});

router.post('/atividade/vincular', verificarProfessor, async (req, res) => {
    try {
        const { activityId: bodyActivityId, listId, isEvaluative, maxAttempts, hasTimeLimit, timeLimitMinutes, aiSyntaxHints, aiLogicHints, aiLimitHintsEnabled, aiMaxHintsPerExercise, aiMaxWarmthLevel, enableSyntaxGuide, useGradingSystem, enableQualityWarnings, showQualityWarningHints, qualityWarningRules, force } = req.body;
        const resolvido = resolverActivityIdProfessor(req, bodyActivityId);
        if (resolvido.error) {
            return res.status(resolvido.status).json({ success: false, error: resolvido.error });
        }
        const activityId = resolvido.activityId;
        if (!activityId) {
            return res.status(400).json({ success: false, error: "activityId ausente." });
        }
        if (!listId || !ehObjectIdValido(String(listId))) {
            return res.status(400).json({ success: false, error: "listId inválido." });
        }

        const ctx = obterContextoAuth(req);
        const meuId = String(ctx.userId || 'preview_user');
        const listaAlvo = await ExerciseList.findById(listId).select('_id authorId isPublic').lean();
        if (!listaAlvo) {
            return res.status(404).json({ success: false, error: "Lista não encontrada." });
        }
        if (listaAlvo.isPublic === false && meuId !== 'preview_user' && String(listaAlvo.authorId) !== meuId) {
            return res.status(403).json({ success: false, error: "Sem permissão para vincular uma lista privada de outro docente." });
        }

        const vinculoAtual = await ActivityConfig.findOne({ activityId }).select('listId').lean();
        const houveTrocaDeLista = vinculoAtual && vinculoAtual.listId && String(vinculoAtual.listId) !== String(listId);

        if (houveTrocaDeLista && !force) {
            return res.json({
                success: false,
                requiresConfirmation: true,
                message: "⚠️ ATENÇÃO: Esta atividade já está configurada com outra lista.\n\nTrocar a lista agora fará com que todos os dados anteriores dos alunos (tentativas, timers e códigos enviados) sejam apagados para iniciar a nova atividade do zero.\n\nDeseja realmente trocar a atividade vinculada?"
            });
        }

        const isEvalBool = isEvaluative === true || isEvaluative === 'true';
        const rawMaxAtt = parseInt(maxAttempts, 10);
        const hasTimeLimitBool = hasTimeLimit === true || hasTimeLimit === 'true';
        const timeLimitMinInt = parseInt(timeLimitMinutes, 10) || 0;
        const aiSyntaxHintsBool = aiSyntaxHints === true || aiSyntaxHints === 'true';
        const aiLogicHintsBool = aiLogicHints === true || aiLogicHints === 'true';
        const aiLimitHintsBool = (aiSyntaxHintsBool || aiLogicHintsBool) && (aiLimitHintsEnabled === true || aiLimitHintsEnabled === 'true');
        const rawAiMaxHints = parseInt(aiMaxHintsPerExercise, 10);

        if (
            (isEvalBool && Number.isFinite(rawMaxAtt) && rawMaxAtt > 200) ||
            (aiLimitHintsBool && Number.isFinite(rawAiMaxHints) && rawAiMaxHints > 200)
        ) {
            return res.status(400).json({
                success: false,
                error: 'O teto máximo quando o limite de tentativas está ativo é 200.'
            });
        }

        const maxAttInt = Number.isFinite(rawMaxAtt) && rawMaxAtt >= 1 ? Math.min(rawMaxAtt, 200) : 3;
        const aiMaxHintsInt = aiQueueService.normalizarMaxHints(aiMaxHintsPerExercise);
        const aiMaxWarmthInt = normalizarWarmthLevel(aiMaxWarmthLevel);
        const enableSyntaxGuideBool = normalizarEnableSyntaxGuide(enableSyntaxGuide);
        const useGradingSystemBool = useGradingSystem === true || useGradingSystem === 'true';
        const enableQualityWarningsBool = normalizarEnableQualityWarnings(enableQualityWarnings);
        const showQualityWarningHintsBool = normalizarEnableQualityWarnings(showQualityWarningHints);
        const qualityWarningRulesNorm = judgeService.normalizarRegrasQualidade(qualityWarningRules);
        const ltiAgsContext = gradeService.extrairContextoAgsDoToken(res.locals?.token) || req.session?.ltiAgsContext || null;

        await ActivityConfig.findOneAndUpdate(
            { activityId },
            {
                listId,
                courseId: ctx.courseId || null,
                rawActivityId: ctx.rawActivityId || activityId,
                isEvaluative: isEvalBool,
                maxAttempts: maxAttInt,
                hasTimeLimit: hasTimeLimitBool,
                timeLimitMinutes: timeLimitMinInt,
                aiSyntaxHints: aiSyntaxHintsBool,
                aiLogicHints: aiLogicHintsBool,
                aiLimitHintsEnabled: aiLimitHintsBool,
                aiMaxHintsPerExercise: aiMaxHintsInt,
                aiMaxWarmthLevel: aiMaxWarmthInt,
                enableSyntaxGuide: enableSyntaxGuideBool,
                useGradingSystem: useGradingSystemBool,
                enableQualityWarnings: enableQualityWarningsBool,
                showQualityWarningHints: showQualityWarningHintsBool,
                qualityWarningRules: qualityWarningRulesNorm,
                ...(ltiAgsContext ? { ltiAgsContext } : {}),
                updatedAt: new Date()
            },
            { upsert: true }
        );

        if (houveTrocaDeLista) {
            await ActivityAttempt.deleteMany({ activityId });
            await Submission.deleteMany({ activityId });
            await AiHintUsage.deleteMany({ activityId });
            await StudentListGrade.deleteMany({ activityId });
            aiQueueService.clearActivityAiState(activityId);
            await minioService.limparArquivosAtividade(activityId);
        }

        res.json({ success: true });
    } catch (e) {
        console.error("❌ [Erro /atividade/vincular]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno no servidor ao vincular a lista à atividade." });
    }
});

router.post('/atividade/config', verificarProfessor, async (req, res) => {
    try {
        const { activityId: bodyActivityId, isEvaluative, maxAttempts, hasTimeLimit, timeLimitMinutes, aiSyntaxHints, aiLogicHints, aiLimitHintsEnabled, aiMaxHintsPerExercise, aiMaxWarmthLevel, enableSyntaxGuide, useGradingSystem, enableQualityWarnings, showQualityWarningHints, qualityWarningRules } = req.body;
        const resolvido = resolverActivityIdProfessor(req, bodyActivityId);
        if (resolvido.error) {
            return res.status(resolvido.status).json({ success: false, error: resolvido.error });
        }
        const activityId = resolvido.activityId;
        if (!activityId) return res.status(400).json({ success: false, error: "activityId ausente." });

        const ctx = obterContextoAuth(req);
        const isEvalBool = isEvaluative === true || isEvaluative === 'true';
        const rawMaxAtt = parseInt(maxAttempts, 10);
        const duracaoMinutos = parseInt(timeLimitMinutes, 10) || 0;
        const temLimiteTempo = hasTimeLimit === true || hasTimeLimit === 'true';
        const aiSyntaxHintsBool = aiSyntaxHints === true || aiSyntaxHints === 'true';
        const aiLogicHintsBool = aiLogicHints === true || aiLogicHints === 'true';
        const aiLimitHintsBool = (aiSyntaxHintsBool || aiLogicHintsBool) && (aiLimitHintsEnabled === true || aiLimitHintsEnabled === 'true');
        const rawAiMaxHints = parseInt(aiMaxHintsPerExercise, 10);

        if (
            (isEvalBool && Number.isFinite(rawMaxAtt) && rawMaxAtt > 200) ||
            (aiLimitHintsBool && Number.isFinite(rawAiMaxHints) && rawAiMaxHints > 200)
        ) {
            return res.status(400).json({
                success: false,
                error: 'O teto máximo quando o limite de tentativas está ativo é 200.'
            });
        }

        const maxAttInt = Number.isFinite(rawMaxAtt) && rawMaxAtt >= 1 ? Math.min(rawMaxAtt, 200) : 3;
        const aiMaxHintsInt = aiQueueService.normalizarMaxHints(aiMaxHintsPerExercise);
        const aiMaxWarmthInt = normalizarWarmthLevel(aiMaxWarmthLevel);
        const enableSyntaxGuideBool = normalizarEnableSyntaxGuide(enableSyntaxGuide);

        await ActivityConfig.findOneAndUpdate(
            { activityId },
            {
                courseId: ctx.courseId || null,
                rawActivityId: ctx.rawActivityId || activityId,
                isEvaluative: isEvalBool,
                maxAttempts: maxAttInt,
                hasTimeLimit: temLimiteTempo,
                timeLimitMinutes: duracaoMinutos,
                aiSyntaxHints: aiSyntaxHintsBool,
                aiLogicHints: aiLogicHintsBool,
                aiLimitHintsEnabled: aiLimitHintsBool,
                aiMaxHintsPerExercise: aiMaxHintsInt,
                aiMaxWarmthLevel: aiMaxWarmthInt,
                enableSyntaxGuide: enableSyntaxGuideBool,
                ...(useGradingSystem !== undefined ? { useGradingSystem: (useGradingSystem === true || useGradingSystem === 'true') } : {}),
                ...(enableQualityWarnings !== undefined ? { enableQualityWarnings: normalizarEnableQualityWarnings(enableQualityWarnings) } : {}),
                ...(showQualityWarningHints !== undefined ? { showQualityWarningHints: normalizarEnableQualityWarnings(showQualityWarningHints) } : {}),
                ...(qualityWarningRules !== undefined ? { qualityWarningRules: judgeService.normalizarRegrasQualidade(qualityWarningRules) } : {}),
                updatedAt: new Date()
            },
            { upsert: true }
        );

        if (temLimiteTempo && duracaoMinutos > 0) {
            const tentativasAtivas = await ActivityAttempt.find({ activityId }).select('_id startedAt expiresAt');
            for (const attempt of tentativasAtivas) {
                attempt.expiresAt = new Date(attempt.startedAt.getTime() + (duracaoMinutos * 60 * 1000));
                await attempt.save();
            }
        } else if (!temLimiteTempo) {
            await ActivityAttempt.deleteMany({ activityId });
        }

        res.json({ success: true });
    } catch (e) {
        console.error("❌ [Erro /atividade/config]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno no servidor ao salvar as configurações da atividade." });
    }
});

router.patch('/atividade/sistema-notas', verificarProfessor, async (req, res) => {
    try {
        const { activityId: bodyActivityId, useGradingSystem } = req.body || {};
        const resolvido = resolverActivityIdProfessor(req, bodyActivityId);
        if (resolvido.error) {
            return res.status(resolvido.status).json({ success: false, error: resolvido.error });
        }
        const activityId = resolvido.activityId;
        if (!activityId) {
            return res.status(400).json({ success: false, error: "activityId ausente." });
        }
        const useGradingSystemBool = useGradingSystem === true || useGradingSystem === 'true';
        const updated = await ActivityConfig.findOneAndUpdate(
            { activityId },
            { $set: { useGradingSystem: useGradingSystemBool, updatedAt: new Date() } },
            { new: true }
        ).lean();
        if (!updated) {
            return res.status(404).json({ success: false, error: "Nenhuma atividade vinculada encontrada para atualizar o sistema de notas." });
        }
        return res.json({ success: true, useGradingSystem: useGradingSystemBool });
    } catch (e) {
        console.error("❌ [Erro PATCH /atividade/sistema-notas]:", e?.message || e);
        return res.status(500).json({ success: false, error: "Erro interno ao atualizar configuração do sistema de notas." });
    }
});

async function obterIdsContextoProfessor(req, candidateActivityId) {
    const resolvido = resolverActivityIdProfessor(req, candidateActivityId);
    if (resolvido.error) {
        return { error: resolvido.error, status: resolvido.status };
    }
    const activityId = resolvido.activityId;
    const ctx = obterContextoAuth(req);
    const meuId = String(ctx.userId || 'preview_user');
    const crsAtual = ctx.courseId ? String(ctx.courseId) : '';

    const vinculo = activityId
        ? await ActivityConfig.findOne({ activityId }).select('listId').populate({ path: 'listId', select: '_id title' }).lean()
        : null;
    const idListaVinculadaStr = vinculo && vinculo.listId ? String(vinculo.listId._id || vinculo.listId) : null;

    const todasMinhasListas = await ExerciseList.find({ authorId: meuId })
        .select('_id title description authorId authorName courseId isPublic exercises exerciseWeights')
        .sort({ _id: -1 })
        .lean();

    const minhasListas = todasMinhasListas.filter(l => {
        if (!crsAtual) return true;
        if (String(l.courseId) === crsAtual) return true;
        if (idListaVinculadaStr && String(l._id) === idListaVinculadaStr) return true;
        return false;
    });

    const idsMinhasListas = new Set(minhasListas.map(l => String(l._id)));
    const idsExerciciosEmMinhasListas = new Set();
    minhasListas.forEach(l => {
        if (Array.isArray(l.exercises)) {
            l.exercises.forEach(exId => {
                if (exId) idsExerciciosEmMinhasListas.add(String(exId._id || exId));
            });
        }
    });

    return {
        activityId,
        ctx,
        meuId,
        crsAtual,
        vinculo,
        idListaVinculadaStr,
        minhasListas,
        idsMinhasListas,
        idsExerciciosEmMinhasListas
    };
}

function formatarExercicioResumo(ex, incluirPasta = true) {
    const resumo = {
        _id: ex._id,
        title: ex.title,
        authorId: ex.authorId,
        authorName: ex.authorName,
        isPublic: ex.isPublic,
        timeLimit: ex.timeLimit || DEFAULT_TIME_LIMIT_MS,
        exerciseMode: normalizarModoExercicio(ex.exerciseMode),
        enableQualityWarnings: ex.enableQualityWarnings !== false
    };
    if (incluirPasta) {
        resumo.folder = normalizarPastaExercicio(ex.folder);
        resumo.courseId = ex.courseId || null;
    }
    return resumo;
}

router.get('/professor/dados', verificarProfessor, async (req, res) => {
    try {
        const resolvido = resolverActivityIdProfessor(req, req.query.activityId);
        if (resolvido.error) {
            return res.status(resolvido.status).json({ success: false, error: resolvido.error });
        }
        const activityId = resolvido.activityId;
        const vinculo = activityId
            ? await ActivityConfig.findOne({ activityId })
                .select('listId isEvaluative maxAttempts hasTimeLimit timeLimitMinutes aiSyntaxHints aiLogicHints aiLimitHintsEnabled aiMaxHintsPerExercise aiMaxWarmthLevel enableSyntaxGuide useGradingSystem enableQualityWarnings showQualityWarningHints qualityWarningRules')
                .populate({ path: 'listId', select: '_id title' })
                .lean()
            : null;

        res.json({
            success: true,
            listaVinculadaId: vinculo && vinculo.listId ? vinculo.listId._id : null,
            listaVinculada: vinculo && vinculo.listId
                ? { _id: vinculo.listId._id, title: vinculo.listId.title }
                : null,
            isEvaluative: vinculo ? !!vinculo.isEvaluative : false,
            maxAttempts: vinculo && vinculo.maxAttempts ? vinculo.maxAttempts : 3,
            hasTimeLimit: vinculo ? !!vinculo.hasTimeLimit : false,
            timeLimitMinutes: vinculo && vinculo.timeLimitMinutes ? vinculo.timeLimitMinutes : 0,
            aiSyntaxHints: vinculo ? !!vinculo.aiSyntaxHints : true,
            aiLogicHints: vinculo ? !!vinculo.aiLogicHints : true,
            aiLimitHintsEnabled: vinculo ? !!vinculo.aiLimitHintsEnabled : false,
            aiMaxHintsPerExercise: aiQueueService.normalizarMaxHints(vinculo?.aiMaxHintsPerExercise),
            aiMaxWarmthLevel: normalizarWarmthLevel(vinculo?.aiMaxWarmthLevel),
            enableSyntaxGuide: vinculo ? vinculo.enableSyntaxGuide !== false : true,
            useGradingSystem: Boolean(vinculo?.useGradingSystem),
            enableQualityWarnings: vinculo ? vinculo.enableQualityWarnings !== false : true,
            showQualityWarningHints: vinculo ? vinculo.showQualityWarningHints !== false : true,
            qualityWarningRules: judgeService.normalizarRegrasQualidade(vinculo?.qualityWarningRules),
            defaultAiMaxHints: aiQueueService.getDefaultMaxHints(),
            maxExecutionTimeLimitMs: MAX_TIME_LIMIT_MS,
            defaultExecutionTimeLimitMs: DEFAULT_TIME_LIMIT_MS,
            maxSubmissionHistory: minioService.MAX_SUBMISSION_HISTORY
        });
    } catch (e) {
        console.error("❌ [Erro /professor/dados]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno no servidor ao carregar os dados do professor." });
    }
});

router.get('/professor/minhas-listas', verificarProfessor, async (req, res) => {
    try {
        const contexto = await obterIdsContextoProfessor(req, req.query.activityId);
        if (contexto.error) {
            return res.status(contexto.status).json({ success: false, error: contexto.error });
        }
        res.json({ success: true, minhasListas: contexto.minhasListas });
    } catch (e) {
        console.error("❌ [Erro /professor/minhas-listas]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno ao carregar suas listas." });
    }
});

router.get('/professor/meus-exercicios', verificarProfessor, async (req, res) => {
    try {
        const contexto = await obterIdsContextoProfessor(req, req.query.activityId);
        if (contexto.error) {
            return res.status(contexto.status).json({ success: false, error: contexto.error });
        }
        const { meuId, crsAtual, idsExerciciosEmMinhasListas } = contexto;

        const docs = await Exercise.find({ authorId: meuId, isArchived: { $ne: true } })
            .select('_id title authorId authorName courseId folder isPublic timeLimit exerciseMode enableQualityWarnings')
            .sort({ _id: -1 })
            .lean();

        const meusExercicios = docs
            .filter(e => {
                if (!crsAtual) return true;
                if (String(e.courseId) === crsAtual) return true;
                if (idsExerciciosEmMinhasListas.has(String(e._id))) return true;
                return false;
            })
            .map(e => formatarExercicioResumo(e, true));

        res.json({ success: true, meusExercicios });
    } catch (e) {
        console.error("❌ [Erro /professor/meus-exercicios]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno ao carregar seus exercícios." });
    }
});

router.get('/professor/banco-exercicios', verificarProfessor, async (req, res) => {
    try {
        const contexto = await obterIdsContextoProfessor(req, req.query.activityId);
        if (contexto.error) {
            return res.status(contexto.status).json({ success: false, error: contexto.error });
        }
        const { meuId, crsAtual, idsExerciciosEmMinhasListas } = contexto;

        const docs = await Exercise.find({
            isArchived: { $ne: true },
            $or: [{ isPublic: { $ne: false } }, { authorId: meuId }]
        })
            .select('_id title authorId authorName courseId folder isPublic timeLimit exerciseMode enableQualityWarnings')
            .lean();

        const idsMeusExercicios = new Set();
        docs.forEach(e => {
            if (String(e.authorId) !== meuId) return;
            if (!crsAtual || String(e.courseId) === crsAtual || idsExerciciosEmMinhasListas.has(String(e._id))) {
                idsMeusExercicios.add(String(e._id));
            }
        });

        const bancoUniversalExercicios = docs
            .filter(e => !idsMeusExercicios.has(String(e._id)))
            .map(e => formatarExercicioResumo(e, true))
            .sort((a, b) => (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base' }));

        res.json({ success: true, bancoUniversalExercicios });
    } catch (e) {
        console.error("❌ [Erro /professor/banco-exercicios]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno ao carregar o banco de exercícios." });
    }
});

router.get('/professor/banco-listas', verificarProfessor, async (req, res) => {
    try {
        const contexto = await obterIdsContextoProfessor(req, req.query.activityId);
        if (contexto.error) {
            return res.status(contexto.status).json({ success: false, error: contexto.error });
        }
        const { meuId, idsMinhasListas } = contexto;

        const docs = await ExerciseList.find({
            $or: [{ isPublic: { $ne: false } }, { authorId: meuId }]
        })
            .select('_id title description authorId authorName courseId isPublic exercises')
            .lean();

        const bancoUniversalListas = docs
            .filter(l => !idsMinhasListas.has(String(l._id)))
            .sort((a, b) => (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base' }));

        res.json({ success: true, bancoUniversalListas });
    } catch (e) {
        console.error("❌ [Erro /professor/banco-listas]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno ao carregar o banco de listas." });
    }
});

async function obterDetalhesExercicioProfessor(req, res) {
    try {
        const { id } = req.params;
        if (!ehObjectIdValido(String(id))) {
            return res.status(400).json({ success: false, error: "ID de exercício inválido." });
        }

        const ex = await Exercise.findById(id).lean();
        if (!ex) {
            return res.status(404).json({ success: false, error: "Exercício não encontrado." });
        }

        const ctx = obterContextoAuth(req);
        const meuId = String(ctx.userId || 'preview_user');
        const mode = req.query.mode === 'edit' ? 'edit' : 'inspect';

        if (mode === 'edit') {
            if (meuId !== 'preview_user' && String(ex.authorId) !== meuId) {
                return res.status(403).json({
                    success: false,
                    error: "Sem permissão para editar este exercício."
                });
            }
            return res.json({
                success: true,
                exercicio: {
                    ...ex,
                    folder: normalizarPastaExercicio(ex.folder),
                    timeLimit: ex.timeLimit || DEFAULT_TIME_LIMIT_MS,
                    exerciseMode: normalizarModoExercicio(ex.exerciseMode),
                    templateCode: ex.templateCode || null,
                    functionSignature: ex.functionSignature || null,
                    floatPrecision: typeof ex.floatPrecision === 'number' ? ex.floatPrecision : 2,
                    enableQualityWarnings: ex.enableQualityWarnings !== false,
                    tests: Array.isArray(ex.tests) ? ex.tests : []
                }
            });
        }

        let permitido = ex.isPublic !== false || meuId === 'preview_user' || String(ex.authorId) === meuId;
        if (!permitido) {
            const emListaAcessivel = await ExerciseList.exists({
                exercises: ex._id,
                $or: [{ isPublic: { $ne: false } }, { authorId: meuId }]
            });
            if (emListaAcessivel) permitido = true;
        }
        if (!permitido && ctx.activityId) {
            const cfgAtual = await ActivityConfig.findOne({ activityId: ctx.activityId }).populate({ path: 'listId', select: 'exercises' }).lean();
            const idsVinculados = (cfgAtual?.listId?.exercises || []).map(itemId => String(itemId._id || itemId));
            if (idsVinculados.includes(String(ex._id))) permitido = true;
        }
        if (!permitido) {
            return res.status(403).json({
                success: false,
                error: "Sem permissão para visualizar este exercício privado."
            });
        }

        let testesPreview = [];
        if (Array.isArray(ex.tests) && ex.tests.length > 0) {
            const visiveis = ex.tests.filter(t => t && t.isVisible === true);
            testesPreview = visiveis.length > 0 ? visiveis.slice(0, 3) : [ex.tests[0]];
        }

        res.json({
            success: true,
            exercicio: {
                _id: ex._id,
                title: ex.title,
                description: ex.description || '',
                folder: normalizarPastaExercicio(ex.folder),
                authorId: ex.authorId,
                authorName: ex.authorName,
                isPublic: ex.isPublic,
                timeLimit: ex.timeLimit || DEFAULT_TIME_LIMIT_MS,
                exerciseMode: normalizarModoExercicio(ex.exerciseMode),
                templateCode: ex.templateCode || null,
                functionSignature: ex.functionSignature || null,
                floatPrecision: typeof ex.floatPrecision === 'number' ? ex.floatPrecision : 2,
                enableQualityWarnings: ex.enableQualityWarnings !== false,
                tests: testesPreview
            }
        });
    } catch (e) {
        console.error("❌ [Erro /professor/exercicios/:id]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno ao buscar os detalhes do exercício." });
    }
}

router.get('/professor/exercicios/:id', verificarProfessor, obterDetalhesExercicioProfessor);
router.get('/professor/exercicio/:id', verificarProfessor, obterDetalhesExercicioProfessor);

router.get('/professor/lista/:id/detalhes', verificarProfessor, async (req, res) => {
    try {
        const { id } = req.params;
        if (!ehObjectIdValido(String(id))) {
            return res.status(400).json({ success: false, error: "ID de lista inválido." });
        }

        const lista = await ExerciseList.findById(id)
            .populate({ path: 'exercises', select: '_id title description folder timeLimit exerciseMode' })
            .lean();
        if (!lista) {
            return res.status(404).json({ success: false, error: "Lista não encontrada." });
        }

        const ctx = obterContextoAuth(req);
        const meuId = String(ctx.userId || 'preview_user');
        if (lista.isPublic === false && meuId !== 'preview_user' && String(lista.authorId) !== meuId) {
            return res.status(403).json({
                success: false,
                error: "Sem permissão para visualizar esta lista privada."
            });
        }

        const exercises = Array.isArray(lista.exercises)
            ? lista.exercises.filter(Boolean).map(ex => ({
                _id: ex._id,
                title: ex.title,
                description: ex.description || '',
                folder: normalizarPastaExercicio(ex.folder),
                timeLimit: ex.timeLimit || DEFAULT_TIME_LIMIT_MS,
                exerciseMode: normalizarModoExercicio(ex.exerciseMode),
                weight: gradeService.obterPesoExercicio(lista.exerciseWeights, ex._id)
            }))
            : [];

        res.json({
            success: true,
            lista: {
                _id: lista._id,
                title: lista.title,
                description: lista.description || '',
                authorId: lista.authorId,
                authorName: lista.authorName,
                isPublic: lista.isPublic,
                exerciseWeights: gradeService.normalizarPesosLista(exercises.map(e => e._id), lista.exerciseWeights),
                exercises
            }
        });
    } catch (e) {
        console.error("❌ [Erro /professor/lista/:id/detalhes]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno ao carregar os exercícios da lista." });
    }
});

router.get('/professor/turma-metricas', verificarProfessor, async (req, res) => {
    try {
        const resolvido = resolverActivityIdProfessor(req, req.query.activityId);
        if (resolvido.error) {
            return res.status(resolvido.status).json({ success: false, error: resolvido.error });
        }
        const activityId = resolvido.activityId;
        if (!activityId) return res.status(400).json({ success: false, error: "activityId ausente." });

        const config = await ActivityConfig.findOne({ activityId })
            .select('listId ltiAgsContext')
            .populate({
                path: 'listId',
                select: '_id title exercises exerciseWeights',
                populate: { path: 'exercises', select: '_id title' }
            })
            .lean();

        if (!config || !config.listId) {
            return res.json({ success: false, semVinculo: true, message: "Vincule uma lista a esta atividade primeiro." });
        }

        const exercicios = config.listId.exercises || [];
        const exerciciosIds = exercicios.map(ex => String(ex._id));
        const exerciseWeights = gradeService.normalizarPesosLista(exerciciosIds, config.listId.exerciseWeights);
        const mapaExercicios = {};
        exercicios.forEach(ex => {
            mapaExercicios[String(ex._id)] = ex.title;
        });

        const [submissoes, studentGradesDocs] = await Promise.all([
            Submission.find({
                activityId,
                userId: { $nin: ['professor_test', 'preview_user'] }
            })
                .select('_id userId userName exerciseId status isAccepted executionTime codePath createdAt')
                .sort({ createdAt: -1 })
                .lean(),
            StudentListGrade.find({
                activityId,
                listId: config.listId._id
            }).lean()
        ]);

        const gradesByUser = {};
        studentGradesDocs.forEach(g => {
            gradesByUser[String(g.userId)] = g;
        });

        let totalGeralEnvios = 0;
        let totalGeralAceitos = 0;
        let somaTempoAceitos = 0;

        const metricasExercicios = exercicios.map(ex => {
            const subsEx = submissoes.filter(s => String(s.exerciseId) === String(ex._id));
            const totalEnvios = subsEx.length;
            const enviosAceitos = subsEx.filter(s => s.isAccepted).length;
            const alunosQueResolveram = new Set(subsEx.filter(s => s.isAccepted).map(s => s.userId)).size;
            const taxaAcerto = totalEnvios > 0 ? Math.round((enviosAceitos / totalEnvios) * 100) : 0;

            totalGeralEnvios += totalEnvios;
            totalGeralAceitos += enviosAceitos;

            return {
                exerciseId: ex._id,
                title: ex.title,
                weight: exerciseWeights[String(ex._id)] || 1,
                totalEnvios,
                enviosAceitos,
                alunosQueResolveram,
                taxaAcerto
            };
        });

        const alunosMap = {};
        const rankingPorExercicio = {};

        exercicios.forEach(ex => {
            const exId = String(ex._id);
            const subsEx = submissoes
                .filter(s => String(s.exerciseId) === exId && s.isAccepted)
                .sort((a, b) => {
                    if (a.executionTime !== b.executionTime) return a.executionTime - b.executionTime;
                    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
                });

            const mapa = {};
            subsEx.forEach(sub => {
                if (!mapa[sub.userId]) {
                    mapa[sub.userId] = {
                        userId: sub.userId,
                        userName: sub.userName || 'Aluno',
                        executionTime: sub.executionTime,
                        createdAt: sub.createdAt
                    };
                }
            });

            const ordenados = Object.values(mapa).sort((a, b) => {
                if (a.executionTime !== b.executionTime) return a.executionTime - b.executionTime;
                return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
            });

            rankingPorExercicio[exId] = {
                title: ex.title,
                lider: ordenados[0] || null,
                ranking: ordenados
            };
        });

        submissoes.forEach(sub => {
            if (!alunosMap[sub.userId]) {
                alunosMap[sub.userId] = {
                    userId: sub.userId,
                    userName: sub.userName || 'Aluno',
                    resolvidos: new Set(),
                    melhoresTemposPorEx: {},
                    submissoesAcertos: [],
                    submissoesErros: [],
                    submissoes: [],
                    ultimaAtividade: sub.createdAt
                };
            }

            const itemSub = {
                _id: sub._id,
                exerciseId: sub.exerciseId,
                exerciseTitle: mapaExercicios[String(sub.exerciseId)] || 'Exercício',
                status: sub.status,
                isAccepted: sub.isAccepted,
                executionTime: typeof sub.executionTime === 'number' ? sub.executionTime : 0,
                codePath: sub.codePath,
                createdAt: sub.createdAt
            };

            alunosMap[sub.userId].submissoes.push(itemSub);

            if (sub.isAccepted) {
                somaTempoAceitos += itemSub.executionTime;
                alunosMap[sub.userId].resolvidos.add(String(sub.exerciseId));
                alunosMap[sub.userId].submissoesAcertos.push(itemSub);

                const tempoAtual = typeof sub.executionTime === 'number' ? sub.executionTime : 0;
                if (
                    alunosMap[sub.userId].melhoresTemposPorEx[sub.exerciseId] === undefined ||
                    tempoAtual < alunosMap[sub.userId].melhoresTemposPorEx[sub.exerciseId]
                ) {
                    alunosMap[sub.userId].melhoresTemposPorEx[sub.exerciseId] = tempoAtual;
                }
            } else {
                alunosMap[sub.userId].submissoesErros.push(itemSub);
            }
        });

        // Garante inclusão de alunos que já receberam nota docente mesmo sem submissões registradas
        studentGradesDocs.forEach(g => {
            if (!alunosMap[g.userId]) {
                alunosMap[g.userId] = {
                    userId: g.userId,
                    userName: g.userName || 'Aluno',
                    resolvidos: new Set(),
                    melhoresTemposPorEx: {},
                    submissoesAcertos: [],
                    submissoesErros: [],
                    submissoes: [],
                    ultimaAtividade: g.updatedAt
                };
            }
        });

        const ranking = Object.values(alunosMap).map(aluno => {
            const somaTempos = Object.values(aluno.melhoresTemposPorEx).reduce((acc, t) => acc + t, 0);
            const tempoTotalMs = somaTempos < 10 ? Number(somaTempos.toFixed(2)) : (somaTempos < 100 ? Number(somaTempos.toFixed(1)) : Math.round(somaTempos));

            const gradeDoc = gradesByUser[String(aluno.userId)] || null;
            const exerciseGradesMap = {};
            if (gradeDoc && Array.isArray(gradeDoc.exerciseGrades)) {
                gradeDoc.exerciseGrades.forEach(entry => {
                    exerciseGradesMap[String(entry.exerciseId)] = {
                        grade: entry.grade,
                        feedback: entry.feedback || '',
                        gradedSubmissionId: entry.gradedSubmissionId || null,
                        gradedCodePath: entry.gradedCodePath || null,
                        gradedAt: entry.gradedAt || null
                    };
                });
            }
            const calc = gradeService.calcularNotaConsolidada(
                exerciciosIds,
                exerciseWeights,
                gradeDoc ? gradeDoc.exerciseGrades : []
            );

            return {
                userId: aluno.userId,
                userName: aluno.userName,
                totalResolvidos: aluno.resolvidos.size,
                tempoTotalMs,
                ultimaAtividade: aluno.ultimaAtividade,
                submissoesAcertos: aluno.submissoesAcertos,
                submissoesErros: aluno.submissoesErros,
                submissoes: aluno.submissoes,
                totalTentativas: aluno.submissoes.length,
                gradedCount: calc.gradedCount,
                consolidatedGrade: calc.consolidatedGrade,
                moodleSyncStatus: gradeDoc ? (gradeDoc.moodleSyncStatus || (calc.gradedCount > 0 ? 'pending' : 'none')) : 'none',
                lastSyncedAt: gradeDoc ? (gradeDoc.lastSyncedAt || null) : null,
                lastSyncError: gradeDoc ? (gradeDoc.lastSyncError || null) : null,
                exerciseGradesMap
            };
        }).sort((a, b) => {
            if (b.totalResolvidos !== a.totalResolvidos) return b.totalResolvidos - a.totalResolvidos;
            return a.tempoTotalMs - b.tempoTotalMs;
        });

        const taxaGeralAcertos = totalGeralEnvios > 0 ? Math.round((totalGeralAceitos / totalGeralEnvios) * 100) : 0;
        const mediaMs = totalGeralAceitos > 0 ? (somaTempoAceitos / totalGeralAceitos) : 0;
        const tempoMedioMs = mediaMs < 10 ? Number(mediaMs.toFixed(2)) : (mediaMs < 100 ? Number(mediaMs.toFixed(1)) : Math.round(mediaMs));

        const ltiAgsAvailable = Boolean(
            gradeService.extrairContextoAgsDoToken(res.locals?.token) ||
            gradeService.construirTokenAgsEfetivo(res.locals?.token, config.ltiAgsContext || req.session?.ltiAgsContext)
        );

        res.json({
            success: true,
            listId: String(config.listId._id),
            listTitle: config.listId.title || '',
            exerciseWeights,
            ltiAgsAvailable,
            totalExercicios: exercicios.length,
            metricasExercicios,
            taxaGeralAcertos,
            tempoMedioMs,
            ranking,
            rankingPorExercicio,
            maxSubmissionHistory: minioService.MAX_SUBMISSION_HISTORY
        });
    } catch (e) {
        console.error("Erro nas métricas:", e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno no servidor ao carregar métricas da turma." });
    }
});

// Salva/atualiza pesos por exercício na lista vinculada e recalcula notas consolidadas
router.put('/professor/lists/:listId/weights', verificarProfessor, async (req, res) => {
    try {
        const { listId } = req.params;
        if (!ehObjectIdValido(String(listId))) {
            return res.status(400).json({ success: false, error: "ID de lista inválido." });
        }

        const resolvido = resolverActivityIdProfessor(req, req.body.activityId || req.query.activityId);
        if (resolvido.error) {
            return res.status(resolvido.status).json({ success: false, error: resolvido.error });
        }
        const activityId = resolvido.activityId;
        const ctx = obterContextoAuth(req);
        const meuId = String(ctx.userId || 'preview_user');

        const lista = await ExerciseList.findById(listId);
        if (!lista) {
            return res.status(404).json({ success: false, error: "Lista não encontrada." });
        }

        const ehAutor = meuId === 'preview_user' || String(lista.authorId) === meuId;
        const ehListaVinculadaAtiv = activityId
            ? await ActivityConfig.exists({ activityId, listId: lista._id })
            : false;

        if (!ehAutor && !ehListaVinculadaAtiv) {
            return res.status(403).json({ success: false, error: "Sem permissão para alterar pesos desta lista." });
        }

        const exerciseIds = (lista.exercises || []).map(id => String(id._id || id));
        const pesosNorm = gradeService.normalizarPesosLista(exerciseIds, req.body.exerciseWeights);

        lista.exerciseWeights = pesosNorm;
        lista.markModified('exerciseWeights');
        lista.updatedAt = new Date();
        await lista.save();

        let updatedStudents = 0;
        let useGradingSystemFinal = false;
        if (activityId) {
            updatedStudents = await gradeService.recalcularNotasLista({
                activityId,
                listId: lista._id,
                exerciseIds,
                exerciseWeights: pesosNorm
            });
            if (req.body?.useGradingSystem !== false) {
                await ActivityConfig.updateOne(
                    { activityId },
                    { $set: { useGradingSystem: true, updatedAt: new Date() } }
                );
                useGradingSystemFinal = true;
            }
        }

        return res.json({
            success: true,
            listId: String(lista._id),
            exerciseWeights: pesosNorm,
            updatedStudents,
            ...(activityId ? { useGradingSystem: useGradingSystemFinal } : {})
        });
    } catch (e) {
        console.error("❌ [Erro PUT /professor/lists/:listId/weights]:", e?.message || e);
        return res.status(500).json({ success: false, error: "Erro interno ao salvar pesos da lista." });
    }
});

// Atribui nota e observação do professor para um exercício de um aluno (e opcionalmente envia ao Moodle)
router.post('/professor/lists/:listId/grades/exercise', verificarProfessor, async (req, res) => {
    try {
        const { listId } = req.params;
        if (!ehObjectIdValido(String(listId))) {
            return res.status(400).json({ success: false, error: "ID de lista inválido." });
        }

        const resolvido = resolverActivityIdProfessor(req, req.body.activityId || req.query.activityId);
        if (resolvido.error) {
            return res.status(resolvido.status).json({ success: false, error: resolvido.error });
        }
        const activityId = resolvido.activityId;
        if (!activityId) {
            return res.status(400).json({ success: false, error: "activityId ausente." });
        }

        const { studentId, studentName, exerciseId, grade, feedback, syncNow, submissionId } = req.body;
        if (!studentId) {
            return res.status(400).json({ success: false, error: "studentId ausente." });
        }
        if (!exerciseId || !ehObjectIdValido(String(exerciseId))) {
            return res.status(400).json({ success: false, error: "exerciseId inválido." });
        }

        const numericGrade = Number(grade);
        if (!Number.isFinite(numericGrade) || numericGrade < 0 || numericGrade > 10) {
            return res.status(400).json({ success: false, error: "A nota do exercício deve estar entre 0 e 10." });
        }

        const lista = await ExerciseList.findById(listId).select('_id title exercises exerciseWeights').lean();
        if (!lista) {
            return res.status(404).json({ success: false, error: "Lista não encontrada." });
        }

        const exerciseIds = (lista.exercises || []).map(id => String(id._id || id));
        if (!exerciseIds.includes(String(exerciseId))) {
            return res.status(400).json({ success: false, error: "Este exercício não pertence à lista selecionada." });
        }

        const ctx = obterContextoAuth(req);
        const notaArredondada = Math.round(numericGrade * 100) / 100;
        const feedbackLimpo = typeof feedback === 'string' ? feedback.trim().slice(0, 2000) : '';

        let gradeDoc = await StudentListGrade.findOne({
            activityId,
            listId: lista._id,
            userId: String(studentId)
        });

        if (!gradeDoc) {
            gradeDoc = new StudentListGrade({
                activityId,
                listId: lista._id,
                courseId: ctx.courseId || null,
                userId: String(studentId),
                userName: String(studentName || 'Aluno'),
                exerciseGrades: []
            });
        } else if (studentName) {
            gradeDoc.userName = String(studentName);
        }

        let pinnedSub = null;
        if (submissionId && ehObjectIdValido(String(submissionId))) {
            pinnedSub = await Submission.findOne({
                _id: submissionId,
                userId: String(studentId),
                activityId,
                exerciseId: String(exerciseId)
            }).select('_id codePath').lean();
        }
        if (!pinnedSub) {
            pinnedSub = await Submission.findOne({
                userId: String(studentId),
                activityId,
                exerciseId: String(exerciseId)
            }).sort({ createdAt: -1 }).select('_id codePath').lean();
        }

        const existingIdx = gradeDoc.exerciseGrades.findIndex(g => String(g.exerciseId) === String(exerciseId));
        const novaEntrada = {
            exerciseId: String(exerciseId),
            grade: notaArredondada,
            feedback: feedbackLimpo,
            gradedSubmissionId: pinnedSub ? String(pinnedSub._id) : null,
            gradedCodePath: pinnedSub?.codePath || null,
            gradedBy: String(ctx.userId || 'professor'),
            gradedAt: new Date()
        };
        if (existingIdx !== -1) {
            gradeDoc.exerciseGrades[existingIdx] = novaEntrada;
        } else {
            gradeDoc.exerciseGrades.push(novaEntrada);
        }

        const weights = gradeService.normalizarPesosLista(exerciseIds, lista.exerciseWeights);
        const calc = gradeService.calcularNotaConsolidada(exerciseIds, weights, gradeDoc.exerciseGrades);

        gradeDoc.consolidatedGrade = calc.consolidatedGrade;
        gradeDoc.gradedCount = calc.gradedCount;
        gradeDoc.totalExercises = calc.totalExercises;
        gradeDoc.moodleSyncStatus = 'pending';
        gradeDoc.lastSyncError = null;
        gradeDoc.updatedAt = new Date();
        await gradeDoc.save();

        let syncResult = null;
        if (syncNow === true || syncNow === 'true') {
            const actCfg = await ActivityConfig.findOne({ activityId }).select('ltiAgsContext').lean();
            syncResult = await gradeService.publicarNotaMoodleLti({
                ltiProvider: lti,
                idtoken: res.locals?.token,
                fallbackAgsContext: gradeDoc.ltiContext || actCfg?.ltiAgsContext || req.session?.ltiAgsContext,
                studentId: gradeDoc.userId,
                scoreGiven: gradeDoc.consolidatedGrade,
                listTitle: lista.title,
                listId: String(lista._id),
                comment: feedbackLimpo
            });

            if (syncResult.ok) {
                gradeDoc.moodleSyncStatus = 'synced';
                gradeDoc.lastSyncedGrade = gradeDoc.consolidatedGrade;
                gradeDoc.lastSyncedAt = new Date();
                gradeDoc.lastSyncError = null;
            } else {
                gradeDoc.lastSyncError = syncResult.reason || 'Falha ao enviar ao Moodle.';
                console.warn('[LTI AGS] grade/exercise sync não enviado:', JSON.stringify({
                    activityId,
                    studentId: gradeDoc.userId,
                    hasLiveToken: Boolean(res.locals?.token),
                    liveEndpoint: res.locals?.token?.platformContext?.endpoint || null,
                    hasFallback: Boolean(gradeDoc.ltiContext || actCfg?.ltiAgsContext || req.session?.ltiAgsContext),
                    reason: syncResult.reason || null
                }));
            }
            await gradeDoc.save();
        }

        return res.json({
            success: true,
            studentGrade: {
                userId: gradeDoc.userId,
                userName: gradeDoc.userName,
                consolidatedGrade: gradeDoc.consolidatedGrade,
                gradedCount: gradeDoc.gradedCount,
                totalExercises: gradeDoc.totalExercises,
                moodleSyncStatus: gradeDoc.moodleSyncStatus,
                lastSyncedAt: gradeDoc.lastSyncedAt,
                lastSyncError: gradeDoc.lastSyncError,
                exerciseGrades: gradeDoc.exerciseGrades
            },
            syncResult
        });
    } catch (e) {
        console.error("❌ [Erro POST /professor/lists/:listId/grades/exercise]:", e?.message || e);
        return res.status(500).json({ success: false, error: "Erro interno ao salvar nota do exercício." });
    }
});

// Sincronização individual ou em lote das notas consolidadas com o Moodle via LTI 1.3 AGS
router.post('/professor/lists/:listId/grades/sync', verificarProfessor, async (req, res) => {
    try {
        const { listId } = req.params;
        if (!ehObjectIdValido(String(listId))) {
            return res.status(400).json({ success: false, error: "ID de lista inválido." });
        }

        const resolvido = resolverActivityIdProfessor(req, req.body.activityId || req.query.activityId);
        if (resolvido.error) {
            return res.status(resolvido.status).json({ success: false, error: resolvido.error });
        }
        const activityId = resolvido.activityId;
        if (!activityId) {
            return res.status(400).json({ success: false, error: "activityId ausente." });
        }

        const { studentIds, syncAll } = req.body || {};
        const lista = await ExerciseList.findById(listId).select('_id title exercises exerciseWeights').lean();
        if (!lista) {
            return res.status(404).json({ success: false, error: "Lista não encontrada." });
        }

        const filtro = {
            activityId,
            listId: lista._id,
            consolidatedGrade: { $ne: null }
        };

        if (syncAll === true) {
            filtro.moodleSyncStatus = 'pending';
        } else if (Array.isArray(studentIds) && studentIds.length > 0) {
            filtro.userId = { $in: studentIds.map(id => String(id)) };
        } else {
            return res.status(400).json({
                success: false,
                error: "Informe studentIds ou syncAll: true para sincronizar notas com o Moodle."
            });
        }

        const gradeDocs = await StudentListGrade.find(filtro);
        const actCfg = await ActivityConfig.findOne({ activityId }).select('ltiAgsContext').lean();
        const fallbackGlobal = actCfg?.ltiAgsContext || req.session?.ltiAgsContext || null;

        let syncedCount = 0;
        let failedCount = 0;
        let skippedCount = 0;
        const results = [];

        for (const doc of gradeDocs) {
            const pubRes = await gradeService.publicarNotaMoodleLti({
                ltiProvider: lti,
                idtoken: res.locals?.token,
                fallbackAgsContext: doc.ltiContext || fallbackGlobal,
                studentId: doc.userId,
                scoreGiven: doc.consolidatedGrade,
                listTitle: lista.title,
                listId: String(lista._id)
            });

            if (pubRes.ok) {
                syncedCount++;
                doc.moodleSyncStatus = 'synced';
                doc.lastSyncedGrade = doc.consolidatedGrade;
                doc.lastSyncedAt = new Date();
                doc.lastSyncError = null;
                await doc.save();
                results.push({
                    userId: doc.userId,
                    userName: doc.userName,
                    status: 'synced',
                    scoreGiven: doc.consolidatedGrade
                });
            } else {
                console.warn('[LTI AGS] grade/sync não enviado:', JSON.stringify({
                    activityId,
                    studentId: doc.userId,
                    hasLiveToken: Boolean(res.locals?.token),
                    liveEndpoint: res.locals?.token?.platformContext?.endpoint || null,
                    hasFallback: Boolean(doc.ltiContext || fallbackGlobal),
                    skipped: Boolean(pubRes.skipped),
                    reason: pubRes.reason || null
                }));
                if (pubRes.skipped) {
                    skippedCount++;
                    doc.lastSyncError = pubRes.reason || null;
                    await doc.save();
                    results.push({
                        userId: doc.userId,
                        userName: doc.userName,
                        status: 'skipped',
                        reason: pubRes.reason
                    });
                } else {
                    failedCount++;
                    doc.lastSyncError = pubRes.reason || 'Erro ao enviar nota.';
                    await doc.save();
                    results.push({
                        userId: doc.userId,
                        userName: doc.userName,
                        status: 'failed',
                        reason: pubRes.reason
                    });
                }
            }
        }

        return res.json({
            success: true,
            totalRequested: gradeDocs.length,
            syncedCount,
            failedCount,
            skippedCount,
            results
        });
    } catch (e) {
        console.error("❌ [Erro POST /professor/lists/:listId/grades/sync]:", e?.message || e);
        return res.status(500).json({ success: false, error: "Erro interno ao sincronizar notas com o Moodle." });
    }
});

// Importação individual com nome limpo e checagem de colisão
router.post('/professor/exercicio/importar', verificarProfessor, async (req, res) => {
    try {
        const { exerciseId, customTitle } = req.body;
        const ctx = obterContextoAuth(req);
        const meuId = String(ctx.userId || 'preview_user');
        const meuNome = ctx.userName || 'Professor';

        if (!exerciseId || !ehObjectIdValido(String(exerciseId))) {
            return res.status(400).json({ success: false, error: "ID de exercício inválido." });
        }

        const exOriginal = await Exercise.findById(exerciseId)
            .select('_id title description tests folder isPublic authorId timeLimit exerciseMode templateCode functionSignature floatPrecision enableQualityWarnings')
            .lean();
        if (!exOriginal) {
            return res.status(404).json({ success: false, error: "Exercício não encontrado." });
        }

        if (exOriginal.isPublic === false && meuId !== 'preview_user' && String(exOriginal.authorId) !== meuId) {
            return res.status(403).json({
                success: false,
                error: "Sem permissão para importar um exercício privado de outro docente."
            });
        }

        const tituloDesejado = (customTitle || exOriginal.title).trim();
        const filtroCurso = construirFiltroDisciplina(ctx.courseId);

        const exJaExiste = await Exercise.exists({
            title: tituloDesejado,
            authorId: meuId,
            ...filtroCurso,
            isArchived: { $ne: true }
        });

        if (exJaExiste && !customTitle) {
            return res.json({
                success: false,
                requiresNewTitle: true,
                currentTitle: exOriginal.title
            });
        }

        if (exJaExiste && customTitle) {
            return res.status(400).json({
                success: false,
                error: `Você já possui um exercício chamado "${tituloDesejado}" nesta disciplina. Escolha outro nome.`
            });
        }

        const novoExercicio = await Exercise.create({
            title: tituloDesejado,
            description: exOriginal.description,
            tests: exOriginal.tests,
            authorId: meuId,
            authorName: meuNome,
            courseId: ctx.courseId || null,
            folder: normalizarPastaExercicio(exOriginal.folder),
            isPublic: false,
            timeLimit: exOriginal.timeLimit || DEFAULT_TIME_LIMIT_MS,
            exerciseMode: normalizarModoExercicio(exOriginal.exerciseMode),
            templateCode: exOriginal.templateCode || null,
            functionSignature: exOriginal.functionSignature || null,
            floatPrecision: typeof exOriginal.floatPrecision === 'number' ? exOriginal.floatPrecision : 2,
            enableQualityWarnings: exOriginal.enableQualityWarnings !== false
        });

        res.json({ success: true, exercicio: formatarExercicioResumo(novoExercicio, true) });
    } catch (e) {
        console.error("❌ [Erro /professor/exercicio/importar]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno no servidor ao importar o exercício." });
    }
});

// Importação de lista com clonagem profunda e verificação de conflitos na lista e nos exercícios
router.post('/professor/lista/importar', verificarProfessor, async (req, res) => {
    try {
        const { listId, customTitle, exerciseTitles } = req.body;
        const ctx = obterContextoAuth(req);
        const meuId = String(ctx.userId || 'preview_user');
        const meuNome = ctx.userName || 'Professor';
        const filtroCurso = construirFiltroDisciplina(ctx.courseId);

        if (!listId || !ehObjectIdValido(String(listId))) {
            return res.status(400).json({ success: false, error: "ID de lista inválido." });
        }

        const listaOriginal = await ExerciseList.findById(listId)
            .select('_id title description authorId isPublic exercises')
            .populate({
                path: 'exercises',
                select: '_id title description tests folder timeLimit exerciseMode templateCode functionSignature floatPrecision enableQualityWarnings'
            })
            .lean();
        if (!listaOriginal) {
            return res.status(404).json({ success: false, error: "Lista não encontrada." });
        }

        if (listaOriginal.isPublic === false && meuId !== 'preview_user' && String(listaOriginal.authorId) !== meuId) {
            return res.status(403).json({
                success: false,
                error: "Sem permissão para importar uma lista privada de outro docente."
            });
        }

        const tituloListaDesejado = (customTitle || listaOriginal.title).trim();

        const listaJaExiste = await ExerciseList.exists({ title: tituloListaDesejado, authorId: meuId, ...filtroCurso });
        const listConflict = !!(listaJaExiste && !customTitle);

        if (listaJaExiste && customTitle) {
            return res.status(400).json({
                success: false,
                error: `Você já possui uma lista chamada "${tituloListaDesejado}" nesta disciplina. Escolha outro título.`
            });
        }

        const mapaTitulosEx = exerciseTitles || {};
        const exerciciosComConflito = [];

        for (const exOriginal of listaOriginal.exercises) {
            if (!exOriginal) continue;
            const tituloFinalEx = (mapaTitulosEx[exOriginal._id] || exOriginal.title).trim();

            const exExiste = await Exercise.exists({
                title: tituloFinalEx,
                authorId: meuId,
                ...filtroCurso,
                isArchived: { $ne: true }
            });

            if (exExiste && !mapaTitulosEx[exOriginal._id]) {
                exerciciosComConflito.push({
                    id: String(exOriginal._id),
                    title: exOriginal.title
                });
            }
        }

        if (listConflict || exerciciosComConflito.length > 0) {
            return res.json({
                success: false,
                requiresConflictResolution: true,
                listConflict,
                currentListTitle: listaOriginal.title,
                conflictingExercises: exerciciosComConflito,
                customTitle: customTitle || null
            });
        }

        const novosIdsExercicios = [];
        for (const exOriginal of listaOriginal.exercises) {
            if (!exOriginal) continue;
            const tituloFinalEx = (mapaTitulosEx[exOriginal._id] || exOriginal.title).trim();
            const pastaOrig = typeof exOriginal.folder === 'string' ? exOriginal.folder.trim() : '';
            const pastaDestino = (!pastaOrig || pastaOrig.toLowerCase() === 'outros')
                ? tituloListaDesejado
                : pastaOrig;

            const novoExercicio = await Exercise.create({
                title: tituloFinalEx,
                description: exOriginal.description,
                tests: exOriginal.tests,
                authorId: meuId,
                authorName: meuNome,
                courseId: ctx.courseId || null,
                folder: normalizarPastaExercicio(pastaDestino),
                isPublic: false,
                timeLimit: exOriginal.timeLimit || DEFAULT_TIME_LIMIT_MS,
                exerciseMode: normalizarModoExercicio(exOriginal.exerciseMode),
                templateCode: exOriginal.templateCode || null,
                functionSignature: exOriginal.functionSignature || null,
                floatPrecision: typeof exOriginal.floatPrecision === 'number' ? exOriginal.floatPrecision : 2,
                enableQualityWarnings: exOriginal.enableQualityWarnings !== false
            });

            novosIdsExercicios.push(novoExercicio._id);
        }

        const novaLista = await ExerciseList.create({
            title: tituloListaDesejado,
            description: listaOriginal.description || '',
            authorId: meuId,
            authorName: meuNome,
            courseId: ctx.courseId || null,
            exercises: novosIdsExercicios,
            isPublic: false
        });

        res.json({ success: true, lista: novaLista });
    } catch (e) {
        console.error("❌ [Erro /professor/lista/importar]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno no servidor ao importar a lista." });
    }
});

// Rota para desvincular uma atividade de uma lista, removendo todos os dados relacionados
router.post('/atividade/desvincular', verificarProfessor, async (req, res) => {
    try {
        const resolvido = resolverActivityIdProfessor(req, req.body.activityId);
        if (resolvido.error) {
            return res.status(resolvido.status).json({ success: false, error: resolvido.error });
        }
        const activityId = resolvido.activityId;
        if (!activityId) {
            return res.status(400).json({ success: false, error: "activityId ausente." });
        }

        await ActivityConfig.findOneAndUpdate(
            { activityId },
            { $unset: { listId: "" }, updatedAt: new Date() }
        );

        await ActivityAttempt.deleteMany({ activityId });
        await Submission.deleteMany({ activityId });
        await AiHintUsage.deleteMany({ activityId });
        await StudentListGrade.deleteMany({ activityId });
        await minioService.limparArquivosAtividade(activityId);

        res.json({ success: true });
    } catch (e) {
        console.error("❌ [Erro /atividade/desvincular]:", e?.message || e);
        res.status(500).json({ success: false, error: "Ocorreu um erro interno no servidor ao desvincular a atividade." });
    }
});

async function carregarSubmissaoProfessor(req, res, params) {
    try {
        const { codePath, submissionId } = params || {};
        if (!codePath && !submissionId) {
            return res.status(400).json({ success: false, error: "codePath ou submissionId ausente." });
        }

        const ctx = obterContextoAuth(req);
        let sub = null;

        if (submissionId) {
            if (!ehObjectIdValido(String(submissionId))) {
                return res.status(400).json({ success: false, error: "submissionId inválido." });
            }
            sub = await Submission.findById(submissionId)
                .select('_id activityId codePath logPath status executionTime percentage compilationDetails qualityWarnings')
                .lean();
        } else if (codePath && typeof codePath === 'string') {
            sub = await Submission.findOne({ codePath })
                .select('_id activityId codePath logPath status executionTime percentage compilationDetails qualityWarnings')
                .lean();
        }

        // Nunca permite leitura arbitrária do MinIO sem documento Submission correspondente
        if (!sub || !sub.codePath) {
            return res.status(404).json({ success: false, error: "Submissão não encontrada." });
        }

        // Restringe estritamente à atividade autenticada via LTI do professor
        if (ctx.activityId && String(sub.activityId) !== String(ctx.activityId) && String(sub.activityId) !== String(ctx.rawActivityId)) {
            return res.status(403).json({
                success: false,
                error: "Sem permissão para acessar submissões de outra atividade."
            });
        }

        const caminhoArquivo = sub.codePath;
        const caminhoLog = sub.logPath;

        let code = '// Código não disponível.';
        try {
            if (caminhoArquivo && caminhoArquivo !== 'preview') {
                code = await minioService.lerArquivoPorPath(caminhoArquivo);
            }
        } catch (err) {
            console.error("[MinIO] Erro ao carregar código:", err.message);
            code = '// Arquivo de código não localizado no armazenamento.';
        }

        let logResultado = null;
        const targetLog = caminhoLog || (caminhoArquivo && caminhoArquivo !== 'preview' ? caminhoArquivo.replace(/\.c$/, '.json') : null);
        try {
            if (targetLog && targetLog !== 'preview') {
                const rawLog = await minioService.lerArquivoPorPath(targetLog);
                logResultado = JSON.parse(rawLog);
                if (logResultado && !Array.isArray(logResultado.qualityWarnings)) {
                    logResultado.qualityWarnings = Array.isArray(sub.qualityWarnings) ? sub.qualityWarnings : [];
                }
                if (logResultado && (logResultado.status === 'Time Limit' || logResultado.status === 'Output Limit Exceeded')) {
                    delete logResultado.input;
                    delete logResultado.got;
                    delete logResultado.expected;
                    delete logResultado.testIndex;
                }
            }
        } catch (err) {
            logResultado = {
                status: sub.status,
                executionTime: sub.executionTime,
                percentage: sub.percentage || 0,
                details: sub.compilationDetails || '',
                didacticHint: null,
                qualityWarnings: Array.isArray(sub.qualityWarnings) ? sub.qualityWarnings : []
            };
        }

        return res.json({
            success: true,
            code,
            resultado: logResultado
        });
    } catch (err) {
        console.error("[DEBUG] Erro MinIO:", err.message);
        return res.status(500).json({ success: false, error: "Erro interno ao carregar submissão.", code: null });
    }
}

router.post('/professor/submissao-codigo', verificarProfessor, async (req, res) => {
    return carregarSubmissaoProfessor(req, res, req.body);
});

router.get('/professor/submissao-codigo', verificarProfessor, async (req, res) => {
    return carregarSubmissaoProfessor(req, res, req.query);
});

router.post('/professor/gerar-testes-ia', verificarProfessor, async (req, res) => {
    const hardTimeoutMs = aiQueueService.getHardTimeoutMs();
    if (typeof req.setTimeout === 'function') req.setTimeout(hardTimeoutMs + 15000);
    if (typeof res.setTimeout === 'function') res.setTimeout(hardTimeoutMs + 15000);

    const ctx = obterContextoAuth(req);
    const professorUserId = String(ctx.userId || 'preview_user');

    const {
        titulo,
        descricao,
        exerciseMode,
        templateCode,
        assinatura,
        functionSignature,
        quantidade,
        loteIndex,
        focoLote,
        casosExistentes,
        floatPrecision
    } = req.body || {};

    const tituloStr = typeof titulo === 'string' ? titulo.trim() : '';
    const descStr = typeof descricao === 'string' ? descricao.trim() : '';

    if (!tituloStr || !descStr) {
        return res.status(400).json({
            success: false,
            error: 'Informe o título e a descrição do exercício antes de gerar casos de teste com IA.'
        });
    }

    const qtd = Math.min(Math.max(parseInt(quantidade, 10) || 5, 1), 5);
    const casosNormalizados = Array.isArray(casosExistentes)
        ? casosExistentes
            .filter(c => c && typeof c === 'object')
            .map(c => ({
                input: String(c.input !== undefined && c.input !== null ? c.input : (c.entrada || '')),
                output: String(c.output !== undefined && c.output !== null ? c.output : (c.saida || ''))
            }))
        : [];

    try {
        const statusOllama = await aiService.getQuotaStatus();
        if (!statusOllama.available) {
            const queue = aiQueueService.getQueueSummary();
            return res.status(503).json({
                success: false,
                error: 'O serviço local de IA (Ollama) está offline ou o modelo configurado não está disponível.',
                quota: { ...statusOllama, ...queue, queue }
            });
        }

        const dadosLote = {
            titulo: tituloStr,
            descricao: descStr,
            exerciseMode: normalizarModoExercicio(exerciseMode),
            templateCode: typeof templateCode === 'string' ? templateCode : '',
            assinatura: typeof assinatura === 'string' ? assinatura : '',
            functionSignature: typeof functionSignature === 'string' ? functionSignature : '',
            quantidade: qtd,
            loteIndex: parseInt(loteIndex, 10) || 0,
            focoLote: typeof focoLote === 'string' ? focoLote : '',
            casosExistentes: casosNormalizados,
            floatPrecision: typeof floatPrecision === 'number' ? floatPrecision : (parseInt(floatPrecision, 10) || 2)
        };

        const filaInfo = aiQueueService.enqueueJob({
            userId: professorUserId,
            isProfessor: true,
            priority: 'high',
            jobType: 'professor_tests',
            executor: async ({ signal, timeoutMs }) => {
                const casosGerados = await aiService.gerarCasosTesteIA(dadosLote, { signal, timeoutMs });
                return { testes: casosGerados };
            }
        });

        const queueSummary = aiQueueService.getQueueSummary();
        return res.status(202).json({
            success: true,
            queued: filaInfo.status === 'queued',
            jobId: filaInfo.jobId,
            status: filaInfo.status,
            position: filaInfo.position,
            totalInQueue: filaInfo.totalInQueue,
            quota: { ...statusOllama, ...queueSummary, queue: queueSummary }
        });
    } catch (err) {
        const quota = await aiService.getQuotaStatus();
        const queue = aiQueueService.getQueueSummary();
        console.error('❌ [Erro /professor/gerar-testes-ia]:', err?.message || err);
        return res.status(500).json({
            success: false,
            error: 'Não foi possível enfileirar a geração de casos de teste com IA no momento.',
            quota: { ...quota, ...queue, queue }
        });
    }
});

router.post('/professor/gerar-lista-ia', verificarProfessor, async (req, res) => {
    const ollamaTimeoutMs = aiService.getOllamaTimeoutMs();
    if (typeof req.setTimeout === 'function') req.setTimeout(ollamaTimeoutMs + 15000);
    if (typeof res.setTimeout === 'function') res.setTimeout(ollamaTimeoutMs + 15000);

    const { titulo, assunto, quantidade } = req.body || {};
    const tituloStr = typeof titulo === 'string' ? titulo.trim() : '';
    const assuntoStr = typeof assunto === 'string' ? assunto.trim() : '';
    const qtd = Math.min(Math.max(parseInt(quantidade, 10) || 5, 1), 20);

    if (!tituloStr) {
        return res.status(400).json({
            success: false,
            error: 'Informe o título da lista antes de gerar com IA.'
        });
    }
    if (!assuntoStr) {
        return res.status(400).json({
            success: false,
            error: 'Informe o assunto/conteúdo da lista antes de gerar com IA.'
        });
    }

    try {
        const listaGerada = await aiService.gerarListaExerciciosIA({
            titulo: tituloStr,
            assunto: assuntoStr,
            quantidadeExercicios: qtd,
            quantidadeTestesPorExercicio: 10
        });

        const quota = await aiService.getQuotaStatus();
        return res.json({
            success: true,
            listaGerada,
            quota
        });
    } catch (err) {
        const quota = await aiService.getQuotaStatus();
        if (err && err.code === 'AI_TIMEOUT') {
            return res.status(504).json({
                success: false,
                error: 'A geração da lista excedeu o tempo limite local (3 minutos). Tente reduzir a quantidade de exercícios.',
                quota
            });
        }
        if (err && err.code === 'AI_OFFLINE') {
            return res.status(503).json({
                success: false,
                error: 'O serviço local de IA (Ollama) está offline. Verifique se o Ollama está em execução ou copie o prompt.',
                quota
            });
        }
        console.error('❌ [Erro /professor/gerar-lista-ia]:', err?.message || err);
        return res.status(500).json({
            success: false,
            error: 'Não foi possível gerar a lista com IA no momento. Tente novamente ou utilize a opção de copiar o prompt.',
            quota
        });
    }
});

module.exports = router;