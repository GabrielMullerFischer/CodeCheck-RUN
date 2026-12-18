const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { rateLimit } = require('express-rate-limit');

const minioService = require('../services/minioService');
const judgeService = require('../services/judgeService');
const infraHealth = require('../services/infraHealthService');
const aiService = require('../services/aiService');
const aiQueueService = require('../services/aiQueueService');
const ActivityConfig = require('../models/ActivityConfig');
const ExerciseList = require('../models/ExerciseList');
const Exercise = require('../models/Exercise');
const Submission = require('../models/Submission');
const ActivityAttempt = require('../models/ActivityAttempt');
const StudentListGrade = require('../models/StudentListGrade');

const MAX_TIME_LIMIT_MS = parseInt(process.env.MAX_EXECUTION_TIME_LIMIT_MS, 10) || 120000;
const DEFAULT_TIME_LIMIT_MS = parseInt(process.env.DEFAULT_TIME_LIMIT_MS || process.env.DEFAULT_EXECUTION_TIME_LIMIT_MS, 10) || 5000;
// Limite máximo suportado pelo buffer de argumentos do kernel Linux / K8s Exec: 100.000 caracteres (~100 KB)
const MAX_CODE_CHARS = Math.min(Math.max(parseInt(process.env.MAX_CODE_CHARS, 10) || 100000, 1000), 100000);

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

function pertenceMesmaAtividade(candidateId, ctx) {
    if (!candidateId || candidateId === 'preview') return true;
    const cand = String(candidateId);
    if (ctx.activityId && cand === String(ctx.activityId)) return true;
    if (ctx.rawActivityId && cand === String(ctx.rawActivityId)) return true;
    return false;
}

function ehObjectIdValido(id) {
    return typeof id === 'string' && /^[a-fA-F0-9]{24}$/.test(id);
}

// Rate limit: 10 submissões/execuções por minuto por aluno/IP
const submitLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { keyGeneratorIpFallback: false },
    keyGenerator: (req) => {
        return req.auth?.userId || req.session?.userId || req.ip;
    },
    skip: (req) => {
        return req.auth ? req.auth.isProfessor === true : req.session?.isProfessor === true;
    },
    message: {
        error: "Limite de submissões excedido. Você pode realizar no máximo 10 submissões por minuto. Aguarde um instante antes de tentar novamente."
    }
});

// Rate limit: 30 salvamentos de rascunho por minuto por aluno/IP
const draftLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { keyGeneratorIpFallback: false },
    keyGenerator: (req) => {
        return req.auth?.userId || req.session?.userId || req.ip;
    },
    skip: (req) => {
        return req.auth ? req.auth.isProfessor === true : req.session?.isProfessor === true;
    },
    message: {
        error: "Muitas requisições de salvamento de rascunho. Aguarde alguns segundos."
    }
});

