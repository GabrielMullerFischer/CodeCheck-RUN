const Minio = require('minio');
const infraHealth = require('./infraHealthService');

const minioClient = new Minio.Client({
    endPoint: process.env.MINIO_ENDPOINT || 'localhost',
    port: parseInt(process.env.MINIO_PORT) || 9000,
    useSSL: false,
    accessKey: process.env.MINIO_ACCESS_KEY,
    secretKey: process.env.MINIO_SECRET_KEY
});

const MAX_SUBMISSION_HISTORY = parseInt(process.env.MAX_SUBMISSION_HISTORY, 10) || 100;
const BUCKET_NAME = process.env.MINIO_NAME || 'arquivos-alunos';

async function executarMinio(operacao, fn) {
    try {
        const res = await fn();
        infraHealth.registrarSucessoServico('minio');
        return res;
    } catch (err) {
        if (err && !infraHealth.isErroMinioNaoEncontrado(err)) {
            err.infraService = 'minio';
            infraHealth.registrarFalhaServico('minio', `minio.${operacao}`, err);
        }
        throw err;
    }
}

async function initMinio() {
    try {
        return await executarMinio('initMinio', async () => {
            console.log("Verificando bucket no MinIO...");
            const exists = await minioClient.bucketExists(BUCKET_NAME);
            if (!exists) {
                await minioClient.makeBucket(BUCKET_NAME, 'us-east-1');
                console.log(`Bucket '${BUCKET_NAME}' criado com sucesso.`);
            } else {
                console.log(`Bucket '${BUCKET_NAME}' já existe.`);
            }
        });
    } catch (err) {
        console.error("Erro de conexão com o MinIO:", err.message);
        throw err;
    }
}

function validarSegmentoCaminho(valor, nomeCampo = 'identificador') {
    const str = String(valor || '').trim();
    if (!str || /[\/\\]|\.\./.test(str)) {
        throw new Error(`Segmento inválido para armazenamento (${nomeCampo}).`);
    }
    return str;
}

function isTestUser(userId, session) {
    if (session?.isProfessor === true) return true;
    if (!session?.userId && (userId === 'preview_user' || userId === 'professor_test')) {
        return true;
    }
    return false;
}

// Rascunhos isolados por exercício
async function salvarRascunho(userId, activityId, exerciseId, code, session = null) {
    if (isTestUser(userId, session)) return null;
    const uSafe = validarSegmentoCaminho(userId, 'userId');
    const aSafe = validarSegmentoCaminho(activityId, 'activityId');
    const eSafe = validarSegmentoCaminho(exerciseId, 'exerciseId');
    const objectName = `drafts/${uSafe}/${aSafe}/${eSafe}.c`;
    const buffer = Buffer.from(code, 'utf-8');
    return executarMinio('salvarRascunho', async () => {
        await minioClient.putObject(BUCKET_NAME, objectName, buffer);
        return objectName;
    });
}

// Lê rascunho isolado por exercício e atividade da disciplina
async function lerRascunho(userId, activityId, exerciseId, session = null) {
    if (isTestUser(userId, session)) return null;
    const uSafe = validarSegmentoCaminho(userId, 'userId');
    const aSafe = validarSegmentoCaminho(activityId, 'activityId');
    const eSafe = validarSegmentoCaminho(exerciseId, 'exerciseId');
    const objectName = `drafts/${uSafe}/${aSafe}/${eSafe}.c`;
    return executarMinio('lerRascunho', async () => {
        const stream = await minioClient.getObject(BUCKET_NAME, objectName);
        return new Promise((resolve, reject) => {
            const chunks = [];
            stream.on('data', chunk => chunks.push(chunk));
            stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
            stream.on('error', err => reject(err));
        });
    });
}

// Salva arquivos genéricos de texto/JSON (usado para o log bruto)
async function salvarArquivo(caminho, conteudo) {
    const buffer = Buffer.from(conteudo || '', 'utf-8');
    return executarMinio('salvarArquivo', async () => {
        await minioClient.putObject(BUCKET_NAME, caminho, buffer, buffer.length, {
            'Content-Type': 'application/json; charset=utf-8'
        });
        return caminho;
    });
}

async function removerArquivoSeguro(caminho) {
    if (!caminho || caminho === 'preview') return;
    try {
        const objectName = String(caminho).replace(/^\/+/, '');
        if (!objectName || objectName.includes('..') || objectName.includes('\\')) return;
        await minioClient.removeObject(BUCKET_NAME, objectName);
    } catch {
        // Melhor esforço no rollback compensatório
    }
}

