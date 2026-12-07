const { k8sApi, namespace } = require('../config/kubernetes');
const zlib = require('zlib');
const warmPoolService = require('./warmPoolService');
const FuncaoC = require('../public/js/funcaoC');

const MAX_CONCURRENT = parseInt(process.env.MAX_CONCURRENT_COMPILATIONS, 10) || 6;
let activeExecutions = 0;
const executionQueue = [];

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
    const lockTime = activeUsers.get(uid);

    // Se o usuário já está executando e o bloqueio tem MENOS de 5 minutos, bloqueia segunda compilação
    if (lockTime && (agora - lockTime < USER_LOCK_TTL_MS)) {
        return false;
    }

    // Se não existia ou se já ultrapassou os 5 minutos (auto-destrava contra travamentos), libera e renova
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

function getMaxSubmissionQueueSize() {
    const parsed = parseInt(process.env.MAX_SUBMISSION_QUEUE_SIZE, 10);
    if (!Number.isFinite(parsed) || parsed < 1) return 100;
    return parsed;
}

function adquirirVagaNaFila(timeoutMs = QUEUE_WAIT_TIMEOUT_MS) {
    return new Promise((resolve, reject) => {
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
        const itemFila = () => {
            if (timer) clearTimeout(timer);
            resolve();
        };

        timer = setTimeout(() => {
            const idx = executionQueue.indexOf(itemFila);
            if (idx !== -1) executionQueue.splice(idx, 1);
            reject(new Error("Tempo limite de espera na fila de compilação excedido. Tente novamente em instantes."));
        }, timeoutMs);

        executionQueue.push(itemFila);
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

    // Verifica se o aluno comentou alguma linha protegida usando /* ... */
    const indicesProtegidosSet = new Set(protegidas.map(p => p.matchedLineIdx));
    let emComentarioBloco = false;
    for (let i = 0; i < linhasAluno.length; i++) {
        if (indicesProtegidosSet.has(i) && emComentarioBloco) {
            return {
                valido: false,
                error: "Violação de linha protegida pelo professor: Não é permitido comentar linhas travadas com cadeado."
            };
        }
        const linha = linhasAluno[i];
        let dentroAspas = false;
        for (let c = 0; c < linha.length; c++) {
            if (!emComentarioBloco && linha[c] === '"' && (c === 0 || linha[c - 1] !== '\\')) {
                dentroAspas = !dentroAspas;
            } else if (!dentroAspas && !emComentarioBloco && linha[c] === '/' && linha[c + 1] === '*') {
                emComentarioBloco = true;
                c++;
            } else if (!dentroAspas && !emComentarioBloco && linha[c] === '/' && linha[c + 1] === '/') {
                break;
            } else if (emComentarioBloco && linha[c] === '*' && linha[c + 1] === '/') {
                emComentarioBloco = false;
                c++;
            }
        }
    }

    // Na aba "Depuração" livre, retorna o stdout completo (incluindo prints de debug + prints do template)
    if (isCustomDebug) {
        return {
            valido: true,
            codeFinal: code,
            useOfficialOut: false
        };
    }

    // Substitui printf( por fprintf(__cc_out, exclusivamente nas linhas correspondentes a ###
    for (const p of protegidas) {
        if (p.isHash && typeof p.matchedLineIdx === 'number') {
            linhasAluno[p.matchedLineIdx] = linhasAluno[p.matchedLineIdx].replace(/\bprintf\s*\(/g, 'fprintf(__cc_out, ');
        }
    }

    const cabecalhoInjetado = [
        '#include <stdio.h>',
        'FILE *__cc_out = NULL;',
        '__attribute__((constructor)) static void __cc_init_out(void) { __cc_out = fopen("official_got.txt", "a"); if (__cc_out) setbuf(__cc_out, NULL); }',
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
    const liberacoes = [];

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
            liberacoes.push(`    free(${v});`);
            return;
        }

        const info = obterFormatadorScanfC(p.type);

        if (p.kind === 'vector') {
            const len = `__cc_len${idx}`;
            leituras.push(`    int ${len} = 0;`);
            leituras.push(`    if (scanf("%d", &${len}) != 1 || ${len} < 0) ${len} = 0;`);
            leituras.push(`    ${info.decl} *${v} = (${info.decl} *)calloc((size_t)${len} + ${(p.fixedLen || 0) + 64}, sizeof(${info.decl}));`);
            leituras.push(`    for (int __cc_k = 0; __cc_k < ${len}; __cc_k++) if (scanf("${info.fmt}", &${v}[__cc_k]) != 1) {}`);
            liberacoes.push(`    free(${v});`);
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
            liberacoes.push(`    free(${v});`);
        } else {
            leituras.push(`    ${info.decl} **${v} = (${info.decl} **)calloc((size_t)${rows} + 1, sizeof(${info.decl} *));`);
            leituras.push(`    for (int __cc_a = 0; __cc_a < ${rows}; __cc_a++) {`);
            leituras.push(`        ${v}[__cc_a] = (${info.decl} *)calloc((size_t)${cols} + 1, sizeof(${info.decl}));`);
            leituras.push(`        for (int __cc_b = 0; __cc_b < ${cols}; __cc_b++)`);
            leituras.push(`            if (scanf("${info.fmt}", &${v}[__cc_a][__cc_b]) != 1) {}`);
            leituras.push('    }');
            liberacoes.push(`    for (int __cc_a = 0; __cc_a < ${rows}; __cc_a++) free(${v}[__cc_a]);`);
            liberacoes.push(`    free(${v});`);
        }
    });

    const chamada = `${sig.funcName}(${args.join(', ')})`;
    const retPrint = obterFormatadorPrintRetornoC(sig.returnType, floatPrecision);
    const impressaoRetorno = `        fprintf(__cc_out, "${retPrint.fmt}\\n", ${retPrint.cast}__cc_ret);`;
    const linhaChamada = `    ${sig.returnType} __cc_ret = ${chamada};`;

    const abertura = isCustomDebug
        ? '    FILE *__cc_out = stdout;'
        : '    FILE *__cc_out = fopen("official_got.txt", "a");';

    return [
        '',
        'int main(void) {',
        ...leituras,
        ...autos,
        linhaChamada,
        abertura,
        '    if (__cc_out) {',
        isCustomDebug ? '        fflush(stdout);' : '        setbuf(__cc_out, NULL);',
        impressaoRetorno,
        '        if (__cc_out != stdout) fclose(__cc_out);',
        '    }',
        ...liberacoes,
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
        codeFinal: `${cabecalhoPadrao}\n${codigoStr}\n${mainGerada}\n`,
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
    let ordemSalva = ordemTestesOcultosMap.get(chaveOrdem);

    const ordemValida = Array.isArray(ordemSalva) &&
        ordemSalva.length === indicesOcultosAtuais.length &&
        indicesOcultosAtuais.every(idx => ordemSalva.includes(idx));

    if (!ordemValida) {
        ordemSalva = embaralharArray(indicesOcultosAtuais);
        ordemTestesOcultosMap.set(chaveOrdem, ordemSalva);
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

function extrairLeakDeDetalhes(res) {
    const errText = res && res.details ? String(res.details) : '';

    const overflowMatch = errText.match(/\[HEAP_OVERFLOW\]\s*type=(overflow|underflow)\s+size=(\d+)/i);
    if (overflowMatch) {
        const tipo = overflowMatch[1].toLowerCase();
        const size = parseInt(overflowMatch[2], 10);
        const descTipo = tipo === 'underflow'
            ? 'antes do início de um bloco alocado dinamicamente (ex.: índice negativo)'
            : 'além do limite final de um bloco alocado dinamicamente';
        return {
            leaked: true,
            type: tipo,
            size,
            details: `[HEAP_OVERFLOW] Invasão de memória dinâmica (${tipo === 'underflow' ? 'Heap Underflow' : 'Heap Overflow'}): o programa escreveu ${descTipo} (${size} byte(s) alocados).`
        };
    }

    const match = errText.match(/\[MEMORY_LEAK\]\s*blocks=(\d+)\s+bytes=(\d+)/);
    if (!match) return { leaked: false };

    const blocks = parseInt(match[1], 10);
    const bytes = parseInt(match[2], 10);
    return {
        leaked: true,
        blocks,
        bytes,
        details: `[MEMORY_LEAK] Vazamento de memória detectado: ${blocks} bloco(s) (${bytes} byte(s)) alocado(s) com malloc/calloc/realloc não foram liberados com free() antes do término do programa.`
    };
}

async function verificarMemoryLeak(codeParaExecutar, testsList, timeoutAlunoMs, containerName, useOfficialOut = false) {
    const leakJobId = `${containerName || Date.now()}_leak`;
    const listaTestes = Array.isArray(testsList) && testsList.length > 0 ? testsList : [];
    if (listaTestes.length === 0) return { leaked: false };

    try {
        try {
            const outputBruto = await warmPoolService.executarJobNoPool(
                codeParaExecutar,
                listaTestes,
                timeoutAlunoMs,
                leakJobId,
                1,
                useOfficialOut,
                { leakCheck: true }
            );
            const res = processarResultadoSandbox(outputBruto, listaTestes, timeoutAlunoMs);
            return extrairLeakDeDetalhes(res);
        } catch (poolErr) {
            console.warn(`[Judge] Warm pool falhou no leak check (${poolErr.message}). Usando Pod efêmero...`);
            const resEphem = await executarProcessoDeTesteK8sIndividual(
                codeParaExecutar,
                listaTestes,
                leakJobId,
                timeoutAlunoMs,
                useOfficialOut,
                { leakCheck: true }
            );
            return extrairLeakDeDetalhes(resEphem);
        }
    } catch (err) {
        console.warn(`[Judge] Verificação de memory leak indisponível (${err.message}).`);
        return { leaked: false };
    }
}

async function runTests(code, tests, containerName, timeLimitMs, chaveOrdem = null, opcoesExercicio = null) {
    const uid = extrairUserId(containerName);
    if (uid) activeUsers.set(uid, Date.now());

    const chaveEfetiva = chaveOrdem || (uid ? `${uid}_${Array.isArray(tests) ? tests.length : 0}` : null);

    const preparo = prepararCodigoPorModo(code, opcoesExercicio || {});
    if (!preparo.valido) {
        liberarTravaUsuario(containerName);
        return {
            status: 'Compilation Error',
            details: preparo.error || 'Violação de linha protegida pelo professor.',
            executionTime: 0,
            percentage: 0,
            passedCount: 0,
            totalCount: Array.isArray(tests) ? tests.length : 0
        };
    }

    const codeParaExecutar = preparo.codeFinal;
    const useOfficialOut = preparo.useOfficialOut === true;

    if (preparo.sig && preparo.sig.valido && Array.isArray(tests)) {
        const convertidos = [];
        for (let i = 0; i < tests.length; i++) {
            const t = (tests[i] && typeof tests[i].toObject === 'function') ? tests[i].toObject() : { ...tests[i] };
            const conv = FuncaoC.converterParaStdin(t.input || '', preparo.sig);
            if (!conv.ok) {
                liberarTravaUsuario(containerName);
                return {
                    status: 'Runtime Error',
                    details: `Entrada inválida para a função${tests.length > 1 ? ` (caso de teste #${i + 1})` : ''}: ${conv.erro}.`,
                    input: t.input || '',
                    executionTime: 0,
                    percentage: 0,
                    passedCount: 0,
                    totalCount: tests.length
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

    try {
        await adquirirVagaNaFila();
    } catch (queueErr) {
        liberarTravaUsuario(containerName);
        throw queueErr;
    }
    try {
        const testesOrdenados = prepararTestesOrdenados(tests, chaveEfetiva);
        const padraoTempoLimiteMs = Number(process.env.DEFAULT_TIME_LIMIT_MS || process.env.DEFAULT_EXECUTION_TIME_LIMIT_MS) || 5000;
        const timeoutAlunoMs = Number(timeLimitMs) > 0 ? Number(timeLimitMs) : padraoTempoLimiteMs;

        let resultadoFinal;
        // 1. Tenta executar no Warm Pod Pool (respostas < 0.5s)
        try {
            const outputBruto = await warmPoolService.executarJobNoPool(
                codeParaExecutar,
                testesOrdenados,
                timeoutAlunoMs,
                containerName || Date.now(),
                1,
                useOfficialOut
            );
            resultadoFinal = processarResultadoSandbox(outputBruto, testesOrdenados, timeoutAlunoMs);
        } catch (poolErr) {
            console.warn(`[Judge] Warm pool falhou ou indisponível (${poolErr.message}). Utilizando fallback para Pod efêmero...`);
            resultadoFinal = await executarProcessoDeTesteK8sIndividual(codeParaExecutar, testesOrdenados, containerName, timeoutAlunoMs, useOfficialOut);
        }

        if (
            resultadoFinal &&
            resultadoFinal.status === 'Accepted' &&
            !opcoesExercicio?.isCustomDebug &&
            shouldCheckMemoryLeaks(opcoesExercicio) &&
            codigoUsaAlocacaoDinamica(code) &&
            testesOrdenados.length > 0
        ) {
            const leakRes = await verificarMemoryLeak(
                codeParaExecutar,
                testesOrdenados,
                timeoutAlunoMs,
                containerName,
                useOfficialOut
            );
            if (leakRes && leakRes.leaked) {
                resultadoFinal = {
                    ...resultadoFinal,
                    status: 'Runtime Error',
                    details: leakRes.details,
                    percentage: 0,
                    passedCount: 0
                };
            }
        }

        // Quando o aluno acerta todos os testes (Accepted), reembaralha os ocultos para o próximo envio;
        // enquanto ele errar, mantém exatamente a mesma ordem sem embaralhar.
        if (chaveEfetiva && resultadoFinal && resultadoFinal.status === 'Accepted') {
            const ocultosIndices = testesOrdenados
                .filter((t, idx) => {
                    const temAlgumVisivel = testesOrdenados.some(item => item.isVisible === true);
                    const ehVisivel = temAlgumVisivel ? (t.isVisible === true) : (t.originalIndex === 0 && idx === 0);
                    return !ehVisivel;
                })
                .map(t => t.originalIndex);
            if (ocultosIndices.length > 1) {
                ordemTestesOcultosMap.set(chaveEfetiva, embaralharArray(ocultosIndices));
            }
        }

        return resultadoFinal;
    } finally {
        liberarVagaNaFila();
        liberarTravaUsuario(containerName);
    }
}

async function executarProcessoDeTesteK8sIndividual(code, tests, containerName, timeoutAlunoMs, useOfficialOut = false, options = {}) {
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
            containers: [
                {
                    name: 'runner',
                    image: image,
                    imagePullPolicy: process.env.K8S_IMAGE_PULL_POLICY || 'IfNotPresent',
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

        const outputBruto = await aguardarPodFinalizar(podName, targetNs, tempoEsperaNodeMs);
        return processarResultadoSandbox(outputBruto, tests, timeoutAlunoMs);
    } catch (err) {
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
    const limitSec = timeLimitMs / 1000;
    const totalTests = Array.isArray(tests) && tests.length > 0 ? tests.length : 1;
    const firstTimeoutSec = totalTests === 1
        ? Math.max(1, Number(limitSec.toFixed(2)))
        : Math.max(1, Number((limitSec * 0.85).toFixed(2)));
    const firstTimeoutMs = Math.max(100, Math.round(firstTimeoutSec * 1000));
    const compileTimeoutMs = Number(process.env.COMPILE_TIMEOUT) || 30000;
    const compileTimeoutSec = Math.max(1, Math.ceil(compileTimeoutMs / 1000));
    const flagOfficialOut = useOfficialOut ? '1' : '0';
    const isLeakCheck = Boolean(options && options.leakCheck);
    const gccCmd = isLeakCheck
        ? 'gcc -Wall main.c /usr/local/lib/cc_leak_wrap.o -o prog -Wl,--wrap=malloc,--wrap=calloc,--wrap=realloc,--wrap=free -lm'
        : 'gcc -Wall main.c -o prog -lm';
    const b64LeakWrap = warmPoolService.B64_LEAK_WRAP;
    const setupLeakWrap = isLeakCheck
        ? `
mkdir -p /usr/local/lib
echo "${b64LeakWrap}" | base64 -d > "$CTRL_DIR/leak_wrap.c"
gcc -O2 -c "$CTRL_DIR/leak_wrap.c" -o /usr/local/lib/cc_leak_wrap.o
chmod 644 /usr/local/lib/cc_leak_wrap.o
rm -f "$CTRL_DIR/leak_wrap.c"`
        : '';

    const b64Runner = warmPoolService.B64_RUNNER;

    let scriptTestes = `
START_TIME_MS=$(date +%s%3N)
HAD_TIMEOUT=0
TIMEOUT_COUNT=0
USE_OFFICIAL_OUT=${flagOfficialOut}

format_got() {
    local f="$1"
    if [ -f "$f" ]; then
        local sz
        sz=$(wc -c < "$f" 2>/dev/null || echo 0)
        if [ "$sz" -gt 262144 ]; then
            (head -c 262144 "$f"; printf "\n\n[Saída truncada ao atingir o limite de 256 KiB — verifique possíveis loops infinitos de impressão]\n") | base64 -w 0
        else
            base64 -w 0 < "$f"
        fi
    else
        echo -n ""
    fi
}

if [ ! -f /usr/local/bin/runner ] || [ ! -f /var/run/codecheck/runner_v6_ready ]; then
    echo "${b64Runner}" | base64 -d > "$CTRL_DIR/runner.c"
    gcc -O2 "$CTRL_DIR/runner.c" -o /usr/local/bin/runner
    chmod 555 /usr/local/bin/runner
    rm -f "$CTRL_DIR/runner.c"
    mkdir -p /var/run/codecheck && chmod 700 /var/run/codecheck
    touch /var/run/codecheck/runner_v6_ready
fi

run_step() {
    local i="$1"
    local b64In="$2"
    echo "---STEP---"
    echo "INDEX:$i"

    NOW_MS=$(date +%s%3N)
    ELAPSED_TOTAL=$(( NOW_MS - START_TIME_MS ))
    if [ $ELAPSED_TOTAL -ge ${timeLimitMs} ]; then
        HAD_TIMEOUT=1
    fi

    if [ $TIMEOUT_COUNT -ge 3 ]; then
        echo "TIME:0.000000"
        echo "STATUS:HARD_TIME_LIMIT"
        echo "GOT_B64:"
    else
        if [ $HAD_TIMEOUT -eq 1 ]; then
            STEP_TIMEOUT="0.15s"
            STEP_TIMEOUT_MS=150
        else
            STEP_TIMEOUT="${firstTimeoutSec}s"
            STEP_TIMEOUT_MS=${firstTimeoutMs}
        fi

        find "$WORK_DIR" -mindepth 1 -delete 2>/dev/null || true
        cd "$WORK_DIR"
        echo "$b64In" | base64 -d > "$CTRL_DIR/in_$i.txt"

        rm -f "$CTRL_DIR/time_$i.txt" "$CTRL_DIR/err_$i.txt" "$CTRL_DIR/got_$i.txt"
        STEP_START_MS=$(date +%s%3N)
        timeout -k 0.5s $STEP_TIMEOUT stdbuf -o0 -e0 /usr/local/bin/runner "$BIN_DIR/prog" "$CTRL_DIR/time_$i.txt" < "$CTRL_DIR/in_$i.txt" > "$CTRL_DIR/got_$i.txt" 2> "$CTRL_DIR/err_$i.txt"
        EXIT_CODE=$?
        STEP_END_MS=$(date +%s%3N)
        STEP_ELAPSED_MS=$(( STEP_END_MS - STEP_START_MS ))
        NOW_MS=$(date +%s%3N)
        ELAPSED_TOTAL=$(( NOW_MS - START_TIME_MS ))
        pkill -9 -u 65534 2>/dev/null || true
        ipcrm -a 2>/dev/null || true

        if [ "$USE_OFFICIAL_OUT" = "1" ]; then
            if [ -f "$WORK_DIR/official_got.txt" ]; then
                cp -f "$WORK_DIR/official_got.txt" "$CTRL_DIR/got_$i.txt"
            else
                : > "$CTRL_DIR/got_$i.txt"
            fi
        fi
        find "$WORK_DIR" -mindepth 1 -delete 2>/dev/null || true

        CPUTIME=$(cat "$CTRL_DIR/time_$i.txt" 2>/dev/null || echo "0.000000")
        echo "TIME:$CPUTIME"

        ERR_CONTENT=$(cat "$CTRL_DIR/err_$i.txt" 2>/dev/null || echo "")

        IS_TIMEOUT=0
        if [ $EXIT_CODE -eq 124 ]; then
            IS_TIMEOUT=1
        elif echo "$ERR_CONTENT" | grep -q "HARD_TIME_LIMIT"; then
            IS_TIMEOUT=1
        elif [ $ELAPSED_TOTAL -ge ${timeLimitMs} ]; then
            IS_TIMEOUT=1
        elif [ $STEP_ELAPSED_MS -ge $(( STEP_TIMEOUT_MS - 250 )) ] && [ $EXIT_CODE -eq 137 ]; then
            IS_TIMEOUT=1
        elif [ $HAD_TIMEOUT -eq 1 ] || [ $TIMEOUT_COUNT -gt 0 ]; then
            IS_TIMEOUT=1
        fi

        if [ $IS_TIMEOUT -eq 1 ]; then
            HAD_TIMEOUT=1
            TIMEOUT_COUNT=$(( TIMEOUT_COUNT + 1 ))
            echo "STATUS:HARD_TIME_LIMIT"
            echo "GOT_B64:$(format_got "$CTRL_DIR/got_$i.txt")"
        elif [ $EXIT_CODE -eq 137 ]; then
            echo "STATUS:RUNTIME_ERROR"
            echo "GOT_B64:$(format_got "$CTRL_DIR/got_$i.txt")"
            if ! echo "$ERR_CONTENT" | grep -q "SIGKILL"; then
                ERR_CONTENT="Killed (process memory limit exceeded or OOM-Killer) [SIGKILL]"$'\n'"$ERR_CONTENT"
            fi
            echo "ERR_B64:$(echo -n "$ERR_CONTENT" | head -c 262144 | base64 -w 0)"
        elif [ $EXIT_CODE -ne 0 ]; then
            echo "STATUS:RUNTIME_ERROR"
            echo "GOT_B64:$(format_got "$CTRL_DIR/got_$i.txt")"
            echo "ERR_B64:$(echo -n "$ERR_CONTENT" | head -c 262144 | base64 -w 0)"
        else
            echo "STATUS:OK"
            echo "GOT_B64:$(format_got "$CTRL_DIR/got_$i.txt")"
        fi
        rm -f "$CTRL_DIR/in_$i.txt" "$CTRL_DIR/got_$i.txt" "$CTRL_DIR/err_$i.txt" "$CTRL_DIR/time_$i.txt"
    fi
}
`;

    tests.forEach((t, i) => {
        const b64In = Buffer.from(t.input || '', 'utf-8').toString('base64');
        scriptTestes += `run_step ${i} "${b64In}"\n`;
    });

    return `#!/usr/bin/env bash
export http_proxy="http://127.0.0.1:0"
export https_proxy="http://127.0.0.1:0"
export HTTP_PROXY="http://127.0.0.1:0"
export HTTPS_PROXY="http://127.0.0.1:0"
export all_proxy="http://127.0.0.1:0"
unset $(env | cut -d= -f1 | grep -E '^(CODECHECK|KUBERNETES|MONGO|MINIO|LTI|AWS|SECRET|TOKEN|KEY|PASS)') 2>/dev/null || true

CTRL_DIR="/root/ctrl_ephemeral"
BIN_DIR="/var/run/judge_ephemeral"
WORK_DIR="/sandbox/work"

mkdir -p /var/run/codecheck && chmod 700 /var/run/codecheck
chmod 755 /tmp 2>/dev/null || true
mkdir -p /sandbox && chmod 711 /sandbox
mkdir -p "$CTRL_DIR" && chmod 700 "$CTRL_DIR"
mkdir -p "$BIN_DIR" && chmod 755 "$BIN_DIR"
mkdir -p "$WORK_DIR" && chown 65534:65534 "$WORK_DIR" && chmod 700 "$WORK_DIR"

cd "$WORK_DIR"
${setupLeakWrap}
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
    echo "ERR_B64:$(echo -n "$COMPILE_ERR" | base64 -w 0)"
    exit 0
fi
if [ -n "$COMPILE_ERR" ]; then
    echo "WARN_B64:$(echo -n "$COMPILE_ERR" | base64 -w 0)"
fi

echo "STATUS:COMPILED_OK"

mv "$WORK_DIR/prog" "$BIN_DIR/prog"
chown 0:0 "$BIN_DIR/prog"
chmod 555 "$BIN_DIR/prog"
rm -f "$WORK_DIR/main.c"

ulimit -u 50
ulimit -f 50000

${scriptTestes}
echo "STATUS:ALL_PASSED"
`;
}

async function aguardarPodFinalizar(podName, ns, timeoutMs) {
    const inicio = Date.now();
    const targetNs = ns || process.env.K8S_NAMESPACE || 'default';
    const maxWaitMs = Number(timeoutMs) > 0 ? Number(timeoutMs) : 45000;

    while (Date.now() - inicio < maxWaitMs) {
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
                    logsRes = await k8sApi.readNamespacedPodLog({ name: podName, namespace: targetNs });
                } catch {
                    logsRes = await k8sApi.readNamespacedPodLog(podName, targetNs);
                }
                return (logsRes?.body || logsRes).toString();
            }
        } catch { }
        await new Promise(r => setTimeout(r, 200));
    }
    throw new Error(`Tempo esgotado aguardando execução do Pod no Kubernetes (ultrapassou ${maxWaitMs / 1000}s).`);
}

function processarResultadoSandbox(rawOutput, testsOriginais, timeoutAlunoMs = (Number(process.env.COMPILE_TIMEOUT) || 10000)) {
    const totalCount = Array.isArray(testsOriginais) ? testsOriginais.length : 0;

    if (!rawOutput || rawOutput.trim().length === 0) {
        return { status: 'Compilation Error', details: 'main.c:1:1: error: Falha na compilação: tempo limite excedido (30s) ou esgotamento de memória (512 MiB) ao processar o código-fonte (verifique diretivas #include ou macros infinitas como #include </dev/zero>).', executionTime: 0, percentage: 0, passedCount: 0, totalCount };
    }

    if (rawOutput.includes('STATUS:COMPILATION_ERROR')) {
        const match = rawOutput.match(/ERR_B64:([A-Za-z0-9+/=]+)/);
        const details = match ? Buffer.from(match[1], 'base64').toString('utf-8') : 'Erro de compilação.';
        return { status: 'Compilation Error', details, executionTime: 0, percentage: 0, passedCount: 0, totalCount };
    }

    if (!rawOutput.includes('STATUS:COMPILED_OK') && !rawOutput.includes('---STEP---')) {
        return { status: 'Compilation Error', details: 'main.c:1:1: error: Falha na compilação: esgotamento de recursos (512 MiB de RAM ou tempo limite) durante a compilação do código-fonte (verifique diretivas #include ou macros infinitas como #include </dev/zero>).', executionTime: 0, percentage: 0, passedCount: 0, totalCount };
    }

    const warnMatch = rawOutput.match(/WARN_B64:([A-Za-z0-9+/=]*)/);
    const warnings = warnMatch && warnMatch[1] ? Buffer.from(warnMatch[1], 'base64').toString('utf-8') : '';

    const steps = rawOutput.split('---STEP---').slice(1);
    let maxTime = 0;
    let somaTotalSegundos = 0;
    let passedCount = 0;
    let primeiroErro = null;
    let ultimoGot = '';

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
        const got = gotMatch && gotMatch[1] ? Buffer.from(gotMatch[1], 'base64').toString('utf-8') : '';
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
            const errMatch = step.match(/ERR_B64:([A-Za-z0-9+/=]*)/);
            let details = errMatch && errMatch[1] ? Buffer.from(errMatch[1], 'base64').toString('utf-8') : '';
            if (!stepStatus && !details) {
                details = 'O processo foi encerrado abruptamente pelo sistema (possível esgotamento do limite de memória de 512 MiB ou OOM-Killer). [SIGKILL]';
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
            executionTime: somaTotalTemposMs,
            percentage: 100,
            passedCount,
            totalCount,
            got: ultimoGot
        };
    }

    if (primeiroErro) {
        return {
            ...primeiroErro,
            warnings,
            executionTime: somaTotalTemposMs,
            percentage,
            passedCount,
            totalCount
        };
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

module.exports = {
    runTests,
    validarCodigoExercicio,
    prepararCodigoPorModo,
    extrairAssinaturaFuncaoC,
    limparComentariosInput,
    isAlreadyRunning,
    liberarTravaUsuario,
    inicializarPool: warmPoolService.inicializarPool,
    encerrarPool: warmPoolService.encerrarPool
};