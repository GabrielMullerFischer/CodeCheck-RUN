const path = require('path');
const fs = require('fs');
const lti = require('ltijs').Provider;
const ActivityConfig = require('../models/ActivityConfig');
const Exercise = require('../models/Exercise');
const ExerciseList = require('../models/ExerciseList');
const ActivityAttempt = require('../models/ActivityAttempt');
const StudentListGrade = require('../models/StudentListGrade');
const gradeService = require('../services/gradeService');
const { construirAuthContext, extrairRolesIsProfessor, comporIdentificadorAtividade } = require('../config/authContext');

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

async function renderTemplate(res, req, userName, activityId) {
    try {
        const auth = construirAuthContext(req, res);
        const isProf = auth.isProfessor === true;
        const isPreview = isProf && req.query.mode === 'preview';
        const arquivo = (!isProf || isPreview) ? 'aluno.html' : 'professor.html';
        const templatePath = path.resolve(__dirname, `../views/${arquivo}`);
        const ltikVal = (res.locals && res.locals.ltik) ? String(res.locals.ltik) : (auth.ltik || '');

        let exercicioAtual = null;
        let configAtividade = null;

        if (arquivo === 'aluno.html') {
            if (isProf && req.query.listId) {
                const listaPreview = await ExerciseList.findById(req.query.listId)
                    .select('authorId isPublic exercises')
                    .populate({ path: 'exercises', select: 'title description exerciseMode' })
                    .lean();
                const podeAcessarLista = listaPreview && (
                    listaPreview.isPublic !== false ||
                    !auth.userId ||
                    String(listaPreview.authorId) === String(auth.userId)
                );
                if (podeAcessarLista && listaPreview.exercises && listaPreview.exercises.length > 0) {
                    exercicioAtual = listaPreview.exercises[0];
                }
            }

            if (!exercicioAtual && isProf && req.query.exerciseId && /^[a-fA-F0-9]{24}$/.test(String(req.query.exerciseId))) {
                try {
                    const exPreview = await Exercise.findById(req.query.exerciseId)
                        .select('title description exerciseMode authorId isPublic')
                        .lean();
                    const podeAcessarEx = exPreview && (
                        exPreview.isPublic !== false ||
                        !auth.userId ||
                        String(exPreview.authorId) === String(auth.userId)
                    );
                    if (podeAcessarEx) {
                        exercicioAtual = exPreview;
                    }
                } catch { }
            }

            if (activityId && activityId !== 'preview') {
                configAtividade = await ActivityConfig.findOne({ activityId })
                    .select('listId hasTimeLimit enableSyntaxGuide')
                    .populate({
                        path: 'listId',
                        select: 'exercises',
                        populate: { path: 'exercises', select: 'title description exerciseMode' }
                    })
                    .lean();
                if (!exercicioAtual && configAtividade && configAtividade.listId && configAtividade.listId.exercises && configAtividade.listId.exercises.length > 0) {
                    exercicioAtual = configAtividade.listId.exercises[0];
                }
            }
        }

        // Se for aluno em atividade cronometrada que ainda não iniciou o cronômetro,
        // NÃO enviamos o enunciado no HTML inicial (evita leitura prévia via F12/Elements).
        let precisaIniciarTimer = false;
        if (!isProf && !isPreview && configAtividade && configAtividade.hasTimeLimit && activityId && activityId !== 'preview') {
            const userId = auth.userId;
            const attemptExists = await ActivityAttempt.exists({ userId, activityId });
            if (!attemptExists) {
                precisaIniciarTimer = true;
            }
        }

        const tituloFinal = precisaIniciarTimer
            ? "Atividade Cronometrada"
            : (exercicioAtual ? exercicioAtual.title : "Questão não configurada");

        const descFinal = precisaIniciarTimer
            ? "Esta atividade possui contagem de tempo. Clique no botão 'Iniciar Atividade' no aviso para iniciar o cronômetro e liberar as questões."
            : (exercicioAtual ? exercicioAtual.description : "Aguardando enunciado pelo professor.");

        const modoInicial = (!precisaIniciarTimer && exercicioAtual) ? exercicioAtual.exerciseMode : 'main_default';
        const labelRestaurarInicial = modoInicial === 'function'
            ? 'Restaurar Função'
            : (modoInicial === 'main_custom' ? 'Restaurar Padrão' : 'Restaurar main()');

        const enableSyntaxGuide = (arquivo === 'aluno.html')
            ? (configAtividade ? (configAtividade.enableSyntaxGuide !== false) : true)
            : false;
        const scriptSyntaxGuideTag = enableSyntaxGuide
            ? '<script src="/syntaxGuideData.js?v=20261126_1"></script>'
            : '';

        let rawReturnUrl = res.locals?.token?.platformContext?.launchPresentation?.return_url
            || req.session?.returnUrl
            || '';
        rawReturnUrl = String(rawReturnUrl || '').trim();
        if (!rawReturnUrl && process.env.LTI_PLATFORM_URL) {
            const baseUrl = String(process.env.LTI_PLATFORM_URL).trim().replace(/\/+$/, '');
            if (baseUrl) {
                rawReturnUrl = /^\d+$/.test(String(auth.courseId || ''))
                    ? `${baseUrl}/course/view.php?id=${auth.courseId}`
                    : baseUrl;
            }
        }
        const returnUrlFinal = /^https?:\/\//i.test(rawReturnUrl) ? rawReturnUrl : '';

        fs.readFile(templatePath, 'utf8', (err, html) => {
            if (err) return res.status(500).send("Erro ao carregar HTML.");

            let finalHtml = html
                .replace(/{{LTIK_TOKEN}}/g, escapeHtml(ltikVal))
                .replace(/{{NOME_QUESTAO}}/g, escapeHtml(tituloFinal))
                .replace(/{{DESCRICAO_QUESTAO}}/g, escapeHtml(descFinal))
                .replace(/{{IS_PROFESSOR_VAL}}/g, isProf ? 'true' : 'false')
                .replace(/{{ACTIVITY_ID}}/g, escapeHtml(activityId))
                .replace(/{{LABEL_RESTAURAR_CODIGO}}/g, escapeHtml(labelRestaurarInicial))
                .replace(/{{SCRIPT_SYNTAX_GUIDE}}/g, scriptSyntaxGuideTag)
                .replace(/{{RETURN_URL}}/g, escapeHtml(returnUrlFinal));

            res.send(finalHtml);
        });
    } catch (error) {
        console.error("Erro no renderTemplate:", error);
        res.status(500).send("Erro interno nos dados.");
    }
}

