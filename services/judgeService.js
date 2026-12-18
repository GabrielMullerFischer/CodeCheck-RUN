const { k8sApi, namespace } = require('../config/kubernetes');
const crypto = require('crypto');
const zlib = require('zlib');
const warmPoolService = require('./warmPoolService');
const FuncaoC = require('../public/js/funcaoC');
const { CancelamentoError, isCancelamento, criarTokenCancelamento } = require('./jobControl');

// Mesmo teto do warm pool (MAX_CONCURRENT_COMPILATIONS).
const MAX_CONCURRENT = warmPoolService.MAX_FAST_PODS || Math.max(1, parseInt(process.env.MAX_CONCURRENT_COMPILATIONS, 10) || 6);
let activeExecutions = 0;
const executionQueue = [];

// ---------------------------------------------------------------------------
// Registro de jobs ativos (para cancelamento pelo aluno)
// chave: `${ownerKey}:${jobId}` -> token de cancelamento
// ---------------------------------------------------------------------------
const jobsAtivos = new Map();

function sanitizarJobIdPublico(jobId) {
    const limpo = String(jobId || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 64);
    return limpo || null;
}

function registrarJob(ownerKey, jobId, meta = {}) {
    const idPublico = sanitizarJobIdPublico(jobId);
    if (!ownerKey || !idPublico) return criarTokenCancelamento({ ...meta, ownerKey, jobId: null });
    const token = criarTokenCancelamento({ ...meta, ownerKey: String(ownerKey), jobId: idPublico });
    jobsAtivos.set(`${ownerKey}:${idPublico}`, token);
    return token;
}

function finalizarJob(token) {
    if (!token) return;
    token.phase = 'finished';
    if (token.ownerKey && token.jobId) {
        const chave = `${token.ownerKey}:${token.jobId}`;
        if (jobsAtivos.get(chave) === token) jobsAtivos.delete(chave);
    }
}

/**
 * Cancela o job do próprio aluno. `jobId === 'current'` cancela qualquer job ativo do aluno.
 * Retorna { found, cancelled, phase }.
 */
function cancelarJob(ownerKey, jobId) {
    if (!ownerKey) return { found: false, cancelled: false, phase: null };
    const alvos = [];
    if (String(jobId) === 'current') {
        for (const [chave, token] of jobsAtivos.entries()) {
            if (chave.startsWith(`${ownerKey}:`)) alvos.push(token);
        }
    } else {
        const idPublico = sanitizarJobIdPublico(jobId);
        const token = idPublico ? jobsAtivos.get(`${ownerKey}:${idPublico}`) : null;
        if (token) alvos.push(token);
    }
    if (alvos.length === 0) return { found: false, cancelled: false, phase: null };
    let algumCancelado = false;
    let fase = null;
    for (const token of alvos) {
        fase = token.phase;
        if (token.cancel()) algumCancelado = true;
    }
    return { found: true, cancelled: algumCancelado, phase: fase };
}

function getMaxSubmissionQueueSize() {
    const val = parseInt(process.env.MAX_SUBMISSION_QUEUE_SIZE, 10);
    return Number.isFinite(val) && val >= 1 ? val : 100;
}

// Mapa de usuário -> timestamp do bloqueio (libera compilação automaticamente após 45s contra travamentos)
const activeUsers = new Map();
const USER_LOCK_TTL_MS = 45 * 1000; // Limite máximo de 45 segundos por usuário
const QUEUE_WAIT_TIMEOUT_MS = 60 * 1000; // Limite máximo de 60 segundos de espera na fila

function extrairUserId(containerName) {
    if (!containerName) return null;
    const match = String(containerName).match(/^(?:judge|test)_([^_]+)/);
    return match ? match[1] : String(containerName);
}

function adquirirTravaUsuario(containerName) {
    const uid = extrairUserId(containerName);
    if (!uid) return true;
    const agora = Date.now();
    if (activeUsers.size > 100) {
        for (const [key, ts] of activeUsers.entries()) {
            if (!ts || (agora - ts) >= USER_LOCK_TTL_MS) {
                activeUsers.delete(key);
            }
        }
    }
    const lockTime = activeUsers.get(uid);

    // Se o usuário já está executando e o bloqueio tem MENOS de 45 segundos, bloqueia segunda compilação
    if (lockTime && (agora - lockTime < USER_LOCK_TTL_MS)) {
        return false;
    }

    // Se não existia ou se já ultrapassou os 45 segundos (auto-destrava contra travamentos), libera e renova
    activeUsers.set(uid, agora);
    return true;
}

function liberarTravaUsuario(containerName) {
    const uid = extrairUserId(containerName);
    if (uid) activeUsers.delete(uid);
}

async function isAlreadyRunning(containerName) {
    const conseguiuTrava = adquirirTravaUsuario(containerName);
    return !conseguiuTrava;
}

function adquirirVagaNaFila(timeoutMs = QUEUE_WAIT_TIMEOUT_MS, token = null) {
    return new Promise((resolve, reject) => {
        if (token && token.cancelled) {
            return reject(new CancelamentoError());
        }
        if (activeExecutions < MAX_CONCURRENT) {
            activeExecutions++;
            return resolve();
        }

        const maxQueueSize = getMaxSubmissionQueueSize();
        if (executionQueue.length >= maxQueueSize) {
            const err = new Error("A fila de compilação está cheia no momento. Aguarde alguns segundos e clique em RUN novamente.");
            err.code = 'SUBMISSION_QUEUE_FULL';
            err.statusCode = 503;
            return reject(err);
        }

        let timer = null;
        let desregistrar = () => { };
        const itemFila = () => {
            if (timer) clearTimeout(timer);
            desregistrar();
            resolve();
        };

        timer = setTimeout(() => {
            desregistrar();
            const idx = executionQueue.indexOf(itemFila);
            if (idx !== -1) executionQueue.splice(idx, 1);
            reject(new Error("Tempo limite de espera na fila de compilação excedido. Tente novamente em instantes."));
        }, timeoutMs);

        executionQueue.push(itemFila);

        // Cancelamento enquanto aguarda na fila: apenas remove o item (não consome vaga)
        if (token) {
            desregistrar = token.onCancel(() => {
                const idx = executionQueue.indexOf(itemFila);
                if (idx !== -1) {
                    executionQueue.splice(idx, 1);
                    if (timer) clearTimeout(timer);
                    reject(new CancelamentoError());
                }
            });
        }
    });
}

function liberarVagaNaFila() {
    activeExecutions--;
    if (executionQueue.length > 0) {
        activeExecutions++;
        const next = executionQueue.shift();
        if (typeof next === 'function') next();
    }
}

function normalize(s) {
    if (!s) return '';
    let res = s.toString()
        .replace(/\r/g, '')
        .split('\n')
        .map(line => line.trimEnd())
        .join('\n')
        .trim();

    // Se contiver chaves de vetor/matriz, padroniza espaçamento: { 1 , 2 } -> {1, 2}
    if (res.includes('{') || res.includes('}')) {
        res = res
            .replace(/\{\s*/g, '{')
            .replace(/\s*\}/g, '}')
            .replace(/\s*,\s*/g, ', ');
    }
    return res;
}

function normalizarModoExercicio(mode) {
    if (mode === 'main_custom' || mode === 'function') return mode;
    return 'main_default';
}

function limparComentariosInput(inputRaw) {
    if (inputRaw === null || inputRaw === undefined) return '';
    const linhas = String(inputRaw).replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const filtradas = [];
    for (const linha of linhas) {
        if (/^\s*\/\/.*$/.test(linha)) {
            continue;
        }
        filtradas.push(linha.replace(/\/\/.*$/, '').trimEnd());
    }
    return filtradas.join('\n');
}

function extrairAssinaturaFuncaoC(assinaturaOuTemplate) {
    return FuncaoC.parsearAssinatura(assinaturaOuTemplate);
}

const MACROS_RESERVADAS_SANDBOX = new Set([
    'fprintf', 'fopen', 'fdopen', 'fwrite', 'fputs', 'fputc',
    'fflush', 'fclose', 'setbuf', 'setvbuf', 'dup', 'dup2', 'close',
    'main', 'return', 'exit', '_exit', '__attribute__'
]);

function terminaComBarraInvertidaSemEscape(linha) {
    let count = 0;
    for (let i = linha.length - 1; i >= 0 && linha[i] === '\\'; i--) {
        count++;
    }
    return count % 2 === 1;
}