// Histórico de submissões mantidas por exercício do aluno (as 10 últimas no total, protegendo sempre o código mais rápido)
async function arquivarSubmissao(userId, activityId, exerciseId, code, caminhoProtegido = null, session = null) {
    if (isTestUser(userId, session)) return 'preview';
    const uSafe = validarSegmentoCaminho(userId, 'userId');
    const aSafe = validarSegmentoCaminho(activityId, 'activityId');
    const eSafe = validarSegmentoCaminho(exerciseId, 'exerciseId');
    const prefixo = `historico/${aSafe}/${eSafe}/${uSafe}/`;

    const objetos = [];
    const stream = minioClient.listObjectsV2(BUCKET_NAME, prefixo, true);

    await new Promise((resolve) => {
        stream.on('data', obj => objetos.push(obj));
        stream.on('end', resolve);
        stream.on('error', () => resolve());
    });

    // Filtra estritamente os arquivos de código (.c) para contar as submissões reais
    const arquivosCodigo = objetos.filter(obj => obj && obj.name && obj.name.endsWith('.c'));

    // Normaliza caminhos protegidos contra exclusão (ex.: mais rápido e submissão avaliada pelo professor)
    const listaProtegidaBruta = Array.isArray(caminhoProtegido) ? caminhoProtegido : [caminhoProtegido];
    const pathsProtegidos = new Set(
        listaProtegidaBruta
            .filter(p => typeof p === 'string' && p.trim() && p !== 'NOVO')
            .map(p => p.replace(/^\/+/, ''))
    );

    // Candidatos à exclusão nunca incluem arquivos protegidos do aluno
    const candidatosRemocao = arquivosCodigo.filter(obj => !pathsProtegidos.has(obj.name));

    const limiteMinio = MAX_SUBMISSION_HISTORY + 1;

    if (candidatosRemocao.length >= limiteMinio) {
        candidatosRemocao.sort((a, b) => {
            const matchA = (a.name || '').match(/(\d+)\.c$/);
            const matchB = (b.name || '').match(/(\d+)\.c$/);
            const tA = matchA ? parseInt(matchA[1], 10) : 0;
            const tB = matchB ? parseInt(matchB[1], 10) : 0;
            if (tA && tB && tA !== tB) return tA - tB;
            return new Date(a.lastModified) - new Date(b.lastModified);
        });
        const qtdRemover = candidatosRemocao.length - (limiteMinio - 1);
        const excedentes = candidatosRemocao.slice(0, qtdRemover);

        for (const ex of excedentes) {
            await minioClient.removeObject(BUCKET_NAME, ex.name).catch(() => { });
            const logName = ex.name.replace(/\.c$/, '.json');
            await minioClient.removeObject(BUCKET_NAME, logName).catch(() => { });
        }
    }

    // Limpa eventuais arquivos .json órfãos (cujo código .c não exista mais)
    const nomesValidosC = new Set(arquivosCodigo.map(o => o.name));
    const arquivosJson = objetos.filter(obj => obj && obj.name && obj.name.endsWith('.json'));
    for (const j of arquivosJson) {
        const esperadoC = j.name.replace(/\.json$/, '.c');
        if (!nomesValidosC.has(esperadoC)) {
            await minioClient.removeObject(BUCKET_NAME, j.name).catch(() => { });
        }
    }

    const timestamp = Date.now();
    const nomeArquivo = `${prefixo}${timestamp}.c`;
    return executarMinio('arquivarSubmissao', async () => {
        await minioClient.putObject(BUCKET_NAME, nomeArquivo, Buffer.from(code, 'utf-8'));
        return nomeArquivo;
    });
}