async function setup(app) {
    await lti.setup(process.env.LTI_ENCRYPTION_KEY,
        { url: process.env.MONGO_DB_URI },
        {
            cookies: { secure: true, sameSite: 'None' },
            devMode: process.env.NODE_ENV === 'development' || process.env.LTI_DEV_MODE === 'true'
        }
    );

    await lti.deploy({ port: parseInt(process.env.PORT) + 1 });

    try {
        await lti.registerPlatform({
            url: process.env.LTI_PLATFORM_URL,
            name: process.env.LTI_PLATFORM_NAME,
            clientId: process.env.LTI_CLIENT_ID,
            authenticationEndpoint: process.env.LTI_AUTH_ENDPOINT,
            accesstokenEndpoint: process.env.LTI_TOKEN_ENDPOINT,
            authConfig: {
                method: 'JWK_SET',
                key: process.env.LTI_KEYSET_ENDPOINT
            }
        });
        console.log("Plataforma registrada/verificada.");
    } catch (err) {
        console.log("ℹPlataforma já estava registrada.");
    }

    lti.whitelist(
        { route: '/healthz', method: 'get' },
        { route: '/syntaxGuideData.js', method: 'get' },
        { route: '/js/aluno.js', method: 'get' },
        { route: '/js/professor.js', method: 'get' },
        { route: '/js/funcaoC.js', method: 'get' },
        { route: /^\/js\/.*/, method: 'get' },
        { route: /^\/css\/.*/, method: 'get' },
        { route: '/favicon.ico', method: 'get' }
    );

    app.use(lti.app);

    lti.onConnect(async (token, req, res) => {
        const roles = token.platformContext.roles || [];
        const isProf = extrairRolesIsProfessor(roles);

        const rawActivityId = token.platformContext?.resource?.id ? String(token.platformContext.resource.id) : '';
        const courseId = token.platformContext?.context?.id ? String(token.platformContext.context.id) : '';
        const userName = token.userInfo?.name || token.userInfo?.given_name || (isProf ? 'Professor' : 'Aluno');
        const returnUrl = token.platformContext?.launchPresentation?.return_url
            ? String(token.platformContext.launchPresentation.return_url).trim()
            : '';

        const activityId = comporIdentificadorAtividade(rawActivityId, courseId);
        const ep = token.platformContext?.endpoint || null;
        const ltiAgsContext = gradeService.extrairContextoAgsDoToken(token);
        console.log('[LTI AGS] onConnect:', JSON.stringify({
            activityId,
            isProf: !!isProf,
            hasEndpoint: Boolean(ep),
            lineitem: ep?.lineitem || null,
            lineitems: ep?.lineitems || null,
            scopes: Array.isArray(ep?.scope) ? ep.scope.length : 0
        }));

        req.session.userId = token.user;
        req.session.isProfessor = !!isProf;
        req.session.activityId = activityId;
        req.session.rawActivityId = rawActivityId;
        req.session.courseId = courseId;
        req.session.userName = userName;
        req.session.returnUrl = returnUrl;
        if (ltiAgsContext) {
            req.session.ltiAgsContext = ltiAgsContext;
        }
        req.auth = construirAuthContext(req, res);

        if (ltiAgsContext && activityId) {
            ActivityConfig.updateOne({ activityId }, { $set: { ltiAgsContext } }).catch(() => { });
            if (!isProf && token.user) {
                StudentListGrade.updateMany(
                    { activityId, userId: String(token.user) },
                    { $set: { ltiContext: ltiAgsContext } }
                ).catch(() => { });
            }
        }

        req.session.save(() => {
            renderTemplate(res, req, userName, activityId);
        });
    });
}

module.exports = { setup, lti };