function gerarDicaDidatica(status, details, got, warnings, exerciseMode = 'main_default', qualityWarnings = []) {
    if (status === 'Accepted') return null;
    if (status === 'Accepted with Warnings') {
        const listaAvisos = Array.isArray(qualityWarnings) ? qualityWarnings : [];
        if (listaAvisos.length > 0) {
            const vistos = new Set();
            const partes = [];
            for (const aviso of listaAvisos) {
                if (!aviso || typeof aviso !== 'object') continue;
                const hint = String(aviso.didacticHint || judgeService.obterDicaAvisoQualidade(aviso.rule) || '').trim();
                if (!hint) continue;
                const prefixo = (typeof aviso.line === 'number' && Number.isFinite(aviso.line))
                    ? `Linha ${aviso.line}: `
                    : '';
                const texto = `${prefixo}${hint}`;
                if (!vistos.has(texto)) {
                    vistos.add(texto);
                    partes.push(texto);
                }
            }
            if (partes.length > 0) {
                return partes.join('\n');
            }
        }
        return 'Todos os testes passaram, mas a submissão ainda não foi aceita. Revise os avisos destacados acima.';
    }
    const txt = `${details || ''} ${warnings || ''} ${got || ''}`;
    const modo = (exerciseMode === 'main_custom' || exerciseMode === 'function') ? exerciseMode : 'main_default';

    if (status === 'Output Limit Exceeded' || /Saída truncada ao atingir o limite de 256 KiB|Saída truncada em 256 KiB|limite de 256 KiB|Output Limit Exceeded/i.test(txt)) {
        return "Saída truncada em 256 KiB (Output Limit Exceeded): Seu programa imprimiu ou gravou dados em excesso e atingiu o limite máximo permitido. Verifique possíveis laços de repetição ou loops infinitos com comandos de impressão ou gravação (printf/fprintf).";
    }

    if (status === 'Time Limit') {
        return "Tempo limite excedido: Seu programa demorou mais que o permitido para responder aos testes. Verifique se não há laços de repetição infinitos (como 'while(true)') ou se a condição de parada dos laços está correta.";
    }

    if (/\[SIGFPE\]|SIGFPE|floating point exception|divis[aã]o por zero/i.test(txt)) {
        return "Erro aritmético de execução (SIGFPE): Ocorreu uma operação aritmética inválida, muito provavelmente uma divisão inteira por zero (x / 0) ou resto de divisão por zero (x % 0). Verifique os valores das variáveis divisor antes de realizar a operação.";
    }

    if (/\[SIGXFSZ\]|SIGXFSZ|file size limit exceeded|limite.*grava[cç][aã]o/i.test(txt)) {
        return "Limite de gravação em arquivo excedido (~50 MB): Seu programa tentou criar ou gravar um arquivo que ultrapassou a cota máxima permitida em disco (ulimit -f 50000). Verifique laços de repetição que gravam dados em arquivo (fprintf/fwrite) sem condição de parada.";
    }

    if (/\[HEAP_OVERFLOW\]|invas[aã]o de mem[oó]ria din[aâ]mica|heap overflow/i.test(txt)) {
        return "Invasão de memória dinâmica detectada (Heap Buffer Overflow): Seu código escreveu antes do início ou além do final de um bloco alocado com malloc(), calloc() ou realloc(). Revise os limites dos laços (ex.: '< n' em vez de '<= n') e o tamanho passado na alocação.";
    }

    if (/\[MEMORY_LEAK\]|vazamento de mem[oó]ria|memory leak/i.test(txt)) {
        return "Vazamento de memória detectado (Memory Leak): Seu código passou nos testes funcionais, mas deixou memória alocada dinamicamente sem liberar. Toda memória alocada com malloc(), calloc() ou realloc() deve ser liberada com free() antes do término do programa.";
    }

    if (/\[SIGKILL\]|SIGKILL|OOM-Killer|OOMKilled|limite de mem[oó]ria|memory limit exceeded/i.test(txt)) {
        return "Limite de memória RAM excedido (512 MiB): Seu programa consumiu mais memória do que o limite permitido e foi encerrado pelo mecanismo de proteção do sistema (OOM-Killer). Verifique se há alocações dinâmicas excessivas (malloc) ou vazamentos de memória (ausência de free em laços).";
    }

    if (/\[SIGABRT\]|SIGABRT|aborted|stack smashing/i.test(txt)) {
        return "Execução abortada (SIGABRT): Possível escrita fora dos limites de um vetor/string na memória ou violação de integridade da pilha. Verifique o tamanho dos seus vetores.";
    }

    if (/\[SIGSEGV\]|SIGSEGV|segmentation fault/i.test(txt)) {
        if (/format '%[^']+' expects argument of type '[^']* \*', but argument \d+ has type/i.test(txt)) {
            return "Falha de segmentação por falta do '&' no scanf: Você esqueceu de colocar o operador '&' antes do nome da variável no scanf (ex: use scanf(\"%d\", &x);).";
        }
        return "Falha de segmentação (Segmentation Fault): Seu código tentou acessar um endereço de memória inválido. Verifique se não ultrapassou o tamanho de um vetor (índice fora dos limites), se não usou ponteiro não inicializado ou se não esqueceu o '&' no scanf.";
    }

    if (/\[SIGBUS\]|SIGBUS|bus error/i.test(txt)) {
        return "Erro de barramento (SIGBUS): Tentativa de acesso a memória física inválida ou desalinhamento severo de ponteiro.";
    }

    if (/\[SIGILL\]|SIGILL|illegal instruction/i.test(txt)) {
        return "Instrução ilegal (SIGILL): O processador tentou executar uma instrução de máquina inválida ou corrompida na memória.";
    }
    if (/Tempo limite de compilacao excedido/i.test(txt)) {
        return "Tempo limite de compilação excedido: O compilador demorou mais que o permitido para compilar seu código. Verifique diretivas #include ou macros.";
    }
    if (/expected ';' before/i.test(txt)) {
        return "Ponto e vírgula (;) ausente: O compilador esperava um ';' antes deste trecho ou na linha anterior.";
    }
    if (/expected declaration or statement at end of input|expected '}' before/i.test(txt)) {
        return "Chave '}' não fechada: Algum bloco de código (como if, else, for, while ou main) foi aberto com '{' e não teve a chave '}' correspondente fechada. Como o compilador só percebe a falta ao chegar no fim do código, o erro aponta para a última linha, mas verifique acima qual bloco ficou sem fechar.";
    }
    if (/expected identifier or '\(' before '}' token/i.test(txt)) {
        return "Chave '}' sobrando: O compilador encontrou uma chave de fechamento '}' a mais sem um bloco '{' aberto correspondente.";
    }
    if (/expected '\)' before|expected '\]' before/i.test(txt)) {
        return "Fechamento ausente: Verifique se todos os parênteses '()' ou colchetes '[]' abertos foram devidamente fechados.";
    }
    if (/undeclared \(first use in this function\)/i.test(txt)) {
        return "Variável não declarada: O compilador encontrou um nome desconhecido. Verifique se declarou a variável antes de usar ou se houve erro de digitação.";
    }
    if (/undefined reference to `?main'?/i.test(txt)) {
        return "Função main ausente: Todo programa em C precisa de uma função principal 'int main() { ... }' para ser executado.";
    }
    if (/undefined reference to/i.test(txt)) {
        return "Função não reconhecida: Verifique se digitou corretamente o nome das funções (ex: 'printf' em vez de 'print', 'scanf' em vez de 'scan') ou se incluiu a biblioteca necessária.";
    }
    if (/format '%[^']+' expects argument of type '[^']* \*', but argument \d+ has type/i.test(txt)) {
        return "Faltou o '&' no scanf: Para armazenar o valor lido em uma variável comum no scanf, é necessário colocar o '&' antes do nome da variável (ex: scanf(\"%d\", &variavel);).";
    }
    if (/format '%[a-zA-Z]+' expects argument of type/i.test(txt)) {
        return "Incompatibilidade no printf/scanf: O tipo especificado no marcador (ex: %d, %f, %s) não corresponde ao tipo da variável informada.";
    }
    if (/suggest parentheses around assignment used as truth value/i.test(txt)) {
        return "Possível erro de lógica na condição: Você usou '=' (atribuição) em vez de '==' (comparação de igualdade) dentro de um 'if' ou 'while'.";
    }
    if (/is used uninitialized|may be used uninitialized/i.test(txt)) {
        return "Variável não inicializada: Uma variável está sendo usada em cálculos ou condições antes de receber um valor inicial (ex: soma = 0;), contendo lixo de memória.";
    }
    if (status === 'Time Limit') {
        return "Tempo limite excedido: Seu programa demorou mais que o permitido para responder. Verifique se não há laços infinitos ou se a condição de parada do laço está correta.";
    }
    if (status === 'Wrong Answer') {
        if (modo === 'function') {
            return "Valor de retorno incorreto: Verifique se os cálculos realizados com os parâmetros recebidos pela função estão corretos e se a instrução 'return' está devolvendo o resultado esperado para todos os casos de teste.";
        }
        if (modo === 'main_custom') {
            return "Saída oficial incorreta: Como o printf final já está formatado e travado pelo professor, verifique a leitura dos dados e se o cálculo das variáveis passadas ao print oficial está correto.";
        }
    }
    return null;
}

// Consulta o status do cronômetro do aluno na atividade
router.get('/atividade/timer-status', async (req, res) => {
    const ctx = obterContextoAuth(req);
    if (!ctx.userId) {
        return res.status(401).json({ success: false, error: "Não autorizado: faça login pelo Moodle." });
    }

    const userId = ctx.userId;
    const effectiveActivityId = ctx.isProfessor
        ? (ctx.activityId || req.query.activityId || 'preview')
        : ctx.activityId;

    if (ctx.isProfessor || !effectiveActivityId || effectiveActivityId === 'preview') {
        return res.json({ success: true, hasTimeLimit: false });
    }

    try {
        const config = await ActivityConfig.findOne({ activityId: effectiveActivityId })
            .select('hasTimeLimit timeLimitMinutes')
            .lean();
        if (!config || !config.hasTimeLimit) {
            return res.json({ success: true, hasTimeLimit: false });
        }

        const attempt = await ActivityAttempt.findOne({ userId, activityId: effectiveActivityId })
            .select('expiresAt')
            .lean();

        res.json({
            success: true,
            hasTimeLimit: true,
            timeLimitMinutes: config.timeLimitMinutes || 0,
            started: !!attempt,
            expiresAt: attempt ? attempt.expiresAt : null,
            serverTime: Date.now()
        });
    } catch (e) {
        console.error("❌ [Erro /aluno/submissoes]:", e?.message || e);
        const { statusHttp, payload } = infraHealth.reportarErroInfra(e, 'GET /judge/aluno/submissoes');
        res.status(statusHttp).json(payload);
    }
});

// Inicia a contagem oficial da avaliação no servidor
router.post('/atividade/iniciar-timer', async (req, res) => {
    const ctx = obterContextoAuth(req);

    // Bloqueio de segurança: exige autenticação ativa do Moodle
    if (!ctx.userId) {
        return res.status(401).json({ success: false, error: "Não autorizado: faça login pelo Moodle." });
    }

    if (ctx.isProfessor) {
        return res.json({ success: true, hasTimeLimit: false });
    }

    const userId = ctx.userId;
    const effectiveActivityId = ctx.activityId || req.body.activityId;

    if (!effectiveActivityId || effectiveActivityId === 'preview') {
        return res.status(403).json({ success: false, error: "Atividade inválida." });
    }

    try {
        const config = await ActivityConfig.findOne({ activityId: effectiveActivityId })
            .select('hasTimeLimit timeLimitMinutes')
            .lean();
        if (!config || !config.hasTimeLimit) {
            return res.json({ success: true, hasTimeLimit: false });
        }

        let attempt = await ActivityAttempt.findOne({ userId, activityId: effectiveActivityId })
            .select('expiresAt')
            .lean();
        if (!attempt) {
            const startedAt = new Date();
            const expiresAt = new Date(startedAt.getTime() + (config.timeLimitMinutes * 60 * 1000));
            attempt = await ActivityAttempt.create({
                userId,
                activityId: effectiveActivityId,
                courseId: ctx.courseId || null,
                startedAt,
                expiresAt
            });
        }

        res.json({
            success: true,
            expiresAt: attempt.expiresAt,
            serverTime: Date.now()
        });
    } catch (e) {
        console.error("❌ [Erro /aluno/submissoes]:", e?.message || e);
        const { statusHttp, payload } = infraHealth.reportarErroInfra(e, 'GET /judge/aluno/submissoes');
        res.status(statusHttp).json(payload);
    }
});

// Submissão oficial (protegida com limite de 10 submissões por minuto)
router.post('/submit', submitLimiter, async (req, res) => {
    const { code, activityId, listId, exerciseId, jobId } = req.body;
    const ctx = obterContextoAuth(req);
    const isProfessorReal = ctx.isProfessor;

    // Bloqueio de segurança: exige autenticação ativa do Moodle
    if (!ctx.userId) {
        return res.status(401).json({ error: "Não autorizado: faça login pelo Moodle." });
    }

    const isModoTeste = isProfessorReal;
    const userId = isModoTeste ? 'professor_test' : ctx.userId;
    const userName = isModoTeste ? 'Professor' : (ctx.userName || 'Aluno');
    const effectiveActivityId = isModoTeste
        ? (ctx.activityId || activityId || 'preview')
        : ctx.activityId;

    if (!isModoTeste && (!effectiveActivityId || effectiveActivityId === 'preview')) {
        return res.status(403).json({ error: "Atividade não identificada na sessão do Moodle." });
    }

    if (!effectiveActivityId && !listId && !exerciseId) {
        return res.status(400).json({ error: "ID da atividade, lista ou exercício faltando." });
    }

    if (typeof code === 'string' && code.length > MAX_CODE_CHARS) {
        return res.status(400).json({
            error: `O código enviado excede o limite máximo permitido de ${MAX_CODE_CHARS} caracteres.`
        });
    }

    // Trava adquirida no início da rota (usando o ID real do usuário autenticado) para evitar Race Condition
    // no limite de tentativas/cronômetro e impedir que um professor bloqueie outro em modo preview
    const lockUserKey = String(ctx.userId).replace(/[^a-zA-Z0-9]/g, '') || 'anon';
    const containerName = `judge_${lockUserKey}_${Date.now()}`;
    const isRunning = await judgeService.isAlreadyRunning(containerName);
    if (isRunning) {
        return res.status(429).json({ error: "Você já tem uma compilação em andamento. Aguarde alguns segundos." });
    }

    const jobIdEfetivo = jobId || crypto.randomUUID();
    const jobToken = judgeService.registrarJob(lockUserKey, jobIdEfetivo, { type: 'submit', containerName });

    try {
        let exercicioAlvo = null;
        let configAtividade = null;

        if (!isModoTeste) {
            // Aluno real: só pode submeter exercícios pertencentes à lista vinculada à atividade atual
            configAtividade = await ActivityConfig.findOne({ activityId: effectiveActivityId }).populate({
                path: 'listId',
                populate: { path: 'exercises' }
            });

            if (!configAtividade || !configAtividade.listId) {
                return res.status(403).json({ error: "Nenhuma lista vinculada a esta atividade." });
            }

            const exerciciosDaAtividade = configAtividade.listId.exercises || [];
            if (exerciseId) {
                exercicioAlvo = exerciciosDaAtividade.find(e => e && String(e._id) === String(exerciseId)) || null;
                if (!exercicioAlvo) {
                    return res.status(403).json({ error: "Este exercício não pertence à atividade atual." });
                }
            } else if (exerciciosDaAtividade.length > 0) {
                exercicioAlvo = exerciciosDaAtividade[0];
            }
        } else {
            // Professor em modo teste/preview ou recompilando submissão no dossiê
            if (exerciseId) {
                if (!ehObjectIdValido(String(exerciseId))) {
                    return res.status(400).json({ error: "ID de exercício inválido." });
                }
                const exCandidate = await Exercise.findById(exerciseId);
                if (exCandidate) {
                    const meuIdProf = String(ctx.userId || 'preview_user');
                    let permitido = exCandidate.isPublic !== false || meuIdProf === 'preview_user' || String(exCandidate.authorId) === meuIdProf;
                    if (!permitido) {
                        const emListaAcessivel = await ExerciseList.exists({
                            exercises: exCandidate._id,
                            $or: [{ isPublic: { $ne: false } }, { authorId: meuIdProf }]
                        });
                        if (emListaAcessivel) permitido = true;
                    }
                    if (!permitido && ctx.activityId) {
                        const cfgProf = await ActivityConfig.findOne({ activityId: ctx.activityId }).populate('listId').lean();
                        const idsVinculados = (cfgProf?.listId?.exercises || []).map(id => String(id._id || id));
                        if (idsVinculados.includes(String(exCandidate._id))) permitido = true;
                    }
                    if (!permitido) {
                        return res.status(403).json({ error: "Sem permissão para testar este exercício privado." });
                    }
                    exercicioAlvo = exCandidate;
                }
            }
            if (!exercicioAlvo && listId) {
                if (!ehObjectIdValido(String(listId))) {
                    return res.status(400).json({ error: "ID de lista inválido." });
                }
                const lista = await ExerciseList.findById(listId).populate('exercises');
                const meuIdProf = String(ctx.userId || 'preview_user');
                if (lista && lista.isPublic === false && meuIdProf !== 'preview_user' && String(lista.authorId) !== meuIdProf) {
                    return res.status(403).json({ error: "Sem permissão para testar esta lista privada." });
                }
                if (lista?.exercises?.length > 0) exercicioAlvo = lista.exercises[0];
            }
            if (!exercicioAlvo && effectiveActivityId && effectiveActivityId !== 'preview') {
                const config = await ActivityConfig.findOne({ activityId: effectiveActivityId }).populate({
                    path: 'listId',
                    populate: { path: 'exercises' }
                });
                if (config?.listId?.exercises?.length > 0) exercicioAlvo = config.listId.exercises[0];
            }
        }

        let testesParaExecutar = exercicioAlvo ? exercicioAlvo.tests : null;
        if (!testesParaExecutar || testesParaExecutar.length === 0) {
            return res.status(404).json({ error: "Nenhum teste encontrado para esta questão." });
        }

        const idExercicioFinal = exercicioAlvo._id;

        let timeLimit = DEFAULT_TIME_LIMIT_MS;
        if (exercicioAlvo.timeLimit && Number(exercicioAlvo.timeLimit) > 0) {
            timeLimit = Number(exercicioAlvo.timeLimit);
        }

        if (timeLimit > MAX_TIME_LIMIT_MS) {
            timeLimit = MAX_TIME_LIMIT_MS;
        }

        // Validações de servidor para alunos: tempo limite e limite de tentativas
        if (!isModoTeste) {
            if (configAtividade && configAtividade.hasTimeLimit) {
                const attempt = await ActivityAttempt.findOne({ userId, activityId: effectiveActivityId })
                    .select('expiresAt')
                    .lean();
                if (!attempt) {
                    return res.status(403).json({ error: "Você precisa iniciar a contagem de tempo da atividade primeiro." });
                }
                if (Date.now() > new Date(attempt.expiresAt).getTime()) {
                    return res.status(403).json({ error: "O tempo limite de entrega desta atividade encerrou." });
                }
            }

            if (configAtividade && configAtividade.isEvaluative) {
                const totalTentativas = await Submission.countDocuments({
                    userId,
                    activityId: effectiveActivityId,
                    exerciseId: idExercicioFinal
                });
                const maxTentativas = configAtividade.maxAttempts || 3;
                if (totalTentativas >= maxTentativas) {
                    return res.status(403).json({
                        error: `Limite de tentativas atingido (${maxTentativas}/${maxTentativas}) para este exercício.`
                    });
                }
            }
        }

        // Validação anti-burla das linhas travadas pelo professor (modos main_custom e function)
        const validacaoEstrutura = judgeService.validarCodigoExercicio(code, exercicioAlvo);
        if (!validacaoEstrutura.valido) {
            return res.status(400).json({
                error: validacaoEstrutura.error || "Violação de linha protegida pelo professor."
            });
        }

        // Bloqueio no servidor para submissões idênticas (impede burlar 'Altere seu código' no F12)
        if (!isModoTeste) {
            const ultimaSub = await Submission.findOne({
                userId,
                activityId: effectiveActivityId,
                exerciseId: idExercicioFinal
            }).select('codePath').sort({ createdAt: -1 }).lean();

            if (ultimaSub && ultimaSub.codePath) {
                try {
                    const ultimoCodigo = await minioService.lerArquivoPorPath(ultimaSub.codePath);
                    if (ultimoCodigo && ultimoCodigo.trim() === (code || '').trim()) {
                        return res.status(400).json({
                            error: "Altere seu código no editor para poder compilar novamente."
                        });
                    }
                } catch { }
            }

            await minioService.salvarRascunho(userId, effectiveActivityId, idExercicioFinal, code, ctx.auth);
        }

        if (isModoTeste && !configAtividade && ctx.activityId && ctx.activityId !== 'preview' && (!listId || String(listId) !== 'individual_preview')) {
            const cfgPreview = await ActivityConfig.findOne({ activityId: ctx.activityId })
                .select('listId enableQualityWarnings showQualityWarningHints qualityWarningRules')
                .populate({ path: 'listId', select: 'exercises' })
                .lean();
            if (cfgPreview && cfgPreview.listId) {
                const mesmoListId = !listId || String(cfgPreview.listId._id) === String(listId);
                const idsListaAtiv = (cfgPreview.listId.exercises || []).map(id => String(id._id || id));
                if (mesmoListId && (!idExercicioFinal || idsListaAtiv.includes(String(idExercicioFinal)))) {
                    configAtividade = cfgPreview;
                }
            }
        }

        const atividadePermiteAvisos = configAtividade ? (configAtividade.enableQualityWarnings !== false) : true;
        const exibirDicasAvisos = configAtividade ? (configAtividade.showQualityWarningHints !== false) : true;
        const exercicioPermiteAvisos = exercicioAlvo.enableQualityWarnings !== false;

        const chaveOrdemTestes = `${userId}_${effectiveActivityId}_${idExercicioFinal}`;
        const opcoesExercicio = {
            exerciseMode: exercicioAlvo.exerciseMode,
            templateCode: exercicioAlvo.templateCode,
            functionSignature: exercicioAlvo.functionSignature,
            floatPrecision: exercicioAlvo.floatPrecision,
            enableQualityWarnings: atividadePermiteAvisos && exercicioPermiteAvisos,
            qualityWarningRules: configAtividade?.qualityWarningRules || null,
            isCustomDebug: false
        };
        const compileTimeoutMs = Number(process.env.COMPILE_TIMEOUT) || 30000;
        const totalTimeoutEsperadoMs = timeLimit + compileTimeoutMs + 15000;
        if (typeof req.setTimeout === 'function') req.setTimeout(totalTimeoutEsperadoMs + 15000);
        if (typeof res.setTimeout === 'function') res.setTimeout(totalTimeoutEsperadoMs + 15000);

        const resultado = await judgeService.runTests(code, testesParaExecutar, containerName, timeLimit, chaveOrdemTestes, opcoesExercicio, jobToken);

        const tempoGastoMs = resultado.executionTime || 0;
        const isAccepted = resultado.status === 'Accepted';
        const isAcceptedWithWarnings = resultado.status === 'Accepted with Warnings';
        const qualityWarnings = Array.isArray(resultado.qualityWarnings) ? resultado.qualityWarnings : [];
        const ocultarDicasNesteEnvio = isAcceptedWithWarnings && !exibirDicasAvisos;
        const qualityWarningsParaAluno = ocultarDicasNesteEnvio
            ? qualityWarnings.map(w => ({ ...w, didacticHint: '' }))
            : qualityWarnings;
        const isTimeLimit = resultado.status === 'Time Limit';
        const ocultarDadosTeste = isTimeLimit || resultado.status === 'Output Limit Exceeded';
        const dicaDidatica = gerarDicaDidatica(resultado.status, resultado.details, resultado.got, resultado.warnings, exercicioAlvo.exerciseMode, qualityWarnings);

        // Guarda no servidor até 3 casos aprovados para análise contrastiva (nunca expostos ao navegador)
        if (!isAccepted && Array.isArray(resultado.casosAprovados) && idExercicioFinal) {
            aiQueueService.salvarCasosAprovadosRecentes(ctx.userId, idExercicioFinal, resultado.casosAprovados);
        }

        let respostaResultado = {
            ...resultado,
            executionTime: tempoGastoMs,
            didacticHint: ocultarDicasNesteEnvio ? null : dicaDidatica,
            qualityWarnings: qualityWarningsParaAluno,
            hintsHiddenForStudent: ocultarDicasNesteEnvio
        };
        delete respostaResultado.casosAprovados;
        if (idExercicioFinal) {
            if (isAccepted) {
                aiQueueService.clearCompilationUnlock({
                    userId: ctx.userId,
                    activityId: effectiveActivityId,
                    exerciseId: idExercicioFinal
                });
            } else {
                const compileUnlockToken = aiQueueService.recordCompilationUnlock({
                    userId: ctx.userId,
                    activityId: effectiveActivityId,
                    exerciseId: idExercicioFinal
                });
                if (compileUnlockToken) {
                    respostaResultado.compileUnlockToken = compileUnlockToken;
                }
            }
        }
        if (ocultarDadosTeste) {
            delete respostaResultado.input;
            delete respostaResultado.got;
            delete respostaResultado.expected;
            delete respostaResultado.testIndex;
        }

        if (isModoTeste) {
            // Professor em teste/preview: salva a solução/código atual do professor no MinIO (apenas 1 arquivo único sobrescrito),
            // mas NUNCA grava Submission no MongoDB nem gera histórico multi-arquivos de aluno ou altera ranking.
            const profId = String(ctx.userId || 'preview_user');
            if (idExercicioFinal && ehObjectIdValido(String(idExercicioFinal))) {
                minioService.salvarRascunhoProfessor(profId, idExercicioFinal, code || '').catch(err => {
                    console.warn("Erro ao salvar solução de professor no MinIO:", err.message);
                });
            }
            return res.json(respostaResultado);
        }

        const melhorExistente = await Submission.findOne({
            userId,
            activityId: effectiveActivityId,
            exerciseId: idExercicioFinal,
            isAccepted: true
        }).select('codePath executionTime').sort({ executionTime: 1, createdAt: -1 }).lean();

        let caminhoMaisRapidoProtegido = melhorExistente ? melhorExistente.codePath : null;

        if (isAccepted) {
            const menorTempo = (melhorExistente && typeof melhorExistente.executionTime === 'number')
                ? melhorExistente.executionTime
                : Infinity;
            if (tempoGastoMs <= menorTempo) {
                caminhoMaisRapidoProtegido = 'NOVO';
            }
        }

        let caminhoAvaliadaProtegida = null;
        if (idExercicioFinal) {
            const gradeDocProt = await StudentListGrade.findOne({
                activityId: effectiveActivityId,
                userId: String(userId)
            }).sort({ updatedAt: -1 }).select('exerciseGrades').lean();
            const entryProt = gradeDocProt?.exerciseGrades?.find(g => String(g.exerciseId) === String(idExercicioFinal));
            if (entryProt?.gradedCodePath) {
                caminhoAvaliadaProtegida = entryProt.gradedCodePath;
            }
        }

        const caminhosProtegidos = [caminhoMaisRapidoProtegido, caminhoAvaliadaProtegida].filter(Boolean);

        const caminhoMinio = await minioService.arquivarSubmissao(
            userId,
            effectiveActivityId,
            idExercicioFinal,
            code,
            caminhosProtegidos.length > 0 ? caminhosProtegidos : null,
            ctx.auth
        );

        const caminhoLog = caminhoMinio.replace(/\.c$/, '.json');
        const logObj = {
            status: resultado.status,
            details: resultado.details || '',
            executionTime: tempoGastoMs,
            percentage: typeof resultado.percentage === 'number' ? resultado.percentage : 0,
            passedCount: resultado.passedCount || 0,
            totalCount: resultado.totalCount || 0,
            message: resultado.message || '',
            didacticHint: ocultarDicasNesteEnvio ? null : dicaDidatica,
            qualityWarnings,
            hintsHiddenForStudent: ocultarDicasNesteEnvio
        };
        if (!ocultarDadosTeste) {
            logObj.input = resultado.input || '';
            logObj.got = resultado.got || '';
            logObj.expected = resultado.expected || '';
            logObj.testIndex = typeof resultado.testIndex === 'number' ? resultado.testIndex : null;
        }
        const logPayload = JSON.stringify(logObj);
        await minioService.salvarArquivo(caminhoLog, logPayload);

        try {
            await Submission.create({
                userId,
                userName,
                activityId: effectiveActivityId,
                courseId: ctx.courseId || null,
                exerciseId: idExercicioFinal,
                codePath: caminhoMinio,
                logPath: caminhoLog,
                status: resultado.status,
                isAccepted,
                executionTime: (isAccepted || isAcceptedWithWarnings) ? tempoGastoMs : null,
                percentage: typeof resultado.percentage === 'number' ? resultado.percentage : 0,
                compilationDetails: resultado.details || '',
                qualityWarnings
            });
        } catch (dbErr) {
            await Promise.allSettled([
                minioService.removerArquivoSeguro(caminhoMinio),
                minioService.removerArquivoSeguro(caminhoLog)
            ]);
            console.error(`[INFRA][ROLLBACK] Removidos objetos órfãos do MinIO após falha no MongoDB (${caminhoMinio}):`, dbErr?.message || dbErr);
            throw dbErr;
        }

        res.json(respostaResultado);
    } catch (err) {
        if (judgeService.isCancelamento(err)) {
            return res.status(200).json({
                status: 'cancelled',
                cancelled: true,
                message: 'Execução cancelada pelo aluno.'
            });
        }
        console.error("Erro na submissão:", err);
        const { statusHttp, payload } = infraHealth.reportarErroInfra(err, 'POST /judge/submit');
        res.status(statusHttp).json(payload);
    } finally {
        judgeService.finalizarJob(jobToken);
        judgeService.liberarTravaUsuario(containerName);
    }
});

// Execução livre com entrada customizada do aluno (protegida com limite de 10 execuções por minuto)
router.post('/test-custom', submitLimiter, async (req, res) => {
    const { code, input, exerciseId, activityId, jobId } = req.body;
    const ctx = obterContextoAuth(req);
    const isProfessor = ctx.isProfessor;

    // Bloqueio de segurança: exige autenticação ativa do Moodle
    if (!ctx.userId) {
        return res.status(401).json({ error: "Não autorizado: faça login pelo Moodle." });
    }

    const userId = isProfessor ? (ctx.userId || 'preview_user') : ctx.userId;
    const effectiveActivityId = isProfessor
        ? (ctx.activityId || activityId || 'preview')
        : ctx.activityId;

    if (!code) return res.status(400).json({ error: "Código vazio." });
    if (typeof code === 'string' && code.length > MAX_CODE_CHARS) {
        return res.status(400).json({
            error: `O código enviado excede o limite máximo permitido de ${MAX_CODE_CHARS} caracteres.`
        });
    }

    const lockUserKey = String(ctx.userId).replace(/[^a-zA-Z0-9]/g, '') || 'anon';
    const containerName = `test_${lockUserKey}_${Date.now()}`;
    const isRunning = await judgeService.isAlreadyRunning(containerName);
    if (isRunning) {
        return res.status(429).json({ error: "Você já tem uma compilação em andamento. Aguarde alguns segundos." });
    }

    const jobIdEfetivo = jobId || crypto.randomUUID();
    const jobToken = judgeService.registrarJob(lockUserKey, jobIdEfetivo, { type: 'test-custom', containerName });

    try {
        if (!isProfessor) {
            if (!effectiveActivityId || effectiveActivityId === 'preview') {
                return res.status(403).json({ error: "Atividade inválida ou não vinculada ao Moodle." });
            }

            const configAtividade = await ActivityConfig.findOne({ activityId: effectiveActivityId })
                .select('listId isEvaluative hasTimeLimit')
                .populate({ path: 'listId', select: 'exercises' })
                .lean();
            if (!configAtividade || !configAtividade.listId) {
                return res.status(403).json({ error: "Nenhuma lista vinculada a esta atividade." });
            }

            if (configAtividade.isEvaluative) {
                return res.status(403).json({
                    error: "A depuração com entradas livres está desativada para atividades com limite de tentativas."
                });
            }

            if (configAtividade.hasTimeLimit) {
                const attempt = await ActivityAttempt.findOne({ userId, activityId: effectiveActivityId })
                    .select('expiresAt')
                    .lean();
                if (!attempt) {
                    return res.status(403).json({ error: "Você precisa iniciar a contagem de tempo da atividade primeiro." });
                }
                if (Date.now() > new Date(attempt.expiresAt).getTime()) {
                    return res.status(403).json({ error: "O tempo limite de realização desta atividade encerrou." });
                }
            }

            const idsPermitidos = (configAtividade.listId.exercises || []).map(id => String(id._id || id));
            if (exerciseId && !idsPermitidos.includes(String(exerciseId))) {
                return res.status(403).json({ error: "Este exercício não pertence à atividade atual." });
            }
        }

        let timeLimit = DEFAULT_TIME_LIMIT_MS;
        let exercicioCustom = null;
        if (exerciseId && ehObjectIdValido(String(exerciseId))) {
            exercicioCustom = await Exercise.findById(exerciseId)
                .select('timeLimit exerciseMode templateCode functionSignature floatPrecision')
                .lean();
            if (exercicioCustom && exercicioCustom.timeLimit && Number(exercicioCustom.timeLimit) > 0) {
                timeLimit = Number(exercicioCustom.timeLimit);
            }
        }
        if (timeLimit > MAX_TIME_LIMIT_MS) {
            timeLimit = MAX_TIME_LIMIT_MS;
        }

        if (exercicioCustom) {
            const validacaoEstrutura = judgeService.validarCodigoExercicio(code, exercicioCustom);
            if (!validacaoEstrutura.valido) {
                return res.status(400).json({
                    error: validacaoEstrutura.error || "Violação de linha protegida pelo professor."
                });
            }
        }

        const testes = [{ input: input || '', output: '' }];
        const opcoesExercicio = exercicioCustom ? {
            exerciseMode: exercicioCustom.exerciseMode,
            templateCode: exercicioCustom.templateCode,
            functionSignature: exercicioCustom.functionSignature,
            floatPrecision: exercicioCustom.floatPrecision,
            isCustomDebug: true
        } : null;
        const compileTimeoutMs = Number(process.env.COMPILE_TIMEOUT) || 30000;
        const totalTimeoutEsperadoMs = timeLimit + compileTimeoutMs + 15000;
        if (typeof req.setTimeout === 'function') req.setTimeout(totalTimeoutEsperadoMs + 15000);
        if (typeof res.setTimeout === 'function') res.setTimeout(totalTimeoutEsperadoMs + 15000);

        const resultado = await judgeService.runTests(code, testes, containerName, timeLimit, null, opcoesExercicio, jobToken);

        const tempoGastoMs = resultado.executionTime || 0;
        const estaTruncado = (resultado.got && String(resultado.got).includes('256 KiB')) ||
            (resultado.details && String(resultado.details).includes('256 KiB'));
        const isSuccess = (resultado.status === 'Accepted' || (resultado.status === 'Wrong Answer' && !resultado.details)) && !estaTruncado;
        const dicaDidatica = isSuccess ? null : gerarDicaDidatica(resultado.status, resultado.details, resultado.got, resultado.warnings, exercicioCustom?.exerciseMode);

        res.json({
            success: true,
            status: isSuccess ? 'Success' : resultado.status,
            output: resultado.got || '',
            details: resultado.details || '',
            executionTime: tempoGastoMs,
            didacticHint: dicaDidatica
        });
    } catch (err) {
        if (judgeService.isCancelamento(err)) {
            return res.status(200).json({
                success: true,
                status: 'cancelled',
                cancelled: true,
                message: 'Execução cancelada pelo aluno.'
            });
        }
        console.error("Erro no teste customizado:", err);
        const { statusHttp, payload } = infraHealth.reportarErroInfra(err, 'POST /judge/test-custom');
        res.status(statusHttp).json(payload);
    } finally {
        judgeService.finalizarJob(jobToken);
        judgeService.liberarTravaUsuario(containerName);
    }
});

// Cancelamento de submissão/execução em andamento (na fila ou executando no Pod)
router.post('/cancel/:jobId', async (req, res) => {
    const ctx = obterContextoAuth(req);
    if (!ctx.userId) {
        return res.status(401).json({ success: false, error: "Não autorizado: faça login pelo Moodle." });
    }
    const lockUserKey = String(ctx.userId).replace(/[^a-zA-Z0-9]/g, '') || 'anon';
    const resultadoCancel = judgeService.cancelarJob(lockUserKey, req.params.jobId);
    return res.json({
        success: true,
        status: 'cancelled',
        ...resultadoCancel
    });
});

// Lista de submissões do aluno
router.get('/aluno/submissoes', async (req, res) => {
    const { exerciseId } = req.query;
    const ctx = obterContextoAuth(req);
    const isProfessor = ctx.isProfessor;

    if (!ctx.userId) {
        return res.status(401).json({ success: false, error: "Não autorizado: faça login pelo Moodle." });
    }

    // Se é professor em teste/preview (não está consultando um aluno específico via req.query.userId),
    // retorna lista vazia pois testes de professor não são salvos.
    if (isProfessor && !req.query.userId) {
        return res.json({ success: true, submissoes: [], avaliacaoProfessor: null });
    }

    if (isProfessor && ctx.activityId && req.query.activityId && !pertenceMesmaAtividade(req.query.activityId, ctx)) {
        return res.status(403).json({ success: false, error: "Sem permissão para consultar submissões de outra atividade." });
    }

    const userId = isProfessor ? req.query.userId : ctx.userId;
    const effectiveActivityId = isProfessor
        ? (ctx.activityId || req.query.activityId || 'preview')
        : ctx.activityId;

    if (!exerciseId || !ehObjectIdValido(String(exerciseId))) {
        return res.status(400).json({ success: false, error: "exerciseId ausente ou inválido." });
    }

    if (!effectiveActivityId || effectiveActivityId === 'preview') {
        return res.json({ success: true, submissoes: [], avaliacaoProfessor: null });
    }

    try {
        let configAtividade = null;
        if (!isProfessor) {
            configAtividade = await ActivityConfig.findOne({ activityId: effectiveActivityId })
                .select('listId')
                .populate({ path: 'listId', select: 'exercises' })
                .lean();
            const idsPermitidos = (configAtividade?.listId?.exercises || []).map(id => String(id._id || id));
            if (!idsPermitidos.includes(String(exerciseId))) {
                return res.status(403).json({ success: false, error: "Este exercício não pertence à atividade atual." });
            }
        }

        const camposSubmissao = isProfessor
            ? '_id status isAccepted executionTime percentage createdAt codePath logPath qualityWarnings'
            : '_id status isAccepted executionTime percentage createdAt qualityWarnings';

        const ultimasSubmissoes = await Submission.find({
            userId,
            activityId: effectiveActivityId,
            exerciseId
        })
            .sort({ createdAt: -1 })
            .limit(minioService.MAX_SUBMISSION_HISTORY || 100)
            .select(camposSubmissao)
            .lean();

        let submissoes = ultimasSubmissoes.reverse();

        let avaliacaoProfessor = null;
        if (!isProfessor && configAtividade?.listId?._id) {
            const gradeDoc = await StudentListGrade.findOne({
                activityId: effectiveActivityId,
                listId: configAtividade.listId._id,
                userId: String(userId)
            }).select('consolidatedGrade exerciseGrades').lean();
            const entry = gradeDoc?.exerciseGrades?.find(g => String(g.exerciseId) === String(exerciseId));
            if (entry && typeof entry.grade === 'number') {
                avaliacaoProfessor = {
                    grade: entry.grade,
                    feedback: typeof entry.feedback === 'string' ? entry.feedback : '',
                    gradedAt: entry.gradedAt || null,
                    gradedSubmissionId: entry.gradedSubmissionId ? String(entry.gradedSubmissionId) : null,
                    consolidatedGrade: typeof gradeDoc.consolidatedGrade === 'number' ? gradeDoc.consolidatedGrade : null
                };
            }
        }

        if (avaliacaoProfessor?.gradedSubmissionId && ehObjectIdValido(String(avaliacaoProfessor.gradedSubmissionId))) {
            const pinnedId = String(avaliacaoProfessor.gradedSubmissionId);
            const jaPresente = submissoes.some(s => String(s._id) === pinnedId);
            if (!jaPresente) {
                const pinnedDoc = await Submission.findOne({
                    _id: pinnedId,
                    userId,
                    activityId: effectiveActivityId,
                    exerciseId
                }).select(camposSubmissao).lean();
                if (pinnedDoc) {
                    submissoes.push(pinnedDoc);
                    submissoes.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
                }
            }
        }

        const pinnedIdFinal = avaliacaoProfessor?.gradedSubmissionId ? String(avaliacaoProfessor.gradedSubmissionId) : null;
        submissoes = submissoes.map(s => ({
            ...s,
            isGradedSubmission: Boolean(pinnedIdFinal && String(s._id) === pinnedIdFinal)
        }));

        res.json({ success: true, submissoes, avaliacaoProfessor });
    } catch (e) {
        console.error("❌ [Erro /aluno/submissoes]:", e?.message || e);
        const { statusHttp, payload } = infraHealth.reportarErroInfra(e, 'GET /judge/aluno/submissoes');
        res.status(statusHttp).json(payload);
    }
});

// Carregamento sob demanda do código e do log bruto
router.get('/aluno/submissao-codigo', async (req, res) => {
    const { submissionId } = req.query;
    const ctx = obterContextoAuth(req);
    const isProfessor = ctx.isProfessor;

    if (!ctx.userId) {
        return res.status(401).json({ error: "Não autorizado: faça login pelo Moodle." });
    }

    if (!submissionId || !ehObjectIdValido(String(submissionId))) {
        return res.status(400).json({ error: "submissionId inválido." });
    }

    try {
        const sub = await Submission.findById(submissionId)
            .select('userId activityId codePath logPath status executionTime percentage compilationDetails qualityWarnings')
            .lean();
        if (!sub) return res.status(404).json({ error: "Submissão não encontrada." });

        if (!isProfessor) {
            if (String(sub.userId) !== String(ctx.userId)) {
                return res.status(403).json({ error: "Não autorizado a acessar esta submissão." });
            }
            if (ctx.activityId && !pertenceMesmaAtividade(sub.activityId, ctx)) {
                return res.status(403).json({ error: "Submissão pertencente a outra atividade." });
            }
        } else if (ctx.activityId && !pertenceMesmaAtividade(sub.activityId, ctx)) {
            return res.status(403).json({ error: "Não autorizado a acessar submissões de outra atividade." });
        }

        let codigo = '// Código não disponível.';
        try {
            if (sub.codePath && sub.codePath !== 'preview') {
                codigo = await minioService.lerArquivoPorPath(sub.codePath);
            }
        } catch (e) {
            codigo = '// Arquivo de código não localizado no armazenamento.';
        }

        let logResultado = null;
        const caminhoLog = sub.logPath || (sub.codePath && sub.codePath !== 'preview' ? sub.codePath.replace(/\.c$/, '.json') : '');
        try {
            if (caminhoLog && caminhoLog !== 'preview') {
                const rawLog = await minioService.lerArquivoPorPath(caminhoLog);
                logResultado = JSON.parse(rawLog);
            }
        } catch { }

        if (!logResultado) {
            logResultado = {
                status: sub.status,
                executionTime: sub.executionTime,
                percentage: sub.percentage || 0,
                details: sub.compilationDetails || '',
                didacticHint: null,
                qualityWarnings: Array.isArray(sub.qualityWarnings) ? sub.qualityWarnings : []
            };
        } else {
            if (!Array.isArray(logResultado.qualityWarnings)) {
                logResultado.qualityWarnings = Array.isArray(sub.qualityWarnings) ? sub.qualityWarnings : [];
            }
            if (logResultado.status === 'Time Limit') {
                delete logResultado.input;
                delete logResultado.got;
                delete logResultado.expected;
                delete logResultado.testIndex;
            }
        }

        if (!isProfessor && logResultado && logResultado.status === 'Accepted with Warnings' && logResultado.hintsHiddenForStudent) {
            logResultado.didacticHint = null;
            logResultado.qualityWarnings = Array.isArray(logResultado.qualityWarnings)
                ? logResultado.qualityWarnings.map(w => ({ ...w, didacticHint: '' }))
                : [];
        }

        res.json({
            success: true,
            code: codigo,
            resultado: logResultado
        });
    } catch (e) {
        console.error("Erro ao carregar submissão:", e);
        const { statusHttp, payload } = infraHealth.reportarErroInfra(e, 'GET /judge/aluno/submissao-codigo');
        res.status(statusHttp).json(payload);
    }
});

router.get('/get-draft', async (req, res) => {
    const { exerciseId } = req.query;
    const ctx = obterContextoAuth(req);
    const isProfessor = ctx.isProfessor;

    if (!exerciseId || !ehObjectIdValido(String(exerciseId))) {
        return res.status(400).json({ error: "Dados ausentes ou inválidos." });
    }

    if (isProfessor) {
        const profId = String(ctx.userId || 'preview_user');
        try {
            const codigo = await minioService.lerRascunhoProfessor(profId, exerciseId);
            return res.json({ code: codigo });
        } catch (e) {
            if (infraHealth.isErroMinioNaoEncontrado(e)) {
                return res.status(404).json({ error: "Sem solução salva para este exercício." });
            }
            const { statusHttp, payload } = infraHealth.reportarErroInfra(e, 'GET /judge/get-draft (professor)', 'minio');
            return res.status(statusHttp).json(payload);
        }
    }

    if (!ctx.userId) {
        return res.status(401).json({ error: "Não autorizado: faça login pelo Moodle." });
    }

    const userId = ctx.userId;
    const effectiveActivityId = ctx.activityId || req.query.activityId;

    if (!effectiveActivityId || effectiveActivityId === 'preview') {
        return res.status(400).json({ error: "Dados ausentes ou inválidos." });
    }

    try {
        const configAtividade = await ActivityConfig.findOne({ activityId: effectiveActivityId })
            .select('listId')
            .populate({ path: 'listId', select: 'exercises' })
            .lean();
        const idsPermitidos = (configAtividade?.listId?.exercises || []).map(id => String(id._id || id));
        if (!idsPermitidos.includes(String(exerciseId))) {
            return res.status(403).json({ error: "Este exercício não pertence à atividade atual." });
        }

        const codigo = await minioService.lerRascunho(userId, effectiveActivityId, exerciseId, ctx.auth);
        res.json({ code: codigo });
    } catch (e) {
        if (infraHealth.isErroMinioNaoEncontrado(e)) {
            return res.status(404).json({ error: "Sem rascunho salvo para este exercício." });
        }
        const { statusHttp, payload } = infraHealth.reportarErroInfra(e, 'GET /judge/get-draft');
        res.status(statusHttp).json(payload);
    }
});

// Salvamento periódico / em segundo plano de rascunho no MinIO
router.post('/save-draft', draftLimiter, async (req, res) => {
    const { exerciseId, code } = req.body;
    const ctx = obterContextoAuth(req);
    const isProfessor = ctx.isProfessor;

    if (typeof code === 'string' && code.length > MAX_CODE_CHARS) {
        return res.status(400).json({
            error: `O rascunho excede o limite máximo permitido de ${MAX_CODE_CHARS} caracteres.`
        });
    }

    if (!exerciseId || !ehObjectIdValido(String(exerciseId))) {
        return res.status(400).json({ error: "Dados ausentes ou inválidos." });
    }

    if (isProfessor) {
        const profId = String(ctx.userId || 'preview_user');
        try {
            await minioService.salvarRascunhoProfessor(profId, exerciseId, code || '');
            return res.json({ success: true, draftSaved: true });
        } catch (e) {
            console.error("Erro ao salvar rascunho de professor no MinIO:", e);
            const { statusHttp, payload } = infraHealth.reportarErroInfra(e, 'POST /judge/save-draft (professor)', 'minio');
            return res.status(statusHttp).json(payload);
        }
    }

    if (!ctx.userId) {
        return res.status(401).json({ error: "Não autorizado: faça login pelo Moodle." });
    }

    const userId = ctx.userId;
    const effectiveActivityId = ctx.activityId || req.body?.activityId;

    if (!effectiveActivityId || effectiveActivityId === 'preview') {
        return res.status(400).json({ error: "Dados ausentes ou inválidos." });
    }

    try {
        const configAtividade = await ActivityConfig.findOne({ activityId: effectiveActivityId })
            .select('listId hasTimeLimit')
            .populate({ path: 'listId', select: 'exercises' })
            .lean();
        const idsPermitidos = (configAtividade?.listId?.exercises || []).map(id => String(id._id || id));
        if (!idsPermitidos.includes(String(exerciseId))) {
            return res.status(403).json({ error: "Este exercício não pertence à atividade atual." });
        }

        if (configAtividade && configAtividade.hasTimeLimit) {
            const attempt = await ActivityAttempt.findOne({ userId, activityId: effectiveActivityId }).lean();
            if (!attempt || Date.now() > new Date(attempt.expiresAt).getTime()) {
                return res.status(403).json({ error: "Tempo da atividade não iniciado ou já encerrado." });
            }
        }

        await minioService.salvarRascunho(userId, effectiveActivityId, exerciseId, code || '', ctx.auth);
        res.json({ success: true, draftSaved: true });
    } catch (e) {
        console.error("Erro ao salvar rascunho no MinIO:", e);
        const { statusHttp, payload } = infraHealth.reportarErroInfra(e, 'POST /judge/save-draft');
        res.status(statusHttp).json(payload);
    }
});

router.get('/ranking', async (req, res) => {
    const { exerciseId } = req.query;
    const ctx = obterContextoAuth(req);
    const isProfessorReal = ctx.isProfessor;

    if (!ctx.userId) {
        return res.status(401).json({ success: false, error: "Não autorizado: faça login pelo Moodle." });
    }

    if (isProfessorReal && ctx.activityId && req.query.activityId && !pertenceMesmaAtividade(req.query.activityId, ctx)) {
        return res.status(403).json({ success: false, error: "Sem permissão para consultar ranking de outra atividade." });
    }

    const userId = isProfessorReal ? (ctx.userId || 'preview_user') : ctx.userId;
    const effectiveActivityId = isProfessorReal
        ? (ctx.activityId || req.query.activityId || 'preview')
        : ctx.activityId;

    try {
        const configAtividade = effectiveActivityId && effectiveActivityId !== 'preview'
            ? await ActivityConfig.findOne({ activityId: effectiveActivityId })
                .select('listId isEvaluative maxAttempts hasTimeLimit')
                .populate({
                    path: 'listId',
                    select: 'exercises',
                    populate: { path: 'exercises', select: '_id title timeLimit' }
                })
                .lean()
            : null;

        const isEvaluative = (configAtividade && !isProfessorReal) ? !!configAtividade.isEvaluative : false;
        const maxAttempts = configAtividade && configAtividade.maxAttempts ? configAtividade.maxAttempts : 3;

        // Bloqueia vazamento de títulos, IDs de questões e ranking antes de o aluno iniciar o cronômetro
        if (!isProfessorReal && configAtividade && configAtividade.hasTimeLimit && effectiveActivityId && effectiveActivityId !== 'preview') {
            const attempt = await ActivityAttempt.exists({ userId, activityId: effectiveActivityId });
            if (!attempt) {
                return res.json({
                    success: true,
                    timerRequired: true,
                    isEvaluative,
                    maxAttempts,
                    minhasTentativasEx: 0,
                    timeLimit: null,
                    statusMeusExercicios: {},
                    exercicio: {
                        totalResolvidos: 0,
                        minhaPosicao: null,
                        meuTempo: null,
                        primeiroLugar: null
                    },
                    geral: {
                        minhaPosicaoGeral: null,
                        totalAlunos: 0,
                        rankingCompleto: []
                    },
                    rankingPorExercicio: {}
                });
            }
        }

        const submissoes = effectiveActivityId && effectiveActivityId !== 'preview'
            ? await Submission.find({
                activityId: effectiveActivityId,
                codePath: { $ne: 'preview' },
                userId: { $nin: ['professor_test', 'preview_user'] }
            })
                .select('userId userName exerciseId status isAccepted executionTime codePath createdAt')
                .lean()
            : [];

        const exercicios = configAtividade?.listId?.exercises || [];

        if (exerciseId && !isProfessorReal && exercicios.length > 0) {
            const idsPermitidos = exercicios.map(e => String(e._id || e));
            if (!idsPermitidos.includes(String(exerciseId))) {
                return res.status(403).json({ success: false, error: "Este exercício não pertence à atividade atual." });
            }
        }

        let minhasTentativasEx = 0;
        let timeLimitEx = null;

        if (exerciseId && ehObjectIdValido(String(exerciseId))) {
            minhasTentativasEx = isProfessorReal ? 0 : submissoes.filter(s => String(s.userId) === String(userId) && String(s.exerciseId) === String(exerciseId)).length;
            const exPopulado = exercicios.find(e => e && String(e._id) === String(exerciseId));
            if (exPopulado && exPopulado.timeLimit) {
                timeLimitEx = exPopulado.timeLimit;
            } else {
                const exObj = await Exercise.findById(exerciseId).select('timeLimit').lean();
                if (exObj && exObj.timeLimit) timeLimitEx = exObj.timeLimit;
            }
        }

        const statusMeusExercicios = {};
        submissoes.filter(s => String(s.userId) === String(userId)).forEach(s => {
            const exId = String(s.exerciseId);
            if (s.isAccepted) {
                statusMeusExercicios[exId] = 'accepted';
            } else if (s.status === 'Accepted with Warnings') {
                if (statusMeusExercicios[exId] !== 'accepted') {
                    statusMeusExercicios[exId] = 'warning';
                }
            } else if (statusMeusExercicios[exId] !== 'accepted' && statusMeusExercicios[exId] !== 'warning') {
                statusMeusExercicios[exId] = 'wrong';
            }
        });

        // Para o pódio e ranking da turma, ignora usuários de teste/preview e submissões com codePath 'preview'
        const submissoesTurma = submissoes.filter(s =>
            s.codePath !== 'preview' &&
            !['professor_test', 'preview_user'].includes(s.userId) &&
            !(isProfessorReal && ctx.userId && String(s.userId) === String(ctx.userId))
        );

        let rankingExercicio = [];
        let minhaPosicaoEx = null;
        let meuTempoEx = null;

        if (exerciseId) {
            const subsEx = submissoesTurma
                .filter(s => String(s.exerciseId) === String(exerciseId) && s.isAccepted)
                .sort((a, b) => {
                    if (a.executionTime !== b.executionTime) return a.executionTime - b.executionTime;
                    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
                });

            const melhoresPorAluno = {};
            subsEx.forEach(sub => {
                if (!melhoresPorAluno[sub.userId]) {
                    melhoresPorAluno[sub.userId] = {
                        userId: sub.userId,
                        userName: sub.userName || 'Aluno',
                        executionTime: sub.executionTime,
                        createdAt: sub.createdAt
                    };
                }
            });

            rankingExercicio = Object.values(melhoresPorAluno).sort((a, b) => {
                if (a.executionTime !== b.executionTime) return a.executionTime - b.executionTime;
                return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
            });

            const posIdx = rankingExercicio.findIndex(r => String(r.userId) === String(userId));
            if (posIdx !== -1) {
                minhaPosicaoEx = posIdx + 1;
                meuTempoEx = rankingExercicio[posIdx].executionTime;
            }
        }

        const alunosGeral = {};
        submissoesTurma.forEach(sub => {
            if (!alunosGeral[sub.userId]) {
                alunosGeral[sub.userId] = {
                    userId: sub.userId,
                    userName: sub.userName || 'Aluno',
                    resolvidos: new Set(),
                    melhoresTemposPorEx: {}
                };
            }

            if (sub.isAccepted) {
                const exId = String(sub.exerciseId);
                alunosGeral[sub.userId].resolvidos.add(exId);
                const t = sub.executionTime || 0;
                if (
                    alunosGeral[sub.userId].melhoresTemposPorEx[exId] === undefined ||
                    t < alunosGeral[sub.userId].melhoresTemposPorEx[exId]
                ) {
                    alunosGeral[sub.userId].melhoresTemposPorEx[exId] = t;
                }
            }
        });

        const rankingGeral = Object.values(alunosGeral).map(a => ({
            userId: a.userId,
            userName: a.userName,
            totalResolvidos: a.resolvidos.size,
            tempoTotalMs: (() => {
                const soma = Object.values(a.melhoresTemposPorEx).reduce((acc, t) => acc + t, 0);
                return soma < 10 ? Number(soma.toFixed(2)) : (soma < 100 ? Number(soma.toFixed(1)) : Math.round(soma));
            })()
        })).sort((a, b) => {
            if (b.totalResolvidos !== a.totalResolvidos) return b.totalResolvidos - a.totalResolvidos;
            return a.tempoTotalMs - b.tempoTotalMs;
        });

        const posGeralIdx = rankingGeral.findIndex(r => String(r.userId) === String(userId));

        const rankingPorExercicio = {};
        exercicios.forEach(ex => {
            const exId = String(ex._id);
            const subsEsteEx = submissoesTurma.filter(s => String(s.exerciseId) === exId && s.isAccepted);
            const mapa = {};
            subsEsteEx.forEach(sub => {
                if (!mapa[sub.userId] || sub.executionTime < mapa[sub.userId].executionTime) {
                    mapa[sub.userId] = {
                        userName: sub.userName || 'Aluno',
                        executionTime: sub.executionTime
                    };
                }
            });
            const ordenados = Object.values(mapa).sort((a, b) => a.executionTime - b.executionTime);
            rankingPorExercicio[exId] = {
                title: ex.title,
                lider: ordenados[0] || null,
                ranking: ordenados
            };
        });

        const primeiroLugarPublico = rankingExercicio[0]
            ? { userName: rankingExercicio[0].userName, executionTime: rankingExercicio[0].executionTime }
            : null;
        const rankingCompletoPublico = rankingGeral.map(r => ({
            userName: r.userName,
            totalResolvidos: r.totalResolvidos,
            tempoTotalMs: r.tempoTotalMs
        }));

        res.json({
            success: true,
            isEvaluative,
            maxAttempts,
            minhasTentativasEx,
            timeLimit: timeLimitEx,
            statusMeusExercicios,
            exercicio: {
                totalResolvidos: rankingExercicio.length,
                minhaPosicao: minhaPosicaoEx,
                meuTempo: meuTempoEx,
                primeiroLugar: primeiroLugarPublico
            },
            geral: {
                minhaPosicaoGeral: posGeralIdx !== -1 ? posGeralIdx + 1 : null,
                totalAlunos: rankingGeral.length,
                rankingCompleto: rankingCompletoPublico
            },
            rankingPorExercicio
        });
    } catch (e) {
        console.error("Erro na rota /ranking:", e?.message || e);
        const { statusHttp, payload } = infraHealth.reportarErroInfra(e, 'GET /judge/ranking');
        res.status(statusHttp).json(payload);
    }
});

function resolverWarmthContexto({ isProfessor, config, effectiveActivityId, previewListId }) {
    if (!isProfessor) {
        return {
            isLinkedList: true,
            maxWarmthLevel: aiQueueService.normalizarMaxWarmthLevel(config?.aiMaxWarmthLevel)
        };
    }

    const previewListIdNorm = typeof previewListId === 'string' ? previewListId.trim() : '';
    const hasLinkedConfig = Boolean(config && config.listId && effectiveActivityId && effectiveActivityId !== 'preview');
    const isLinkedList = hasLinkedConfig
        && previewListIdNorm !== 'individual_preview'
        && (!previewListIdNorm || String(previewListIdNorm) === String(config.listId));
    const maxWarmthLevel = isLinkedList
        ? aiQueueService.normalizarMaxWarmthLevel(config.aiMaxWarmthLevel)
        : 3;

    return { isLinkedList, maxWarmthLevel };
}

router.post('/aluno/dica-ia', async (req, res) => {
    const hardTimeoutMs = aiQueueService.getHardTimeoutMs();
    if (typeof req.setTimeout === 'function') req.setTimeout(hardTimeoutMs + 15000);
    if (typeof res.setTimeout === 'function') res.setTimeout(hardTimeoutMs + 15000);

    const ctx = obterContextoAuth(req);
    if (!ctx.userId) {
        return res.status(401).json({
            success: false,
            error: 'Não autorizado: faça login pelo Moodle.'
        });
    }

    const {
        activityId: bodyActivityId,
        exerciseId,
        previewListId,
        codigoAluno,
        tipoErro,
        logErro,
        primeiroCasoFalho,
        casosAprovados: bodyCasosAprovados,
        qualityWarnings: bodyQualityWarnings,
        compileUnlockToken
    } = req.body || {};

    const tipoErroNorm = tipoErro === 'syntax'
        ? 'syntax'
        : (tipoErro === 'quality_warnings' ? 'quality_warnings' : 'logic');
    const qualityWarningsNorm = Array.isArray(bodyQualityWarnings)
        ? bodyQualityWarnings
            .filter(w => w && typeof w === 'object')
            .slice(0, 15)
            .map(w => ({
                rule: String(w.rule || '').slice(0, 60),
                line: (typeof w.line === 'number' && Number.isFinite(w.line)) ? Math.trunc(w.line) : null,
                rawMessage: String(w.rawMessage || '').slice(0, 400),
                didacticHint: String(w.didacticHint || '').slice(0, 400)
            }))
        : [];
    const effectiveActivityId = ctx.isProfessor
        ? (ctx.activityId || bodyActivityId || 'preview')
        : ctx.activityId;

    if (!ctx.isProfessor && (!effectiveActivityId || effectiveActivityId === 'preview')) {
        return res.status(403).json({
            success: false,
            error: 'O recurso de dicas não está disponível sem uma atividade vinculada.'
        });
    }

    if (!exerciseId || !ehObjectIdValido(String(exerciseId))) {
        return res.status(400).json({
            success: false,
            error: 'ID de exercício inválido.'
        });
    }

    if (typeof codigoAluno !== 'string' || !codigoAluno.trim()) {
        return res.status(400).json({
            success: false,
            error: 'Código ausente para gerar dica.'
        });
    }

    if (codigoAluno.length > MAX_CODE_CHARS) {
        return res.status(400).json({
            success: false,
            error: `O código excede o limite máximo permitido de ${MAX_CODE_CHARS} caracteres.`
        });
    }

    try {
        let maxHints = null;
        let hintsUsed = 0;
        let limitHintsEnabled = false;
        let config = null;

        if (effectiveActivityId && effectiveActivityId !== 'preview') {
            config = await ActivityConfig.findOne({ activityId: effectiveActivityId })
                .select('listId aiSyntaxHints aiLogicHints aiLimitHintsEnabled aiMaxHintsPerExercise aiMaxWarmthLevel')
                .lean();
        }
        const { isLinkedList, maxWarmthLevel } = resolverWarmthContexto({
            isProfessor: ctx.isProfessor,
            config,
            effectiveActivityId,
            previewListId
        });

        if (!ctx.isProfessor) {
            const flagHabilitada = tipoErroNorm === 'syntax'
                ? !!(config && config.aiSyntaxHints)
                : (tipoErroNorm === 'quality_warnings'
                    ? !!(config && (config.aiSyntaxHints || config.aiLogicHints))
                    : !!(config && config.aiLogicHints));

            if (!flagHabilitada) {
                return res.status(403).json({
                    success: false,
                    error: 'A geração de dicas não está habilitada para este tipo de erro nesta atividade.'
                });
            }

            if (config && config.listId) {
                const pertenceLista = await ExerciseList.exists({
                    _id: config.listId,
                    exercises: exerciseId
                });
                if (!pertenceLista) {
                    return res.status(403).json({
                        success: false,
                        error: 'Este exercício não pertence à atividade atual.'
                    });
                }
            }

            limitHintsEnabled = !!(config && config.aiLimitHintsEnabled);
            if (limitHintsEnabled) {
                maxHints = aiQueueService.normalizarMaxHints(config?.aiMaxHintsPerExercise);
                hintsUsed = await aiQueueService.getHintUsageCount({
                    userId: ctx.userId,
                    activityId: effectiveActivityId,
                    exerciseId
                });
            }
        }

        const statusCompilacao = aiQueueService.checkCompilationUnlock({
            userId: ctx.userId,
            activityId: effectiveActivityId,
            exerciseId,
            compileUnlockToken: compileUnlockToken || null
        });
        if (!statusCompilacao.allowed) {
            return res.status(429).json({
                success: false,
                requiresCompilation: true,
                error: 'A dica é liberada apenas uma vez a cada execução errada.',
                hintsUsed,
                maxHints
            });
        }

        const exercicio = await Exercise.findById(exerciseId)
            .select('title description exerciseMode templateCode functionSignature')
            .lean();
        if (!exercicio) {
            return res.status(404).json({
                success: false,
                error: 'Exercício não encontrado.'
            });
        }

        const casoFalhoNormalizado = (primeiroCasoFalho && typeof primeiroCasoFalho === 'object')
            ? {
                entrada: String(primeiroCasoFalho.entrada ?? primeiroCasoFalho.input ?? ''),
                saidaObtida: String(primeiroCasoFalho.saidaObtida ?? primeiroCasoFalho.got ?? ''),
                saidaEsperada: String(primeiroCasoFalho.saidaEsperada ?? primeiroCasoFalho.expected ?? '')
            }
            : null;

        const casosAprovados = (Array.isArray(bodyCasosAprovados) && bodyCasosAprovados.length > 0)
            ? bodyCasosAprovados
            : aiQueueService.obterCasosAprovadosRecentes(ctx.userId, exerciseId);

        const activeStreakHints = aiQueueService.getActiveStreakHints({
            userId: ctx.userId,
            activityId: effectiveActivityId,
            exerciseId,
            maxWarmthLevel
        });

        const logErroStr = typeof logErro === 'string' ? logErro : '';
        const cacheKey = crypto
            .createHash('sha256')
            .update(JSON.stringify({
                userId: String(ctx.userId),
                activityId: String(effectiveActivityId),
                exerciseId: String(exerciseId),
                codigoAluno,
                tipoErro: tipoErroNorm,
                logErro: logErroStr,
                casoFalhoNormalizado,
                qualityWarnings: qualityWarningsNorm,
                streakLen: activeStreakHints.length,
                maxWarmthLevel
            }))
            .digest('hex');

        const sanitizarQuotaAluno = (statusObj, queueObj) => (ctx.isProfessor
            ? { ...statusObj, ...queueObj, queue: queueObj }
            : {
                available: !!statusObj?.available,
                busy: !!queueObj?.busy,
                queued: queueObj?.queued || 0,
                totalInQueue: queueObj?.totalInQueue || 0
            });

        // 1. Controle Anti-Spam (apenas alunos): limite máximo de dicas por exercício (persistido no MongoDB)
        if (!ctx.isProfessor && maxHints !== null && hintsUsed >= maxHints) {
            const quota = await aiService.getQuotaStatus();
            const queueSummary = aiQueueService.getQueueSummary();
            return res.status(403).json({
                success: false,
                limitReached: true,
                error: 'Limite máximo de dicas atingido para este exercício.',
                hintsUsed,
                maxHints,
                quota: sanitizarQuotaAluno(quota, queueSummary)
            });
        }

        // 2. Deduplicação: se já existe job ativo ('queued' ou 'processing') para o mesmo código, devolve o jobId atual
        const activeExistingJob = aiQueueService.findActiveJobForDedup(ctx.userId, cacheKey);
        if (activeExistingJob) {
            const quota = await aiService.getQuotaStatus();
            const queueSummary = aiQueueService.getQueueSummary();
            const resumo = aiQueueService.enqueueJob({
                userId: ctx.userId,
                dedupKey: cacheKey
            });
            return res.status(202).json({
                success: true,
                queued: true,
                jobId: resumo.jobId,
                status: resumo.status,
                position: resumo.position,
                totalInQueue: resumo.totalInQueue,
                hintsUsed,
                maxHints,
                quota: sanitizarQuotaAluno(quota, queueSummary)
            });
        }

        // 3. Cache local de dica idêntica (responde estritamente sem vazar metadados internos)
        const cachedHint = aiQueueService.getCachedHint(cacheKey);
        if (cachedHint) {
            aiQueueService.consumeCompilationUnlock({
                userId: ctx.userId,
                activityId: effectiveActivityId,
                exerciseId
            });
            let hintsAtualizado = hintsUsed;
            if (!ctx.isProfessor && limitHintsEnabled) {
                hintsAtualizado = await aiQueueService.incrementHintUsage({
                    userId: ctx.userId,
                    activityId: effectiveActivityId,
                    exerciseId
                });
            }
            const professorWarmthCache = ctx.isProfessor
                ? (cachedHint._professorAiWarmth || {
                    current: Math.min(
                        activeStreakHints.length > 0
                            ? (activeStreakHints[activeStreakHints.length - 1].temperatura || 1)
                            : 1,
                        maxWarmthLevel
                    ),
                    max: maxWarmthLevel,
                    isLinkedList
                })
                : null;
            return res.json({
                dica: cachedHint.dica || '',
                linhas_suspeitas: Array.isArray(cachedHint.linhas_suspeitas) ? cachedHint.linhas_suspeitas : [],
                exemplo_ou_estrutura: cachedHint.exemplo_ou_estrutura || null,
                hintsUsed: hintsAtualizado,
                maxHints,
                ...(ctx.isProfessor && professorWarmthCache ? { professorAiWarmth: professorWarmthCache } : {})
            });
        }

        const statusOllama = await aiService.getQuotaStatus();
        if (!statusOllama.available) {
            const queueSummary = aiQueueService.getQueueSummary();
            return res.status(503).json({
                success: false,
                fallback: true,
                error: 'O serviço de dicas está indisponível no momento. Utilize as saídas exibidas abaixo para depurar seu código.',
                hintsUsed,
                maxHints,
                quota: sanitizarQuotaAluno(statusOllama, queueSummary)
            });
        }

        // 5. Enfileira na fila FIFO (concorrência máxima 1 no Ollama)
        const filaInfo = aiQueueService.enqueueJob({
            userId: ctx.userId,
            activityId: effectiveActivityId,
            exerciseId,
            dedupKey: cacheKey,
            isProfessor: ctx.isProfessor,
            hintsUsed,
            maxHints,
            executor: async ({ signal, timeoutMs }) => {
                const analise = await aiService.analisarErroAlunoIA(
                    {
                        enunciado: `${exercicio.title || ''}\n\n${exercicio.description || ''}`.trim(),
                        exerciseMode: exercicio.exerciseMode || 'main_default',
                        templateCode: exercicio.templateCode || '',
                        assinatura: exercicio.functionSignature || '',
                        codigoAluno,
                        tipoErro: tipoErroNorm,
                        logErro: logErroStr,
                        primeiroCasoFalho: casoFalhoNormalizado,
                        casosAprovados,
                        qualityWarnings: qualityWarningsNorm,
                        activeStreakHints,
                        maxWarmthLevel
                    },
                    { signal, timeoutMs }
                );

                const streakAtualizada = tipoErroNorm === 'quality_warnings'
                    ? null
                    : aiQueueService.updateActiveStreakHints({
                        userId: ctx.userId,
                        activityId: effectiveActivityId,
                        exerciseId,
                        mesmoFocoAnterior: analise.mesmo_foco_anterior,
                        focoErro: analise.foco_erro,
                        resumoOrientacao: analise.resumo_orientacao,
                        maxWarmthLevel
                    });

                const tempEfetiva = Number.isInteger(analise.temperatura_efetiva)
                    ? Math.min(analise.temperatura_efetiva, maxWarmthLevel)
                    : Math.min(streakAtualizada?.temperaturaAtual || 1, maxWarmthLevel);

                // Filtragem estrita para sigilo absoluto na interface do aluno
                const resultadoFinal = {
                    dica: analise.dica,
                    linhas_suspeitas: Array.isArray(analise.linhas_suspeitas) ? analise.linhas_suspeitas : [],
                    exemplo_ou_estrutura: analise.exemplo_ou_estrutura || null
                };
                if (ctx.isProfessor) {
                    resultadoFinal._professorAiWarmth = {
                        current: tempEfetiva,
                        max: maxWarmthLevel,
                        isLinkedList
                    };
                }

                aiQueueService.setCachedHint(cacheKey, resultadoFinal);
                return resultadoFinal;
            },
            onCompleted: async () => {
                if (ctx.isProfessor || !limitHintsEnabled) return 0;
                return aiQueueService.incrementHintUsage({
                    userId: ctx.userId,
                    activityId: effectiveActivityId,
                    exerciseId
                });
            }
        });

        if (filaInfo.status === 'completed') {
            const jobConcluido = await aiQueueService.getJobStatus(filaInfo.jobId, ctx.userId);
            if (jobConcluido && jobConcluido.result) {
                return res.json({
                    dica: jobConcluido.result.dica || '',
                    linhas_suspeitas: Array.isArray(jobConcluido.result.linhas_suspeitas) ? jobConcluido.result.linhas_suspeitas : [],
                    exemplo_ou_estrutura: jobConcluido.result.exemplo_ou_estrutura || null,
                    hintsUsed: jobConcluido.hintsUsed,
                    maxHints: jobConcluido.maxHints,
                    ...(ctx.isProfessor && jobConcluido.result._professorAiWarmth
                        ? { professorAiWarmth: jobConcluido.result._professorAiWarmth }
                        : {})
                });
            }
        }

        const queueSummary = aiQueueService.getQueueSummary();
        return res.status(202).json({
            success: true,
            queued: filaInfo.status === 'queued',
            jobId: filaInfo.jobId,
            status: filaInfo.status,
            position: filaInfo.position,
            totalInQueue: filaInfo.totalInQueue,
            hintsUsed: filaInfo.hintsUsed,
            maxHints: filaInfo.maxHints,
            quota: sanitizarQuotaAluno(statusOllama, queueSummary)
        });
    } catch (err) {
        console.warn('[IA Aluno] Erro ao enfileirar análise:', err?.message || err);
        const quota = await aiService.getQuotaStatus();
        const queueSummary = aiQueueService.getQueueSummary();
        return res.status(503).json({
            success: false,
            fallback: true,
            error: 'Não foi possível gerar a dica neste momento. Utilize as saídas exibidas abaixo para depurar seu código.',
            quota: ctx.isProfessor
                ? { ...quota, ...queueSummary, queue: queueSummary }
                : { available: !!quota.available, busy: !!queueSummary.busy, queued: queueSummary.queued, totalInQueue: queueSummary.totalInQueue }
        });
    }
});

async function handleStatusJobIA(req, res) {
    const ctx = obterContextoAuth(req);
    if (!ctx.userId) {
        return res.status(401).json({ success: false, error: 'Não autorizado: faça login pelo Moodle.' });
    }

    const statusJob = await aiQueueService.getJobStatus(req.params.jobId, ctx.userId);
    if (!statusJob) {
        return res.status(404).json({
            success: false,
            status: 'not_found',
            error: 'Solicitação na fila não encontrada ou expirada.'
        });
    }

    if (statusJob.status === 'completed' && statusJob.result) {
        return res.json({
            dica: statusJob.result.dica || '',
            linhas_suspeitas: Array.isArray(statusJob.result.linhas_suspeitas) ? statusJob.result.linhas_suspeitas : [],
            exemplo_ou_estrutura: statusJob.result.exemplo_ou_estrutura || null,
            hintsUsed: statusJob.hintsUsed,
            maxHints: statusJob.maxHints,
            ...(ctx.isProfessor && statusJob.result._professorAiWarmth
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
        quota: ctx.isProfessor
            ? statusJob.quota
            : {
                available: !!statusJob.quota?.available,
                busy: !!statusJob.quota?.busy,
                queued: statusJob.quota?.queued || 0,
                totalInQueue: statusJob.quota?.totalInQueue || 0
            }
    };

    return res.json(payload);
}

router.get('/aluno/dica-ia/status/:jobId', handleStatusJobIA);

function handleCancelarJobIA(req, res) {
    const ctx = obterContextoAuth(req);
    if (!ctx.userId) {
        return res.status(401).json({ success: false, error: 'Não autorizado.' });
    }
    const ok = aiQueueService.cancelJob(req.params.jobId, ctx.userId);
    return res.json({
        success: ok,
        status: ok ? 'cancelled' : 'not_found'
    });
}

router.post('/aluno/dica-ia/cancelar/:jobId', handleCancelarJobIA);

router._resolverWarmthContexto = resolverWarmthContexto;

module.exports = router;