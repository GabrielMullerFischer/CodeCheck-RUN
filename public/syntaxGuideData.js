(function (root) {
    'use strict';

    const LANGUAGES = {
        c: {
            id: 'c',
            label: 'Linguagem C',
            items: [
                {
                    id: 'c-io',
                    category: 'Entrada e Saída',
                    title: 'Leitura e Impressão (scanf / printf)',
                    keywords: ['entrada', 'saida', 'scanf', 'printf', 'ler', 'imprimir', 'inteiro', 'float', 'double', 'char', 'stdio'],
                    description: 'Lê valores do teclado (entrada padrão) e imprime o resultado formatado na tela.',
                    code: '#include <stdio.h>\n\nint main() {\n    int idade;\n    double nota;\n    scanf("%d %lf", &idade, &nota);\n    printf("Idade: %d - Nota: %.2f\\n", idade, nota);\n    return 0;\n}'
                },
                {
                    id: 'c-if',
                    category: 'Condicionais',
                    title: 'Estrutura Condicional (if / else if / else)',
                    keywords: ['if', 'else', 'condicional', 'decisao', 'comparacao', 'operador', 'logico'],
                    description: 'Executa blocos de código distintos dependendo do resultado de condições lógicas.',
                    code: 'if (valor > 0) {\n    printf("Positivo\\n");\n} else if (valor < 0) {\n    printf("Negativo\\n");\n} else {\n    printf("Zero\\n");\n}'
                },
                {
                    id: 'c-switch',
                    category: 'Condicionais',
                    title: 'Seleção Múltipla (switch / case)',
                    keywords: ['switch', 'case', 'default', 'break', 'condicional', 'menu', 'opcao'],
                    description: 'Compara uma variável inteira ou caractere contra vários casos constantes.',
                    code: 'switch (opcao) {\n    case 1:\n        printf("Opcao 1\\n");\n        break;\n    case 2:\n        printf("Opcao 2\\n");\n        break;\n    default:\n        printf("Invalida\\n");\n}'
                },
                {
                    id: 'c-for',
                    category: 'Laços de Repetição',
                    title: 'Laço Contado (for)',
                    keywords: ['for', 'laco', 'loop', 'repeticao', 'contador', 'iteracao'],
                    description: 'Ideal quando se conhece a quantidade de repetições (inicialização, condição e incremento).',
                    code: 'for (int i = 0; i < n; i++) {\n    printf("%d\\n", i);\n}'
                },
                {
                    id: 'c-while',
                    category: 'Laços de Repetição',
                    title: 'Laço Condicional (while / do-while)',
                    keywords: ['while', 'do', 'laco', 'loop', 'repeticao', 'condicao', 'enquanto'],
                    description: 'Repete enquanto a condição for verdadeira; no do-while, executa pelo menos uma vez.',
                    code: 'int i = 0;\nwhile (i < n) {\n    i++;\n}\n\ndo {\n    scanf("%d", &x);\n} while (x <= 0);'
                },
                {
                    id: 'c-vetor',
                    category: 'Vetores e Matrizes',
                    title: 'Vetor (Array Unidimensional)',
                    keywords: ['vetor', 'array', 'lista', 'indice', 'posicao', 'sequencia'],
                    description: 'Armazena vários elementos do mesmo tipo em posições contínuas (índices de 0 até n - 1).',
                    code: 'int v[5];\nfor (int i = 0; i < 5; i++) {\n    scanf("%d", &v[i]);\n}\nprintf("Primeiro: %d\\n", v[0]);'
                },
                {
                    id: 'c-matriz',
                    category: 'Vetores e Matrizes',
                    title: 'Matriz (Array Bidimensional)',
                    keywords: ['matriz', 'tabela', 'linha', 'coluna', 'bidimensional', 'array'],
                    description: 'Organiza elementos em linhas e colunas usando dois índices.',
                    code: 'int mat[3][3];\nfor (int i = 0; i < 3; i++) {\n    for (int j = 0; j < 3; j++) {\n        scanf("%d", &mat[i][j]);\n    }\n}'
                },
                {
                    id: 'c-string',
                    category: 'Vetores e Matrizes',
                    title: 'Strings (Vetor de char)',
                    keywords: ['string', 'texto', 'char', 'palavra', 'strlen', 'strcmp', 'fgets'],
                    description: 'Em C, textos são vetores de caracteres terminados em \\0.',
                    code: '#include <string.h>\n\nchar nome[50];\nscanf("%49s", nome);\nint tam = (int)strlen(nome);\nprintf("%s (%d)\\n", nome, tam);'
                },
                {
                    id: 'c-funcao',
                    category: 'Funções',
                    title: 'Declaração e Chamada de Função',
                    keywords: ['funcao', 'parametro', 'retorno', 'return', 'void', 'modularizacao'],
                    description: 'Agrupa uma tarefa reutilizável recebendo parâmetros e opcionalmente retornando um valor.',
                    code: 'int somar(int a, int b) {\n    return a + b;\n}\n\nint total = somar(3, 5);'
                },
                {
                    id: 'c-struct',
                    category: 'Estruturas / Tipos',
                    title: 'Registro (struct / typedef)',
                    keywords: ['struct', 'typedef', 'registro', 'tipo', 'estrutura', 'campo'],
                    description: 'Agrupa variáveis de tipos diferentes sob um mesmo nome de tipo.',
                    code: 'typedef struct {\n    int matricula;\n    double media;\n} Aluno;\n\nAluno a;\na.matricula = 101;\na.media = 8.5;'
                }
            ]
        },
        cpp: {
            id: 'cpp',
            label: 'C++',
            items: [
                {
                    id: 'cpp-io',
                    category: 'Entrada e Saída',
                    title: 'Leitura e Impressão (cin / cout)',
                    keywords: ['entrada', 'saida', 'cin', 'cout', 'endl', 'iostream', 'iomanip'],
                    description: 'Fluxos padrão de entrada e saída do C++ com formatação decimal opcional.',
                    code: '#include <iostream>\n#include <iomanip>\nusing namespace std;\n\nint main() {\n    int x;\n    double y;\n    cin >> x >> y;\n    cout << fixed << setprecision(2) << x << " " << y << "\\n";\n    return 0;\n}'
                },
                {
                    id: 'cpp-if',
                    category: 'Condicionais',
                    title: 'Condicional (if / else if / else)',
                    keywords: ['if', 'else', 'condicional', 'decisao', 'switch'],
                    description: 'Desvia o fluxo conforme expressões booleanas.',
                    code: 'if (nota >= 6.0) {\n    cout << "Aprovado\\n";\n} else if (nota >= 4.0) {\n    cout << "Recuperacao\\n";\n} else {\n    cout << "Reprovado\\n";\n}'
                },
                {
                    id: 'cpp-loops',
                    category: 'Laços de Repetição',
                    title: 'Laços (for, range-based for e while)',
                    keywords: ['for', 'while', 'laco', 'loop', 'repeticao'],
                    description: 'Percorre contadores, intervalos ou coleções em C++.',
                    code: 'for (int i = 0; i < n; i++) {\n    cout << i << " ";\n}\n\nfor (int item : lista) {\n    cout << item << "\\n";\n}'
                },
                {
                    id: 'cpp-vector',
                    category: 'Vetores e Matrizes',
                    title: 'Vetor Dinâmico e Matriz (std::vector)',
                    keywords: ['vetor', 'vector', 'array', 'matriz', 'push_back', 'size'],
                    description: 'Container dinâmico da STL com tamanho flexível e acesso por índice.',
                    code: '#include <vector>\n\nvector<int> v(n);\nfor (int i = 0; i < n; i++) cin >> v[i];\n\nvector<vector<int>> mat(lin, vector<int>(col, 0));'
                },
                {
                    id: 'cpp-funcao',
                    category: 'Funções',
                    title: 'Função com Retorno ou Referência (&)',
                    keywords: ['funcao', 'return', 'referencia', 'parametro', 'void'],
                    description: 'Define funções com passagem por valor ou por referência.',
                    code: 'int dobrar(int x) {\n    return x * 2;\n}\n\nvoid incrementar(int &x) {\n    x++;\n}'
                },
                {
                    id: 'cpp-struct',
                    category: 'Estruturas / Tipos',
                    title: 'Estrutura (struct)',
                    keywords: ['struct', 'tipo', 'estrutura', 'classe', 'campo'],
                    description: 'Define novos tipos compostos em C++.',
                    code: 'struct Ponto {\n    double x;\n    double y;\n};\n\nPonto p{1.5, 2.0};'
                }
            ]
        },
        python: {
            id: 'python',
            label: 'Python',
            items: [
                {
                    id: 'py-io',
                    category: 'Entrada e Saída',
                    title: 'Leitura e Impressão (input / print)',
                    keywords: ['entrada', 'saida', 'input', 'print', 'int', 'float', 'split', 'fstring'],
                    description: 'Lê texto do usuário convertendo para inteiro/decimal e exibe com formatação.',
                    code: 'nome = input().strip()\nidade = int(input())\na, b = map(int, input().split())\nprint(f"{nome}: {idade} ({a + b})")'
                },
                {
                    id: 'py-if',
                    category: 'Condicionais',
                    title: 'Condicional (if / elif / else)',
                    keywords: ['if', 'elif', 'else', 'condicional', 'decisao', 'match'],
                    description: 'Avalia condições sequenciais usando indentação para delimitar os blocos.',
                    code: 'if nota >= 6.0:\n    print("Aprovado")\nelif nota >= 4.0:\n    print("Recuperacao")\nelse:\n    print("Reprovado")'
                },
                {
                    id: 'py-loops',
                    category: 'Laços de Repetição',
                    title: 'Laços (for com range e while)',
                    keywords: ['for', 'while', 'range', 'laco', 'loop', 'repeticao'],
                    description: 'Itera sobre intervalos numéricos, sequências ou enquanto uma condição valer.',
                    code: 'for i in range(n):\n    print(i)\n\ni = 0\nwhile i < n:\n    i += 1'
                },
                {
                    id: 'py-list',
                    category: 'Vetores e Matrizes',
                    title: 'Listas (Vetores) e Matrizes',
                    keywords: ['vetor', 'lista', 'list', 'array', 'matriz', 'append', 'len'],
                    description: 'Armazena coleções mutáveis; matrizes são listas de listas.',
                    code: 'numeros = [10, 20, 30]\nnumeros.append(40)\n\nmatriz = [[0] * cols for _ in range(linhas)]\nmatriz[0][1] = 5'
                },
                {
                    id: 'py-funcao',
                    category: 'Funções',
                    title: 'Função (def / return)',
                    keywords: ['funcao', 'def', 'return', 'parametro'],
                    description: 'Declara uma função reutilizável com def e retorna o resultado com return.',
                    code: 'def somar(a, b):\n    return a + b\n\nresultado = somar(3, 5)'
                },
                {
                    id: 'py-dict',
                    category: 'Estruturas / Tipos',
                    title: 'Dicionário (dict) e Classe',
                    keywords: ['struct', 'dict', 'dicionario', 'class', 'objeto', 'chave'],
                    description: 'Agrupa dados nomeados por chave em dicionários ou atributos em classes.',
                    code: 'aluno = {"nome": "Ana", "media": 8.5}\nprint(aluno["nome"])'
                }
            ]
        },
        java: {
            id: 'java',
            label: 'Java',
            items: [
                {
                    id: 'java-io',
                    category: 'Entrada e Saída',
                    title: 'Leitura e Impressão (Scanner / System.out)',
                    keywords: ['entrada', 'saida', 'scanner', 'println', 'printf', 'system'],
                    description: 'Usa Scanner para leitura via System.in e System.out para impressão.',
                    code: 'import java.util.Scanner;\n\nScanner sc = new Scanner(System.in);\nint n = sc.nextInt();\ndouble x = sc.nextDouble();\nSystem.out.printf("N=%d X=%.2f%n", n, x);'
                },
                {
                    id: 'java-if',
                    category: 'Condicionais',
                    title: 'Condicional (if / else e switch)',
                    keywords: ['if', 'else', 'switch', 'case', 'condicional'],
                    description: 'Controla desvios lógicos por condição ou valor constante.',
                    code: 'if (valor > 0) {\n    System.out.println("Positivo");\n} else {\n    System.out.println("Nao positivo");\n}'
                },
                {
                    id: 'java-loops',
                    category: 'Laços de Repetição',
                    title: 'Laços (for, for-each e while)',
                    keywords: ['for', 'while', 'do', 'laco', 'loop', 'repeticao'],
                    description: 'Executa blocos repetidamente com índice ou condição booleana.',
                    code: 'for (int i = 0; i < n; i++) {\n    System.out.println(i);\n}\n\nint i = 0;\nwhile (i < n) {\n    i++;\n}'
                },
                {
                    id: 'java-array',
                    category: 'Vetores e Matrizes',
                    title: 'Vetores e Matrizes',
                    keywords: ['vetor', 'array', 'matriz', 'length', 'string'],
                    description: 'Declara vetores e matrizes com tamanho fixo e propriedade .length.',
                    code: 'int[] v = new int[n];\nint[][] mat = new int[3][3];\nfor (int i = 0; i < v.length; i++) {\n    v[i] = i * 2;\n}'
                },
                {
                    id: 'java-funcao',
                    category: 'Funções',
                    title: 'Métodos (Funções Estáticas)',
                    keywords: ['funcao', 'metodo', 'static', 'return', 'void'],
                    description: 'Define um método tipado que recebe argumentos e retorna um resultado.',
                    code: 'public static int somar(int a, int b) {\n    return a + b;\n}'
                },
                {
                    id: 'java-class',
                    category: 'Estruturas / Tipos',
                    title: 'Classe Simples (Estrutura de Dados)',
                    keywords: ['struct', 'class', 'classe', 'objeto', 'atributo'],
                    description: 'Agrupa atributos relacionados em uma classe Java.',
                    code: 'class Aluno {\n    String nome;\n    double nota;\n}'
                }
            ]
        },
        javascript: {
            id: 'javascript',
            label: 'JavaScript',
            items: [
                {
                    id: 'js-io',
                    category: 'Entrada e Saída',
                    title: 'Impressão e Conversão de Dados',
                    keywords: ['entrada', 'saida', 'console', 'log', 'number', 'parseint', 'string'],
                    description: 'Exibe resultados com console.log e converte textos para número.',
                    code: 'const n = Number.parseInt("42", 10);\nconst nota = 8.5;\nconsole.log(`N=${n}, Nota=${nota.toFixed(2)}`);'
                },
                {
                    id: 'js-if',
                    category: 'Condicionais',
                    title: 'Condicional (if / else if / else / switch)',
                    keywords: ['if', 'else', 'switch', 'condicional', 'decisao'],
                    description: 'Utiliza === para comparação estrita de valor e tipo.',
                    code: 'if (valor > 0) {\n    console.log("Positivo");\n} else if (valor === 0) {\n    console.log("Zero");\n} else {\n    console.log("Negativo");\n}'
                },
                {
                    id: 'js-loops',
                    category: 'Laços de Repetição',
                    title: 'Laços (for, for...of e while)',
                    keywords: ['for', 'while', 'of', 'laco', 'loop', 'repeticao'],
                    description: 'Percorre intervalos numéricos ou elementos de um array.',
                    code: 'for (let i = 0; i < n; i++) {\n    console.log(i);\n}\n\nfor (const item of lista) {\n    console.log(item);\n}'
                },
                {
                    id: 'js-array',
                    category: 'Vetores e Matrizes',
                    title: 'Arrays (Vetores) e Matrizes',
                    keywords: ['vetor', 'array', 'matriz', 'push', 'length'],
                    description: 'Listas dinâmicas indexadas a partir de 0.',
                    code: 'const v = [10, 20, 30];\nv.push(40);\nconst mat = Array.from({ length: 3 }, () => Array(3).fill(0));'
                },
                {
                    id: 'js-funcao',
                    category: 'Funções',
                    title: 'Função e Arrow Function',
                    keywords: ['funcao', 'function', 'arrow', 'return'],
                    description: 'Declara funções tradicionais ou expressões arrow com retorno.',
                    code: 'function somar(a, b) {\n    return a + b;\n}\nconst dobrar = (x) => x * 2;'
                },
                {
                    id: 'js-obj',
                    category: 'Estruturas / Tipos',
                    title: 'Objetos Literais',
                    keywords: ['struct', 'objeto', 'object', 'propriedade'],
                    description: 'Agrupa pares chave-valor em uma única estrutura.',
                    code: 'const aluno = { nome: "Ana", media: 9.0 };\nconsole.log(aluno.nome);'
                }
            ]
        },
        typescript: {
            id: 'typescript',
            label: 'TypeScript',
            items: [
                {
                    id: 'ts-io',
                    category: 'Entrada e Saída',
                    title: 'Tipagem Básica e Saída',
                    keywords: ['entrada', 'saida', 'console', 'tipo', 'number', 'string', 'boolean'],
                    description: 'Declara variáveis com tipos explícitos e formata saída.',
                    code: 'const n: number = 10;\nconst nome: string = "CodeCheck";\nconsole.log(`${nome}: ${n}`);'
                },
                {
                    id: 'ts-if',
                    category: 'Condicionais',
                    title: 'Condicional (if / else if / else)',
                    keywords: ['if', 'else', 'switch', 'condicional'],
                    description: 'Mesma estrutura condicional do JavaScript com verificação estática de tipos.',
                    code: 'if (nota >= 6) {\n    console.log("Aprovado");\n} else {\n    console.log("Reprovado");\n}'
                },
                {
                    id: 'ts-loops',
                    category: 'Laços de Repetição',
                    title: 'Laços (for, for...of e while)',
                    keywords: ['for', 'while', 'laco', 'loop', 'repeticao'],
                    description: 'Repete operações sobre índices numéricos ou coleções tipadas.',
                    code: 'for (let i: number = 0; i < n; i++) {\n    console.log(i);\n}'
                },
                {
                    id: 'ts-array',
                    category: 'Vetores e Matrizes',
                    title: 'Vetores e Matrizes Tipados',
                    keywords: ['vetor', 'array', 'matriz', 'number[]'],
                    description: 'Define arrays e matrizes restringindo o tipo dos elementos.',
                    code: 'const v: number[] = [1, 2, 3];\nconst mat: number[][] = [[1, 2], [3, 4]];'
                },
                {
                    id: 'ts-funcao',
                    category: 'Funções',
                    title: 'Função com Parâmetros e Retorno Tipados',
                    keywords: ['funcao', 'function', 'return', 'void', 'tipo'],
                    description: 'Especifica explicitamente o tipo de entrada e de retorno.',
                    code: 'function somar(a: number, b: number): number {\n    return a + b;\n}'
                },
                {
                    id: 'ts-interface',
                    category: 'Estruturas / Tipos',
                    title: 'Interface / Type (Estrutura)',
                    keywords: ['struct', 'interface', 'type', 'objeto', 'estrutura'],
                    description: 'Modela o contrato de propriedades de um objeto.',
                    code: 'interface Aluno {\n    nome: string;\n    media: number;\n}\nconst a: Aluno = { nome: "Ana", media: 8.5 };'
                }
            ]
        },
        csharp: {
            id: 'csharp',
            label: 'C#',
            items: [
                {
                    id: 'cs-io',
                    category: 'Entrada e Saída',
                    title: 'Leitura e Impressão (Console)',
                    keywords: ['entrada', 'saida', 'console', 'readline', 'writeline', 'parse'],
                    description: 'Lê strings da entrada padrão convertendo para o tipo desejado e imprime formatado.',
                    code: 'using System;\n\nint n = int.Parse(Console.ReadLine());\ndouble nota = double.Parse(Console.ReadLine());\nConsole.WriteLine($"N={n} Nota={nota:F2}");'
                },
                {
                    id: 'cs-if',
                    category: 'Condicionais',
                    title: 'Condicional (if / else if / else / switch)',
                    keywords: ['if', 'else', 'switch', 'case', 'condicional'],
                    description: 'Controla desvios lógicos por expressões booleanas ou casos discretos.',
                    code: 'if (valor > 0) {\n    Console.WriteLine("Positivo");\n} else if (valor < 0) {\n    Console.WriteLine("Negativo");\n} else {\n    Console.WriteLine("Zero");\n}'
                },
                {
                    id: 'cs-loops',
                    category: 'Laços de Repetição',
                    title: 'Laços (for, foreach e while)',
                    keywords: ['for', 'foreach', 'while', 'laco', 'loop', 'repeticao'],
                    description: 'Executa iterações por contador, coleção ou condição.',
                    code: 'for (int i = 0; i < n; i++) {\n    Console.WriteLine(i);\n}\n\nforeach (int x in vetor) {\n    Console.WriteLine(x);\n}'
                },
                {
                    id: 'cs-array',
                    category: 'Vetores e Matrizes',
                    title: 'Vetores, List<T> e Matrizes',
                    keywords: ['vetor', 'array', 'list', 'matriz', 'length'],
                    description: 'Armazena arrays fixos, matrizes [,] ou listas dinâmicas List<T>.',
                    code: 'int[] v = new int[n];\nint[,] mat = new int[3, 3];\nvar lista = new System.Collections.Generic.List<int>();\nlista.Add(10);'
                },
                {
                    id: 'cs-funcao',
                    category: 'Funções',
                    title: 'Métodos (Funções)',
                    keywords: ['funcao', 'metodo', 'static', 'return', 'void'],
                    description: 'Define métodos tipados reutilizáveis.',
                    code: 'static int Somar(int a, int b) {\n    return a + b;\n}'
                },
                {
                    id: 'cs-struct',
                    category: 'Estruturas / Tipos',
                    title: 'Struct / Classe',
                    keywords: ['struct', 'class', 'classe', 'estrutura', 'campo'],
                    description: 'Agrupa campos de dados relacionados em um tipo personalizado.',
                    code: 'struct Ponto {\n    public double X;\n    public double Y;\n}'
                }
            ]
        }
    };

    function normalizarTexto(txt) {
        return String(txt || '')
            .trim()
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
    }

    function normalizarLinguagem(raw) {
        const key = normalizarTexto(raw);
        const mapa = {
            'c': 'c',
            'gcc': 'c',
            'c++': 'cpp',
            'cpp': 'cpp',
            'g++': 'cpp',
            'py': 'python',
            'python': 'python',
            'python3': 'python',
            'java': 'java',
            'js': 'javascript',
            'javascript': 'javascript',
            'node': 'javascript',
            'ts': 'typescript',
            'typescript': 'typescript',
            'cs': 'csharp',
            'c#': 'csharp',
            'csharp': 'csharp'
        };
        return mapa[key] || 'c';
    }

    function obterCatalogoLinguagem(lang) {
        const norm = normalizarLinguagem(lang);
        return LANGUAGES[norm] || LANGUAGES.c;
    }

    function obterCategoriasLinguagem(lang) {
        const catalogo = obterCatalogoLinguagem(lang);
        const cats = [];
        const vistos = new Set();
        (catalogo.items || []).forEach(item => {
            if (item && item.category && !vistos.has(item.category)) {
                vistos.add(item.category);
                cats.push(item.category);
            }
        });
        return cats;
    }

    function filtrarItensGuia(lang, termoBusca = '', categoria = 'Todas') {
        const catalogo = obterCatalogoLinguagem(lang);
        const termoNorm = normalizarTexto(termoBusca);
        const catNorm = normalizarTexto(categoria);
        const filtrarPorCat = catNorm && catNorm !== 'todas';

        return (catalogo.items || []).filter(item => {
            if (!item) return false;
            if (filtrarPorCat && normalizarTexto(item.category) !== catNorm) {
                return false;
            }
            if (!termoNorm) return true;

            const alvoBusca = normalizarTexto([
                item.title,
                item.category,
                item.description,
                item.code,
                Array.isArray(item.keywords) ? item.keywords.join(' ') : ''
            ].join(' '));

            return alvoBusca.includes(termoNorm);
        });
    }

    const api = {
        LANGUAGES,
        normalizarLinguagem,
        obterCatalogoLinguagem,
        obterCategoriasLinguagem,
        filtrarItensGuia
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.SyntaxGuideData = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
