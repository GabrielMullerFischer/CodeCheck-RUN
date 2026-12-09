(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.CodeCheckCSyntax = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {

    const TEMAS_VALIDOS = [
        'vscode-dark',
        'tokyo-night',
        'dracula',
        'monokai',
        'material-darker',
        'darcula',
        'nord',
        'ayu-mirage',
        'cobalt',
        'default',
        'eclipse',
        'idea'
    ];

    const IO_IN_FUNCS = new Set([
        'scanf', 'fscanf', 'sscanf', 'fgets', 'gets', 'getchar', 'getc'
    ]);

    const IO_OUT_FUNCS = new Set([
        'printf', 'fprintf', 'sprintf', 'snprintf', 'puts', 'fputs', 'putchar', 'putc'
    ]);

    const STDLIB_FUNCS = new Set([
        'malloc', 'calloc', 'realloc', 'free',
        'strlen', 'strcpy', 'strncpy', 'strcat', 'strncat', 'strcmp', 'strncmp', 'strstr', 'strchr',
        'memcpy', 'memmove', 'memset',
        'abs', 'labs', 'fabs', 'sqrt', 'pow', 'ceil', 'floor', 'round',
        'sin', 'cos', 'tan', 'log', 'log10', 'exp',
        'tolower', 'toupper', 'isalpha', 'isdigit', 'isalnum', 'isspace', 'isupper', 'islower',
        'qsort', 'bsearch', 'atoi', 'atof', 'atol', 'strtol', 'strtod',
        'exit', 'fopen', 'fclose', 'feof', 'fflush', 'rand', 'srand', 'time'
    ]);

    const CONTROL_KEYWORDS = new Set([
        'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default',
        'break', 'continue', 'return', 'goto', 'sizeof', 'typedef', 'struct', 'enum', 'union'
    ]);

    const C_TYPES = new Set([
        'int', 'float', 'double', 'char', 'void', 'long', 'short',
        'unsigned', 'signed', 'bool', 'size_t', 'FILE',
        'int64_t', 'uint64_t', 'int32_t', 'uint32_t'
    ]);

    const C_CONSTANTS = new Set([
        'NULL', 'EOF', 'INT_MAX', 'INT_MIN', 'LLONG_MAX', 'LLONG_MIN',
        'SIZE_MAX', 'DBL_MAX', 'FLT_MAX', 'true', 'false', 'stdin', 'stdout', 'stderr'
    ]);

    const FMT_SPEC_REGEX = /^%(?:%|(?:[-+ #0]*)(?:\d+|\*)?(?:\.(?:\d+|\*))?(?:hh|h|ll|l|j|z|t|L)?[diuoxXfFeEgGaAcspn])/;
    const OPERATOR_REGEX = /^(?:==|!=|<=|>=|&&|\|\||<<|>>|\+=|-=|\*=|\/=|%=|\+\+|--|->|[+\-*/%=<>!&|^~?:])/;

    function obterContextoLinhaAntes(linha, limitePos) {
        let ctx = 'code';
        const fim = Math.min(limitePos || 0, linha.length);
        let i = 0;
        while (i < fim) {
            const ch = linha[i];
            if (ctx === 'code') {
                if (ch === '/' && linha[i + 1] === '/') {
                    return 'line_comment';
                }
                if (ch === '/' && linha[i + 1] === '*') {
                    ctx = 'block_comment';
                    i += 2;
                    continue;
                }
                if (ch === '"') {
                    ctx = 'double_string';
                    i += 1;
                    continue;
                }
                if (ch === "'") {
                    ctx = 'single_string';
                    i += 1;
                    continue;
                }
                i += 1;
            } else if (ctx === 'block_comment') {
                if (ch === '*' && linha[i + 1] === '/') {
                    ctx = 'code';
                    i += 2;
                    continue;
                }
                i += 1;
            } else if (ctx === 'double_string' || ctx === 'single_string') {
                const quote = ctx === 'double_string' ? '"' : "'";
                if (ch === '\\') {
                    i += 2;
                    continue;
                }
                if (ch === quote) {
                    ctx = 'code';
                    i += 1;
                    continue;
                }
                i += 1;
            }
        }
        return ctx;
    }

    function criarOverlaySematicoC() {
        return {
            name: 'codecheck-c-semantic',
            token(stream) {
                const ctx = obterContextoLinhaAntes(stream.string || '', stream.pos);

                if (ctx === 'line_comment') {
                    stream.skipToEnd();
                    return null;
                }

                if (ctx === 'block_comment') {
                    if (stream.skipTo('*/')) {
                        stream.match('*/');
                    } else {
                        stream.skipToEnd();
                    }
                    return null;
                }

                if (ctx === 'double_string' || ctx === 'single_string') {
                    const quote = ctx === 'double_string' ? '"' : "'";
                    const ch = stream.peek();
                    if (ch === '\\') {
                        stream.next();
                        if (!stream.eol()) stream.next();
                        return 'c-fmt';
                    }
                    if (ch === quote) {
                        stream.next();
                        return null;
                    }
                    if (ctx === 'double_string' && ch === '%') {
                        if (stream.match(FMT_SPEC_REGEX)) {
                            return 'c-fmt';
                        }
                        stream.next();
                        return null;
                    }
                    stream.next();
                    while (!stream.eol()) {
                        const nxt = stream.peek();
                        if (nxt === '\\' || nxt === quote || (ctx === 'double_string' && nxt === '%')) {
                            break;
                        }
                        stream.next();
                    }
                    return null;
                }

                if (stream.sol() && stream.match(/^\s*#/)) {
                    stream.skipToEnd();
                    return null;
                }

                if (stream.eatSpace()) {
                    return null;
                }

                if (stream.match('//')) {
                    stream.skipToEnd();
                    return null;
                }

                if (stream.match('/*')) {
                    if (stream.skipTo('*/')) {
                        stream.match('*/');
                    } else {
                        stream.skipToEnd();
                    }
                    return null;
                }

                const ch = stream.peek();
                if (ch === '"' || ch === "'") {
                    stream.next();
                    return null;
                }

                const idMatch = stream.match(/^[A-Za-z_]\w*/);
                if (idMatch) {
                    const word = idMatch[0];
                    const isCall = Boolean(stream.match(/^\s*\(/, false));

                    if (isCall) {
                        if (CONTROL_KEYWORDS.has(word) || C_TYPES.has(word)) {
                            return C_TYPES.has(word) ? 'c-type' : null;
                        }
                        if (IO_IN_FUNCS.has(word)) return 'c-io-in';
                        if (IO_OUT_FUNCS.has(word)) return 'c-io-out';
                        if (STDLIB_FUNCS.has(word)) return 'c-stdlib';
                        return 'c-call';
                    }

                    if (C_TYPES.has(word)) return 'c-type';
                    if (C_CONSTANTS.has(word)) return 'c-const';
                    return null;
                }

                if (stream.match(OPERATOR_REGEX)) {
                    return 'c-op';
                }

                stream.next();
                return null;
            }
        };
    }

    function aplicarRealceSematicoC(cm) {
        if (!cm || typeof cm.addOverlay !== 'function') return;
        if (cm.__ccOverlayCAtivo) return;
        try {
            cm.addOverlay(criarOverlaySematicoC());
            cm.__ccOverlayCAtivo = true;
        } catch (err) {
            console.warn('[CodeCheckCSyntax] Falha ao aplicar realce semântico C:', err);
        }
    }

    return {
        TEMAS_VALIDOS,
        criarOverlaySematicoC,
        aplicarRealceSematicoC
    };
}));