// Lê arquivo do MinIO por caminho
async function lerArquivoPorPath(caminho) {
    if (!caminho || caminho === 'preview') {
        const err = new Error("Caminho não fornecido ou em modo preview.");
        err.code = 'PreviewIgnored';
        throw err;
    }
    const objectName = String(caminho).replace(/^\/+/, '');
    if (!objectName || objectName.includes('..') || objectName.includes('\\')) {
        throw new Error("Caminho de objeto inválido.");
    }

    const lerDoBucket = (bucket) => {
        return new Promise((resolve, reject) => {
            minioClient.getObject(bucket, objectName, (err, dataStream) => {
                if (err) return reject(err);
                const chunks = [];
                dataStream.on('data', chunk => chunks.push(chunk));
                dataStream.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
                dataStream.on('error', errStream => reject(errStream));
            });
        });
    };

    return executarMinio('lerArquivoPorPath', async () => {
        try {
            return await lerDoBucket(BUCKET_NAME);
        } catch (err) {
            if (err.code === 'NoSuchKey' && BUCKET_NAME !== 'arquivos-alunos') {
                try {
                    return await lerDoBucket('arquivos-alunos');
                } catch { }
            }
            console.error(`[MinIO] Erro ao obter objeto "${objectName}":`, err.message);
            throw err;
        }
    });
}

// Limpa arquivos de uma atividade ao remiver da submissão
async function limparArquivosAtividade(activityId) {
    if (!activityId || activityId === 'preview') return;
    try {
        const aSafe = validarSegmentoCaminho(activityId, 'activityId');
        const objetosParaRemover = [];

        const streamHist = minioClient.listObjectsV2(BUCKET_NAME, `historico/${aSafe}/`, true);
        await new Promise((resolve) => {
            streamHist.on('data', obj => { if (obj && obj.name) objetosParaRemover.push(obj.name); });
            streamHist.on('end', resolve);
            streamHist.on('error', () => resolve());
        });

        const streamDrafts = minioClient.listObjectsV2(BUCKET_NAME, 'drafts/', true);
        await new Promise((resolve) => {
            streamDrafts.on('data', obj => {
                if (obj && obj.name) {
                    const partes = obj.name.split('/');
                    if (partes.length === 4 && partes[0] === 'drafts' && partes[2] === aSafe) {
                        objetosParaRemover.push(obj.name);
                    }
                }
            });
            streamDrafts.on('end', resolve);
            streamDrafts.on('error', () => resolve());
        });

        if (objetosParaRemover.length > 0) {
            await minioClient.removeObjects(BUCKET_NAME, objetosParaRemover);
        }
    } catch (err) {
        console.error(`Erro ao limpar arquivos da atividade ${activityId} no MinIO:`, err.message);
    }
}

// Salva a solução/rascunho único do professor por exercício (sobrescreve a versão anterior)
async function salvarRascunhoProfessor(profId, exerciseId, code) {
    const pSafe = validarSegmentoCaminho(profId, 'profId');
    const eSafe = validarSegmentoCaminho(exerciseId, 'exerciseId');
    const objectName = `professores/${pSafe}/solucoes/${eSafe}.c`;
    const buffer = Buffer.from(code || '', 'utf-8');
    return executarMinio('salvarRascunhoProfessor', async () => {
        await minioClient.putObject(BUCKET_NAME, objectName, buffer);
        return objectName;
    });
}

// Lê a solução/rascunho único do professor por exercício
async function lerRascunhoProfessor(profId, exerciseId) {
    const pSafe = validarSegmentoCaminho(profId, 'profId');
    const eSafe = validarSegmentoCaminho(exerciseId, 'exerciseId');
    const objectName = `professores/${pSafe}/solucoes/${eSafe}.c`;
    return executarMinio('lerRascunhoProfessor', async () => {
        const stream = await minioClient.getObject(BUCKET_NAME, objectName);
        return new Promise((resolve, reject) => {
            const chunks = [];
            stream.on('data', chunk => chunks.push(chunk));
            stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
            stream.on('error', err => reject(err));
        });
    });
}

// Remove a solução do professor caso o exercício seja excluído definitivamente do banco
async function removerRascunhoProfessor(profId, exerciseId) {
    try {
        const pSafe = validarSegmentoCaminho(profId, 'profId');
        const eSafe = validarSegmentoCaminho(exerciseId, 'exerciseId');
        const objectName = `professores/${pSafe}/solucoes/${eSafe}.c`;
        await minioClient.removeObject(BUCKET_NAME, objectName);
    } catch {
        // Se não existir, ignora silenciosamente
    }
}

module.exports = {
    initMinio,
    MAX_SUBMISSION_HISTORY,
    salvarRascunho,
    lerRascunho,
    salvarRascunhoProfessor,
    lerRascunhoProfessor,
    removerRascunhoProfessor,
    salvarArquivo,
    removerArquivoSeguro,
    arquivarSubmissao,
    lerArquivoPorPath,
    limparArquivosAtividade
};