function validarProtecaoLexicaEPreprocessador(linhasAluno, indicesProtegidosSet = new Set()) {
    let emComentarioBloco = false;
    let continuacaoComentarioLinha = false;
    let profundidadePreproc = 0;

    for (let i = 0; i < linhasAluno.length; i++) {
        const ehProtegida = indicesProtegidosSet.has(i);
        if (ehProtegida && (emComentarioBloco || continuacaoComentarioLinha)) {
            return {
                valido: false,
                error: "Violação de linha protegida pelo professor: Não é permitido comentar linhas travadas com cadeado."
            };
        }
        if (ehProtegida && profundidadePreproc > 0) {
            return {
                valido: false,
                error: "Violação de linha protegida pelo professor: Não é permitido envolver linhas travadas com diretivas condicionais (#if/#ifdef/#ifndef)."
            };
        }

        const linha = linhasAluno[i];
        let dentroAspas = false;
        let dentroAspasSimples = false;
        let codigoAtivo = '';
        let entrouComentarioLinha = continuacaoComentarioLinha;

        if (!continuacaoComentarioLinha) {
            for (let c = 0; c < linha.length; c++) {
                const ch = linha[c];
                const prox = linha[c + 1];

                if (emComentarioBloco) {
                    if (ch === '*' && prox === '/') {
                        emComentarioBloco = false;
                        c++;
                    }
                    continue;
                }

                if (dentroAspas) {
                    codigoAtivo += ch;
                    if (ch === '\\' && prox !== undefined) {
                        codigoAtivo += prox;
                        c++;
                    } else if (ch === '"') {
                        dentroAspas = false;
                    }
                    continue;
                }

                if (dentroAspasSimples) {
                    codigoAtivo += ch;
                    if (ch === '\\' && prox !== undefined) {
                        codigoAtivo += prox;
                        c++;
                    } else if (ch === "'") {
                        dentroAspasSimples = false;
                    }
                    continue;
                }

                if (ch === '/' && prox === '*') {
                    emComentarioBloco = true;
                    c++;
                } else if (ch === '/' && prox === '/') {
                    entrouComentarioLinha = true;
                    break;
                } else {
                    if (ch === '"') dentroAspas = true;
                    else if (ch === "'") dentroAspasSimples = true;
                    codigoAtivo += ch;
                }
            }
        }

        continuacaoComentarioLinha = entrouComentarioLinha && terminaComBarraInvertidaSemEscape(linha);

        const ativoTrim = codigoAtivo.trim();
        if (/^#\s*(?:if|ifdef|ifndef)\b/.test(ativoTrim)) {
            profundidadePreproc++;
        } else if (/^#\s*endif\b/.test(ativoTrim)) {
            if (profundidadePreproc > 0) profundidadePreproc--;
        }

        if (!ehProtegida) {
            const defMatch = ativoTrim.match(/^#\s*(?:define|undef)\s+([a-zA-Z_]\w*)/);
            if (defMatch) {
                const nomeMacro = defMatch[1];
                if (MACROS_RESERVADAS_SANDBOX.has(nomeMacro) || nomeMacro.startsWith('__cc_')) {
                    return {
                        valido: false,
                        error: `Violação de segurança: Não é permitido redefinir ou remover macros reservadas do ambiente de correção (${nomeMacro}).`
                    };
                }
            }
        }
    }

    return { valido: true };
}

function prepararCodigoMainCustom(code, templateCode, isCustomDebug = false) {
    const tplRaw = String(templateCode || '').replace(/\r/g, '');
    if (!tplRaw.trim()) {
        return { valido: true, codeFinal: code, useOfficialOut: false };
    }

    const linhasTpl = tplRaw.split('\n').map((linha, tplIdx) => {
        const isStar = /^\s*\*\*\*/.test(linha);
        const isHash = /^\s*###/.test(linha);
        const isProtected = isStar || isHash;
        const cleanText = isProtected ? linha.replace(/^(\s*)(?:\*\*\*|###)/, '$1') : linha;
        return {
            tplIdx,
            isStar,
            isHash,
            isProtected,
            cleanText
        };
    });

    const protegidas = linhasTpl.filter(l => l.isProtected);
    if (protegidas.length === 0) {
        return { valido: true, codeFinal: code, useOfficialOut: false };
    }

    const lastProtectedTplIdx = protegidas[protegidas.length - 1].tplIdx;
    let lastFreeTplIdx = -1;
    for (let i = lastProtectedTplIdx - 1; i >= 0; i--) {
        if (!linhasTpl[i].isProtected) {
            lastFreeTplIdx = i;
            break;
        }
    }

    const prefixAndMid = lastFreeTplIdx === -1
        ? protegidas
        : protegidas.filter(p => p.tplIdx < lastFreeTplIdx);
    const suffix = lastFreeTplIdx === -1
        ? []
        : protegidas.filter(p => p.tplIdx > lastFreeTplIdx);

    const linhasAluno = String(code || '').replace(/\r/g, '').split('\n');
    let cursor = 0;

    for (const p of prefixAndMid) {
        let achou = -1;
        for (let i = cursor; i < linhasAluno.length; i++) {
            if (linhasAluno[i].trim() === p.cleanText.trim()) {
                achou = i;
                break;
            }
        }
        if (achou === -1) {
            return {
                valido: false,
                error: "Violação de linha protegida pelo professor: Uma ou mais linhas travadas com cadeado foram modificadas ou removidas. Clique em 'Restaurar' para recuperar a estrutura original."
            };
        }
        p.matchedLineIdx = achou;
        cursor = achou + 1;
    }

    let upper = linhasAluno.length - 1;
    for (let k = suffix.length - 1; k >= 0; k--) {
        const p = suffix[k];
        let achou = -1;
        for (let i = upper; i >= cursor; i--) {
            if (linhasAluno[i].trim() === p.cleanText.trim()) {
                achou = i;
                break;
            }
        }
        if (achou === -1) {
            return {
                valido: false,
                error: "Violação de linha protegida pelo professor: Uma ou mais linhas travadas com cadeado foram modificadas ou removidas. Clique em 'Restaurar' para recuperar a estrutura original."
            };
        }
        p.matchedLineIdx = achou;
        upper = achou - 1;
    }

    // Verifica comentários em bloco, continuação de linha em //, #if/#ifdef sobre linhas travadas e macros reservadas
    const indicesProtegidosSet = new Set(protegidas.map(p => p.matchedLineIdx));
    const validacaoLexica = validarProtecaoLexicaEPreprocessador(linhasAluno, indicesProtegidosSet);
    if (!validacaoLexica.valido) {
        return validacaoLexica;
    }

    // Na aba "Depuração" livre, retorna o stdout completo (incluindo prints de debug + prints do template)
    if (isCustomDebug) {
        return {
            valido: true,
            codeFinal: code,
            useOfficialOut: false
        };
    }

    const symId = crypto.randomBytes(4).toString('hex');
    const outSym = `__cc_out_${symId}`;
    const initSym = `__cc_init_${symId}`;
    const secretFd = 40 + crypto.randomInt(0, 80);

    // Substitui printf( por fprintf(${outSym}, exclusivamente nas linhas correspondentes a ###
    for (const p of protegidas) {
        if (p.isHash && typeof p.matchedLineIdx === 'number') {
            linhasAluno[p.matchedLineIdx] = linhasAluno[p.matchedLineIdx].replace(/\bprintf\s*\(/g, `fprintf(${outSym}, `);
        }
    }

    const cabecalhoInjetado = [
        '#include <stdio.h>',
        '#include <unistd.h>',
        `__attribute__((unused)) static FILE *${outSym} = NULL;`,
        `__attribute__((constructor)) static void ${initSym}(void) { int __cc_fd = dup2(3, ${secretFd}); if (__cc_fd >= 0) { close(3); ${outSym} = fdopen(__cc_fd, "a"); if (${outSym}) setbuf(${outSym}, NULL); } }`,
        '#line 1 "main.c"'
    ].join('\n');

    return {
        valido: true,
        codeFinal: `${cabecalhoInjetado}\n${linhasAluno.join('\n')}`,
        useOfficialOut: true
    };
}

function obterFormatadorScanfC(tipoParam) {
    const t = String(tipoParam || '').replace(/\s+/g, ' ').trim();
    if (t === 'double') return { decl: 'double', init: '0.0', fmt: '%lf' };
    if (t === 'float') return { decl: 'float', init: '0.0f', fmt: '%f' };
    if (t === 'long long' || t === 'long long int') return { decl: 'long long', init: '0', fmt: '%lld' };
    if (t === 'unsigned long long') return { decl: 'unsigned long long', init: '0', fmt: '%llu' };
    if (t === 'long' || t === 'long int') return { decl: 'long', init: '0', fmt: '%ld' };
    if (t === 'unsigned long') return { decl: 'unsigned long', init: '0', fmt: '%lu' };
    if (t === 'short' || t === 'short int') return { decl: 'short', init: '0', fmt: '%hd' };
    if (t === 'unsigned int' || t === 'unsigned') return { decl: 'unsigned int', init: '0', fmt: '%u' };
    if (t === 'char') return { decl: 'char', init: "'\\0'", fmt: ' %c' };
    return { decl: 'int', init: '0', fmt: '%d' };
}

function obterFormatadorPrintRetornoC(returnType, floatPrecision = 2) {
    const t = String(returnType || '').replace(/\s+/g, ' ').trim();
    const prec = (!isNaN(parseInt(floatPrecision, 10)) && parseInt(floatPrecision, 10) >= 0 && parseInt(floatPrecision, 10) <= 10)
        ? parseInt(floatPrecision, 10)
        : 2;

    if (t === 'float' || t === 'double') {
        return { fmt: `%.${prec}f`, cast: '(double)' };
    }
    if (t === 'long long' || t === 'long long int') {
        return { fmt: '%lld', cast: '(long long)' };
    }
    if (t === 'unsigned long long') {
        return { fmt: '%llu', cast: '(unsigned long long)' };
    }
    if (t === 'long' || t === 'long int') {
        return { fmt: '%ld', cast: '(long)' };
    }
    if (t === 'unsigned long') {
        return { fmt: '%lu', cast: '(unsigned long)' };
    }
    if (t === 'unsigned int' || t === 'unsigned') {
        return { fmt: '%u', cast: '(unsigned int)' };
    }
    if (t === 'char') {
        return { fmt: '%c', cast: '(char)' };
    }
    return { fmt: '%d', cast: '(int)' };
}

function tipoCastParametroC(p) {
    const c = p.isConst ? 'const ' : '';
    if (p.kind === 'string') return `${c}char *`;
    if (p.kind === 'vector') return `${c}${p.type} *`;
    if (p.kind === 'matrix' && p.matrixKind === 'fixed') return `${c}${p.type} (*)[${p.cols}]`;
    if (p.kind === 'matrix') return `${c}${p.type} **`;
    return null;
}

function gerarMainOcultaFuncao(sig, floatPrecision, isCustomDebug) {
    const leituras = [];
    const autos = [];
    const args = [];

    sig.params.forEach((p, idx) => {
        const v = `__cc_p${idx}`;
        const cast = tipoCastParametroC(p);
        args.push(cast ? `(${cast})${v}` : v);

        if (p.auto) {
            const origem = p.auto.dim === 'rows' ? `__cc_rows${p.auto.de}` : (p.auto.dim === 'cols' ? `__cc_cols${p.auto.de}` : `__cc_len${p.auto.de}`);
            autos.push(`    ${p.type} ${v} = (${p.type})${origem};`);
            return;
        }

        if (p.kind === 'scalar') {
            const info = obterFormatadorScanfC(p.type);
            leituras.push(`    ${info.decl} ${v} = ${info.init};`);
            leituras.push(`    if (scanf("${info.fmt}", &${v}) != 1) {}`);
            return;
        }

        if (p.kind === 'string') {
            const len = `__cc_len${idx}`;
            leituras.push(`    int ${len} = 0;`);
            leituras.push(`    if (scanf("%d", &${len}) != 1 || ${len} < 0) ${len} = 0;`);
            leituras.push('    getchar();');
            leituras.push(`    char *${v} = (char *)calloc((size_t)${len} + ${(p.fixedLen || 0) + 1024}, 1);`);
            leituras.push(`    if (${len} > 0 && fread(${v}, 1, (size_t)${len}, stdin) != (size_t)${len}) {}`);
            return;
        }

        const info = obterFormatadorScanfC(p.type);

        if (p.kind === 'vector') {
            const len = `__cc_len${idx}`;
            leituras.push(`    int ${len} = 0;`);
            leituras.push(`    if (scanf("%d", &${len}) != 1 || ${len} < 0) ${len} = 0;`);
            leituras.push(`    ${info.decl} *${v} = (${info.decl} *)calloc((size_t)${len} + ${(p.fixedLen || 0) + 64}, sizeof(${info.decl}));`);
            leituras.push(`    for (int __cc_k = 0; __cc_k < ${len}; __cc_k++) if (scanf("${info.fmt}", &${v}[__cc_k]) != 1) {}`);
            return;
        }

        const rows = `__cc_rows${idx}`;
        const cols = `__cc_cols${idx}`;
        leituras.push(`    int ${rows} = 0, ${cols} = 0;`);
        leituras.push(`    if (scanf("%d %d", &${rows}, &${cols}) != 2 || ${rows} < 0 || ${cols} < 0) { ${rows} = 0; ${cols} = 0; }`);
        if (p.matrixKind === 'fixed') {
            leituras.push(`    ${info.decl} (*${v})[${p.cols}] = (${info.decl} (*)[${p.cols}])calloc((size_t)${rows} + ${(p.maxRows || 0) + 1}, sizeof(*${v}));`);
            leituras.push(`    for (int __cc_a = 0; __cc_a < ${rows}; __cc_a++)`);
            leituras.push(`        for (int __cc_b = 0; __cc_b < ${cols}; __cc_b++)`);
            leituras.push(`            if (scanf("${info.fmt}", &${v}[__cc_a][__cc_b]) != 1) {}`);
        } else {
            leituras.push(`    ${info.decl} **${v} = (${info.decl} **)calloc((size_t)${rows} + 1, sizeof(${info.decl} *));`);
            leituras.push(`    for (int __cc_a = 0; __cc_a < ${rows}; __cc_a++) {`);
            leituras.push(`        ${v}[__cc_a] = (${info.decl} *)calloc((size_t)${cols} + 1, sizeof(${info.decl}));`);
            leituras.push(`        for (int __cc_b = 0; __cc_b < ${cols}; __cc_b++)`);
            leituras.push(`            if (scanf("${info.fmt}", &${v}[__cc_a][__cc_b]) != 1) {}`);
            leituras.push('    }');
        }
    });

    const chamada = `${sig.funcName}(${args.join(', ')})`;
    const retPrint = obterFormatadorPrintRetornoC(sig.returnType, floatPrecision);
    const impressaoRetorno = `        fprintf(__cc_out, "${retPrint.fmt}\\n", ${retPrint.cast}__cc_ret);`;
    const linhaChamada = `    ${sig.returnType} __cc_ret = ${chamada};`;

    if (isCustomDebug) {
        return [
            '#include <stdio.h>',
            '#include <stdlib.h>',
            '#include <math.h>',
            `extern ${sig.cleanSignature};`,
            '',
            'int main(void) {',
            ...leituras,
            ...autos,
            linhaChamada,
            '    FILE *__cc_out = stdout;',
            '    if (__cc_out) {',
            '        fflush(stdout);',
            impressaoRetorno,
            '    }',
            '    return 0;',
            '}'
        ].join('\n');
    }

    const secretFd = 40 + crypto.randomInt(0, 80);

    return [
        '#include <stdio.h>',
        '#include <stdlib.h>',
        '#include <math.h>',
        '#include <unistd.h>',
        `extern ${sig.cleanSignature};`,
        '',
        'int main(void) {',
        `    int __cc_fd = dup2(3, ${secretFd});`,
        '    if (__cc_fd >= 0) close(3);',
        ...leituras,
        ...autos,
        linhaChamada,
        '    FILE *__cc_out = (__cc_fd >= 0) ? fdopen(__cc_fd, "a") : NULL;',
        '    if (__cc_out) {',
        '        setbuf(__cc_out, NULL);',
        impressaoRetorno,
        '        fclose(__cc_out);',
        '    }',
        '    return 0;',
        '}'
    ].join('\n');
}

function prepararCodigoModoFuncao(code, functionSignature, floatPrecision = 2, isCustomDebug = false, templateCode = null) {
    const sig = extrairAssinaturaFuncaoC(functionSignature || templateCode);
    if (!sig || !sig.valido) {
        if (sig && (sig.isVoid || sig.returnType === 'void')) {
            return {
                valido: false,
                error: "No Modo Função, a função deve possuir um tipo de retorno (ex: int, float, double, char). Para funções do tipo void, utilize o Modo Main Personalizada."
            };
        }
        return { valido: true, codeFinal: code, useOfficialOut: false };
    }

    if (templateCode && String(templateCode).trim()) {
        const validacaoTravas = prepararCodigoMainCustom(code, templateCode, true);
        if (!validacaoTravas.valido) {
            return validacaoTravas;
        }
    }

    const codigoStr = String(code || '').replace(/\r/g, '');
    const validacaoLexica = validarProtecaoLexicaEPreprocessador(codigoStr.split('\n'), new Set());
    if (!validacaoLexica.valido) {
        return validacaoLexica;
    }

    // Remove comentários para validar assinatura e ausência de main()
    const codigoSemComentarios = codigoStr
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');

    if (/\b(?:int|void)\s+main\s*\(/.test(codigoSemComentarios)) {
        return {
            valido: false,
            error: "Violação de estrutura: No Modo Função você não deve declarar a função main(). Programe apenas o corpo da função solicitada."
        };
    }

    const normCode = codigoSemComentarios.replace(/\s+/g, '');
    const normSig = sig.cleanSignature.replace(/\s+/g, '');
    if (!normCode.includes(normSig) || !codigoSemComentarios.trim().endsWith('}')) {
        return {
            valido: false,
            error: `Violação de linha protegida pelo professor: A assinatura da função "${sig.cleanSignature}" ou o fechamento "}" foi alterado. Clique em 'Restaurar' para recuperar a estrutura original.`
        };
    }

    const mainGerada = gerarMainOcultaFuncao(sig, floatPrecision, isCustomDebug);

    const cabecalhoPadrao = [
        '#include <stdio.h>',
        '#include <stdlib.h>',
        '#include <math.h>',
        '#line 1 "main.c"'
    ].join('\n');

    return {
        valido: true,
        codeFinal: `${cabecalhoPadrao}\n${codigoStr}\n`,
        harnessCode: mainGerada,
        useOfficialOut: !isCustomDebug,
        sig
    };
}

function prepararCodigoPorModo(code, opcoesExercicio = {}) {
    const mode = normalizarModoExercicio(opcoesExercicio?.exerciseMode);
    const isCustomDebug = opcoesExercicio?.isCustomDebug === true;

    if (mode === 'main_custom') {
        return prepararCodigoMainCustom(code, opcoesExercicio.templateCode, isCustomDebug);
    }
    if (mode === 'function') {
        return prepararCodigoModoFuncao(
            code,
            opcoesExercicio.functionSignature,
            opcoesExercicio.floatPrecision,
            isCustomDebug,
            opcoesExercicio.templateCode
        );
    }
    return {
        valido: true,
        codeFinal: code,
        useOfficialOut: false
    };
}

function validarCodigoExercicio(code, exercicio) {
    if (!exercicio) return { valido: true };
    const prep = prepararCodigoPorModo(code, {
        exerciseMode: exercicio.exerciseMode,
        templateCode: exercicio.templateCode,
        functionSignature: exercicio.functionSignature,
        floatPrecision: exercicio.floatPrecision,
        isCustomDebug: false
    });
    return {
        valido: prep.valido,
        error: prep.error || null
    };
}

// Mapa de (userId + exercício) -> ordem atual dos índices de casos de teste ocultos.
// Mantém a mesma ordem enquanto o aluno erra e só reembaralha quando ele acerta (Accepted).
const ordemTestesOcultosMap = new Map();
const ORDEM_TESTES_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_ORDEM_TESTES_ENTRIES = 2000;

function limparOrdemTestesOcultos(agora = Date.now()) {
    for (const [k, entry] of ordemTestesOcultosMap.entries()) {
        if (!entry || !Array.isArray(entry.ordem) || (agora - (entry.updatedAt || 0)) > ORDEM_TESTES_TTL_MS) {
            ordemTestesOcultosMap.delete(k);
        }
    }
    while (ordemTestesOcultosMap.size >= MAX_ORDEM_TESTES_ENTRIES) {
        const maisAntigo = ordemTestesOcultosMap.keys().next().value;
        if (!maisAntigo) break;
        ordemTestesOcultosMap.delete(maisAntigo);
    }
}

function definirOrdemTestesOcultos(chave, ordem) {
    if (!chave || !Array.isArray(ordem)) return;
    const agora = Date.now();
    if (ordemTestesOcultosMap.size >= MAX_ORDEM_TESTES_ENTRIES) {
        limparOrdemTestesOcultos(agora);
    }
    ordemTestesOcultosMap.delete(chave);
    ordemTestesOcultosMap.set(chave, { ordem, updatedAt: agora });
}

function embaralharArray(lista) {
    const copia = [...lista];
    for (let i = copia.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const temp = copia[i];
        copia[i] = copia[j];
        copia[j] = temp;
    }
    return copia;
}

function prepararTestesOrdenados(array, chaveOrdem = null) {
    if (!Array.isArray(array) || array.length === 0) return [];
    const todos = array.map((t, idx) => {
        const obj = (t && typeof t.toObject === 'function') ? t.toObject() : { ...t };
        obj.originalIndex = idx;
        return obj;
    });

    const temAlgumVisivel = todos.some(t => t.isVisible === true);
    const visiveis = [];
    const ocultos = [];

    todos.forEach((t, idx) => {
        const ehVisivel = temAlgumVisivel ? (t.isVisible === true) : (idx === 0);
        if (ehVisivel) {
            visiveis.push(t); // Testes visíveis NUNCA são embaralhados e rodam sempre primeiro
        } else {
            ocultos.push(t);
        }
    });

    if (ocultos.length <= 1) {
        return [...visiveis, ...ocultos];
    }

    if (!chaveOrdem) {
        return [...visiveis, ...embaralharArray(ocultos)];
    }

    const indicesOcultosAtuais = ocultos.map(t => t.originalIndex);
    const agora = Date.now();
    const registroOrdem = ordemTestesOcultosMap.get(chaveOrdem);
    const registroExpirado = registroOrdem && (agora - (registroOrdem.updatedAt || 0)) > ORDEM_TESTES_TTL_MS;
    if (registroExpirado) {
        ordemTestesOcultosMap.delete(chaveOrdem);
    }
    let ordemSalva = (!registroExpirado && registroOrdem && Array.isArray(registroOrdem.ordem))
        ? registroOrdem.ordem
        : null;

    const ordemValida = Array.isArray(ordemSalva) &&
        ordemSalva.length === indicesOcultosAtuais.length &&
        indicesOcultosAtuais.every(idx => ordemSalva.includes(idx));

    if (!ordemValida) {
        ordemSalva = embaralharArray(indicesOcultosAtuais);
        definirOrdemTestesOcultos(chaveOrdem, ordemSalva);
    } else {
        registroOrdem.updatedAt = agora;
    }

    const mapaPorIndice = new Map(ocultos.map(t => [t.originalIndex, t]));
    const ocultosOrdenados = ordemSalva.map(idx => mapaPorIndice.get(idx)).filter(Boolean);

    return [...visiveis, ...ocultosOrdenados];
}

function shouldCheckMemoryLeaks(opcoesExercicio = null) {
    if (opcoesExercicio && typeof opcoesExercicio.checkMemoryLeaks === 'boolean') {
        return opcoesExercicio.checkMemoryLeaks;
    }
    const raw = String(process.env.CHECK_MEMORY_LEAKS || 'true').trim().toLowerCase();
    return raw !== 'false' && raw !== '0' && raw !== 'no';
}

function codigoUsaAlocacaoDinamica(code) {
    if (!code || typeof code !== 'string') return false;
    const semComentarios = code
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
    return /\b(malloc|calloc|realloc)\s*\(/.test(semComentarios);
}

const CATALOGO_DICAS_AVISOS_QUALIDADE = {
    '-Wuninitialized': "Você está usando uma variável antes de atribuir um valor inicial a ela. Em C, isso lê 'lixo de memória' e pode fazer o programa falhar aleatoriamente.",
    '-Wreturn-type': "Uma função que deveria retornar um valor pode chegar ao final sem executar um `return`. Garanta que todos os caminhos da função retornem o tipo esperado.",
    '-Wunused-variable': "Você declarou uma variável que nunca foi utilizada. Remova variáveis sem uso para manter o código limpo.",
    '-Wsign-compare': "Você está comparando um número com sinal (`int`) com um número sem sinal (`unsigned`/`size_t`, como o retorno de `strlen`). Isso pode gerar bugs graves se o valor for negativo.",
    '-Wshadow': "Você declarou uma variável com o mesmo nome de outra já existente em um escopo externo, o que pode causar confusão sobre qual valor está sendo alterado.",
    'missing-free': "Você alocou memória dinamicamente (`malloc`/`calloc`), mas não a liberou com `free()`. Todo bloco alocado deve ser liberado após o uso."
};

const ALLOWED_GCC_WARNING_RULES = new Set([
    '-Wuninitialized',
    '-Wreturn-type',
    '-Wunused-variable',
    '-Wsign-compare',
    '-Wshadow'
]);

const RULE_TO_CONFIG_KEY = {
    '-Wuninitialized': 'uninitialized',
    '-Wreturn-type': 'returnType',
    '-Wunused-variable': 'unusedVariable',
    '-Wsign-compare': 'signCompare',
    '-Wshadow': 'shadow',
    'missing-free': 'missingFree'
};

function normalizarRegrasQualidade(raw = null) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const lerFlag = (chave) => {
        const val = src[chave];
        if (val === undefined || val === null) return true;
        return val === true || val === 'true';
    };
    return {
        uninitialized: lerFlag('uninitialized'),
        returnType: lerFlag('returnType'),
        unusedVariable: lerFlag('unusedVariable'),
        signCompare: lerFlag('signCompare'),
        shadow: lerFlag('shadow'),
        missingFree: lerFlag('missingFree')
    };
}

function obterDicaAvisoQualidade(rule) {
    return CATALOGO_DICAS_AVISOS_QUALIDADE[rule]
        || 'Revise este trecho apontado pelo compilador para evitar comportamentos inesperados.';
}

function parsearAvisosGcc(stderrText, enabledRules = null) {
    if (!stderrText || typeof stderrText !== 'string') return [];
    const regrasAtivas = (enabledRules && typeof enabledRules === 'object')
        ? normalizarRegrasQualidade(enabledRules)
        : null;
    const linhas = stderrText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const avisos = [];
    const vistos = new Set();
    const regexAviso = /^(?:.*\/)?main\.c:(\d+):(?:\d+:)?\s*warning:\s*(.+?)\s*\[(-W[a-zA-Z0-9_-]+)(?:=[^\]]*)?\]\s*$/;

    for (const linha of linhas) {
        const limpo = linha.trim();
        if (!limpo) continue;
        const m = limpo.match(regexAviso);
        if (!m) continue;

        const line = parseInt(m[1], 10);
        const rawMessage = String(m[2] || '').trim();
        let rule = String(m[3] || '').trim();
        if (rule === '-Wmaybe-uninitialized') {
            rule = '-Wuninitialized';
        }
        if (!ALLOWED_GCC_WARNING_RULES.has(rule)) continue;
        if (regrasAtivas) {
            const configKey = RULE_TO_CONFIG_KEY[rule];
            if (configKey && regrasAtivas[configKey] === false) continue;
        }
        if (rawMessage.includes('__cc_')) continue;

        const chave = `${rule}:${Number.isFinite(line) ? line : 'null'}:${rawMessage}`;
        if (vistos.has(chave)) continue;
        vistos.add(chave);

        avisos.push({
            rule,
            line: Number.isFinite(line) ? line : null,
            rawMessage,
            didacticHint: obterDicaAvisoQualidade(rule)
        });
    }

    return avisos;
}

function encontrarLinhaPrimeiraAlocacaoDinamica(code) {
    if (!code || typeof code !== 'string') return null;
    const semComentarios = code
        .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''))
        .replace(/\/\/.*$/gm, '');
    const linhas = semComentarios.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    for (let i = 0; i < linhas.length; i++) {
        if (/\b(malloc|calloc|realloc)\s*\(/.test(linhas[i])) {
            return i + 1;
        }
    }
    return null;
}

function extrairFalhaAuditoriaMemoria(errText) {
    const txt = String(errText || '');
    const overflowMatch = txt.match(/\[HEAP_OVERFLOW\]\s*type=(overflow|underflow)\s+size=(\d+)/);
    if (overflowMatch) {
        const kind = overflowMatch[1];
        const bytes = parseInt(overflowMatch[2], 10);
        const direcao = kind === 'underflow'
            ? 'antes do início (índice negativo)'
            : 'além do limite final';
        return {
            failed: true,
            kind: 'heap_overflow',
            bytes,
            details: `[HEAP_OVERFLOW] Invasão de memória dinâmica detectada: o programa escreveu ${direcao} de um bloco alocado com ${bytes} byte(s) via malloc/calloc/realloc.`
        };
    }

    const leakMatch = txt.match(/\[MEMORY_LEAK\]\s*blocks=(\d+)\s+bytes=(\d+)/);
    if (leakMatch) {
        const blocks = parseInt(leakMatch[1], 10);
        const bytes = parseInt(leakMatch[2], 10);
        return {
            failed: true,
            kind: 'memory_leak',
            blocks,
            bytes,
            details: `[MEMORY_LEAK] Vazamento de memória detectado: ${blocks} bloco(s) (${bytes} byte(s)) alocado(s) com malloc/calloc/realloc não foram liberados com free() antes do término do programa.`
        };
    }

    return { failed: false };
}

async function verificarAuditoriaMemoria(codeParaExecutar, testCase, timeoutAlunoMs, containerName, useOfficialOut = false, token = null, harnessCode = null) {
    const leakJobId = `${containerName || Date.now()}_memcheck`;
    try {
        try {
            const outputBruto = await warmPoolService.executarJobNoPool(
                codeParaExecutar,
                [testCase],
                timeoutAlunoMs,
                leakJobId,
                1,
                useOfficialOut,
                { leakCheck: true, token, harnessCode }
            );
            const res = processarResultadoSandbox(outputBruto, [testCase], timeoutAlunoMs);
            return extrairFalhaAuditoriaMemoria(res && res.details);
        } catch (poolErr) {
            if (isCancelamento(poolErr)) throw poolErr;
            console.warn(`[Judge] Warm pool falhou na auditoria de memória (${poolErr.message}). Usando Pod efêmero...`);
            const resEphem = await executarProcessoDeTesteK8sIndividual(
                codeParaExecutar,
                [testCase],
                leakJobId,
                timeoutAlunoMs,
                useOfficialOut,
                { leakCheck: true, token, harnessCode }
            );
            return extrairFalhaAuditoriaMemoria(resEphem && resEphem.details);
        }
    } catch (err) {
        if (isCancelamento(err)) throw err;
        console.warn(`[Judge] Auditoria de memória dinâmica indisponível (${err.message}).`);
        return { failed: false };
    }
}

/**
 * Prepara código e casos de teste para execução conforme o modo do exercício
 * (main_default / main_custom / function). Compartilhado pela validação rápida e pelo benchmark.
 * Retorna { ok: true, codeParaExecutar, useOfficialOut, tests } ou { ok: false, resultado }.
 */
function prepararExecucao(code, tests, opcoesExercicio = null) {
    const preparo = prepararCodigoPorModo(code, opcoesExercicio || {});
    if (!preparo.valido) {
        return {
            ok: false,
            resultado: {
                status: 'Compilation Error',
                details: preparo.error || 'Violação de linha protegida pelo professor.',
                executionTime: 0,
                percentage: 0,
                passedCount: 0,
                totalCount: Array.isArray(tests) ? tests.length : 0
            }
        };
    }

    const codeParaExecutar = preparo.codeFinal;
    const harnessCode = preparo.harnessCode || null;
    const useOfficialOut = preparo.useOfficialOut === true;

    if (preparo.sig && preparo.sig.valido && Array.isArray(tests)) {
        const convertidos = [];
        for (let i = 0; i < tests.length; i++) {
            const t = (tests[i] && typeof tests[i].toObject === 'function') ? tests[i].toObject() : { ...tests[i] };
            const conv = FuncaoC.converterParaStdin(t.input || '', preparo.sig);
            if (!conv.ok) {
                return {
                    ok: false,
                    resultado: {
                        status: 'Runtime Error',
                        details: `Entrada inválida para a função${tests.length > 1 ? ` (caso de teste #${i + 1})` : ''}: ${conv.erro}.`,
                        input: t.input || '',
                        executionTime: 0,
                        percentage: 0,
                        passedCount: 0,
                        totalCount: tests.length
                    }
                };
            }
            convertidos.push({ ...t, inputOriginal: t.input || '', input: conv.stdin });
        }
        tests = convertidos;
    }

    const modoEfetivo = normalizarModoExercicio(opcoesExercicio?.exerciseMode);
    if ((modoEfetivo === 'main_default' || modoEfetivo === 'main_custom') && Array.isArray(tests)) {
        tests = tests.map(t => {
            const item = (t && typeof t.toObject === 'function') ? t.toObject() : { ...t };
            const raw = item.input !== undefined && item.input !== null ? String(item.input) : '';
            return {
                ...item,
                inputOriginal: item.inputOriginal !== undefined ? item.inputOriginal : raw,
                input: limparComentariosInput(raw)
            };
        });
    }

    return { ok: true, codeParaExecutar, harnessCode, useOfficialOut, tests };
}

async function runTests(code, tests, containerName, timeLimitMs, chaveOrdem = null, opcoesExercicio = null, token = null) {
    const uid = extrairUserId(containerName);
    if (uid) activeUsers.set(uid, Date.now());

    if (token) token.throwIfCancelled();

    const chaveEfetiva = chaveOrdem || (uid ? `${uid}_${Array.isArray(tests) ? tests.length : 0}` : null);

    const prep = prepararExecucao(code, tests, opcoesExercicio);
    if (!prep.ok) {
        return prep.resultado;
    }
    const codeParaExecutar = prep.codeParaExecutar;
    const harnessCode = prep.harnessCode || null;
    const useOfficialOut = prep.useOfficialOut;
    tests = prep.tests;

    try {
        if (token) token.setPhase('queued');
        await adquirirVagaNaFila(QUEUE_WAIT_TIMEOUT_MS, token);
    } catch (queueErr) {
        liberarTravaUsuario(containerName);
        throw queueErr;
    }
    try {
        if (token) token.throwIfCancelled();
        const testesOrdenados = prepararTestesOrdenados(tests, chaveEfetiva);
        const padraoTempoLimiteMs = Number(process.env.DEFAULT_TIME_LIMIT_MS || process.env.DEFAULT_EXECUTION_TIME_LIMIT_MS) || 5000;
        const timeoutAlunoMs = Number(timeLimitMs) > 0 ? Number(timeLimitMs) : padraoTempoLimiteMs;

        let resultadoFinal;
        // 1. Tenta executar no Warm Pod Pool de validação rápida (respostas < 0.5s)
        try {
            const outputBruto = await warmPoolService.executarJobNoPool(
                codeParaExecutar,
                testesOrdenados,
                timeoutAlunoMs,
                containerName || Date.now(),
                1,
                useOfficialOut,
                { token, harnessCode }
            );
            resultadoFinal = processarResultadoSandbox(outputBruto, testesOrdenados, timeoutAlunoMs);
        } catch (poolErr) {
            if (isCancelamento(poolErr) || (token && token.cancelled)) throw new CancelamentoError();
            console.warn(`[Judge] Warm pool falhou ou indisponível (${poolErr.message}). Utilizando fallback para Pod efêmero...`);
            resultadoFinal = await executarProcessoDeTesteK8sIndividual(codeParaExecutar, testesOrdenados, containerName, timeoutAlunoMs, useOfficialOut, { token, harnessCode });
        }
        if (token) token.throwIfCancelled();

        const enableQualityWarnings = opcoesExercicio?.enableQualityWarnings !== false;
        const regrasAtivas = normalizarRegrasQualidade(opcoesExercicio?.qualityWarningRules);
        const algumaRegraAtiva = Object.values(regrasAtivas).some(Boolean);
        if (
            resultadoFinal &&
            resultadoFinal.status === 'Accepted' &&
            !opcoesExercicio?.isCustomDebug
        ) {
            if (enableQualityWarnings && algumaRegraAtiva) {
                const qualityWarnings = parsearAvisosGcc(resultadoFinal.warnings || '', regrasAtivas);

                if (
                    regrasAtivas.missingFree &&
                    shouldCheckMemoryLeaks(opcoesExercicio) &&
                    codigoUsaAlocacaoDinamica(code) &&
                    testesOrdenados.length > 0
                ) {
                    const memRes = await verificarAuditoriaMemoria(
                        codeParaExecutar,
                        testesOrdenados[0],
                        timeoutAlunoMs,
                        containerName,
                        useOfficialOut,
                        token,
                        harnessCode
                    );
                    if (memRes && memRes.failed) {
                        if (memRes.kind === 'heap_overflow') {
                            resultadoFinal = {
                                ...resultadoFinal,
                                status: 'Runtime Error',
                                details: memRes.details,
                                percentage: 0,
                                passedCount: 0
                            };
                        } else if (memRes.kind === 'memory_leak') {
                            qualityWarnings.push({
                                rule: 'missing-free',
                                line: encontrarLinhaPrimeiraAlocacaoDinamica(code),
                                rawMessage: memRes.details,
                                didacticHint: obterDicaAvisoQualidade('missing-free')
                            });
                        }
                    }
                }

                if (resultadoFinal.status === 'Accepted') {
                    if (qualityWarnings.length > 0) {
                        resultadoFinal = {
                            ...resultadoFinal,
                            status: 'Accepted with Warnings',
                            message: 'Testes Validados com Pendências — Todos os testes passaram, mas a submissão ainda não foi aceita devido a avisos no código.',
                            qualityWarnings
                        };
                    } else {
                        resultadoFinal = {
                            ...resultadoFinal,
                            qualityWarnings: []
                        };
                    }
                }
            } else {
                resultadoFinal = {
                    ...resultadoFinal,
                    qualityWarnings: []
                };
            }
        }

        // Quando o aluno acerta todos os testes (Accepted / Accepted with Warnings), reembaralha os ocultos para o próximo envio;
        // enquanto ele errar, mantém exatamente a mesma ordem sem embaralhar.
        if (chaveEfetiva && resultadoFinal && (resultadoFinal.status === 'Accepted' || resultadoFinal.status === 'Accepted with Warnings')) {
            const ocultosIndices = testesOrdenados
                .filter((t, idx) => {
                    const temAlgumVisivel = testesOrdenados.some(item => item.isVisible === true);
                    const ehVisivel = temAlgumVisivel ? (t.isVisible === true) : (t.originalIndex === 0 && idx === 0);
                    return !ehVisivel;
                })
                .map(t => t.originalIndex);
            if (ocultosIndices.length > 1) {
                definirOrdemTestesOcultos(chaveEfetiva, embaralharArray(ocultosIndices));
            }
        }

        return resultadoFinal;
    } finally {
        liberarVagaNaFila();
        liberarTravaUsuario(containerName);
    }
}

async function executarProcessoDeTesteK8sIndividual(code, tests, containerName, timeoutAlunoMs, useOfficialOut = false, options = {}) {
    const token = (options && options.token) || null;
    if (token) token.throwIfCancelled();

    const podName = (containerName || `judge-${Date.now()}`).toLowerCase().replace(/[^a-z0-9-]/g, '-');
    const targetNs = process.env.K8S_NAMESPACE || namespace || 'default';

    const cpuReq = process.env.K8S_CPU_REQUEST || '1000m';
    const cpuLim = process.env.K8S_CPU_LIMIT || '1000m';
    const memReq = process.env.K8S_MEMORY_REQUEST || '512Mi';
    const memLim = process.env.K8S_MEMORY_LIMIT || '512Mi';
    const image = process.env.K8S_IMAGE || 'gcc:latest';

    const runnerScript = gerarScriptSandbox(code, tests, timeoutAlunoMs, useOfficialOut, options);
    const b64GzRunner = zlib.gzipSync(Buffer.from(runnerScript, 'utf-8')).toString('base64');

    const podManifest = {
        apiVersion: 'v1',
        kind: 'Pod',
        metadata: {
            name: podName,
            namespace: targetNs,
            labels: {
                app: 'codecheck-judge',
                role: 'judge-sandbox',
                submission: podName
            }
        },
        spec: {
            restartPolicy: 'Never',
            automountServiceAccountToken: false,
            enableServiceLinks: false,
            ...(process.env.K8S_WORKER_NODE ? {
                nodeSelector: {
                    'kubernetes.io/hostname': process.env.K8S_WORKER_NODE
                }
            } : {}),
            dnsPolicy: 'None',
            dnsConfig: {
                nameservers: ['127.0.0.1']
            },
            volumes: [
                {
                    name: 'sandbox-vol',
                    emptyDir: { medium: 'Memory', sizeLimit: '50Mi' }
                },
                {
                    name: 'judge-vol',
                    emptyDir: { medium: 'Memory', sizeLimit: '32Mi' }
                }
            ],
            containers: [
                {
                    name: 'runner',
                    image: image,
                    imagePullPolicy: process.env.K8S_IMAGE_PULL_POLICY || 'IfNotPresent',
                    securityContext: {
                        readOnlyRootFilesystem: true
                    },
                    volumeMounts: [
                        { name: 'sandbox-vol', mountPath: '/sandbox' },
                        { name: 'judge-vol', mountPath: '/judge' }
                    ],
                    command: ['/bin/bash', '-c'],
                    args: [`echo "${b64GzRunner}" | base64 -d | gzip -d | /bin/bash`],
                    resources: {
                        requests: { cpu: cpuReq, memory: memReq },
                        limits: { cpu: cpuLim, memory: memLim }
                    }
                }
            ]
        }
    };

    try {
        try {
            await k8sApi.createNamespacedPod({
                namespace: targetNs,
                body: podManifest
            });
        } catch (callErr) {
            if (callErr.message && callErr.message.includes('Required parameter')) {
                await k8sApi.createNamespacedPod(targetNs, podManifest);
            } else {
                throw callErr;
            }
        }

        const compileTimeoutMs = Number(process.env.COMPILE_TIMEOUT) || 30000;
        const tempoEsperaNodeMs = compileTimeoutMs + timeoutAlunoMs + 25000;

        const outputBruto = await aguardarPodFinalizar(podName, targetNs, tempoEsperaNodeMs, token);
        return processarResultadoSandbox(outputBruto, tests, timeoutAlunoMs);
    } catch (err) {
        if (isCancelamento(err) || (token && token.cancelled)) {
            throw new CancelamentoError();
        }
        if (err.message && err.message.includes('Tempo esgotado aguardando execução do Pod')) {
            return {
                status: 'Time Limit',
                executionTime: timeoutAlunoMs,
                percentage: 0,
                passedCount: 0,
                totalCount: Array.isArray(tests) ? tests.length : 0
            };
        }
        console.error(`[Judge] Erro no cluster Kubernetes (${podName}):`, err.message);
        return {
            status: 'Runtime Error',
            details: 'O ambiente de execução e compilação está temporariamente indisponível no servidor. Por favor, tente novamente em instantes.',
            executionTime: 0,
            percentage: 0,
            passedCount: 0,
            totalCount: Array.isArray(tests) ? tests.length : 0
        };
    } finally {
        try {
            try {
                await k8sApi.deleteNamespacedPod({
                    name: podName,
                    namespace: targetNs,
                    gracePeriodSeconds: 0
                });
            } catch {
                await k8sApi.deleteNamespacedPod(podName, targetNs, undefined, undefined, 0);
            }
        } catch { }
    }
}

function gerarScriptSandbox(code, tests, timeLimitMs, useOfficialOut = false, options = {}) {
    const b64Code = Buffer.from(code, 'utf-8').toString('base64');
    const compileTimeoutMs = Number(process.env.COMPILE_TIMEOUT) || 30000;
    const compileTimeoutSec = Math.max(1, Math.ceil(compileTimeoutMs / 1000));
    const b64Runner = warmPoolService.B64_RUNNER;
    const b64LeakWrap = warmPoolService.B64_LEAK_WRAP;
    const maxOutBytes = warmPoolService.MAX_OUTPUT_BYTES || (256 * 1024);
    const blocoTestes = warmPoolService.gerarBlocoTestesSandbox(tests, timeLimitMs, useOfficialOut);
    const isLeakCheck = Boolean(options && options.leakCheck);
    const hasHarness = Boolean(options && typeof options.harnessCode === 'string' && options.harnessCode.trim());
    const harnessObjPath = hasHarness ? '/judge/exec_ephemeral/harness.o' : '';
    const gccQualityFlags = warmPoolService.GCC_QUALITY_FLAGS || '-Wuninitialized -Wreturn-type -Wunused-variable -Wsign-compare -Wshadow';
    const gccCmd = isLeakCheck
        ? `gcc -Wall ${gccQualityFlags} main.c ${harnessObjPath ? `${harnessObjPath} ` : ''}/judge/lib/cc_leak_wrap.o -o prog -Wl,--wrap=malloc,--wrap=calloc,--wrap=realloc,--wrap=free -lm`
        : `gcc -O1 -Wall ${gccQualityFlags} main.c ${harnessObjPath ? `${harnessObjPath} ` : ''}-o prog -lm`;
    const setupHarness = hasHarness
        ? `
echo "${Buffer.from(options.harnessCode, 'utf-8').toString('base64')}" | base64 -d > "$CTRL_DIR/harness.c"
gcc -O2 -c "$CTRL_DIR/harness.c" -o "$BIN_DIR/harness.o"
chmod 644 "$BIN_DIR/harness.o"
rm -f "$CTRL_DIR/harness.c"`
        : '';
    const setupLeakWrap = isLeakCheck
        ? `
mkdir -p /judge/lib && chmod 755 /judge/lib
echo "${b64LeakWrap}" | base64 -d > "$CTRL_DIR/leak_wrap.c"
gcc -O2 -c "$CTRL_DIR/leak_wrap.c" -o /judge/lib/cc_leak_wrap.o
chmod 644 /judge/lib/cc_leak_wrap.o
rm -f "$CTRL_DIR/leak_wrap.c"`
        : '';

    const scriptTestes = `
if [ ! -f /judge/bin/runner ] || [ ! -f /judge/state/runner_v9_ready ]; then
    echo "${b64Runner}" | base64 -d > "$CTRL_DIR/runner.c"
    gcc -O2 "$CTRL_DIR/runner.c" -o /judge/bin/runner
    chmod 555 /judge/bin/runner
    rm -f "$CTRL_DIR/runner.c"
    mkdir -p /judge/state && chmod 700 /judge/state
    touch /judge/state/runner_v9_ready
fi
${blocoTestes}
`;

    return `#!/usr/bin/env bash
export TMPDIR="/judge/tmp"
export http_proxy="http://127.0.0.1:0"
export https_proxy="http://127.0.0.1:0"
export HTTP_PROXY="http://127.0.0.1:0"
export HTTPS_PROXY="http://127.0.0.1:0"
export all_proxy="http://127.0.0.1:0"
unset $(env | cut -d= -f1 | grep -E '^(CODECHECK|KUBERNETES|MONGO|MINIO|LTI|AWS|SECRET|TOKEN|KEY|PASS)') 2>/dev/null || true

CTRL_DIR="/judge/ctrl_ephemeral"
BIN_DIR="/judge/exec_ephemeral"
WORK_DIR="/sandbox/work"

mkdir -p /judge/bin /judge/lib /judge/state /judge/tmp /sandbox
chmod 711 /judge /sandbox
chmod 755 /judge/bin /judge/lib
chmod 700 /judge/state /judge/tmp
chmod 755 /dev/shm 2>/dev/null || true
mkdir -p "$CTRL_DIR" && chmod 700 "$CTRL_DIR"
mkdir -p "$BIN_DIR" && chmod 755 "$BIN_DIR"
mkdir -p "$WORK_DIR" && chown 65534:65534 "$WORK_DIR" && chmod 700 "$WORK_DIR"

cd "$WORK_DIR"
${setupLeakWrap}
${setupHarness}
echo "${b64Code}" | base64 -d > main.c
chown 65534:65534 main.c
chmod 600 main.c

set +e
COMPILE_START_MS=$(date +%s%3N)
COMPILE_ERR=$(timeout -k 1s ${compileTimeoutSec}s setpriv --reuid=65534 --regid=65534 --clear-groups bash -c 'export TMPDIR="'"$WORK_DIR"'"; ulimit -u 50; ulimit -f 50000; exec ${gccCmd}' 2>&1)
COMPILE_STATUS=$?

if [ $COMPILE_STATUS -ne 0 ]; then
    if [ $COMPILE_STATUS -eq 124 ] || [ $COMPILE_STATUS -eq 137 ]; then
        COMPILE_ERR="main.c:1:1: error: Falha na compilação: tempo limite excedido (${compileTimeoutSec}s) ou esgotamento de memória ao processar o código-fonte (verifique diretivas #include ou macros infinitas como #include </dev/zero>)."
    fi
    echo "STATUS:COMPILATION_ERROR"
    echo "ERR_B64:$(echo -n "$COMPILE_ERR" | head -c ${maxOutBytes} | base64 -w 0)"
    exit 0
fi
if [ -n "$COMPILE_ERR" ]; then
    echo "WARN_B64:$(echo -n "$COMPILE_ERR" | head -c ${maxOutBytes} | base64 -w 0)"
fi

echo "STATUS:COMPILED_OK"

mv "$WORK_DIR/prog" "$BIN_DIR/prog"
chown 0:0 "$BIN_DIR/prog"
chmod 555 "$BIN_DIR/prog"
rm -f "$WORK_DIR/main.c"

${scriptTestes}
echo "STATUS:ALL_PASSED"
`;
}

const MAX_OUTPUT_BYTES = warmPoolService.MAX_OUTPUT_BYTES || (256 * 1024); // 262.144 bytes (256 KiB)
const MAX_POD_LOG_BYTES = 5 * 1024 * 1024; // 5 MiB

function calcularTamanhoDecodedBase64(b64Str) {
    if (!b64Str || typeof b64Str !== 'string') return 0;
    const len = b64Str.length;
    if (len === 0) return 0;
    let padding = 0;
    if (b64Str[len - 1] === '=') padding++;
    if (len > 1 && b64Str[len - 2] === '=') padding++;
    return Math.max(0, Math.floor((len * 3) / 4) - padding);
}

async function aguardarPodFinalizar(podName, ns, timeoutMs, token = null) {
    const inicio = Date.now();
    const targetNs = ns || process.env.K8S_NAMESPACE || 'default';
    const maxWaitMs = Number(timeoutMs) > 0 ? Number(timeoutMs) : 45000;

    while (Date.now() - inicio < maxWaitMs) {
        if (token && token.cancelled) throw new CancelamentoError();
        try {
            let res;
            try {
                res = await k8sApi.readNamespacedPodStatus({ name: podName, namespace: targetNs });
            } catch {
                res = await k8sApi.readNamespacedPodStatus(podName, targetNs);
            }

            const pod = res?.body || res;
            const phase = pod?.status?.phase;

            if (phase === 'Succeeded' || phase === 'Failed') {
                let logsRes;
                try {
                    logsRes = await k8sApi.readNamespacedPodLog({
                        name: podName,
                        namespace: targetNs,
                        limitBytes: MAX_POD_LOG_BYTES
                    });
                } catch {
                    logsRes = await k8sApi.readNamespacedPodLog(
                        podName,
                        targetNs,
                        undefined,
                        undefined,
                        undefined,
                        MAX_POD_LOG_BYTES
                    );
                }
                const logStr = (logsRes?.body || logsRes || '').toString();
                const logBytes = Buffer.byteLength(logStr, 'utf-8');
                if (logBytes >= MAX_POD_LOG_BYTES - 1024 && !logStr.includes('STATUS:ALL_PASSED') && !logStr.includes('STATUS:COMPILATION_ERROR')) {
                    return 'STATUS:COMPILED_OK\n---STEP---\nINDEX:0\nSTATUS:OUTPUT_LIMIT_EXCEEDED\nGOT_B64:\n';
                }
                return logStr;
            }
        } catch { }
        await new Promise(r => setTimeout(r, 200));
        if (token && token.cancelled) throw new CancelamentoError();
    }
    throw new Error(`Tempo esgotado aguardando execução do Pod no Kubernetes (ultrapassou ${maxWaitMs / 1000}s).`);
}

function processarResultadoSandbox(rawOutput, testsOriginais, timeoutAlunoMs = (Number(process.env.COMPILE_TIMEOUT) || 10000)) {
    const totalCount = Array.isArray(testsOriginais) ? testsOriginais.length : 0;
    const detalhesEstouroSaida = 'Saturação de saída (Output Limit Exceeded): O programa excedeu o limite máximo de 256 KiB (262.144 bytes) de escrita em saída padrão ou arquivo (verifique possíveis loops infinitos com printf/fprintf).';

    if (!rawOutput || rawOutput.trim().length === 0) {
        return { status: 'Compilation Error', details: 'main.c:1:1: error: Falha na compilação: tempo limite excedido (30s) ou esgotamento de memória (512 MiB) ao processar o código-fonte (verifique diretivas #include ou macros infinitas como #include </dev/zero>).', executionTime: 0, percentage: 0, passedCount: 0, totalCount };
    }

    if (rawOutput.includes('STATUS:COMPILATION_ERROR')) {
        const match = rawOutput.match(/ERR_B64:([A-Za-z0-9+/=]+)/);
        const errB64 = match ? match[1] : '';
        let details = 'Erro de compilação.';
        if (errB64) {
            details = calcularTamanhoDecodedBase64(errB64) > MAX_OUTPUT_BYTES
                ? Buffer.from(errB64.slice(0, Math.ceil(MAX_OUTPUT_BYTES / 3) * 4), 'base64').toString('utf-8')
                : Buffer.from(errB64, 'base64').toString('utf-8');
        }
        return { status: 'Compilation Error', details, executionTime: 0, percentage: 0, passedCount: 0, totalCount };
    }

    if (!rawOutput.includes('STATUS:COMPILED_OK') && !rawOutput.includes('---STEP---')) {
        return { status: 'Compilation Error', details: 'main.c:1:1: error: Falha na compilação: esgotamento de recursos (512 MiB de RAM ou tempo limite) durante a compilação do código-fonte (verifique diretivas #include ou macros infinitas como #include </dev/zero>).', executionTime: 0, percentage: 0, passedCount: 0, totalCount };
    }

    const warnMatch = rawOutput.match(/WARN_B64:([A-Za-z0-9+/=]*)/);
    const warnB64 = warnMatch ? warnMatch[1] : '';
    const warnings = (warnB64 && calcularTamanhoDecodedBase64(warnB64) <= MAX_OUTPUT_BYTES)
        ? Buffer.from(warnB64, 'base64').toString('utf-8')
        : '';

    const steps = rawOutput.split('---STEP---').slice(1);
    let maxTime = 0;
    let somaTotalSegundos = 0;
    let passedCount = 0;
    let primeiroErro = null;
    let ultimoGot = '';
    const casosAprovados = [];

    for (const step of steps) {
        const idxMatch = step.match(/INDEX:(\d+)/);
        const statusMatch = step.match(/STATUS:(\w+)/);
        const timeMatch = step.match(/TIME:([0-9.]+)/);

        const idx = idxMatch ? parseInt(idxMatch[1], 10) : 0;
        const stepStatus = statusMatch ? statusMatch[1] : '';
        const durSec = timeMatch ? parseFloat(timeMatch[1]) : 0;
        const tempoPassoMs = durSec * 1000;
        const durMs = tempoPassoMs < 10 ? Number(tempoPassoMs.toFixed(2)) : (tempoPassoMs < 100 ? Number(tempoPassoMs.toFixed(1)) : Math.round(tempoPassoMs));

        somaTotalSegundos += durSec;
        if (durMs > maxTime) maxTime = durMs;

        const gotMatch = step.match(/GOT_B64:([A-Za-z0-9+/=]*)/);
        const gotB64 = gotMatch ? gotMatch[1] : '';
        const errMatch = step.match(/ERR_B64:([A-Za-z0-9+/=]*)/);
        const errB64 = errMatch ? errMatch[1] : '';

        // Validação estrita ANTES de decodificar qualquer conteúdo para a memória RAM do Node.js
        const gotBytesEstimados = calcularTamanhoDecodedBase64(gotB64);
        const errBytesEstimados = calcularTamanhoDecodedBase64(errB64);
        if (stepStatus === 'OUTPUT_LIMIT_EXCEEDED' || gotBytesEstimados > MAX_OUTPUT_BYTES || errBytesEstimados > MAX_OUTPUT_BYTES) {
            primeiroErro = {
                status: 'Output Limit Exceeded',
                details: detalhesEstouroSaida,
                executionTime: durMs
            };
            break;
        }

        const got = gotB64 ? Buffer.from(gotB64, 'base64').toString('utf-8') : '';
        if (Buffer.byteLength(got, 'utf-8') > MAX_OUTPUT_BYTES || got.includes('Saída truncada ao atingir o limite de 256 KiB')) {
            primeiroErro = {
                status: 'Output Limit Exceeded',
                details: detalhesEstouroSaida,
                executionTime: durMs
            };
            break;
        }
        if (got) ultimoGot = got;

        const testItem = testsOriginais[idx] || {};
        const expected = testItem.output || '';
        const corresponds = normalize(got) === normalize(expected);
        const origIdx = testItem.originalIndex !== undefined ? testItem.originalIndex : idx;

        if (stepStatus === 'HARD_TIME_LIMIT') {
            if (!primeiroErro) {
                primeiroErro = {
                    status: 'Time Limit',
                    executionTime: durMs > 0 ? durMs : timeoutAlunoMs
                };
            }
        } else if (stepStatus === 'RUNTIME_ERROR' || !stepStatus) {
            let details = errB64 ? Buffer.from(errB64, 'base64').toString('utf-8') : '';
            if (!stepStatus && !details) {
                details = 'O processo foi encerrado abruptamente pelo sistema (possível esgotamento do limite de memória de 512 MiB ou OOM-Killer). [SIGKILL]';
            }
            if (/\[SIGXFSZ\]|File size limit exceeded/i.test(details)) {
                primeiroErro = {
                    status: 'Output Limit Exceeded',
                    details: detalhesEstouroSaida,
                    executionTime: durMs
                };
                break;
            }
            if (!primeiroErro) {
                primeiroErro = {
                    status: 'Runtime Error',
                    details: details || 'Erro de execução.',
                    input: testItem.inputOriginal !== undefined ? testItem.inputOriginal : (testItem.input || ''),
                    got: got,
                    expected: expected,
                    executionTime: durMs,
                    testIndex: origIdx
                };
            }
        } else if (stepStatus === 'WRONG_ANSWER' || !corresponds) {
            if (!primeiroErro) {
                primeiroErro = {
                    status: 'Wrong Answer',
                    input: testItem.inputOriginal !== undefined ? testItem.inputOriginal : (testItem.input || ''),
                    got: got,
                    expected: expected,
                    executionTime: durMs,
                    testIndex: origIdx
                };
            }
        } else if (stepStatus === 'OK') {
            if (durMs > timeoutAlunoMs) {
                if (!primeiroErro) {
                    primeiroErro = {
                        status: 'Time Limit',
                        executionTime: durMs
                    };
                }
            } else {
                passedCount++;
                if (casosAprovados.length < 3) {
                    casosAprovados.push({
                        entrada: testItem.inputOriginal !== undefined ? testItem.inputOriginal : (testItem.input || ''),
                        saidaEsperada: expected
                    });
                }
            }
        }
    }

    const percentage = totalCount > 0 ? Math.round((passedCount / totalCount) * 100) : 0;
    const tempoTotalMs = somaTotalSegundos * 1000;
    const somaTotalTemposMs = tempoTotalMs < 10 ? Number(tempoTotalMs.toFixed(2)) : (tempoTotalMs < 100 ? Number(tempoTotalMs.toFixed(1)) : Math.round(tempoTotalMs));

    if (somaTotalTemposMs > timeoutAlunoMs && !primeiroErro) {
        primeiroErro = {
            status: 'Time Limit',
            executionTime: somaTotalTemposMs
        };
    }

    if (passedCount === totalCount && totalCount > 0 && !primeiroErro) {
        return {
            status: 'Accepted',
            message: 'Correto!',
            warnings,
            executionTime: somaTotalTemposMs,
            percentage: 100,
            passedCount,
            totalCount,
            got: ultimoGot
        };
    }

    if (primeiroErro) {
        const resultadoComErro = {
            ...primeiroErro,
            casosAprovados,
            warnings,
            executionTime: somaTotalTemposMs,
            percentage,
            passedCount,
            totalCount
        };
        if (primeiroErro.status === 'Output Limit Exceeded') {
            delete resultadoComErro.casosAprovados;
        }
        return resultadoComErro;
    }

    return {
        status: 'Runtime Error',
        details: 'Erro na execução dos testes.',
        warnings,
        executionTime: somaTotalTemposMs,
        percentage,
        passedCount,
        totalCount
    };
}

function limparCachesMemoria({ agressivo = false } = {}) {
    const agora = Date.now();
    const antesOrdem = ordemTestesOcultosMap.size;
    const antesUsers = activeUsers.size;

    for (const [key, ts] of activeUsers.entries()) {
        if (!ts || (agora - ts) >= USER_LOCK_TTL_MS) {
            activeUsers.delete(key);
        }
    }

    if (agressivo) {
        ordemTestesOcultosMap.clear();
    } else {
        limparOrdemTestesOcultos(agora);
    }

    return {
        ordemTestesRemovidos: Math.max(0, antesOrdem - ordemTestesOcultosMap.size),
        activeUsersRemovidos: Math.max(0, antesUsers - activeUsers.size)
    };
}

module.exports = {
    runTests,
    prepararExecucao,
    validarCodigoExercicio,
    prepararCodigoPorModo,
    extrairAssinaturaFuncaoC,
    limparComentariosInput,
    parsearAvisosGcc,
    normalizarRegrasQualidade,
    RULE_TO_CONFIG_KEY,
    CATALOGO_DICAS_AVISOS_QUALIDADE,
    obterDicaAvisoQualidade,
    processarResultadoSandbox,
    gerarScriptSandbox,
    calcularTamanhoDecodedBase64,
    getMaxSubmissionQueueSize,
    adquirirVagaNaFila,
    liberarVagaNaFila,
    limparCachesMemoria,
    MAX_OUTPUT_BYTES,
    isAlreadyRunning,
    liberarTravaUsuario,
    registrarJob,
    finalizarJob,
    cancelarJob,
    isCancelamento,
    CancelamentoError,
    inicializarPool: warmPoolService.inicializarPool,
    encerrarPool: warmPoolService.encerrarPool
};