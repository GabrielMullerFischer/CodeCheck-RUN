document.addEventListener('DOMContentLoaded', async () => {

    // =========================================================================
    // 1. Estado, Constantes, Referências DOM e Utilitários Gerais
    // =========================================================================
    const $ = (id) => document.getElementById(id);

    const urlParams = new URLSearchParams(window.location.search);
    const ltiToken = urlParams.get('ltik') || document.querySelector('meta[name="ltik"]')?.content || '';
    const moodleReturnUrl = (document.querySelector('meta[name="return-url"]')?.content || '').trim();
    const activityIdMeta = document.querySelector('meta[name="activity-id"]');
    const activityId = activityIdMeta ? activityIdMeta.content.trim() : '';
    const listId = urlParams.get('listId') || '';
    const exerciseIdParam = urlParams.get('exerciseId') || '';

    const dom = {
        questao: {
            tituloEl: $('nome-questao'),
            descEl: $('descricao-questao'),
            containerExemplos: $('container-exemplos-questao'),
            valTempoLimite: $('val-tempo-limite'),
            infoTempoLimite: $('info-tempo-limite'),
            navContainer: $('container-nav-questoes'),
            navContainerMini: $('container-nav-questoes-mini'),
            btnAnterior: $('btn-exercicio-anterior'),
            btnProximo: $('btn-exercicio-proximo'),
            badgeTentativas: $('badge-tentativas'),
            contadorTentativas: $('contador-tentativas')
        },
        layout: {
            conteudoPrincipalEl: $('conteudo-principal-aluno'),
            rowLayoutEl: $('row-layout-aluno'),
            btnToggleModoFoco: $('btnToggleModoFoco'),
            btnReverterModoFoco: $('btnReverterModoFoco'),
            iconModoFoco: $('iconModoFoco'),
            textoModoFoco: $('textoModoFoco'),
            cardEnunciadoFoco: $('card-enunciado-foco'),
            headerEnunciadoFoco: $('header-enunciado-foco'),
            bodyEnunciadoFoco: $('body-enunciado-foco'),
            btnRetrairEnunciado: $('btnRetrairEnunciado'),
            iconRetrairEnunciado: $('iconRetrairEnunciado'),
            slotEnunciadoPadrao: $('slot-enunciado-padrao'),
            blocoEnunciadoQuestao: $('bloco-enunciado-questao'),
            hrEnunciadoPadrao: $('hr-enunciado-padrao'),
            splitterModoFoco: $('splitter-modo-foco'),
            splitterDireitaAluno: $('splitter-direita-aluno')
        },
        editor: {
            textareaEl: $('editor'),
            selectTemaEditor: $('select-tema-editor'),
            resizerAlturaEditor: $('resizer-altura-editor'),
            btnRestaurarCodigo: $('btnRestaurarCodigo')
        },
        submissao: {
            btnSubmit: $('btnSubmit'),
            wrapperBtnSubmit: $('wrapperBtnSubmit'),
            resultDiv: $('result'),
            customInputStdin: $('customInputStdin'),
            btnExecutarTesteCustom: $('btnExecutarTesteCustom'),
            wrapperBtnTesteCustom: $('wrapperBtnTesteCustom'),
            resultTesteCustom: $('resultTesteCustom'),
            navHistoricoSubmissoes: $('nav-historico-submissoes'),
            btnSubAnterior: $('btnSubAnterior'),
            btnSubProximo: $('btnSubProximo'),
            btnSubIrAtual: $('btnSubIrAtual'),
            labelHistoricoSub: $('labelHistoricoSub'),
            containerNotaAluno: $('container-nota-aluno'),
            badgeValorQuestaoAluno: $('badge-valor-questao-aluno'),
            textoValorQuestaoAluno: $('texto-valor-questao-aluno'),
            btnNotaAlunoPill: $('btn-nota-aluno-pill'),
            textoNotaAluno: $('texto-nota-aluno'),
            blocoComentarioNotaAluno: $('bloco-comentario-nota-aluno'),
            iconeSetaNotaAluno: $('icone-seta-nota-aluno'),
            btnIrSubmissaoAvaliada: $('btn-ir-submissao-avaliada'),
            popoverComentarioProfessor: $('popover-comentario-professor'),
            textoRevisaoProfessorAluno: $('texto-revisao-professor-aluno'),
            btnFecharRevisaoAluno: $('btn-fechar-revisao-aluno')
        },
        guia: {
            btnSairMoodle: $('btnSairMoodle'),
            containerBtnGuiaEstruturas: $('container-btn-guia-estruturas'),
            btnAbrirGuiaEstruturas: $('btnAbrirGuiaEstruturas'),
            btnFecharGuiaEstruturas: $('btnFecharGuiaEstruturas'),
            painelConteudoPadraoEsquerda: $('painel-conteudo-padrao-esquerda'),
            painelGuiaEstruturas: $('painel-guia-estruturas'),
            badgeLinguagemGuia: $('badge-linguagem-guia'),
            inputBuscaGuiaEstruturas: $('input-busca-guia-estruturas'),
            containerCategoriasGuia: $('container-categorias-guia'),
            containerItensGuia: $('container-itens-guia')
        },
        ranking: {
            rankPos: $('rank-minha-pos'),
            rankTempo: $('rank-meu-tempo'),
            rankLiderNome: $('rank-lider-nome'),
            rankLiderTempo: $('rank-lider-tempo'),
            tbodyModalRanking: $('tbody-modal-ranking'),
            selectAlunoExRanking: $('select-aluno-ex-ranking'),
            tbodyAlunoRankingEx: $('tbody-aluno-ranking-exercicio'),
            containerTop3: $('container-top3-placar'),
            badgeMinhaPos: $('placar-minha-badge-geral'),
            boxMinhaPosDestaque: $('box-minha-posicao-destaque'),
            labelMinhaPosGeral: $('label-minha-pos-geral'),
            labelPosMinimalista: $('label-pos-minimalista'),
            btnTrofeuMinimalista: $('btnTrofeuMinimalista')
        },
        cronometro: {
            badgeCronometro: $('badge-cronometro-atividade'),
            valCronometro: $('val-cronometro-atividade'),
            btnConfirmarInicio: $('btnConfirmarInicio')
        }
    };

    const {
        tituloEl, descEl, containerExemplos, valTempoLimite, infoTempoLimite,
        navContainer, navContainerMini, btnAnterior, btnProximo, badgeTentativas, contadorTentativas
    } = dom.questao;
    const {
        conteudoPrincipalEl, rowLayoutEl, btnToggleModoFoco, btnReverterModoFoco,
        iconModoFoco, textoModoFoco, cardEnunciadoFoco, headerEnunciadoFoco,
        bodyEnunciadoFoco, btnRetrairEnunciado, iconRetrairEnunciado,
        slotEnunciadoPadrao, blocoEnunciadoQuestao, hrEnunciadoPadrao,
        splitterModoFoco, splitterDireitaAluno
    } = dom.layout;
    const { textareaEl, selectTemaEditor, resizerAlturaEditor, btnRestaurarCodigo } = dom.editor;
    const {
        btnSubmit, wrapperBtnSubmit, resultDiv, customInputStdin,
        btnExecutarTesteCustom, wrapperBtnTesteCustom, resultTesteCustom,
        navHistoricoSubmissoes, btnSubAnterior, btnSubProximo, btnSubIrAtual, labelHistoricoSub,
        containerNotaAluno, badgeValorQuestaoAluno, textoValorQuestaoAluno, btnNotaAlunoPill, textoNotaAluno, iconeSetaNotaAluno,
        blocoComentarioNotaAluno, btnIrSubmissaoAvaliada, popoverComentarioProfessor, textoRevisaoProfessorAluno, btnFecharRevisaoAluno
    } = dom.submissao;
    const {
        btnSairMoodle, containerBtnGuiaEstruturas, btnAbrirGuiaEstruturas, btnFecharGuiaEstruturas,
        painelConteudoPadraoEsquerda, painelGuiaEstruturas, badgeLinguagemGuia,
        inputBuscaGuiaEstruturas, containerCategoriasGuia, containerItensGuia
    } = dom.guia;
    const {
        rankPos, rankTempo, rankLiderNome, rankLiderTempo, tbodyModalRanking,
        selectAlunoExRanking, tbodyAlunoRankingEx, containerTop3, badgeMinhaPos,
        boxMinhaPosDestaque, labelMinhaPosGeral, labelPosMinimalista, btnTrofeuMinimalista
    } = dom.ranking;
    const { badgeCronometro, valCronometro, btnConfirmarInicio } = dom.cronometro;

    const MODELO_PADRAO = '#include <stdio.h>\n\nint main() {\n    \n    return 0;\n}';

    let intervaloTimer = null;
    let timerBloqueado = false;
    let modalConfirmandoAtivo = false;

    const rascunhosSessao = {};
    let timerSalvarServidor = null;
    let temAlteracaoPendenteServidor = false;
    const INTERVALO_SALVAR_SERVIDOR_MS = 30000; // 30 segundos enquanto digita para sincronizar rascunho com o servidor (MinIO)
    try {
        Object.keys(localStorage).forEach(k => {
            if (k.startsWith('codecheck_draft_')) localStorage.removeItem(k);
        });
    } catch { }
    let listaExercicios = [];
    let indiceAtual = -1;
    let mapaStatusQuestoes = {};
    let mapaRankingsPorExercicio = {};

    const mapaUltimoCodigoCompilado = {};
    const mapaUltimoStatusCompilado = {};
    const mapaUltimoTesteCustom = {};
    const mapaTokenCompilacaoIA = {};

    let listaSubmissoesMeta = [];
    let indiceSubmissaoAtiva = -1;
    let linhaErroAtiva = null;
    let bloquearEventoChange = false;
    let configIaAtividade = {
        aiSyntaxHints: false,
        aiLogicHints: false,
        aiMaxHintsPerExercise: null
    };
    let mapaDicasUsadasPorExercicio = {};
    let ultimoStatusOllama = null;
    let ultimaFalhaParaIA = null;
    let jobFilaIaAtivo = null;
    let enviandoRequisicaoIA = false;
    let abortControllerEnvioIA = null;
    let jobFilaIaExercicioId = null;
    let timerPollingFilaIA = null;
    let intervaloStatusIaAluno = null;
    let ultimoEstadoFilaIA = null;
    let avisoDemoraIaConfirmado = false;
    let professorAiWarmthBase = null;
    let mapaTempIaProfessorPorExercicio = {};
    const ehPreviewProfessor = urlParams.get('mode') === 'preview' || !activityId || activityId === 'preview';

    function notificarTempIaProfessor(exIdOverride) {
        if (!professorAiWarmthBase) return;
        const exAtual = (Array.isArray(listaExercicios) && typeof indiceAtual === 'number') ? listaExercicios[indiceAtual] : null;
        const exId = exIdOverride || (exAtual ? exAtual._id : '') || exerciseIdParam || '';
        const current = (exId && typeof mapaTempIaProfessorPorExercicio[String(exId)] === 'number')
            ? mapaTempIaProfessorPorExercicio[String(exId)]
            : null;
        if (window.parent && window.parent !== window) {
            try {
                window.parent.postMessage({
                    type: 'codecheck:professorAiWarmth',
                    payload: {
                        current,
                        max: professorAiWarmthBase.max,
                        isLinkedList: !!professorAiWarmthBase.isLinkedList
                    }
                }, window.location.origin);
            } catch { }
        }
    }
    const AI_FETCH_TIMEOUT_MS = 185000;
    const AI_CANCEL_COOLDOWN_MS = 10000;
    const mapaTimerReabilitarDicaCancelada = {};
    let tokenCompilacaoEmAndamentoIA = null;
    let exercicioCompilacaoEmAndamentoIA = null;
    let submissaoEmAndamento = false;
    let cancelarSubmissaoAtiva = null;
    let testeCustomEmAndamento = false;
    let cancelarTesteCustomAtivo = null;

    function gerarJobIdLocal() {
        if (window.crypto && typeof window.crypto.randomUUID === 'function') {
            return window.crypto.randomUUID();
        }
        return `job-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }

    let enableSyntaxGuideAtividade = true;
    let useGradingSystemAtividade = false;
    let linguagemAtivaGuia = 'c';
    let guiaEstruturasAberto = false;
    let categoriaAtivaGuia = 'Todas';
    let termoBuscaGuia = '';

    // --- Controle do Modo Foco e Painel Lateral Redimensionável (Splitter) ---
    let modoFocoAtivo = localStorage.getItem('codecheck_modo_foco') === 'true';
    let enunciadoRetraidoFoco = false;
    const ALTURA_PADRAO_NORMAL = 500;
    const ALTURA_PADRAO_FOCO = 640;
    let timerStatusAutoSave = null;

    function pedirConfirmacaoAluno({
        titulo = "Tem certeza?",
        mensagem = "",
        textoConfirmar = "Confirmar",
        corConfirmar = "btn-primary",
        somenteAviso = false
    } = {}) {
        return new Promise((resolve) => {
            const modalEl = window.jQuery('#modalConfirmacaoAluno');
            const tituloElModal = $('modalConfirmAlunoTitulo');
            const msgElModal = $('modalConfirmAlunoMsg');
            const btnAcao = $('btnModalConfirmAlunoAcao');
            const btnCancelar = $('btnModalConfirmAlunoCancelar');

            if (tituloElModal) tituloElModal.innerText = titulo;
            if (msgElModal) msgElModal.innerHTML = mensagem;

            if (btnAcao) {
                btnAcao.className = `btn ${corConfirmar} px-4 font-weight-bold shadow-sm`;
                btnAcao.innerText = textoConfirmar;
            }

            if (btnCancelar) {
                btnCancelar.style.display = somenteAviso ? 'none' : 'inline-block';
            }

            let confirmou = false;

            btnAcao.onclick = () => {
                confirmou = true;
                modalEl.modal('hide');
            };

            modalEl.off('hidden.bs.modal').on('hidden.bs.modal', () => {
                modalConfirmandoAtivo = false;
                if (btnCancelar) btnCancelar.style.display = 'inline-block';
                resolve(confirmou);
            });

            modalConfirmandoAtivo = true;
            modalEl.modal('show');
        });
    }

    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }


    function formatarTempoExecucao(ms) {
        if (ms === null || ms === undefined || ms === '') return '-';
        const num = Number(ms);
        if (isNaN(num) || num < 0) return '-';
        if (num >= 1000) {
            const seg = num / 1000;
            return (seg < 10 ? seg.toFixed(2) : seg.toFixed(1)) + ' s';
        }
        if (num >= 100) {
            return Math.round(num) + ' ms';
        }
        if (num >= 10) {
            return num.toFixed(1) + ' ms';
        }
        return num.toFixed(2) + ' ms';
    }

    // =========================================================================
    // 2. Editor CodeMirror, Modos de Exercício, Travas e Auto-Save
    // =========================================================================
    const cKeywords = [
        'int', 'float', 'double', 'char', 'void', 'return', 'printf', 'scanf',
        'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue',
        'struct', 'typedef', 'sizeof', 'main', 'include', 'NULL', 'const'
    ];

    if (window.CodeMirror) {
        CodeMirror.registerHelper("hint", "cCustomHint", function (cm) {
            const cur = cm.getCursor();
            const token = cm.getTokenAt(cur);
            const start = token.start;
            const end = cur.ch;
            const line = cur.line;
            const currentWord = token.string.trim();

            const list = [];
            if (currentWord.length >= 2) {
                cKeywords.forEach(k => {
                    if (k.startsWith(currentWord) && !list.includes(k)) list.push(k);
                });
                if (CodeMirror.hint.anyword) {
                    const anyword = CodeMirror.hint.anyword(cm);
                    if (anyword && anyword.list) {
                        anyword.list.forEach(w => {
                            if (!list.includes(w)) list.push(w);
                        });
                    }
                }
            }
            return {
                list: list,
                from: CodeMirror.Pos(line, start),
                to: CodeMirror.Pos(line, end)
            };
        });
    }

    const TEMAS_CODEMIRROR_VALIDOS = new Set(
        (window.CodeCheckCSyntax && Array.isArray(window.CodeCheckCSyntax.TEMAS_VALIDOS))
            ? window.CodeCheckCSyntax.TEMAS_VALIDOS
            : [
                'vscode-dark', 'tokyo-night', 'dracula', 'monokai', 'material-darker',
                'darcula', 'nord', 'ayu-mirage', 'cobalt', 'default', 'eclipse', 'idea'
            ]
    );
    const temaSalvoRaw = localStorage.getItem('codecheck_editor_theme') || 'dracula';
    const temaSalvo = TEMAS_CODEMIRROR_VALIDOS.has(temaSalvoRaw) ? temaSalvoRaw : 'dracula';
    if (selectTemaEditor) selectTemaEditor.value = temaSalvo;

    const editorCM = CodeMirror.fromTextArea(textareaEl, {
        mode: 'text/x-csrc',
        theme: temaSalvo,
        lineNumbers: true,
        gutters: ["CodeMirror-linenumbers", "locked-gutter"],
        autoCloseBrackets: true,
        matchBrackets: true,
        indentUnit: 4,
        tabSize: 4,
        indentWithTabs: false,
        extraKeys: {
            "Ctrl-Space": "autocomplete"
        }
    });
    if (window.CodeCheckCSyntax && typeof window.CodeCheckCSyntax.aplicarRealceSematicoC === 'function') {
        window.CodeCheckCSyntax.aplicarRealceSematicoC(editorCM);
    }

    function obterModoExercicio(ex) {
        if (!ex || !ex.exerciseMode) return 'main_default';
        if (ex.exerciseMode === 'main_custom' || ex.exerciseMode === 'function') return ex.exerciseMode;
        return 'main_default';
    }

    function parsearAssinaturaFuncao(sigOuTemplate) {
        if (!sigOuTemplate || typeof sigOuTemplate !== 'string' || !window.FuncaoC) return null;
        const r = window.FuncaoC.parsearAssinatura(sigOuTemplate);
        return r && r.valido ? r : null;
    }

    function obterLabelRestaurarPorModo(ex) {
        const modo = obterModoExercicio(ex);
        if (modo === 'function') return 'Restaurar Função';
        if (modo === 'main_custom') return 'Restaurar Padrão';
        return 'Restaurar main()';
    }

    function gerarCodigoInicialExercicio(ex) {
        const modo = obterModoExercicio(ex);
        if ((modo === 'main_custom' || modo === 'function') && ex && ex.templateCode && String(ex.templateCode).trim()) {
            return String(ex.templateCode)
                .replace(/\r\n/g, '\n')
                .split('\n')
                .map(line => line.replace(/^(\s*)(?:\*\*\*|###)/, '$1'))
                .join('\n');
        }
        if (modo === 'function' && ex && ex.functionSignature) {
            const parsed = parsearAssinaturaFuncao(ex.functionSignature);
            const sig = parsed ? parsed.cleanSignature : ex.functionSignature.trim().replace(/\{[\s\S]*$/, '').replace(/;+\s*$/, '').trim();
            return `${sig} {\n    \n    return ;\n}`;
        }
        return MODELO_PADRAO;
    }

    function criarIconeCadeadoGutter(isHash = false) {
        const marker = document.createElement('span');
        marker.className = 'd-inline-flex align-items-center justify-content-center w-100';
        if (isHash) {
            marker.innerHTML = `
                <span class="d-inline-flex align-items-center justify-content-center" style="gap: 3px;" title="Esse print é usado para a validação">
                    <i class="fas fa-lock text-success" style="font-size: 0.72rem; opacity: 0.9;"></i>
                    <span style="display:inline-block; width: 6px; height: 6px; border-radius: 50%; background-color: #28a745; box-shadow: 0 0 3px #28a745;"></span>
                </span>
            `;
        } else {
            marker.innerHTML = '<i class="fas fa-lock text-muted" style="font-size: 0.75rem; opacity: 0.65;" title="Linha travada pelo professor"></i>';
        }
        return marker;
    }

    function obterIndicesLinhasTravadas(codigo, ex) {
        const modo = obterModoExercicio(ex);
        const indices = new Set();
        const hashIndices = new Set();
        if (modo === 'main_default' || !ex) {
            return { valido: true, indices, hashIndices };
        }

        const linhasCodigo = String(codigo || '').replace(/\r\n/g, '\n').split('\n');

        if (modo === 'main_custom' || (modo === 'function' && ex.templateCode && String(ex.templateCode).trim())) {
            if (!ex.templateCode || !String(ex.templateCode).trim()) {
                return { valido: true, indices, hashIndices };
            }
            const tplLines = String(ex.templateCode).replace(/\r\n/g, '\n').split('\n');
            const entries = tplLines.map(raw => {
                const isHash = /^\s*###/.test(raw);
                const isStar = /^\s*\*\*\*/.test(raw);
                if (isHash || isStar) {
                    return {
                        isLocked: true,
                        isHash,
                        cleanLine: raw.replace(/^(\s*)(?:\*\*\*|###)/, '$1')
                    };
                }
                return { isLocked: false, isHash: false, cleanLine: raw };
            });

            let lastLockedIdx = -1;
            for (let i = entries.length - 1; i >= 0; i--) {
                if (entries[i].isLocked) {
                    lastLockedIdx = i;
                    break;
                }
            }
            if (lastLockedIdx === -1) {
                return { valido: true, indices, hashIndices };
            }

            let lastFreeIdx = -1;
            for (let i = lastLockedIdx - 1; i >= 0; i--) {
                if (!entries[i].isLocked) {
                    lastFreeIdx = i;
                    break;
                }
            }

            const prefixEntries = lastFreeIdx === -1 ? entries : entries.slice(0, lastFreeIdx);
            const suffixEntries = lastFreeIdx === -1 ? [] : entries.slice(lastFreeIdx + 1);

            let sTop = 0;
            for (const entry of prefixEntries) {
                if (!entry.isLocked) continue;
                const targetTrim = entry.cleanLine.trim();
                let found = -1;
                while (sTop < linhasCodigo.length) {
                    if (linhasCodigo[sTop].trim() === targetTrim) {
                        found = sTop;
                        sTop++;
                        break;
                    }
                    sTop++;
                }
                if (found === -1) {
                    return { valido: false, indices, hashIndices };
                }
                indices.add(found);
                if (entry.isHash) {
                    hashIndices.add(found);
                }
            }

            const minBottomIdx = sTop;
            let sBot = linhasCodigo.length - 1;
            for (let k = suffixEntries.length - 1; k >= 0; k--) {
                const entry = suffixEntries[k];
                if (!entry.isLocked) continue;
                const targetTrim = entry.cleanLine.trim();
                let found = -1;
                while (sBot >= minBottomIdx) {
                    if (linhasCodigo[sBot].trim() === targetTrim) {
                        found = sBot;
                        sBot--;
                        break;
                    }
                    sBot--;
                }
                if (found === -1) {
                    return { valido: false, indices, hashIndices };
                }
                indices.add(found);
                if (entry.isHash) {
                    hashIndices.add(found);
                }
            }

            return { valido: true, indices, hashIndices };
        }

        if (modo === 'function') {
            const parsed = parsearAssinaturaFuncao(ex.functionSignature);
            const sig = parsed ? parsed.cleanSignature : (ex.functionSignature || '').trim().replace(/\{[\s\S]*$/, '').replace(/;+\s*$/, '').trim();
            if (!sig) return { valido: true, indices, hashIndices };

            let sigLineIdx = -1;
            const sigCompact = sig.replace(/\s+/g, ' ').trim();
            for (let i = 0; i < linhasCodigo.length; i++) {
                const lineCompact = linhasCodigo[i].replace(/\s+/g, ' ').trim();
                if (lineCompact === `${sigCompact} {` || lineCompact === `${sigCompact}{`) {
                    sigLineIdx = i;
                    break;
                }
            }
            if (sigLineIdx === -1) {
                return { valido: false, indices, hashIndices };
            }

            let closeBraceIdx = -1;
            for (let i = linhasCodigo.length - 1; i > sigLineIdx; i--) {
                if (linhasCodigo[i].trim() === '}') {
                    closeBraceIdx = i;
                    break;
                }
            }
            if (closeBraceIdx === -1 || closeBraceIdx <= sigLineIdx + 1) {
                return { valido: false, indices, hashIndices };
            }

            for (let i = 0; i <= sigLineIdx; i++) {
                indices.add(i);
            }
            for (let i = closeBraceIdx; i < linhasCodigo.length; i++) {
                indices.add(i);
            }
            return { valido: true, indices, hashIndices };
        }

        return { valido: true, indices, hashIndices };
    }

    function aplicarCadeadosNoEditor(exOpcional) {
        if (!editorCM) return;
        const ex = exOpcional !== undefined ? exOpcional : listaExercicios[indiceAtual];
        editorCM.clearGutter('locked-gutter');
        const total = editorCM.lineCount();
        for (let i = 0; i < total; i++) {
            editorCM.removeLineClass(i, 'background', 'cm-locked-line');
            editorCM.removeLineClass(i, 'background', 'cm-output-locked-line');
        }
        if (!ex) return;

        const { indices, hashIndices } = obterIndicesLinhasTravadas(editorCM.getValue(), ex);
        indices.forEach(lineIdx => {
            if (lineIdx >= 0 && lineIdx < total) {
                const isHash = hashIndices && hashIndices.has(lineIdx);
                editorCM.addLineClass(lineIdx, 'background', isHash ? 'cm-output-locked-line' : 'cm-locked-line');
                editorCM.setGutterMarker(lineIdx, 'locked-gutter', criarIconeCadeadoGutter(isHash));
            }
        });
    }

    function linhaEstaTravada(cm, lineIdx) {
        const info = cm.lineInfo(lineIdx);
        if (!info) return false;
        if (info.gutterMarkers && info.gutterMarkers['locked-gutter']) return true;
        if (info.bgClass && info.bgClass.includes('cm-locked-line')) return true;
        return false;
    }

    if (selectTemaEditor) {
        selectTemaEditor.addEventListener('change', () => {
            const novoTema = TEMAS_CODEMIRROR_VALIDOS.has(selectTemaEditor.value) ? selectTemaEditor.value : 'dracula';
            editorCM.setOption('theme', novoTema);
            localStorage.setItem('codecheck_editor_theme', novoTema);
        });
    }

    editorCM.on('beforeChange', (cm, change) => {
        if (bloquearEventoChange || change.origin === 'setValue') return;
        const fromLine = change.from.line;
        const toLine = change.to.line;
        for (let i = fromLine; i <= toLine; i++) {
            if (linhaEstaTravada(cm, i)) {
                change.cancel();
                return;
            }
        }
    });

    editorCM.on("inputRead", (cm, change) => {
        if (change.text && change.text.length > 0 && /^[a-zA-Z_]$/.test(change.text[0])) {
            cm.showHint({
                hint: CodeMirror.hint.cCustomHint,
                completeSingle: false
            });
        }
    });

    editorCM.on('change', () => {
        removerDestaqueErro();
        if (!bloquearEventoChange && indiceSubmissaoAtiva !== -1) {
            indiceSubmissaoAtiva = -1;
            atualizarBotoesHistorico();
        }
        atualizarEstadoBotaoCompilar();
        atualizarEstadoBotaoTesteCustom();
        atualizarBotaoAnaliseIA();

        if (!bloquearEventoChange && indiceAtual !== -1 && listaExercicios[indiceAtual] && indiceSubmissaoAtiva === -1) {
            const exAtual = listaExercicios[indiceAtual];
            atualizarStatusAutoSave('local');
            dispararCicloAutoSave(exAtual._id, editorCM.getValue());
        }
    });

    function setCodigoNoEditor(codigo, exOpcional) {
        bloquearEventoChange = true;
        editorCM.setValue(codigo || '');
        aplicarCadeadosNoEditor(exOpcional);
        bloquearEventoChange = false;
        atualizarEstadoBotaoCompilar();
        atualizarEstadoBotaoTesteCustom();
        atualizarBotaoAnaliseIA();
    }

    function posicionarCursorAposAspas() {
        if (timerBloqueado) return;
        setTimeout(() => {
            const totalLinhas = editorCM.lineCount();
            for (let i = 0; i < totalLinhas; i++) {
                if (!linhaEstaTravada(editorCM, i)) {
                    const linhaTexto = editorCM.getLine(i) || '';
                    const pos = linhaTexto.indexOf('"');
                    if (pos !== -1) {
                        editorCM.setCursor({ line: i, ch: pos + 1 });
                        editorCM.focus();
                        return;
                    }
                }
            }
            for (let i = 0; i < totalLinhas; i++) {
                if (!linhaEstaTravada(editorCM, i)) {
                    const linhaTexto = editorCM.getLine(i) || '';
                    editorCM.setCursor({ line: i, ch: Math.max(4, linhaTexto.length) });
                    editorCM.focus();
                    return;
                }
            }
            editorCM.setCursor({ line: Math.min(3, totalLinhas - 1), ch: 4 });
            editorCM.focus();
        }, 50);
    }

    function renderizarAlertaErroServidor(data, fallbackMsg, extraClass = '') {
        const cls = extraClass ? ` ${extraClass}` : '';
        if (data && data.serviceDown) {
            return `
                <div class="alert alert-warning py-2 text-dark border-warning shadow-sm${cls}">
                    <div class="d-flex align-items-start">
                        <i class="fas fa-exclamation-triangle text-warning mr-2 mt-1"></i>
                        <div>
                            <strong>Serviço temporariamente indisponível</strong><br>
                            <span>${escapeHtml(data.error || fallbackMsg)}</span>
                        </div>
                    </div>
                </div>
            `;
        }
        return `<div class="alert alert-danger py-2${cls}">${escapeHtml(data?.error || fallbackMsg)}</div>`;
    }

    function atualizarStatusAutoSave(tipo, detalhe = '') {
        const el = $('statusAutoSave');
        if (!el) return;
        if (timerStatusAutoSave) clearTimeout(timerStatusAutoSave);

        if (tipo === 'salvando') {
            el.innerHTML = '<i class="fas fa-spinner fa-spin text-muted" style="font-size: 0.9rem;"></i>';
            el.setAttribute('title', 'Salvando na nuvem...');
            el.style.opacity = '0.7';
        } else if (tipo === 'servidor') {
            el.innerHTML = '<i class="fas fa-cloud-upload-alt text-success"></i>';
            el.setAttribute('title', 'Salvo na nuvem');
            el.style.opacity = '1';
        } else if (tipo === 'erro') {
            el.innerHTML = '<i class="fas fa-exclamation-triangle text-warning"></i>';
            el.setAttribute('title', detalhe || 'Armazenamento ou banco temporariamente indisponível. Seu código continua no editor.');
            el.style.opacity = '1';
        } else if (tipo === 'local' || tipo === 'pendente') {
            el.innerHTML = '<i class="fas fa-cloud-upload-alt text-muted"></i>';
            el.setAttribute('title', 'Não sincronizado à nuvem');
            el.style.opacity = '1';
        } else if (tipo === 'limpar') {
            el.innerHTML = '<i class="fas fa-cloud-upload-alt text-muted"></i>';
            el.setAttribute('title', 'Não sincronizado à nuvem');
            el.style.opacity = '0.6';
        }
    }

    async function salvarRascunhoNoServidor(exerciseId, codigo) {
        if (!exerciseId || indiceSubmissaoAtiva !== -1) return;
        try {
            atualizarStatusAutoSave('salvando');
            const url = '/judge/save-draft' + (ltiToken ? `?ltik=${ltiToken}` : '');
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    exerciseId,
                    code: codigo,
                    activityId: activityId || 'preview'
                })
            });
            if (res.ok) {
                temAlteracaoPendenteServidor = false;
                atualizarStatusAutoSave('servidor');
            } else {
                let dataErr = null;
                try { dataErr = await res.json(); } catch { }
                if (res.status === 503 || (dataErr && dataErr.serviceDown)) {
                    atualizarStatusAutoSave('erro', dataErr?.error);
                } else {
                    atualizarStatusAutoSave('local');
                }
            }
        } catch (e) {
            console.warn("Erro ao sincronizar rascunho com o servidor:", e);
            atualizarStatusAutoSave('local');
        }
    }

    function dispararCicloAutoSave(exerciseId, codigo) {
        if (!exerciseId || indiceSubmissaoAtiva !== -1 || timerBloqueado) return;

        // Mantém o rascunho apenas na memória da sessão atual enquanto navega entre questões
        rascunhosSessao[exerciseId] = codigo;

        // Ciclo de 30 segundos: salva exclusivamente no servidor/MinIO. Quando dispara, se digitar novamente, inicia novo ciclo de 30s
        temAlteracaoPendenteServidor = true;
        if (!timerSalvarServidor) {
            timerSalvarServidor = setTimeout(async () => {
                timerSalvarServidor = null;
                if (temAlteracaoPendenteServidor) {
                    const codigoAtual = editorCM ? editorCM.getValue() : codigo;
                    await salvarRascunhoNoServidor(exerciseId, codigoAtual);
                }
            }, INTERVALO_SALVAR_SERVIDOR_MS);
        }
    }

    function flushAutoSave(exerciseId, codigo) {
        if (!exerciseId) return;
        rascunhosSessao[exerciseId] = codigo;

        if (timerSalvarServidor) {
            clearTimeout(timerSalvarServidor);
            timerSalvarServidor = null;
        }
        if (temAlteracaoPendenteServidor && indiceSubmissaoAtiva === -1) {
            salvarRascunhoNoServidor(exerciseId, codigo);
        }
    }

    function destacarLinhaNoEditor(numeroLinha) {
        removerDestaqueErro();
        if (!numeroLinha || numeroLinha < 1) return;
        linhaErroAtiva = numeroLinha - 1;
        editorCM.addLineClass(linhaErroAtiva, 'background', 'linha-erro-cm');
    }

    function removerDestaqueErro() {
        if (linhaErroAtiva !== null) {
            try {
                editorCM.removeLineClass(linhaErroAtiva, 'background', 'linha-erro-cm');
            } catch { }
            linhaErroAtiva = null;
        }
        try {
            const totalLinhas = editorCM.lineCount();
            for (let i = 0; i < totalLinhas; i++) {
                editorCM.removeLineClass(i, 'background', 'linha-erro-cm');
                editorCM.removeLineClass(i, 'background', 'linha-suspeita-ia-cm');
                editorCM.removeLineClass(i, 'background', 'linha-aviso-qualidade-cm');
            }
        } catch { }
    }

    function destacarLinhasSuspeitasIA(linhas) {
        removerDestaqueErro();
        if (!Array.isArray(linhas) || linhas.length === 0) return;
        const totalLinhas = editorCM.lineCount();
        linhas.forEach((n) => {
            const num = parseInt(n, 10);
            if (Number.isInteger(num) && num >= 1 && num <= totalLinhas) {
                editorCM.addLineClass(num - 1, 'background', 'linha-suspeita-ia-cm');
            }
        });
    }

    function destacarLinhasAvisoQualidade(linhas) {
        removerDestaqueErro();
        if (!Array.isArray(linhas) || linhas.length === 0) return;
        const totalLinhas = editorCM.lineCount();
        linhas.forEach((n) => {
            const num = parseInt(n, 10);
            if (Number.isInteger(num) && num >= 1 && num <= totalLinhas) {
                editorCM.addLineClass(num - 1, 'background', 'linha-aviso-qualidade-cm');
            }
        });
    }

    function formatarTextoComCodigoInline(texto) {
        return escapeHtml(String(texto || '')).replace(/`([^`]+)`/g, '<code>$1</code>');
    }

    // =========================================================================
    // 3. Layout, Modo Foco e Splitters Redimensionáveis
    // =========================================================================
    function ajustarTipografiaEnunciado() {
        if (!descEl) return;
        const texto = (descEl.innerText || descEl.textContent || '').trim();
        if (texto.length > 220) {
            descEl.classList.add('enunciado-longo');
        } else {
            descEl.classList.remove('enunciado-longo');
        }
    }

    function obterPorcentagensPainelNormal() {
        const leftSalvo = parseFloat(localStorage.getItem('codecheck_normal_left_pct'));
        const rightSalvo = parseFloat(localStorage.getItem('codecheck_normal_right_pct'));
        let leftPct = (!isNaN(leftSalvo) && leftSalvo >= 16 && leftSalvo <= 42) ? leftSalvo : 25;
        let rightPct = (!isNaN(rightSalvo) && rightSalvo >= 15 && rightSalvo <= 38) ? rightSalvo : 25;
        if (leftPct + rightPct > 72) {
            rightPct = Math.max(15, 72 - leftPct);
            if (leftPct + rightPct > 72) {
                leftPct = Math.max(16, 72 - rightPct);
            }
        }
        return { leftPct, rightPct };
    }

    function aplicarLarguraSplitterSalva() {
        if (!conteudoPrincipalEl) return;
        const pctSalvo = parseFloat(localStorage.getItem('codecheck_foco_split_pct'));
        const pctValido = (!isNaN(pctSalvo) && pctSalvo >= 20 && pctSalvo <= 55) ? pctSalvo : 32;
        conteudoPrincipalEl.style.setProperty('--foco-left-width', `${pctValido}%`);

        const { leftPct, rightPct } = obterPorcentagensPainelNormal();
        conteudoPrincipalEl.style.setProperty('--normal-left-width', `${leftPct}%`);
        conteudoPrincipalEl.style.setProperty('--normal-right-width', `${rightPct}%`);
    }

    function obterChaveAlturaStorage() {
        const emFoco = modoFocoAtivo && window.innerWidth >= 992;
        return emFoco ? 'codecheck_altura_editor_foco' : 'codecheck_altura_editor_normal';
    }

    function obterAlturaPadraoModoAtual() {
        const emFoco = modoFocoAtivo && window.innerWidth >= 992;
        return emFoco ? ALTURA_PADRAO_FOCO : ALTURA_PADRAO_NORMAL;
    }

    function ajustarAlturaEditorModoFoco() {
        if (!editorCM) return;
        const chave = obterChaveAlturaStorage();
        const salvo = parseInt(localStorage.getItem(chave), 10);
        const padrao = obterAlturaPadraoModoAtual();
        const alturaFinal = (!isNaN(salvo) && salvo >= 280 && salvo <= 1050) ? salvo : padrao;

        editorCM.setSize(null, `${alturaFinal}px`);
        editorCM.refresh();
    }

    if (resizerAlturaEditor) {
        let arrastandoAltura = false;
        let inicioY = 0;
        let alturaInicial = ALTURA_PADRAO_NORMAL;

        const iniciarArrasteAltura = (clientY) => {
            if (!editorCM) return;
            arrastandoAltura = true;
            inicioY = clientY;
            const wrapper = editorCM.getWrapperElement();
            alturaInicial = wrapper ? wrapper.offsetHeight : obterAlturaPadraoModoAtual();
            resizerAlturaEditor.classList.add('arrastando');
            document.body.classList.add('arrastando-altura-editor');
        };

        const moverArrasteAltura = (clientY) => {
            if (!arrastandoAltura || !editorCM) return;
            const deltaY = clientY - inicioY;
            const novaAltura = Math.min(1050, Math.max(280, Math.round(alturaInicial + deltaY)));
            editorCM.setSize(null, `${novaAltura}px`);
            editorCM.refresh();
        };

        const finalizarArrasteAltura = () => {
            if (!arrastandoAltura || !editorCM) return;
            arrastandoAltura = false;
            resizerAlturaEditor.classList.remove('arrastando');
            document.body.classList.remove('arrastando-altura-editor');
            const wrapper = editorCM.getWrapperElement();
            if (wrapper) {
                try {
                    localStorage.setItem(obterChaveAlturaStorage(), String(wrapper.offsetHeight));
                } catch { }
            }
            editorCM.refresh();
        };

        resizerAlturaEditor.addEventListener('mousedown', (e) => {
            e.preventDefault();
            iniciarArrasteAltura(e.clientY);
        });

        window.addEventListener('mousemove', (e) => {
            if (arrastandoAltura) {
                moverArrasteAltura(e.clientY);
            }
        });

        window.addEventListener('mouseup', finalizarArrasteAltura);

        resizerAlturaEditor.addEventListener('touchstart', (e) => {
            if (e.touches && e.touches.length > 0) {
                iniciarArrasteAltura(e.touches[0].clientY);
            }
        }, { passive: true });

        window.addEventListener('touchmove', (e) => {
            if (arrastandoAltura && e.touches && e.touches.length > 0) {
                moverArrasteAltura(e.touches[0].clientY);
            }
        }, { passive: true });

        window.addEventListener('touchend', finalizarArrasteAltura);

        resizerAlturaEditor.addEventListener('dblclick', () => {
            if (!editorCM) return;
            try {
                localStorage.removeItem(obterChaveAlturaStorage());
            } catch { }
            const padrao = obterAlturaPadraoModoAtual();
            editorCM.setSize(null, `${padrao}px`);
            editorCM.refresh();
        });
    }

    function sincronizarLayoutModoFoco() {
        if (!conteudoPrincipalEl || !blocoEnunciadoQuestao) return;
        const emTelaGrande = window.innerWidth >= 992;
        const ativarVisualmente = modoFocoAtivo && emTelaGrande;

        aplicarLarguraSplitterSalva();

        if (ativarVisualmente) {
            conteudoPrincipalEl.classList.add('modo-foco-ativo');

            if (bodyEnunciadoFoco && blocoEnunciadoQuestao.parentElement !== bodyEnunciadoFoco) {
                bodyEnunciadoFoco.appendChild(blocoEnunciadoQuestao);
            }
            if (cardEnunciadoFoco) cardEnunciadoFoco.style.display = 'block';
            if (slotEnunciadoPadrao) slotEnunciadoPadrao.style.display = 'none';

            if (btnToggleModoFoco) btnToggleModoFoco.classList.add('active');
            if (iconModoFoco) iconModoFoco.className = 'fas fa-compress-alt mr-1';
            if (textoModoFoco) textoModoFoco.innerText = 'Sair do Foco';
        } else {
            conteudoPrincipalEl.classList.remove('modo-foco-ativo');

            if (slotEnunciadoPadrao && blocoEnunciadoQuestao.parentElement !== slotEnunciadoPadrao) {
                if (hrEnunciadoPadrao) {
                    slotEnunciadoPadrao.insertBefore(blocoEnunciadoQuestao, hrEnunciadoPadrao);
                } else {
                    slotEnunciadoPadrao.appendChild(blocoEnunciadoQuestao);
                }
            }
            if (cardEnunciadoFoco) cardEnunciadoFoco.style.display = 'none';
            if (slotEnunciadoPadrao) slotEnunciadoPadrao.style.display = 'block';

            if (btnToggleModoFoco) btnToggleModoFoco.classList.remove('active');
            if (iconModoFoco) iconModoFoco.className = 'fas fa-expand-alt mr-1';
            if (textoModoFoco) textoModoFoco.innerText = 'Modo Foco';
        }

        ajustarTipografiaEnunciado();
        if (guiaEstruturasAberto) {
            if (painelConteudoPadraoEsquerda) painelConteudoPadraoEsquerda.style.display = 'none';
            if (painelGuiaEstruturas) painelGuiaEstruturas.style.display = 'flex';
        }
        setTimeout(() => {
            ajustarAlturaEditorModoFoco();
        }, 50);
    }

    function alternarModoFoco(forcarEstado) {
        modoFocoAtivo = typeof forcarEstado === 'boolean' ? forcarEstado : !modoFocoAtivo;
        try {
            localStorage.setItem('codecheck_modo_foco', modoFocoAtivo ? 'true' : 'false');
        } catch { }
        sincronizarLayoutModoFoco();
    }

    if (btnToggleModoFoco) {
        btnToggleModoFoco.addEventListener('click', () => alternarModoFoco());
    }
    if (btnReverterModoFoco) {
        btnReverterModoFoco.addEventListener('click', () => alternarModoFoco(false));
    }

    if (headerEnunciadoFoco && bodyEnunciadoFoco) {
        headerEnunciadoFoco.addEventListener('click', () => {
            enunciadoRetraidoFoco = !enunciadoRetraidoFoco;
            if (enunciadoRetraidoFoco) {
                bodyEnunciadoFoco.classList.add('retraido');
                if (iconRetrairEnunciado) iconRetrairEnunciado.className = 'fas fa-chevron-down';
            } else {
                bodyEnunciadoFoco.classList.remove('retraido');
                if (iconRetrairEnunciado) iconRetrairEnunciado.className = 'fas fa-chevron-up';
            }
            setTimeout(ajustarAlturaEditorModoFoco, 260);
        });
    }

    if (rowLayoutEl && conteudoPrincipalEl) {
        const vincularSplitterHorizontal = ({ elemento, aoArrastar, aoFinalizar, aoRestaurar }) => {
            if (!elemento) return;
            let arrastando = false;

            const iniciar = () => {
                arrastando = true;
                elemento.classList.add('arrastando');
                document.body.classList.add('arrastando-splitter');
            };

            const encerrar = () => {
                if (!arrastando) return;
                arrastando = false;
                elemento.classList.remove('arrastando');
                document.body.classList.remove('arrastando-splitter');
                aoFinalizar();
                if (editorCM) editorCM.refresh();
            };

            elemento.addEventListener('mousedown', (e) => {
                e.preventDefault();
                iniciar();
            });

            window.addEventListener('mousemove', (e) => {
                if (!arrastando) return;
                const rect = rowLayoutEl.getBoundingClientRect();
                if (!rect.width) return;
                aoArrastar(e.clientX, rect);
                if (editorCM) editorCM.refresh();
            });

            window.addEventListener('mouseup', encerrar);

            elemento.addEventListener('touchstart', () => {
                iniciar();
            }, { passive: true });

            window.addEventListener('touchmove', (e) => {
                if (!arrastando || !e.touches || !e.touches.length) return;
                const rect = rowLayoutEl.getBoundingClientRect();
                if (!rect.width) return;
                aoArrastar(e.touches[0].clientX, rect);
                if (editorCM) editorCM.refresh();
            }, { passive: true });

            window.addEventListener('touchend', encerrar);

            elemento.addEventListener('dblclick', () => {
                aoRestaurar();
                if (editorCM) editorCM.refresh();
            });
        };

        const resolverModoEsquerda = () => {
            const emFoco = modoFocoAtivo && window.innerWidth >= 992;
            if (emFoco) {
                return {
                    cssVar: '--foco-left-width',
                    storageKey: 'codecheck_foco_split_pct',
                    padrao: 32,
                    min: 20,
                    max: 55
                };
            }
            const rightAtual = parseFloat(conteudoPrincipalEl.style.getPropertyValue('--normal-right-width')) || 25;
            return {
                cssVar: '--normal-left-width',
                storageKey: 'codecheck_normal_left_pct',
                padrao: 25,
                min: 16,
                max: Math.max(16, Math.min(42, 72 - rightAtual))
            };
        };

        vincularSplitterHorizontal({
            elemento: splitterModoFoco,
            aoArrastar: (clientX, rect) => {
                const cfg = resolverModoEsquerda();
                const bruto = ((clientX - rect.left) / rect.width) * 100;
                const pct = Math.min(cfg.max, Math.max(cfg.min, bruto));
                conteudoPrincipalEl.style.setProperty(cfg.cssVar, `${pct.toFixed(2)}%`);
            },
            aoFinalizar: () => {
                const cfg = resolverModoEsquerda();
                const valorAtual = conteudoPrincipalEl.style.getPropertyValue(cfg.cssVar);
                if (valorAtual) {
                    try {
                        localStorage.setItem(cfg.storageKey, parseFloat(valorAtual));
                    } catch { }
                }
            },
            aoRestaurar: () => {
                const cfg = resolverModoEsquerda();
                conteudoPrincipalEl.style.setProperty(cfg.cssVar, `${cfg.padrao}%`);
                try {
                    localStorage.setItem(cfg.storageKey, String(cfg.padrao));
                } catch { }
            }
        });

        vincularSplitterHorizontal({
            elemento: splitterDireitaAluno,
            aoArrastar: (clientX, rect) => {
                const leftAtual = parseFloat(conteudoPrincipalEl.style.getPropertyValue('--normal-left-width')) || 25;
                const max = Math.max(15, Math.min(38, 72 - leftAtual));
                const bruto = ((rect.right - clientX) / rect.width) * 100;
                const pct = Math.min(max, Math.max(15, bruto));
                conteudoPrincipalEl.style.setProperty('--normal-right-width', `${pct.toFixed(2)}%`);
            },
            aoFinalizar: () => {
                const valorAtual = conteudoPrincipalEl.style.getPropertyValue('--normal-right-width');
                if (valorAtual) {
                    try {
                        localStorage.setItem('codecheck_normal_right_pct', parseFloat(valorAtual));
                    } catch { }
                }
            },
            aoRestaurar: () => {
                conteudoPrincipalEl.style.setProperty('--normal-right-width', '25%');
                try {
                    localStorage.setItem('codecheck_normal_right_pct', '25');
                } catch { }
            }
        });
    }

    window.addEventListener('resize', () => {
        sincronizarLayoutModoFoco();
    });

    sincronizarLayoutModoFoco();

    // =========================================================================
    // 4. Dicas com IA e Guia de Estruturas
    // =========================================================================
    async function copiarTextoGuia(texto) {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            try {
                await navigator.clipboard.writeText(texto);
                return true;
            } catch (_) { }
        }
        try {
            const ta = document.createElement('textarea');
            ta.value = texto;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return ok;
        } catch (_) {
            return false;
        }
    }

    function renderizarCategoriasGuia() {
        if (!containerCategoriasGuia || !window.SyntaxGuideData) return;
        const catalogo = window.SyntaxGuideData.obterCatalogoLinguagem(linguagemAtivaGuia);
        if (badgeLinguagemGuia) {
            badgeLinguagemGuia.textContent = catalogo.label || 'Linguagem C';
        }
        const cats = ['Todas', ...window.SyntaxGuideData.obterCategoriasLinguagem(linguagemAtivaGuia)];
        if (!cats.includes(categoriaAtivaGuia)) {
            categoriaAtivaGuia = 'Todas';
        }

        containerCategoriasGuia.innerHTML = '';
        cats.forEach(cat => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `btn btn-sm btn-outline-secondary py-1 px-2 guia-cat-btn${cat === categoriaAtivaGuia ? ' active' : ''}`;
            btn.textContent = cat;
            btn.onclick = () => {
                categoriaAtivaGuia = cat;
                renderizarCategoriasGuia();
                renderizarItensGuia();
            };
            containerCategoriasGuia.appendChild(btn);
        });
    }

    function renderizarItensGuia() {
        if (!containerItensGuia || !window.SyntaxGuideData) return;
        const itens = window.SyntaxGuideData.filtrarItensGuia(linguagemAtivaGuia, termoBuscaGuia, categoriaAtivaGuia);
        containerItensGuia.innerHTML = '';

        if (!itens || itens.length === 0) {
            containerItensGuia.innerHTML = '<div class="text-center text-muted small py-4">Nenhuma estrutura encontrada para esta busca.</div>';
            return;
        }

        itens.forEach(item => {
            const card = document.createElement('div');
            card.className = 'card border mb-2';
            card.innerHTML = `
                <div class="card-header bg-white py-2 px-3 d-flex justify-content-between align-items-center flex-wrap" style="gap: 6px;">
                    <div style="min-width: 0;">
                        <div class="font-weight-bold text-dark small">${escapeHtml(item.title)}</div>
                        <span class="badge badge-light border text-secondary font-weight-normal">${escapeHtml(item.category)}</span>
                    </div>
                    <button type="button" class="btn btn-xs btn-outline-secondary font-weight-bold py-0 px-2 btn-copiar-guia">
                        Copiar
                    </button>
                </div>
                <div class="card-body p-2 px-3">
                    <p class="small text-secondary mb-2">${escapeHtml(item.description)}</p>
                    <pre class="guia-code-pre p-2 border rounded mb-0 text-dark">${escapeHtml(item.code)}</pre>
                </div>
            `;
            const btnCopiar = card.querySelector('.btn-copiar-guia');
            if (btnCopiar) {
                btnCopiar.onclick = async () => {
                    const copiou = await copiarTextoGuia(item.code || '');
                    if (copiou) {
                        btnCopiar.textContent = 'Copiado';
                        btnCopiar.disabled = true;
                        setTimeout(() => {
                            btnCopiar.textContent = 'Copiar';
                            btnCopiar.disabled = false;
                        }, 1500);
                    }
                };
            }
            containerItensGuia.appendChild(card);
        });
    }

    function abrirGuiaEstruturas() {
        if (!enableSyntaxGuideAtividade) return;
        guiaEstruturasAberto = true;
        aplicarLarguraSplitterSalva();
        if (conteudoPrincipalEl) conteudoPrincipalEl.classList.add('guia-estruturas-ativo');
        if (containerBtnGuiaEstruturas) containerBtnGuiaEstruturas.style.display = 'none';
        if (painelConteudoPadraoEsquerda) painelConteudoPadraoEsquerda.style.display = 'none';
        if (painelGuiaEstruturas) painelGuiaEstruturas.style.display = 'flex';
        renderizarCategoriasGuia();
        renderizarItensGuia();
        if (inputBuscaGuiaEstruturas) inputBuscaGuiaEstruturas.focus();
        setTimeout(() => {
            if (editorCM) editorCM.refresh();
        }, 50);
    }

    function fecharGuiaEstruturas() {
        guiaEstruturasAberto = false;
        if (conteudoPrincipalEl) conteudoPrincipalEl.classList.remove('guia-estruturas-ativo');
        if (painelGuiaEstruturas) painelGuiaEstruturas.style.display = 'none';
        if (painelConteudoPadraoEsquerda) painelConteudoPadraoEsquerda.style.display = 'block';
        if (containerBtnGuiaEstruturas) {
            containerBtnGuiaEstruturas.style.display = enableSyntaxGuideAtividade ? 'block' : 'none';
        }
        sincronizarLayoutModoFoco();
    }

    let carregandoScriptGuiaEstruturas = false;
    function garantirScriptGuiaEstruturas() {
        if (window.SyntaxGuideData || carregandoScriptGuiaEstruturas) return;
        carregandoScriptGuiaEstruturas = true;
        const script = document.createElement('script');
        script.src = '/syntaxGuideData.js?v=20261126_1';
        script.onload = () => {
            carregandoScriptGuiaEstruturas = false;
            if (enableSyntaxGuideAtividade) {
                atualizarVisibilidadeGuiaEstruturas();
            }
        };
        script.onerror = () => {
            carregandoScriptGuiaEstruturas = false;
        };
        document.body.appendChild(script);
    }

    function atualizarVisibilidadeGuiaEstruturas() {
        if (!enableSyntaxGuideAtividade) {
            if (guiaEstruturasAberto) {
                fecharGuiaEstruturas();
            }
            if (containerBtnGuiaEstruturas) containerBtnGuiaEstruturas.style.display = 'none';
            return;
        }
        if (!window.SyntaxGuideData) {
            garantirScriptGuiaEstruturas();
            return;
        }
        if (containerBtnGuiaEstruturas) {
            containerBtnGuiaEstruturas.style.display = guiaEstruturasAberto ? 'none' : 'block';
        }
        if (guiaEstruturasAberto) {
            renderizarCategoriasGuia();
            renderizarItensGuia();
        }
    }

    if (btnAbrirGuiaEstruturas) {
        btnAbrirGuiaEstruturas.addEventListener('click', abrirGuiaEstruturas);
    }
    if (btnFecharGuiaEstruturas) {
        btnFecharGuiaEstruturas.addEventListener('click', fecharGuiaEstruturas);
    }
    if (inputBuscaGuiaEstruturas) {
        inputBuscaGuiaEstruturas.addEventListener('input', () => {
            termoBuscaGuia = inputBuscaGuiaEstruturas.value || '';
            renderizarItensGuia();
        });
    }

    function obterExercicioIdAtualIA() {
        if (ultimaFalhaParaIA && ultimaFalhaParaIA.exerciseId) {
            return String(ultimaFalhaParaIA.exerciseId);
        }
        if (Array.isArray(listaExercicios) && listaExercicios[indiceAtual] && listaExercicios[indiceAtual]._id) {
            return String(listaExercicios[indiceAtual]._id);
        }
        return '';
    }

    function obterInfoLimiteDicasAtual() {
        const maxHints = (typeof configIaAtividade.aiMaxHintsPerExercise === 'number' && configIaAtividade.aiMaxHintsPerExercise > 0)
            ? configIaAtividade.aiMaxHintsPerExercise
            : null;
        const exId = obterExercicioIdAtualIA();
        const hintsUsed = exId && typeof mapaDicasUsadasPorExercicio[exId] === 'number'
            ? mapaDicasUsadasPorExercicio[exId]
            : 0;
        const restantes = maxHints !== null ? Math.max(0, maxHints - hintsUsed) : null;
        return { exId, hintsUsed, maxHints, restantes };
    }

    function atualizarUsoDicasLocal(exerciseId, hintsUsed, maxHints) {
        if (typeof maxHints === 'number' && maxHints > 0) {
            configIaAtividade.aiMaxHintsPerExercise = maxHints;
        }
        if (exerciseId && typeof hintsUsed === 'number' && !isNaN(hintsUsed)) {
            mapaDicasUsadasPorExercicio[String(exerciseId)] = Math.max(0, hintsUsed);
        }
        atualizarBotaoAnaliseIA();
    }

    function podeSolicitarDicaIA(exIdOpcional) {
        if (!ultimaFalhaParaIA) return false;
        const alvoId = String(exIdOpcional || obterExercicioIdAtualIA() || '');
        if (!alvoId) return false;
        return Boolean(mapaTokenCompilacaoIA[alvoId]);
    }

    function alternarVisibilidadeLinhaBotaoDica(linhaBtn, visivel) {
        if (!linhaBtn) return;
        if (linhaBtn.classList) {
            if (visivel) {
                linhaBtn.classList.remove('d-none');
                linhaBtn.classList.add('d-flex');
            } else {
                linhaBtn.classList.remove('d-flex');
                linhaBtn.classList.add('d-none');
            }
        }
        if (linhaBtn.style) {
            if (typeof linhaBtn.style.setProperty === 'function') {
                linhaBtn.style.setProperty('display', visivel ? 'flex' : 'none', 'important');
            } else {
                linhaBtn.style.display = visivel ? 'flex' : 'none';
            }
        }
    }

    function atualizarBotaoAnaliseIA() {
        const linhaBtn = $('linha-botao-gerar-dica');
        const btn = $('btnAnalisarErroIA');
        const contadorEl = $('contador-dicas-ia');
        const avisoEl = $('aviso-cota-botao-ia');
        if (!btn) return;

        const { exId, hintsUsed, maxHints, restantes } = obterInfoLimiteDicasAtual();
        const liberadoPorCompilacao = podeSolicitarDicaIA(exId);
        const ollamaOffline = !!(ultimoStatusOllama && ultimoStatusOllama.available === false);

        if (contadorEl) {
            if (maxHints !== null) {
                const usadoExibido = Math.min(Math.max(0, hintsUsed), maxHints);
                contadorEl.textContent = `${usadoExibido}/${maxHints}`;
                contadorEl.style.display = 'inline-block';
            } else {
                contadorEl.textContent = '';
                contadorEl.style.display = 'none';
            }
        }

        if (avisoEl) {
            if (ollamaOffline) {
                avisoEl.innerHTML = '<span class="text-muted small font-weight-bold">Serviço de dicas indisponível no momento.</span>';
                avisoEl.style.display = 'inline-block';
            } else {
                avisoEl.style.display = 'none';
                avisoEl.innerHTML = '';
            }
        }

        const classesBaseBotao = 'btn btn-sm btn-dica-padrao font-weight-bold shadow-sm px-3 py-1';
        const ehAvisoQualidade = ultimaFalhaParaIA?.tipoErro === 'quality_warnings';
        const labelBotaoIA = ehAvisoQualidade ? 'Gerar Dica com IA' : 'Gerar Dica';

        // Enquanto estiver na fila ou analisando, esconde o botão de baixo para deixar apenas o indicador superior de status
        if (jobFilaIaAtivo || enviandoRequisicaoIA) {
            alternarVisibilidadeLinhaBotaoDica(linhaBtn, false);
            btn.disabled = true;
            btn.className = classesBaseBotao;
            btn.textContent = 'Analisando...';
            btn.removeAttribute('title');
            return;
        }

        if (timerBloqueado || indiceSubmissaoAtiva !== -1) {
            alternarVisibilidadeLinhaBotaoDica(linhaBtn, false);
            btn.disabled = true;
            btn.className = classesBaseBotao;
            btn.innerHTML = `<i class="fas fa-lightbulb mr-1"></i> ${labelBotaoIA}`;
            btn.removeAttribute('title');
            return;
        }

        alternarVisibilidadeLinhaBotaoDica(linhaBtn, true);

        if (maxHints !== null && restantes <= 0) {
            btn.disabled = true;
            btn.className = classesBaseBotao;
            btn.innerHTML = `<i class="fas fa-lightbulb mr-1"></i> ${labelBotaoIA}`;
            btn.title = 'Limite de dicas atingido para este exercício.';
            return;
        }

        if (!liberadoPorCompilacao) {
            btn.disabled = true;
            btn.className = classesBaseBotao;
            btn.innerHTML = `<i class="fas fa-lightbulb mr-1"></i> ${labelBotaoIA}`;
            btn.title = ehAvisoQualidade
                ? 'A dica é liberada uma vez por submissão com avisos.'
                : 'A dica é liberada apenas uma vez a cada execução errada.';
            return;
        }

        btn.disabled = false;
        btn.className = ollamaOffline
            ? `${classesBaseBotao} border-danger`
            : classesBaseBotao;
        btn.innerHTML = `<i class="fas fa-lightbulb text-warning mr-1"></i> ${labelBotaoIA}`;
        btn.removeAttribute('title');
    }

    function aplicarEstadoCotaNoBotaoIA(status) {
        ultimoStatusOllama = status || null;
        atualizarBotaoAnaliseIA();
    }

    async function verificarCotaParaBotaoIA() {
        if (!configIaAtividade.aiSyntaxHints && !configIaAtividade.aiLogicHints) return;
        try {
            const url = '/api/ai-quota' + (ltiToken ? `?ltik=${encodeURIComponent(ltiToken)}` : '');
            const res = await fetch(url);
            if (!res.ok) {
                aplicarEstadoCotaNoBotaoIA({ available: false, model: 'indisponível' });
                return;
            }
            const status = await res.json();
            aplicarEstadoCotaNoBotaoIA(status);
        } catch {
            aplicarEstadoCotaNoBotaoIA({ available: false, model: 'indisponível' });
        }
    }

    function limparTimerReabilitarDicaCancelada(exIdOpcional) {
        if (exIdOpcional) {
            const k = String(exIdOpcional);
            if (mapaTimerReabilitarDicaCancelada[k]) {
                clearTimeout(mapaTimerReabilitarDicaCancelada[k]);
                delete mapaTimerReabilitarDicaCancelada[k];
            }
            return;
        }
        Object.keys(mapaTimerReabilitarDicaCancelada).forEach((k) => {
            clearTimeout(mapaTimerReabilitarDicaCancelada[k]);
            delete mapaTimerReabilitarDicaCancelada[k];
        });
    }

    function cancelarEsperaFilaIA(notificarServidor = false, limparPainel = false) {
        if (timerPollingFilaIA) {
            clearInterval(timerPollingFilaIA);
            timerPollingFilaIA = null;
        }
        if (notificarServidor && abortControllerEnvioIA) {
            try {
                abortControllerEnvioIA.abort();
            } catch { }
            abortControllerEnvioIA = null;
        }
        const jobIdParaCancelar = jobFilaIaAtivo || (notificarServidor ? 'active' : null);
        jobFilaIaAtivo = null;
        enviandoRequisicaoIA = false;
        jobFilaIaExercicioId = null;
        ultimoEstadoFilaIA = null;
        avisoDemoraIaConfirmado = false;

        if (limparPainel) {
            const pAtual = $('painel-dica-didatica-ia');
            if (pAtual) pAtual.innerHTML = '';
        }

        if (notificarServidor && jobIdParaCancelar) {
            const url = `/judge/aluno/dica-ia/cancelar/${encodeURIComponent(jobIdParaCancelar)}` + (ltiToken ? `?ltik=${encodeURIComponent(ltiToken)}` : '');
            fetch(url, { method: 'POST' }).catch(() => { });
        }

        atualizarBotaoAnaliseIA();
    }

    function renderizarDicaIASucesso(painel, data) {
        if (data && data.professorAiWarmth && typeof data.professorAiWarmth === 'object') {
            professorAiWarmthBase = {
                max: data.professorAiWarmth.max,
                isLinkedList: !!data.professorAiWarmth.isLinkedList
            };
            const exAtual = (Array.isArray(listaExercicios) && typeof indiceAtual === 'number') ? listaExercicios[indiceAtual] : null;
            const exIdAtual = (exAtual && exAtual._id) || exerciseIdParam || '';
            if (exIdAtual && typeof data.professorAiWarmth.current === 'number') {
                mapaTempIaProfessorPorExercicio[String(exIdAtual)] = data.professorAiWarmth.current;
            }
            notificarTempIaProfessor(exIdAtual);
        }
        const resultObj = (data && data.result && typeof data.result === 'object') ? data.result : data;
        const linhas = Array.isArray(resultObj?.linhas_suspeitas) ? resultObj.linhas_suspeitas : [];
        const dicaTxt = resultObj?.dica ?? resultObj?.dica_didatica ?? '';
        const exemploTxt = typeof resultObj?.exemplo_ou_estrutura === 'string'
            ? resultObj.exemplo_ou_estrutura.trim()
            : '';

        painel.innerHTML = `
            <div class="alert alert-warning py-2 px-3 mb-2 border-warning shadow-sm text-dark">
                <div class="mb-1"><i class="fas fa-lightbulb text-warning mr-1"></i> <strong>Dica:</strong></div>
                <div class="small text-dark" style="white-space: pre-line; line-height: 1.55;">${escapeHtml(dicaTxt)}</div>
                ${exemploTxt ? `<pre class="p-2 mt-2 mb-0 border rounded bg-white pre-io text-dark">${escapeHtml(exemploTxt)}</pre>` : ''}
            </div>
        `;
        destacarLinhasSuspeitasIA(linhas);
    }

    function renderizarStatusFilaIA(painel) {
        if (!painel || !ultimoEstadoFilaIA) return;
        const statusAtual = ultimoEstadoFilaIA.status || 'queued';
        const isQueued = statusAtual === 'queued' && typeof ultimoEstadoFilaIA.position === 'number' && ultimoEstadoFilaIA.position >= 1;
        const pos = isQueued ? ultimoEstadoFilaIA.position : null;
        const mostrarAvisoDemora = Boolean(!isQueued && ultimoEstadoFilaIA.warnThresholdReached && !avisoDemoraIaConfirmado);

        const textoPrincipal = isQueued
            ? `Aguarde! Número ${pos} da fila`
            : 'Analisando...';
        const tituloBotaoParar = isQueued ? 'Clique para cancelar' : 'Clique para parar';

        const cardExistente = painel.querySelector('#card-status-fila-ia');
        const avisoExistente = Boolean(painel.querySelector('#bloco-aviso-demora-ia'));
        if (cardExistente && avisoExistente === mostrarAvisoDemora) {
            const txtEl = cardExistente.querySelector('#texto-status-fila-ia');
            const btnStop = cardExistente.querySelector('#btnCancelarFilaIA');
            if (txtEl) txtEl.textContent = textoPrincipal;
            if (btnStop) {
                btnStop.title = tituloBotaoParar;
                btnStop.setAttribute('aria-label', tituloBotaoParar);
            }
            return;
        }

        const blocoAvisoDemora = mostrarAvisoDemora
            ? `
                <div id="bloco-aviso-demora-ia" class="mt-2 pt-2 border-top d-flex justify-content-between align-items-center flex-wrap" style="gap: 8px;">
                    <span class="small text-dark">
                        Isso está demorando mais do que esperado. Deseja continuar esperando? (Limite máximo: 5 minutos)
                    </span>
                    <div class="d-flex align-items-center" style="gap: 6px;">
                        <button type="button" id="btnContinuarEsperandoIA" class="btn btn-xs btn-outline-primary font-weight-bold py-0 px-2">
                            Continuar esperando
                        </button>
                        <button type="button" id="btnPararAgoraIA" class="btn btn-xs btn-outline-secondary font-weight-bold py-0 px-2">
                            Parar agora
                        </button>
                    </div>
                </div>
            `
            : '';

        painel.innerHTML = `
            <div id="card-status-fila-ia" class="alert alert-warning py-2 px-3 mb-2 border-warning small text-dark shadow-sm">
                <div class="d-flex align-items-center" style="gap: 10px;">
                    <button type="button" id="btnCancelarFilaIA" class="btn-ia-stop-spinner"
                        title="${escapeHtml(tituloBotaoParar)}" aria-label="${escapeHtml(tituloBotaoParar)}">
                        <span class="ia-spin-ring"></span>
                        <span class="ia-stop-icon"></span>
                    </button>
                    <strong id="texto-status-fila-ia">${escapeHtml(textoPrincipal)}</strong>
                </div>
                ${blocoAvisoDemora}
            </div>
        `;

        const interromperSolicitacaoDicaIA = () => {
            const exCancelado = String(exercicioCompilacaoEmAndamentoIA || jobFilaIaExercicioId || obterExercicioIdAtualIA() || '');
            const tokenCancelado = tokenCompilacaoEmAndamentoIA;
            const falhaNoMomento = ultimaFalhaParaIA;
            tokenCompilacaoEmAndamentoIA = null;
            exercicioCompilacaoEmAndamentoIA = null;

            cancelarEsperaFilaIA(true);
            painel.innerHTML = '';

            if (exCancelado && tokenCancelado) {
                limparTimerReabilitarDicaCancelada(exCancelado);
                mapaTimerReabilitarDicaCancelada[exCancelado] = setTimeout(() => {
                    delete mapaTimerReabilitarDicaCancelada[exCancelado];
                    if (ultimaFalhaParaIA === falhaNoMomento && !mapaTokenCompilacaoIA[exCancelado] && !jobFilaIaAtivo && !enviandoRequisicaoIA) {
                        mapaTokenCompilacaoIA[exCancelado] = tokenCancelado;
                        atualizarBotaoAnaliseIA();
                    }
                }, AI_CANCEL_COOLDOWN_MS);
            }
        };

        const btnCancel = $('btnCancelarFilaIA');
        if (btnCancel) {
            btnCancel.onclick = interromperSolicitacaoDicaIA;
        }

        const btnContinuar = $('btnContinuarEsperandoIA');
        if (btnContinuar) {
            btnContinuar.onclick = () => {
                avisoDemoraIaConfirmado = true;
                renderizarStatusFilaIA(painel);
            };
        }

        const btnPararAgora = $('btnPararAgoraIA');
        if (btnPararAgora) {
            btnPararAgora.onclick = interromperSolicitacaoDicaIA;
        }
    }

    function iniciarMonitoramentoFilaIA(infoFila, exerciseIdAlvo) {
        cancelarEsperaFilaIA(false);
        const painel = $('painel-dica-didatica-ia');
        if (!painel || !infoFila || !infoFila.jobId) return;

        jobFilaIaAtivo = infoFila.jobId;
        jobFilaIaExercicioId = exerciseIdAlvo || obterExercicioIdAtualIA();
        avisoDemoraIaConfirmado = false;
        const statusInicial = infoFila.status === 'processing' ? 'processing' : 'queued';
        ultimoEstadoFilaIA = {
            status: statusInicial,
            position: statusInicial === 'queued' ? Math.max(1, infoFila.position || 1) : null,
            totalInQueue: infoFila.totalInQueue || infoFila.totalQueue || 1,
            elapsedSeconds: 0,
            warnThresholdReached: false
        };

        atualizarBotaoAnaliseIA();
        renderizarStatusFilaIA(painel);
        if (infoFila.quota) aplicarEstadoCotaNoBotaoIA(infoFila.quota);

        const consultarStatus = async () => {
            if (!jobFilaIaAtivo) {
                cancelarEsperaFilaIA(false);
                return;
            }
            const jobAtual = jobFilaIaAtivo;
            const exIdJob = jobFilaIaExercicioId;
            try {
                const url = `/judge/aluno/dica-ia/status/${encodeURIComponent(jobAtual)}` + (ltiToken ? `?ltik=${encodeURIComponent(ltiToken)}` : '');
                const res = await fetch(url);
                const data = await res.json();
                const pAtual = $('painel-dica-didatica-ia');

                if (jobFilaIaAtivo !== jobAtual) return;

                if (data.quota) aplicarEstadoCotaNoBotaoIA(data.quota);
                if (typeof data.hintsUsed === 'number' || typeof data.maxHints === 'number') {
                    atualizarUsoDicasLocal(exIdJob, data.hintsUsed, data.maxHints);
                }

                if (res.ok && (data.status === 'completed' || data.status === 'done' || typeof data.dica === 'string')) {
                    if (exIdJob) {
                        delete mapaTokenCompilacaoIA[String(exIdJob)];
                        limparTimerReabilitarDicaCancelada(exIdJob);
                    }
                    tokenCompilacaoEmAndamentoIA = null;
                    exercicioCompilacaoEmAndamentoIA = null;
                    cancelarEsperaFilaIA(false);
                    if (pAtual) renderizarDicaIASucesso(pAtual, data);
                    atualizarBotaoAnaliseIA();
                    return;
                }

                if (!res.ok || data.status === 'failed' || data.status === 'error' || data.status === 'cancelled' || data.status === 'not_found') {
                    cancelarEsperaFilaIA(false);
                    atualizarBotaoAnaliseIA();
                    if (pAtual && data.status !== 'cancelled') {
                        pAtual.innerHTML = `
                            <div class="alert alert-warning py-2 px-3 mb-2 border-warning small text-dark shadow-sm">
                                ${escapeHtml(data.error || 'Não foi possível gerar a dica. Utilize as saídas exibidas abaixo para depurar seu código.')}
                            </div>
                        `;
                    }
                    return;
                }

                const statusAtualizado = data.status === 'processing' ? 'processing' : 'queued';
                ultimoEstadoFilaIA = {
                    status: statusAtualizado,
                    position: statusAtualizado === 'queued' ? Math.max(1, data.position || 1) : null,
                    totalInQueue: data.totalInQueue || data.totalQueue || 1,
                    elapsedSeconds: typeof data.elapsedSeconds === 'number' ? data.elapsedSeconds : 0,
                    warnThresholdReached: !!data.warnThresholdReached
                };
                atualizarBotaoAnaliseIA();
                if (pAtual) renderizarStatusFilaIA(pAtual);
            } catch {
                // Tenta novamente no próximo ciclo
            }
        };

        timerPollingFilaIA = setInterval(consultarStatus, 2000);
    }

    async function solicitarAnaliseErroIA() {
        const btn = $('btnAnalisarErroIA');
        const painel = $('painel-dica-didatica-ia');
        const exAtual = (Array.isArray(listaExercicios) && typeof indiceAtual === 'number') ? listaExercicios[indiceAtual] : null;
        if (!btn || !painel || !exAtual || !exAtual._id) return;
        if (jobFilaIaAtivo || enviandoRequisicaoIA) return;
        if (timerBloqueado || indiceSubmissaoAtiva !== -1) return;
        if (!ultimaFalhaParaIA || String(ultimaFalhaParaIA.exerciseId) !== String(exAtual._id)) return;

        const { exId, maxHints, restantes } = obterInfoLimiteDicasAtual();
        if (maxHints !== null && restantes <= 0) {
            atualizarBotaoAnaliseIA();
            return;
        }
        if (!podeSolicitarDicaIA(exId)) {
            atualizarBotaoAnaliseIA();
            return;
        }

        cancelarEsperaFilaIA(true, true);

        const codigoParaAnalise = editorCM ? editorCM.getValue() : '';
        if (!codigoParaAnalise.trim()) {
            painel.innerHTML = `
                <div class="alert alert-warning py-2 px-3 mb-2 border-warning small text-dark shadow-sm">
                    Escreva seu código no editor antes de gerar uma dica.
                </div>
            `;
            return;
        }

        const exIdStr = String(exAtual._id);
        limparTimerReabilitarDicaCancelada(exIdStr);
        const tokenCompilacaoConsumido = mapaTokenCompilacaoIA[exIdStr] || null;
        delete mapaTokenCompilacaoIA[exIdStr];
        tokenCompilacaoEmAndamentoIA = tokenCompilacaoConsumido;
        exercicioCompilacaoEmAndamentoIA = exIdStr;

        const payloadAnalise = {
            ...ultimaFalhaParaIA,
            previewListId: exerciseIdParam ? 'individual_preview' : (listId || null),
            codigoAluno: codigoParaAnalise,
            compileUnlockToken: tokenCompilacaoConsumido
        };

        enviandoRequisicaoIA = true;
        const controllerLocal = new AbortController();
        abortControllerEnvioIA = controllerLocal;
        const timerTimeoutLocal = setTimeout(() => controllerLocal.abort(), AI_FETCH_TIMEOUT_MS);

        ultimoEstadoFilaIA = {
            status: 'processing',
            position: null,
            totalInQueue: 1,
            elapsedSeconds: 0,
            warnThresholdReached: false
        };
        atualizarBotaoAnaliseIA();
        renderizarStatusFilaIA(painel);

        const restaurarTokenSeAindaMesmaCompilacao = () => {
            if (tokenCompilacaoConsumido && !mapaTokenCompilacaoIA[exIdStr] && ultimaFalhaParaIA && String(ultimaFalhaParaIA.exerciseId) === exIdStr) {
                mapaTokenCompilacaoIA[exIdStr] = tokenCompilacaoConsumido;
            }
        };

        let entrouNaFila = false;
        try {
            const url = '/judge/aluno/dica-ia' + (ltiToken ? `?ltik=${encodeURIComponent(ltiToken)}` : '');
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payloadAnalise),
                signal: controllerLocal.signal
            });

            if (controllerLocal.signal.aborted) return;

            let data = {};
            try {
                data = await res.json();
            } catch {
                data = {};
            }

            if (controllerLocal.signal.aborted) return;

            if (data.quota) {
                aplicarEstadoCotaNoBotaoIA(data.quota);
            }
            if (typeof data.hintsUsed === 'number' || typeof data.maxHints === 'number') {
                atualizarUsoDicasLocal(exId, data.hintsUsed, data.maxHints);
            }

            if (res.status === 202 && data.jobId) {
                entrouNaFila = true;
                enviandoRequisicaoIA = false;
                iniciarMonitoramentoFilaIA(data, exId);
                return;
            }

            if (res.ok && (data.success || typeof data.dica === 'string')) {
                if (exId) {
                    delete mapaTokenCompilacaoIA[String(exId)];
                    limparTimerReabilitarDicaCancelada(exId);
                }
                tokenCompilacaoEmAndamentoIA = null;
                exercicioCompilacaoEmAndamentoIA = null;
                renderizarDicaIASucesso(painel, data);
                atualizarBotaoAnaliseIA();
            } else if (res.status === 429 && data.requiresCompilation) {
                if (exId) {
                    delete mapaTokenCompilacaoIA[String(exId)];
                }
                tokenCompilacaoEmAndamentoIA = null;
                exercicioCompilacaoEmAndamentoIA = null;
                atualizarBotaoAnaliseIA();
                painel.innerHTML = `
                    <div class="alert alert-warning py-2 px-3 mb-2 border-warning small text-dark shadow-sm">
                        ${escapeHtml(data.error || 'A dica é liberada apenas uma vez a cada execução errada.')}
                    </div>
                `;
            } else if (data.limitReached) {
                tokenCompilacaoEmAndamentoIA = null;
                exercicioCompilacaoEmAndamentoIA = null;
                painel.innerHTML = `
                    <div class="alert alert-warning py-2 px-3 mb-2 border-warning small text-dark shadow-sm">
                        ${escapeHtml(data.error || 'Limite máximo de dicas atingido para este exercício.')}
                    </div>
                `;
            } else {
                tokenCompilacaoEmAndamentoIA = null;
                exercicioCompilacaoEmAndamentoIA = null;
                if (res.status >= 500) {
                    restaurarTokenSeAindaMesmaCompilacao();
                }
                painel.innerHTML = `
                    <div class="alert alert-warning py-2 px-3 mb-2 border-warning small text-dark shadow-sm">
                        ${escapeHtml(data.error || 'O serviço de dicas está temporariamente indisponível. Utilize as saídas exibidas abaixo para depurar seu código.')}
                    </div>
                `;
            }
        } catch (err) {
            if (controllerLocal.signal.aborted && !enviandoRequisicaoIA) {
                // Cancelado manualmente pelo aluno no botão de parar
                painel.innerHTML = '';
                return;
            }
            tokenCompilacaoEmAndamentoIA = null;
            exercicioCompilacaoEmAndamentoIA = null;
            restaurarTokenSeAindaMesmaCompilacao();
            const msg = err && err.name === 'AbortError'
                ? 'Tempo limite excedido ao gerar a dica. Utilize as saídas exibidas abaixo para depurar seu código.'
                : 'Não foi possível conectar ao serviço de dicas. Utilize as saídas exibidas abaixo para depurar seu código.';
            painel.innerHTML = `
                <div class="alert alert-warning py-2 px-3 mb-2 border-warning small text-dark shadow-sm">
                    ${escapeHtml(msg)}
                </div>
            `;
        } finally {
            clearTimeout(timerTimeoutLocal);
            if (abortControllerEnvioIA === controllerLocal) {
                abortControllerEnvioIA = null;
            }
            if (!entrouNaFila) {
                tokenCompilacaoEmAndamentoIA = null;
                exercicioCompilacaoEmAndamentoIA = null;
                enviandoRequisicaoIA = false;
                ultimoEstadoFilaIA = null;
                atualizarBotaoAnaliseIA();
            }
        }
    }

    // =========================================================================
    // 5. Submissão, Terminal Customizado e Comparador Visual (Diff)
    // =========================================================================
    function formatarEntradaComNumeracao(rawInput, comAlinhamento = true, modo = null) {
        if (!rawInput || !String(rawInput).trim() || rawInput === '(sem entrada)') {
            return {
                html: `<div class="d-flex align-items-stretch">
                    ${comAlinhamento ? '<div class="io-gutter-placeholder"></div>' : ''}
                    <div class="flex-grow-1" style="min-width: 0;">
                        <pre class="p-2 border rounded text-dark pre-io mb-0 font-monospace">(sem entrada)</pre>
                    </div>
                </div>`,
                totalLeituras: 0
            };
        }

        const texto = String(rawInput).replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n$/, '');
        const linhas = texto.split('\n');

        const exAtual = (Array.isArray(listaExercicios) && typeof indiceAtual === 'number') ? listaExercicios[indiceAtual] : null;
        const modoEfetivo = modo || (exAtual ? obterModoExercicio(exAtual) : 'main_default');

        let gutterHtml = '';
        const renderedLines = [];
        let numeroLinhaReal = 1;

        if (modoEfetivo === 'function') {
            gutterHtml = linhas.map((_, idx) => {
                const num = idx + 1;
                return `<span class="io-gutter-num" title="Parâmetro #${num}">${num}</span>`;
            }).join('');
            renderedLines.push(escapeHtml(texto));
            numeroLinhaReal = linhas.length + 1;
        } else {
            linhas.forEach(linha => {
                const linhaTrim = linha.trim();
                if (linhaTrim.startsWith('//')) {
                    // Linha apenas com comentário: NÃO incrementa contador de leituras nem numeração lateral
                    gutterHtml += `<span class="io-gutter-num io-gutter-empty" style="visibility: hidden;" aria-hidden="true">&nbsp;</span>`;
                    renderedLines.push(`<span class="input-comment" style="font-style: italic; opacity: 0.65; color: #6c757d;">${escapeHtml(linha)}</span>`);
                } else if (linha.includes('//')) {
                    const idx = linha.indexOf('//');
                    const parteValor = linha.substring(0, idx);
                    const parteComentario = linha.substring(idx);
                    if (!parteValor.trim()) {
                        // Linha apenas com espaços antes do //
                        gutterHtml += `<span class="io-gutter-num io-gutter-empty" style="visibility: hidden;" aria-hidden="true">&nbsp;</span>`;
                        renderedLines.push(`<span class="input-comment" style="font-style: italic; opacity: 0.65; color: #6c757d;">${escapeHtml(linha)}</span>`);
                    } else {
                        // Linha de valor com comentário inline ao lado
                        const num = numeroLinhaReal++;
                        gutterHtml += `<span class="io-gutter-num" title="Entrada #${num} (${num}ª leitura)">${num}</span>`;
                        renderedLines.push(`${escapeHtml(parteValor)}<span class="input-comment" style="font-style: italic; opacity: 0.65; color: #6c757d;">${escapeHtml(parteComentario)}</span>`);
                    }
                } else if (linhaTrim === '') {
                    // Linha em branco
                    gutterHtml += `<span class="io-gutter-num io-gutter-empty" style="visibility: hidden;" aria-hidden="true">&nbsp;</span>`;
                    renderedLines.push(escapeHtml(linha));
                } else {
                    // Linha de valor puro
                    const num = numeroLinhaReal++;
                    gutterHtml += `<span class="io-gutter-num" title="Entrada #${num} (${num}ª leitura)">${num}</span>`;
                    renderedLines.push(escapeHtml(linha));
                }
            });
        }

        const corpoPre = (modoEfetivo === 'function') ? escapeHtml(texto) : renderedLines.join('\n');

        const html = `
            <div class="io-numbered-wrapper">
                <div class="io-gutter" aria-hidden="true" title="Ordem das leituras de entrada (stdin)">
                    ${gutterHtml}
                </div>
                <div class="io-box-container">
                    <pre class="p-2 border rounded text-dark pre-io mb-0 font-monospace">${corpoPre}</pre>
                </div>
            </div>
        `;

        return {
            html,
            totalLeituras: numeroLinhaReal - 1
        };
    }

    function formatarSaidaComNumeracao(rawOutput, classeCor = 'text-dark') {
        const textoOriginal = (rawOutput !== null && rawOutput !== undefined) ? String(rawOutput) : '';

        if (!textoOriginal.trim()) {
            return {
                html: `
                    <div class="d-flex align-items-stretch">
                        <div class="io-gutter-placeholder"></div>
                        <div class="flex-grow-1" style="min-width: 0;">
                            <pre class="p-2 border rounded ${classeCor} pre-io mb-0 font-monospace">${escapeHtml(textoOriginal || '(vazio)')}</pre>
                        </div>
                    </div>
                `,
                totalLinhas: 0
            };
        }

        const texto = textoOriginal
            .replace(/\r\n/g, '\n')
            .replace(/\r/g, '\n')
            .split('\n')
            .map(l => l.trimEnd())
            .join('\n')
            .replace(/^\n+/, '')
            .replace(/\n+$/, '');
        const linhas = texto.split('\n');

        const gutterHtml = linhas.map((_, idx) => {
            const num = idx + 1;
            return `<span class="io-gutter-num" title="Linha de saída #${num} (${num}ª linha impressa)">${num}</span>`;
        }).join('');

        const html = `
            <div class="io-numbered-wrapper">
                <div class="io-gutter" aria-hidden="true" title="Ordem das linhas de saída (stdout)">
                    ${gutterHtml}
                </div>
                <div class="io-box-container">
                    <pre class="p-2 border rounded ${classeCor} pre-io mb-0 font-monospace">${escapeHtml(texto)}</pre>
                </div>
            </div>
        `;

        return {
            html,
            totalLinhas: linhas.length
        };
    }

    function normalizarParaLaranjaDiff(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/\s+/g, '');
    }

    function extrairLinhasDiff(str) {
        if (str === null || str === undefined) return [];
        const s = String(str)
            .replace(/\[Saída truncada ao atingir o limite de 256 KiB[^\]]*\]/gi, '')
            .replace(/\r\n/g, '\n')
            .replace(/\r/g, '\n');

        const lines = s.split('\n').map(line => {
            let l = line.trimEnd();
            if (l.includes('{') || l.includes('}')) {
                l = l.replace(/\{\s*/g, '{').replace(/\s*\}/g, '}').replace(/\s*,\s*/g, ', ');
            }
            return l;
        });

        // Remove linhas em branco apenas no início e no fim (alinhado ao .trim() do normalize() no backend),
        // preservando integralmente linhas em branco entre mensagens.
        while (lines.length > 0 && lines[0] === '') lines.shift();
        while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();

        if (lines.length > 0) {
            lines[0] = lines[0].trimStart();
        }

        return lines;
    }

    function renderizarDiffVisualSaida(gotRaw, expectedRaw) {
        const gotLines = extrairLinhasDiff(gotRaw);
        const expLines = extrairLinhasDiff(expectedRaw);

        if (gotLines.length === 0 && expLines.length === 0) {
            return {
                html: `<div class="d-flex align-items-stretch"><div class="io-gutter-placeholder"></div><div class="flex-grow-1" style="min-width: 0;"><pre class="p-2 border rounded text-dark pre-io mb-0 font-monospace">(vazio)</pre></div></div>`,
                placarHtml: '',
                totalLinhas: 0,
                linhasVerdes: 0,
                linhasLaranjas: 0,
                totalEsperado: 0
            };
        }

        let gotIdx = 0;
        let expIdx = 0;
        let linhasVerdes = 0;
        let linhasLaranjas = 0;
        let numAluno = 0;

        const rows = [];

        function adicionarLinha({ tipo, num, icone, val, ehPlaceholder = false }) {
            rows.push({ tipo, num, icone, val, ehPlaceholder });
        }

        while (gotIdx < gotLines.length && expIdx < expLines.length) {
            const gLine = gotLines[gotIdx];
            const eLine = expLines[expIdx];

            // 1. Verde: gotLine === expLine (100% idêntico)
            if (gLine === eLine) {
                linhasVerdes++;
                numAluno++;
                adicionarLinha({
                    tipo: 'green',
                    num: numAluno,
                    icone: '✓',
                    val: gLine === '' ? '(linha em branco)' : gLine,
                    ehPlaceholder: gLine === ''
                });
                gotIdx++;
                expIdx++;
                continue;
            }

            // 2. Falta de Linha em Branco no aluno: expLines[expIdx] === "" && gotLines[gotIdx] !== ""
            // Injete uma linha vermelha artificial em "Sua Saída" e NÃO avance o gotIdx!
            if (eLine === '' && gLine !== '') {
                adicionarLinha({
                    tipo: 'red',
                    num: '—',
                    icone: '✗',
                    val: '(linha em branco)',
                    ehPlaceholder: true
                });
                expIdx++;
                continue;
            }

            // 3. Falta de \n colando duas respostas na mesma linha
            if (expIdx + 1 < expLines.length) {
                const normGot = normalizarParaLaranjaDiff(gLine);
                const normConcat = normalizarParaLaranjaDiff(eLine + expLines[expIdx + 1]);
                if (normGot.length > 0 && normGot === normConcat) {
                    numAluno++;
                    adicionarLinha({
                        tipo: 'red',
                        num: numAluno,
                        icone: '✗',
                        val: gLine
                    });
                    gotIdx++;
                    expIdx += 2;
                    continue;
                }
            }

            // 4. Quebra de linha sobrando: gotLines[gotIdx] === "" && expLines[expIdx] !== ""
            if (gLine === '' && eLine !== '') {
                numAluno++;
                adicionarLinha({
                    tipo: 'red',
                    num: numAluno,
                    icone: '✗',
                    val: '(linha em branco)',
                    ehPlaceholder: true
                });
                gotIdx++;
                continue;
            }

            // 5. Laranja: Igual após remover espaços, acentos e converter para minúsculas (Erro de formatação)
            if (normalizarParaLaranjaDiff(gLine) === normalizarParaLaranjaDiff(eLine)) {
                // Se houver um match 100% EXATO logo adiante, prefere o exato e deixa a linha atual ser tratada pelo lookahead
                let temExatoAdiante = false;
                const maxLhExato = Math.min(gotLines.length, gotIdx + 20);
                for (let k = gotIdx + 1; k < maxLhExato; k++) {
                    if (gotLines[k] === eLine) {
                        temExatoAdiante = true;
                        break;
                    }
                }
                if (!temExatoAdiante) {
                    linhasLaranjas++;
                    numAluno++;
                    adicionarLinha({
                        tipo: 'orange',
                        num: numAluno,
                        icone: '⚠️',
                        val: gLine
                    });
                    gotIdx++;
                    expIdx++;
                    continue;
                }
            }

            // 6. Prints Extras / Repetições Indevidas no meio
            let lookaheadIdx = -1;
            const maxLookahead = Math.min(gotLines.length, gotIdx + 20);
            // 6a. Prioridade 1: Procurar match 100% EXATO (Verde)
            for (let k = gotIdx + 1; k < maxLookahead; k++) {
                if (gotLines[k] === eLine) {
                    lookaheadIdx = k;
                    break;
                }
            }
            // 6b. Prioridade 2: Se não houver exato, procurar match APROXIMADO (Laranja)
            if (lookaheadIdx === -1) {
                for (let k = gotIdx + 1; k < maxLookahead; k++) {
                    if (normalizarParaLaranjaDiff(gotLines[k]) === normalizarParaLaranjaDiff(eLine)) {
                        lookaheadIdx = k;
                        break;
                    }
                }
            }

            if (lookaheadIdx !== -1) {
                for (let m = gotIdx; m < lookaheadIdx; m++) {
                    numAluno++;
                    adicionarLinha({
                        tipo: 'red',
                        num: numAluno,
                        icone: '✗',
                        val: gotLines[m] === '' ? '(linha em branco)' : gotLines[m],
                        ehPlaceholder: gotLines[m] === ''
                    });
                }
                const matchLine = gotLines[lookaheadIdx];
                numAluno++;
                if (matchLine === eLine) {
                    linhasVerdes++;
                    adicionarLinha({
                        tipo: 'green',
                        num: numAluno,
                        icone: '✓',
                        val: matchLine === '' ? '(linha em branco)' : matchLine,
                        ehPlaceholder: matchLine === ''
                    });
                } else {
                    linhasLaranjas++;
                    adicionarLinha({
                        tipo: 'orange',
                        num: numAluno,
                        icone: '⚠️',
                        val: matchLine
                    });
                }
                gotIdx = lookaheadIdx + 1;
                expIdx++;
                continue;
            }

            // 7. Valor Incorreto
            numAluno++;
            adicionarLinha({
                tipo: 'red',
                num: numAluno,
                icone: '✗',
                val: gLine === '' ? '(linha em branco)' : gLine,
                ehPlaceholder: gLine === ''
            });
            gotIdx++;
            expIdx++;
        }

        // Saídas faltantes no final
        while (expIdx < expLines.length) {
            adicionarLinha({
                tipo: 'red',
                num: '—',
                icone: '✗',
                val: '(não impresso)',
                ehPlaceholder: true
            });
            expIdx++;
        }

        // Prints extras ao final da execução do aluno
        while (gotIdx < gotLines.length) {
            numAluno++;
            const gExtra = gotLines[gotIdx];
            adicionarLinha({
                tipo: 'red',
                num: numAluno,
                icone: '✗',
                val: gExtra === '' ? '(linha em branco)' : gExtra,
                ehPlaceholder: gExtra === ''
            });
            gotIdx++;
        }

        // Montar HTML das linhas e do gutter
        const gutterHtml = rows.map(r => {
            const titleAttr = r.num !== '—' ? `Linha de saída #${r.num}` : 'Saída omitida pelo seu código';
            const classeNum = r.num === '—' ? 'text-danger font-weight-bold' : '';
            return `<span class="io-gutter-num ${classeNum}" title="${titleAttr}">${r.num}</span>`;
        }).join('');

        const rowsHtml = rows.map(r => {
            const classeLinha = r.tipo === 'green' ? 'diff-line-green' : (r.tipo === 'orange' ? 'diff-line-orange' : 'diff-line-red');
            const classeIcone = r.tipo === 'green' ? 'diff-line-icon-green' : (r.tipo === 'orange' ? 'diff-line-icon-orange' : 'diff-line-icon-red');
            const classeTexto = r.ehPlaceholder ? 'diff-placeholder-line' : '';
            return `<div class="diff-line ${classeLinha}"><span class="diff-line-icon ${classeIcone}">${r.icone}</span><span class="diff-text ${classeTexto}">${escapeHtml(r.val)}</span></div>`;
        }).join('');

        const containerHtml = `<div class="io-numbered-wrapper"><div class="io-gutter" aria-hidden="true" title="Ordem das linhas de saída (stdout)">${gutterHtml}</div><div class="io-box-container"><div class="diff-box border rounded bg-white font-monospace mb-0">${rowsHtml}</div></div></div>`;

        // Placar de Progresso (se expLines.length > 1)
        let placarHtml = '';
        if (expLines.length > 1) {
            const textoLaranjas = linhasLaranjas > 0 ? ` (+ ${linhasLaranjas} com erro de formatação)` : '';
            placarHtml = `
                <div class="diff-placar alert alert-secondary py-1 px-2 mb-2 border shadow-sm small d-flex align-items-center" style="font-size: 0.8rem; background-color: #f8f9fa; border-color: #ced4da; color: #212529;">
                    <span>📊 <strong>Progresso neste caso de teste:</strong> <strong>${linhasVerdes} de ${expLines.length}</strong> saída(s) idêntica(s) ao esperado${textoLaranjas}.</span>
                </div>
            `;
        }

        return {
            html: containerHtml,
            placarHtml: placarHtml,
            totalLinhas: numAluno,
            linhasVerdes,
            linhasLaranjas,
            totalEsperado: expLines.length
        };
    }

    function renderizarFeedbackJuiz(data, opcoes = {}) {
        if (!resultDiv) return;
        tokenCompilacaoEmAndamentoIA = null;
        exercicioCompilacaoEmAndamentoIA = null;
        if (listaExercicios[indiceAtual]?._id) {
            limparTimerReabilitarDicaCancelada(listaExercicios[indiceAtual]._id);
        }
        cancelarEsperaFilaIA(true);
        if (!data || !data.status) {
            resultDiv.innerHTML = '';
            ultimaFalhaParaIA = null;
            removerDestaqueErro();
            return;
        }

        let dicaTexto = data.didacticHint || '';
        const estaTruncado = (data.got && String(data.got).includes('256 KiB')) ||
            (data.output && String(data.output).includes('256 KiB')) ||
            (data.details && String(data.details).includes('256 KiB'));
        if (estaTruncado && !dicaTexto.includes('256 KiB')) {
            const avisoTruncado = 'Saída truncada em 256 KiB: Seu programa imprimiu dados em excesso e atingiu o limite de exibição — verifique possíveis loops infinitos com comandos de impressão (printf).';
            dicaTexto = dicaTexto ? `${avisoTruncado}\n\n${dicaTexto}` : avisoTruncado;
        }

        const detalheBruto = String(data.details || data.message || '');
        const ehErroInfraGeral = detalheBruto.includes('HTTP-Code') ||
            detalheBruto.includes('apiVersion') ||
            detalheBruto.includes('{"kind"') ||
            detalheBruto.includes('Kubernetes') ||
            detalheBruto.includes('indisponível');

        const ehAceitoComRessalvas = data.status === 'Accepted with Warnings';
        let tipoErroIA = null;
        if (data.status === 'Compilation Error' && configIaAtividade.aiSyntaxHints) {
            tipoErroIA = 'syntax';
        } else if (ehAceitoComRessalvas && (configIaAtividade.aiSyntaxHints || configIaAtividade.aiLogicHints)) {
            tipoErroIA = 'quality_warnings';
        } else if (data.status !== 'Accepted' && !ehAceitoComRessalvas && data.status !== 'Compilation Error' && !ehErroInfraGeral && configIaAtividade.aiLogicHints) {
            tipoErroIA = 'logic';
        }

        let cardDica = '';
        if (dicaTexto && (data.status === 'Compilation Error' || (!tipoErroIA && !ehAceitoComRessalvas))) {
            cardDica = `
                <div class="alert alert-warning py-2 px-3 mb-2 border-warning shadow-sm text-dark">
                    <i class="fas fa-lightbulb text-warning mr-1"></i> <strong>Dica de possível problema:</strong> ${escapeHtml(dicaTexto)}
                </div>
            `;
        }

        const listaAvisosQualidade = Array.isArray(data.qualityWarnings) ? data.qualityWarnings : [];

        if (tipoErroIA && listaExercicios[indiceAtual]) {
            const temCasoFalho = data.input !== undefined || data.got !== undefined || data.expected !== undefined;
            const pctAtual = typeof data.percentage === 'number' ? data.percentage : 0;
            const logErroComStatus = [data.status, detalheBruto].filter(Boolean).join(' — ');
            ultimaFalhaParaIA = {
                activityId,
                exerciseId: listaExercicios[indiceAtual]._id,
                codigoAluno: editorCM.getValue(),
                tipoErro: tipoErroIA,
                logErro: logErroComStatus,
                percentage: pctAtual,
                qualityWarnings: ehAceitoComRessalvas ? listaAvisosQualidade : [],
                primeiroCasoFalho: (temCasoFalho && !ehAceitoComRessalvas)
                    ? {
                        entrada: data.input || '',
                        saidaObtida: data.got || '',
                        saidaEsperada: data.expected || ''
                    }
                    : null
            };
        } else {
            ultimaFalhaParaIA = null;
        }

        const labelBotaoDicaIA = ehAceitoComRessalvas ? 'Gerar Dica com IA' : 'Gerar Dica';
        const mostrarBlocoIA = Boolean(tipoErroIA && indiceSubmissaoAtiva === -1);
        const blocoAcaoIA = mostrarBlocoIA
            ? `
                <div id="bloco-acao-ia" class="mb-2">
                    <div id="painel-dica-didatica-ia"></div>
                    <div id="linha-botao-gerar-dica" class="d-flex align-items-center flex-wrap" style="gap: 8px;">
                        <button type="button" id="btnAnalisarErroIA" class="btn btn-sm btn-dica-padrao font-weight-bold shadow-sm px-3 py-1" style="font-size: 0.88rem;">
                            <i class="fas fa-lightbulb text-warning mr-1"></i> ${labelBotaoDicaIA}
                        </button>
                        <span id="contador-dicas-ia" class="badge badge-light border text-dark font-weight-bold px-2 py-1" style="display: none; font-size: 0.8rem;"></span>
                        <span id="aviso-cota-botao-ia" style="display: none;"></span>
                    </div>
                </div>
            `
            : '';

        const pct = typeof data.percentage === 'number' ? data.percentage : ((data.status === 'Accepted' || ehAceitoComRessalvas) ? 100 : 0);
        const passed = typeof data.passedCount === 'number' ? data.passedCount : 0;
        const total = typeof data.totalCount === 'number' ? data.totalCount : 0;

        let badgePorcentagem = '';
        if (total > 0) {
            let badgeClass = 'badge-danger';
            if (data.status === 'Accepted') {
                badgeClass = 'badge-success text-white';
            } else if (ehAceitoComRessalvas || passed > 0) {
                badgeClass = 'badge-warning text-dark border';
            }
            badgePorcentagem = `<span class="badge ${badgeClass} font-weight-bold" style="font-size: 0.85rem;"><i class="fas fa-chart-pie mr-1"></i>${pct}% Correto </span>`;
        }

        const tempoFormatado = formatarTempoExecucao(data.executionTime);

        if (data.status === 'Accepted') {
            if (listaExercicios[indiceAtual] && listaExercicios[indiceAtual]._id) {
                delete mapaTokenCompilacaoIA[String(listaExercicios[indiceAtual]._id)];
            }
            removerDestaqueErro();
            resultDiv.innerHTML = `
                <div class="alert alert-success p-3 shadow-sm border">
                    <div class="d-flex justify-content-between align-items-center flex-wrap" style="gap: 12px;">
                        <div class="d-flex align-items-center">
                            <i class="fas fa-check-circle text-success mr-3" style="font-size: 1.9rem;"></i>
                            <div>
                                <h6 class="font-weight-bold text-success mb-1" style="font-size: 1.05rem;">
                                    Solução Aceita!
                                </h6>
                            </div>
                        </div>
                        <div class="d-flex align-items-center flex-wrap" style="gap: 8px;">
                            <span class="badge badge-light border text-dark font-weight-bold px-3 py-2 shadow-sm" style="font-size: 0.88rem;">
                                <i class="fas fa-stopwatch text-warning mr-1"></i> ${tempoFormatado}
                            </span>
                            <span class="badge badge-success font-weight-bold px-3 py-2 shadow-sm" style="font-size: 0.88rem;">
                                <i class="fas fa-chart-pie mr-1"></i> ${pct}% Correto
                            </span>
                        </div>
                    </div>
                </div>
            `;
        } else if (ehAceitoComRessalvas) {
            const linhasAvisos = listaAvisosQualidade
                .map(w => w && typeof w.line === 'number' ? w.line : null)
                .filter(n => Number.isInteger(n) && n >= 1);
            if (linhasAvisos.length > 0) {
                destacarLinhasAvisoQualidade(linhasAvisos);
            } else {
                removerDestaqueErro();
            }

            const dicasOcultasAluno = !!data.hintsHiddenForStudent;
            const itensAvisosHtml = listaAvisosQualidade.length > 0
                ? listaAvisosQualidade.map((aviso) => {
                    const labelLinha = (typeof aviso.line === 'number' && Number.isFinite(aviso.line))
                        ? `Linha ${aviso.line}`
                        : 'Geral';
                    const regraTxt = aviso.rule ? escapeHtml(aviso.rule) : 'aviso';
                    const textoDicaAviso = dicasOcultasAluno ? '' : (aviso.didacticHint || dicaTexto || '');
                    const dicaAvisoHtml = textoDicaAviso
                        ? `<div class="small text-dark" style="line-height: 1.45;">${formatarTextoComCodigoInline(textoDicaAviso)}</div>`
                        : '';
                    const rawAvisoTexto = aviso.rawMessage || (dicasOcultasAluno ? 'Aviso detectado nesta linha.' : '');
                    const rawAvisoHtml = rawAvisoTexto
                        ? `<div class="text-muted ${dicaAvisoHtml ? 'mt-1' : ''}" style="font-size: 0.78rem; font-family: Consolas, 'Courier New', monospace;">${escapeHtml(rawAvisoTexto)}</div>`
                        : '';
                    return `
                        <div class="item-aviso-qualidade mb-2">
                            <div class="d-flex align-items-center flex-wrap mb-1" style="gap: 6px;">
                                <span class="badge badge-warning text-dark font-weight-bold">${escapeHtml(labelLinha)}</span>
                                <span class="badge badge-light border text-secondary font-weight-bold">${regraTxt}</span>
                            </div>
                            ${dicaAvisoHtml}
                            ${rawAvisoHtml}
                        </div>
                    `;
                }).join('')
                : (!dicasOcultasAluno && dicaTexto ? `<div class="item-aviso-qualidade mb-2 small text-dark">${formatarTextoComCodigoInline(dicaTexto)}</div>` : '');

            resultDiv.innerHTML = `
                <div class="alert card-aceito-ressalvas p-3 shadow-sm border">
                    <div class="d-flex justify-content-between align-items-center flex-wrap mb-2" style="gap: 12px;">
                        <div class="d-flex align-items-center">
                            <i class="fas fa-exclamation-triangle mr-3" style="font-size: 1.75rem; color: #f59e0b;"></i>
                            <div>
                                <h6 class="font-weight-bold mb-0" style="font-size: 1.05rem; color: #92400e;">
                                    Testes Validados com Pendências
                                </h6>
                                <div class="small" style="color: #92400e;">
                                    Todos os testes passaram, mas a submissão ainda não foi aceita. Corrija os avisos abaixo para concluir.
                                </div>
                            </div>
                        </div>
                        <div class="d-flex align-items-center flex-wrap" style="gap: 8px;">
                            <span class="badge badge-light border text-dark font-weight-bold px-3 py-2 shadow-sm" style="font-size: 0.88rem;">
                                <i class="fas fa-stopwatch mr-1" style="color: #f59e0b;"></i> ${tempoFormatado}
                            </span>
                            <span class="badge badge-status-ressalvas font-weight-bold px-3 py-2 shadow-sm" style="font-size: 0.88rem;">
                                <i class="fas fa-chart-pie mr-1"></i> ${pct}% Testes • Pendências
                            </span>
                        </div>
                    </div>
                    ${itensAvisosHtml ? `<div class="mt-2">${itensAvisosHtml}</div>` : ''}
                    ${blocoAcaoIA ? `<div class="mt-2">${blocoAcaoIA}</div>` : ''}
                </div>
            `;
        } else if (data.status === 'Compilation Error') {
            const numLinha = extrairLinhaErroGCC(data.details);

            if (numLinha) {
                destacarLinhaNoEditor(numLinha);
            } else {
                removerDestaqueErro();
            }

            resultDiv.innerHTML = `
                <div class="alert alert-danger py-2">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                        <strong>Resposta Incorreta</strong>
                        <span class="badge badge-danger font-weight-bold" style="font-size: 0.85rem;">0% Correto</span>
                    </div>
                    ${cardDica}
                    ${blocoAcaoIA}
                    <div class="small font-weight-bold mb-1">Erro de compilação:</div>
                    <pre class="bg-dark text-white p-2 mt-1 rounded small pre-io">${escapeHtml(data.details)}</pre>
                </div>
            `;
        } else if (data.status === 'Wrong Answer') {
            removerDestaqueErro();
            const entradaInfo = formatarEntradaComNumeracao(data.input);
            const suaSaidaInfo = renderizarDiffVisualSaida(data.got || '', data.expected || '');
            const esperadaInfo = formatarSaidaComNumeracao(data.expected, 'text-success');

            const legendaHtml = `
                <div class="diff-legend mb-2 p-1 px-2 rounded border bg-light small d-flex flex-wrap align-items-center shadow-sm" style="gap: 12px; font-size: 0.78rem; border-color: #dee2e6;">
                    <span><span class="mr-1">🟢</span><strong>Correto</strong></span>
                    <span class="text-muted">|</span>
                    <span><span class="mr-1">🟠</span><strong>Erro de formatação</strong></span>
                    <span class="text-muted">|</span>
                    <span><span class="mr-1">🔴</span><strong>Incorreto</strong></span>
                </div>
            `;

            resultDiv.innerHTML = `
                <div class="alert alert-danger py-2">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                        <strong>Resposta Incorreta</strong>
                        ${badgePorcentagem}
                    </div>
                    ${cardDica}
                    ${blocoAcaoIA}
                    ${legendaHtml}
                    <div class="small mt-2">
                        <div class="d-flex align-items-center mb-1" style="padding-left: 24px;">
                            <strong>Entrada:</strong>
                            ${entradaInfo.totalLeituras > 0 ? `<span class="badge badge-light border text-muted ml-auto font-weight-normal" style="font-size: 0.68rem;">${entradaInfo.totalLeituras} ${entradaInfo.totalLeituras === 1 ? 'leitura' : 'leituras'}</span>` : ''}
                        </div>
                        ${entradaInfo.html}
                        <div class="d-flex align-items-center mb-1 mt-2" style="padding-left: 24px;">
                            <strong>Sua saída:</strong>
                            ${suaSaidaInfo.totalLinhas > 0 ? `<span class="badge badge-light border text-muted ml-auto font-weight-normal" style="font-size: 0.68rem;">${suaSaidaInfo.totalLinhas} ${suaSaidaInfo.totalLinhas === 1 ? 'linha' : 'linhas'}</span>` : ''}
                        </div>
                        ${suaSaidaInfo.placarHtml}
                        ${suaSaidaInfo.html}
                        <div class="d-flex align-items-center mb-1 mt-2" style="padding-left: 24px;">
                            <strong>Saída Esperada:</strong>
                            ${esperadaInfo.totalLinhas > 0 ? `<span class="badge badge-light border text-muted ml-auto font-weight-normal" style="font-size: 0.68rem;">${esperadaInfo.totalLinhas} ${esperadaInfo.totalLinhas === 1 ? 'linha' : 'linhas'}</span>` : ''}
                        </div>
                        ${esperadaInfo.html}
                    </div>
                </div>
            `;
        } else if (data.status === 'Time Limit') {
            removerDestaqueErro();
            resultDiv.innerHTML = `
                <div class="alert alert-danger py-2">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                        <strong>Tempo Limite Excedido</strong>
                        ${badgePorcentagem}
                    </div>
                    ${cardDica}
                    ${blocoAcaoIA}
                </div>
            `;
        } else {
            removerDestaqueErro();
            let detalheMsg = data.details || data.message || 'Erro durante a execução.';
            const ehErroInfra = detalheMsg.includes('HTTP-Code') || detalheMsg.includes('apiVersion') || detalheMsg.includes('{"kind"') || detalheMsg.includes('Kubernetes') || detalheMsg.includes('indisponível');
            if (ehErroInfra) {
                detalheMsg = 'O ambiente de compilação está temporariamente indisponível ou reiniciando no servidor. Tente novamente em instantes.';
            }
            const temCasoTeste = !ehErroInfra && (data.input !== undefined || data.expected !== undefined);
            const entradaInfo = temCasoTeste ? formatarEntradaComNumeracao(data.input) : null;
            const suaSaidaInfo = temCasoTeste ? formatarSaidaComNumeracao(data.got || '', 'text-danger') : null;
            const esperadaInfo = temCasoTeste ? formatarSaidaComNumeracao(data.expected, 'text-success') : null;

            resultDiv.innerHTML = `
                <div class="alert alert-danger py-2">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                        <strong>${escapeHtml(data.status === 'Runtime Error' ? 'Erro de Execução' : (data.status === 'Output Limit Exceeded' ? 'Limite de Saída Excedido' : data.status))}</strong>
                        ${badgePorcentagem}
                    </div>
                    ${cardDica}
                    ${blocoAcaoIA}
                    ${!temCasoTeste ? `<div>${escapeHtml(detalheMsg)}</div>` : `
                    <div class="small mt-2">
                        <div class="d-flex align-items-center mb-1" style="padding-left: 24px;">
                            <strong>Entrada:</strong>
                            ${entradaInfo.totalLeituras > 0 ? `<span class="badge badge-light border text-muted ml-auto font-weight-normal" style="font-size: 0.68rem;">${entradaInfo.totalLeituras} ${entradaInfo.totalLeituras === 1 ? 'leitura' : 'leituras'}</span>` : ''}
                        </div>
                        ${entradaInfo.html}
                        <div class="d-flex align-items-center mb-1 mt-2" style="padding-left: 24px;">
                            <strong>Sua saída:</strong>
                            ${suaSaidaInfo.totalLinhas > 0 ? `<span class="badge badge-light border text-muted ml-auto font-weight-normal" style="font-size: 0.68rem;">${suaSaidaInfo.totalLinhas} ${suaSaidaInfo.totalLinhas === 1 ? 'linha' : 'linhas'}</span>` : ''}
                        </div>
                        ${suaSaidaInfo.html}
                        <div class="d-flex align-items-center mb-1 mt-2" style="padding-left: 24px;">
                            <strong>Saída Esperada:</strong>
                            ${esperadaInfo.totalLinhas > 0 ? `<span class="badge badge-light border text-muted ml-auto font-weight-normal" style="font-size: 0.68rem;">${esperadaInfo.totalLinhas} ${esperadaInfo.totalLinhas === 1 ? 'linha' : 'linhas'}</span>` : ''}
                        </div>
                        ${esperadaInfo.html}
                    </div>
                    `}
                </div>
            `;
        }

        const btnAnalisarErroIADom = $('btnAnalisarErroIA');
        if (btnAnalisarErroIADom) {
            btnAnalisarErroIADom.onclick = solicitarAnaliseErroIA;
        }

        atualizarBotaoAnaliseIA();
        if (configIaAtividade.aiSyntaxHints || configIaAtividade.aiLogicHints) {
            verificarCotaParaBotaoIA();
        }
    }

    function atualizarEstadoBotaoTesteCustom() {
        if (!btnExecutarTesteCustom) return;
        if (testeCustomEmAndamento) return;
        btnExecutarTesteCustom.classList.remove('btn-run-validating');
        btnExecutarTesteCustom.removeAttribute('aria-label');
        btnExecutarTesteCustom.removeAttribute('title');
        if (timerBloqueado) {
            btnExecutarTesteCustom.disabled = true;
            btnExecutarTesteCustom.style.pointerEvents = 'none';
            btnExecutarTesteCustom.style.opacity = '0.65';
            return;
        }

        btnExecutarTesteCustom.disabled = false;
        btnExecutarTesteCustom.style.pointerEvents = 'auto';
        btnExecutarTesteCustom.classList.remove('btn-secondary');
        btnExecutarTesteCustom.classList.add('btn-outline-info');
        btnExecutarTesteCustom.style.cursor = 'pointer';
        btnExecutarTesteCustom.style.opacity = '1';
        btnExecutarTesteCustom.innerHTML = '<i class="fas fa-play fa-fw mr-1"></i> RUN';

        if (wrapperBtnTesteCustom) {
            wrapperBtnTesteCustom.style.cursor = 'default';
            wrapperBtnTesteCustom.removeAttribute('title');
        }
    }

    function atualizarEstadoBotaoCompilar() {
        if (!btnSubmit) return;
        if (submissaoEmAndamento) return;
        btnSubmit.classList.remove('btn-run-validating');
        btnSubmit.removeAttribute('aria-label');

        if (timerBloqueado) {
            btnSubmit.disabled = true;
            btnSubmit.style.pointerEvents = 'none';
            btnSubmit.classList.remove('btn-primary');
            btnSubmit.classList.add('btn-secondary');
            btnSubmit.style.opacity = '0.65';
            return;
        }

        if (indiceSubmissaoAtiva !== -1) {
            btnSubmit.disabled = true;
            btnSubmit.style.pointerEvents = 'none';
            btnSubmit.classList.remove('btn-primary');
            btnSubmit.classList.add('btn-secondary');
            btnSubmit.style.opacity = '0.65';
            btnSubmit.innerHTML = '<i class="fas fa-play fa-fw mr-2"></i> RUN';

            if (wrapperBtnSubmit) {
                wrapperBtnSubmit.style.cursor = 'not-allowed';
                wrapperBtnSubmit.title = 'É necessário voltar para a compilação atual para poder compilar.';
            }
            return;
        }

        if (btnSubmit.dataset.esgotado === "true") {
            btnSubmit.disabled = true;
            btnSubmit.style.pointerEvents = 'none';
            btnSubmit.classList.remove('btn-primary');
            btnSubmit.classList.add('btn-secondary');
            btnSubmit.style.opacity = '0.65';
            btnSubmit.innerHTML = '<i class="fas fa-lock fa-fw mr-2"></i> Limite Atingido';

            if (wrapperBtnSubmit) {
                wrapperBtnSubmit.style.cursor = 'not-allowed';
                wrapperBtnSubmit.title = 'Limite de tentativas atingido para este exercício.';
            }
            return;
        }

        const exercicioAtual = listaExercicios[indiceAtual];
        const exId = exercicioAtual ? exercicioAtual._id : '';
        const ultimoCodigo = exId ? mapaUltimoCodigoCompilado[exId] : null;
        const codigoAtual = editorCM ? editorCM.getValue() : '';

        if (ultimoCodigo !== undefined && ultimoCodigo !== null && codigoAtual === ultimoCodigo) {
            btnSubmit.disabled = true;
            btnSubmit.style.pointerEvents = 'none';
            btnSubmit.classList.remove('btn-primary');
            btnSubmit.classList.add('btn-secondary');
            btnSubmit.style.opacity = '0.65';
            const ultimoStatus = exId ? mapaUltimoStatusCompilado[exId] : null;
            btnSubmit.innerHTML = '<i class="fas fa-play fa-fw mr-2"></i> RUN';

            if (wrapperBtnSubmit) {
                wrapperBtnSubmit.style.cursor = 'not-allowed';
                wrapperBtnSubmit.title = ultimoStatus === 'Compilation Error'
                    ? 'Corrija o erro de compilação no editor para poder compilar novamente.'
                    : 'Altere seu código no editor para poder compilar novamente.';
            }
            return;
        }

        btnSubmit.disabled = false;
        btnSubmit.style.pointerEvents = 'auto';
        btnSubmit.classList.remove('btn-secondary');
        btnSubmit.classList.add('btn-primary');
        btnSubmit.style.cursor = 'pointer';
        btnSubmit.style.opacity = '1';
        btnSubmit.removeAttribute('title');
        btnSubmit.innerHTML = '<i class="fas fa-play fa-fw mr-2"></i> RUN';

        if (wrapperBtnSubmit) {
            wrapperBtnSubmit.style.cursor = 'default';
            wrapperBtnSubmit.removeAttribute('title');
        }
    }

    function extrairLinhaErroGCC(log) {
        if (!log) return null;
        const match = log.match(/:(\d+):(?:\d+:)?\s*(?:fatal\s+)?error:/i);
        return match ? parseInt(match[1], 10) : null;
    }

    if (customInputStdin) {
        customInputStdin.addEventListener('input', () => {
            atualizarEstadoBotaoTesteCustom();
        });
    }



    if (resultDiv) {
        resultDiv.addEventListener('click', (e) => {
            if (e.target && e.target.closest('#bloco-acao-ia, #btnAnalisarErroIA, #btnCancelarFilaIA, #painel-dica-didatica-ia, #aviso-cota-botao-ia')) {
                return;
            }
            removerDestaqueErro();
        });
    }

    if (resultTesteCustom) {
        resultTesteCustom.addEventListener('click', () => {
            removerDestaqueErro();
        });
    }

    if (btnExecutarTesteCustom) {
        btnExecutarTesteCustom.onclick = async () => {
            if (testeCustomEmAndamento) {
                if (typeof cancelarTesteCustomAtivo === 'function') cancelarTesteCustomAtivo();
                return;
            }
            if (timerBloqueado) return;
            const code = editorCM.getValue();
            const input = customInputStdin ? customInputStdin.value : '';
            const exercicioAtual = listaExercicios[indiceAtual];

            if (!code) {
                await pedirConfirmacaoAluno({
                    titulo: "Código Vazio",
                    mensagem: "Por favor, escreva algum código antes de testar.",
                    textoConfirmar: "OK",
                    corConfirmar: "btn-secondary",
                    somenteAviso: true
                });
                return;
            }

            const jobId = gerarJobIdLocal();
            let canceladoPeloAluno = false;

            testeCustomEmAndamento = true;
            btnExecutarTesteCustom.disabled = false;
            btnExecutarTesteCustom.style.pointerEvents = 'auto';
            btnExecutarTesteCustom.style.cursor = 'pointer';
            btnExecutarTesteCustom.style.opacity = '1';
            btnExecutarTesteCustom.classList.remove('btn-secondary');
            btnExecutarTesteCustom.classList.add('btn-outline-info', 'btn-run-validating');
            btnExecutarTesteCustom.title = 'Clique para parar';
            btnExecutarTesteCustom.setAttribute('aria-label', 'Validando - clique para parar');
            btnExecutarTesteCustom.innerHTML = '<span class="run-stop-spinner mr-2" aria-hidden="true"><span class="run-spin-ring"></span><span class="run-stop-square"></span></span><span class="run-label-validando">Validando</span><span class="run-label-parar">Parar</span>';

            const compileTimeoutMsTeste = 30000;
            const timeLimitMsTeste = (exercicioAtual && exercicioAtual.timeLimit && Number(exercicioAtual.timeLimit) > 0)
                ? Number(exercicioAtual.timeLimit)
                : 5000;
            const folgaSegurancaMsTeste = 15000;
            const timeoutRequisicaoMsTeste = compileTimeoutMsTeste + timeLimitMsTeste + folgaSegurancaMsTeste;

            const controllerTeste = new AbortController();
            const timerAbortTeste = setTimeout(() => controllerTeste.abort(), timeoutRequisicaoMsTeste);

            cancelarTesteCustomAtivo = () => {
                if (canceladoPeloAluno) return;
                canceladoPeloAluno = true;
                btnExecutarTesteCustom.disabled = true;
                btnExecutarTesteCustom.style.pointerEvents = 'none';
                btnExecutarTesteCustom.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i> Parando...';
                fetch(`/judge/cancel/${encodeURIComponent(jobId)}` + (ltiToken ? `?ltik=${ltiToken}` : ''), { method: 'POST' })
                    .catch(() => { })
                    .finally(() => {
                        setTimeout(() => {
                            try { controllerTeste.abort(); } catch { }
                        }, 400);
                    });
            };

            try {
                const res = await fetch('/judge/test-custom' + (ltiToken ? `?ltik=${ltiToken}` : ''), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    signal: controllerTeste.signal,
                    body: JSON.stringify({
                        code,
                        input,
                        exerciseId: exercicioAtual ? exercicioAtual._id : '',
                        activityId: activityId || 'preview',
                        mode: urlParams.get('mode') || undefined,
                        jobId
                    })
                });

                const data = await res.json();

                if (res.ok && data.status === 'cancelled') {
                    resultTesteCustom.innerHTML = '<div class="alert alert-secondary py-1 small mb-2"><i class="fas fa-ban mr-1"></i> Execução cancelada pelo aluno.</div>';
                } else if (res.ok && data.success) {
                    if (exercicioAtual) {
                        mapaUltimoTesteCustom[exercicioAtual._id] = { code, input };
                    }
                    let dicaCustomTexto = data.didacticHint || '';
                    const estaTruncadoCustom = (data.output && String(data.output).includes('256 KiB')) ||
                        (data.details && String(data.details).includes('256 KiB'));
                    if (estaTruncadoCustom && !dicaCustomTexto.includes('256 KiB')) {
                        const avisoTruncado = 'Saída truncada em 256 KiB: Seu programa imprimiu dados em excesso e atingiu o limite de exibição — verifique possíveis loops infinitos com comandos de impressão (printf).';
                        dicaCustomTexto = dicaCustomTexto ? `${avisoTruncado}\n\n${dicaCustomTexto}` : avisoTruncado;
                    }

                    let cardDica = '';
                    if (dicaCustomTexto) {
                        cardDica = `
                            <div class="alert alert-warning py-2 px-3 mb-2 border-warning shadow-sm text-dark">
                                <i class="fas fa-lightbulb text-warning mr-1"></i> <strong>Dica de possível problema:</strong> ${escapeHtml(dicaCustomTexto)}
                            </div>
                        `;
                    }

                    if (data.status === 'Success') {
                        resultTesteCustom.innerHTML = `
                            <div class="alert alert-light border p-2 mb-2 small shadow-sm">
                                ${cardDica}
                                <div class="d-flex justify-content-between align-items-center mb-1">
                                     <span class="badge badge-success font-weight-bold">Saída Gerada:</span>
                                    <small class="text-muted">${formatarTempoExecucao(data.executionTime)}</small>
                                </div>
                                <pre class="bg-dark text-white p-2 rounded mb-0 pre-io">${escapeHtml(data.output) || '<em>(Sem saída gerada)</em>'}</pre>
                            </div>
                        `;
                    } else if (data.status === 'Compilation Error') {
                        const numLinha = extrairLinhaErroGCC(data.details);
                        if (numLinha) destacarLinhaNoEditor(numLinha);

                        resultTesteCustom.innerHTML = `
                            <div class="alert alert-warning p-2 mb-2 small">
                                ${cardDica}
                                <strong>Erro de Compilação:</strong><br>
                                <pre class="bg-dark text-white p-1 mt-1 rounded mb-0 pre-io">${escapeHtml(data.details)}</pre>
                            </div>
                        `;
                    } else {
                        let detalheMsg = data.details || 'Falha na execução.';
                        if (detalheMsg.includes('HTTP-Code') || detalheMsg.includes('apiVersion') || detalheMsg.includes('{"kind"') || detalheMsg.includes('Kubernetes')) {
                            detalheMsg = 'O ambiente de compilação está temporariamente indisponível ou reiniciando no servidor. Tente novamente em instantes.';
                        }
                        resultTesteCustom.innerHTML = `
                            <div class="alert alert-danger p-2 mb-2 small">
                                ${cardDica}
                                <strong>${escapeHtml(data.status)}:</strong> ${escapeHtml(detalheMsg)}
                            </div>
                        `;
                    }
                } else {
                    resultTesteCustom.innerHTML = renderizarAlertaErroServidor(data, 'Erro no teste.', 'small mb-2');
                }
            } catch (errTeste) {
                if (errTeste && errTeste.name === 'AbortError' && canceladoPeloAluno) {
                    resultTesteCustom.innerHTML = '<div class="alert alert-secondary py-1 small mb-2"><i class="fas fa-ban mr-1"></i> Execução cancelada pelo aluno.</div>';
                } else {
                    const msgErroTeste = errTeste && errTeste.name === 'AbortError'
                        ? 'O processamento do teste demorou mais que o esperado para responder. Tente novamente.'
                        : 'Erro de conexão ao executar teste.';
                    resultTesteCustom.innerHTML = `<div class="alert alert-danger py-1 small mb-2">${msgErroTeste}</div>`;
                }
            } finally {
                clearTimeout(timerAbortTeste);
                testeCustomEmAndamento = false;
                cancelarTesteCustomAtivo = null;
                btnExecutarTesteCustom.classList.remove('btn-run-validating');
                btnExecutarTesteCustom.removeAttribute('aria-label');
                atualizarEstadoBotaoTesteCustom();
            }
        };
    }

    if (btnSubmit) {
        btnSubmit.onclick = async () => {
            if (submissaoEmAndamento) {
                if (typeof cancelarSubmissaoAtiva === 'function') cancelarSubmissaoAtiva();
                return;
            }
            if (timerBloqueado) return;
            if (indiceSubmissaoAtiva !== -1) {
                await pedirConfirmacaoAluno({
                    titulo: "Submissão em Consulta",
                    mensagem: "É necessário voltar ao rascunho atual para poder compilar uma nova versão.",
                    textoConfirmar: "Entendido",
                    corConfirmar: "btn-secondary",
                    somenteAviso: true
                });
                return;
            }

            if (btnSubmit.dataset.esgotado === "true") return;

            const code = editorCM.getValue();
            const exercicioAtual = listaExercicios[indiceAtual];

            if (!exercicioAtual) return;

            rascunhosSessao[exercicioAtual._id] = code;
            if (timerSalvarServidor) {
                clearTimeout(timerSalvarServidor);
                timerSalvarServidor = null;
            }
            temAlteracaoPendenteServidor = false;

            tokenCompilacaoEmAndamentoIA = null;
            exercicioCompilacaoEmAndamentoIA = null;
            limparTimerReabilitarDicaCancelada(exercicioAtual._id);
            cancelarEsperaFilaIA(true, true);

            const jobId = gerarJobIdLocal();
            let canceladoPeloAluno = false;

            submissaoEmAndamento = true;
            btnSubmit.disabled = false;
            btnSubmit.style.pointerEvents = 'auto';
            btnSubmit.style.cursor = 'pointer';
            btnSubmit.style.opacity = '1';
            btnSubmit.classList.remove('btn-secondary');
            btnSubmit.classList.add('btn-primary', 'btn-run-validating');
            btnSubmit.title = 'Clique para parar';
            btnSubmit.setAttribute('aria-label', 'Validando - clique para parar');
            btnSubmit.innerHTML = '<span class="run-stop-spinner mr-2" aria-hidden="true"><span class="run-spin-ring"></span><span class="run-stop-square"></span></span><span class="run-label-validando">Validando</span><span class="run-label-parar">Parar</span>';

            const compileTimeoutMs = 30000;
            const timeLimitMs = (exercicioAtual && exercicioAtual.timeLimit && Number(exercicioAtual.timeLimit) > 0)
                ? Number(exercicioAtual.timeLimit)
                : 5000;
            const folgaSegurancaMs = 15000;
            const timeoutRequisicaoMs = compileTimeoutMs + timeLimitMs + folgaSegurancaMs;

            const controllerSubmit = new AbortController();
            const timerAbortSubmit = setTimeout(() => controllerSubmit.abort(), timeoutRequisicaoMs);

            cancelarSubmissaoAtiva = () => {
                if (canceladoPeloAluno) return;
                canceladoPeloAluno = true;
                btnSubmit.disabled = true;
                btnSubmit.style.pointerEvents = 'none';
                btnSubmit.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i> Parando...';
                fetch(`/judge/cancel/${encodeURIComponent(jobId)}` + (ltiToken ? `?ltik=${ltiToken}` : ''), { method: 'POST' })
                    .catch(() => { })
                    .finally(() => {
                        setTimeout(() => {
                            try { controllerSubmit.abort(); } catch { }
                        }, 400);
                    });
            };

            try {
                const url = '/judge/submit' + (ltiToken ? `?ltik=${ltiToken}` : '');
                const res = await fetch(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    signal: controllerSubmit.signal,
                    body: JSON.stringify({
                        code,
                        activityId: activityId || 'preview',
                        listId,
                        exerciseId: exercicioAtual._id,
                        mode: urlParams.get('mode') || undefined,
                        jobId
                    })
                });

                const data = await res.json();

                if (res.ok && data.status === 'cancelled') {
                    resultDiv.innerHTML = '<div class="alert alert-secondary py-2"><i class="fas fa-ban mr-2"></i> Execução cancelada pelo aluno.</div>';
                } else if (res.ok) {
                    atualizarStatusAutoSave('servidor');
                    if (exercicioAtual) {
                        mapaUltimoCodigoCompilado[exercicioAtual._id] = code;
                        mapaUltimoStatusCompilado[exercicioAtual._id] = data.status;
                        if (data.status === 'Accepted') {
                            delete mapaTokenCompilacaoIA[String(exercicioAtual._id)];
                        } else {
                            mapaTokenCompilacaoIA[String(exercicioAtual._id)] = data.compileUnlockToken || 'unlocked';
                        }
                    }
                    renderizarFeedbackJuiz(data);

                    if (exercicioAtual && data.status) {
                        const exIdStr = String(exercicioAtual._id);
                        if (data.status === 'Accepted') {
                            mapaStatusQuestoes[exIdStr] = 'accepted';
                        } else if (data.status === 'Accepted with Warnings') {
                            if (mapaStatusQuestoes[exIdStr] !== 'accepted') {
                                mapaStatusQuestoes[exIdStr] = 'warning';
                            }
                        } else if (mapaStatusQuestoes[exIdStr] !== 'accepted' && mapaStatusQuestoes[exIdStr] !== 'warning') {
                            mapaStatusQuestoes[exIdStr] = 'wrong';
                        }
                        montarNavegacaoMoodle();
                    }

                    await carregarHistoricoSubmissoesExercicio(exercicioAtual._id);
                    await atualizarRankingEStatus();
                } else {
                    // Só trava o botão como "Compilado" se o servidor avisar que o código já era idêntico ao último envio;
                    // em erros 429/500/rede, mantém o botão liberado para o usuário poder tentar novamente sem recarregar a página.
                    if (exercicioAtual && res.status === 400 && data?.error?.includes('Altere seu código')) {
                        mapaUltimoCodigoCompilado[exercicioAtual._id] = code;
                    }
                    resultDiv.innerHTML = renderizarAlertaErroServidor(data, 'Erro ao processar submissão.');

                    await atualizarRankingEStatus();
                }
            } catch (err) {
                if (err && err.name === 'AbortError' && canceladoPeloAluno) {
                    resultDiv.innerHTML = '<div class="alert alert-secondary py-2"><i class="fas fa-ban mr-2"></i> Execução cancelada pelo aluno.</div>';
                } else {
                    const msgErro = err && err.name === 'AbortError'
                        ? 'O processamento da submissão demorou mais que o esperado para responder. Tente clicar em Compilar novamente.'
                        : 'Erro de conexão com o servidor.';
                    resultDiv.innerHTML = `<div class="alert alert-danger py-2">${msgErro}</div>`;
                }
            } finally {
                clearTimeout(timerAbortSubmit);
                submissaoEmAndamento = false;
                cancelarSubmissaoAtiva = null;
                btnSubmit.classList.remove('btn-run-validating');
                btnSubmit.removeAttribute('aria-label');
                atualizarEstadoBotaoCompilar();
            }
        };
    }

    if (btnRestaurarCodigo) {
        btnRestaurarCodigo.onclick = async () => {
            if (timerBloqueado) return;
            const exercicioAtual = listaExercicios[indiceAtual];
            if (!exercicioAtual) return;

            if (indiceSubmissaoAtiva !== -1) {
                const confirmar = await pedirConfirmacaoAluno({
                    titulo: "Recuperar Submissão",
                    mensagem: `Deseja substituir seu Rascunho Atual pelo código do <strong>Envio ${indiceSubmissaoAtiva + 1}</strong>?`,
                    textoConfirmar: "Substituir",
                    corConfirmar: "btn-primary"
                });
                if (!confirmar) return;

                const codigoSubmissao = editorCM.getValue();
                rascunhosSessao[exercicioAtual._id] = codigoSubmissao;
                indiceSubmissaoAtiva = -1;
                atualizarBotoesHistorico();
                aplicarCadeadosNoEditor(exercicioAtual);
                atualizarEstadoBotaoCompilar();
                atualizarEstadoBotaoTesteCustom();
                removerDestaqueErro();
                posicionarCursorAposAspas();
                temAlteracaoPendenteServidor = true;
                flushAutoSave(exercicioAtual._id, codigoSubmissao);
                return;
            }

            const modoEx = obterModoExercicio(exercicioAtual);
            const msgConfirmRestaurar = modoEx === 'function'
                ? "Deseja realmente restaurar para o esqueleto inicial da função?"
                : (modoEx === 'main_custom'
                    ? "Deseja realmente restaurar para o código-base inicial do exercício?"
                    : "Deseja realmente restaurar para a estrutura inicial main()?");

            const confirmar = await pedirConfirmacaoAluno({
                titulo: "Restaurar Código",
                mensagem: msgConfirmRestaurar,
                textoConfirmar: "Restaurar",
                corConfirmar: "btn-warning text-dark"
            });
            if (!confirmar) return;

            const codigoInicialModo = gerarCodigoInicialExercicio(exercicioAtual);
            setCodigoNoEditor(codigoInicialModo, exercicioAtual);
            rascunhosSessao[exercicioAtual._id] = codigoInicialModo;
            indiceSubmissaoAtiva = -1;
            atualizarBotoesHistorico();

            removerDestaqueErro();
            posicionarCursorAposAspas();
            temAlteracaoPendenteServidor = true;
            flushAutoSave(exercicioAtual._id, codigoInicialModo);
        };
    }

    // =========================================================================
    // 6. Ranking, Histórico, Cronômetro, Navegação e Inicialização
    // =========================================================================
    function montarNavegacaoMoodle() {
        if (!navContainer) return;
        navContainer.innerHTML = '';
        if (navContainerMini) navContainerMini.innerHTML = '';

        listaExercicios.forEach((ex, index) => {
            const box = document.createElement('a');
            box.href = '#';

            const status = mapaStatusQuestoes[String(ex._id)];
            let statusClass = '';
            if (status === 'accepted') statusClass = 'status-accepted';
            else if (status === 'warning') statusClass = 'status-warning';
            else if (status === 'wrong') statusClass = 'status-wrong';

            box.className = `moodle-nav-box ${index === indiceAtual ? 'active' : ''} ${statusClass}`;
            box.innerHTML = `
                <span>${index + 1}</span>
                <div class="status-strip"></div>
            `;

            box.onclick = (e) => {
                e.preventDefault();
                if (timerBloqueado) return;
                selecionarQuestao(index);
            };

            navContainer.appendChild(box);

            if (navContainerMini) {
                const miniBox = document.createElement('a');
                miniBox.href = '#';
                miniBox.className = `moodle-nav-box mini-nav-box ${index === indiceAtual ? 'active' : ''} ${statusClass}`;
                miniBox.title = `Questão ${index + 1}: ${ex.title || ''}`;
                miniBox.innerHTML = `
                    <span>${index + 1}</span>
                    <div class="status-strip"></div>
                `;
                miniBox.onclick = (e) => {
                    e.preventDefault();
                    if (timerBloqueado) return;
                    selecionarQuestao(index);
                };
                navContainerMini.appendChild(miniBox);
            }
        });
    }

    function renderizarRankingAlunoPorExercicio() {
        if (!selectAlunoExRanking || !tbodyAlunoRankingEx) return;
        const exId = selectAlunoExRanking.value;
        const dadosEx = mapaRankingsPorExercicio[exId];

        tbodyAlunoRankingEx.innerHTML = '';

        if (!dadosEx || !dadosEx.ranking || dadosEx.ranking.length === 0) {
            tbodyAlunoRankingEx.innerHTML = '<tr><td colspan="3" class="text-center text-muted py-3">Nenhum aluno acertou este exercício ainda.</td></tr>';
            return;
        }

        dadosEx.ranking.forEach((aluno, idx) => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="font-weight-bold">${idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : idx + 1))}</td>
                <td>${escapeHtml(aluno.userName)}</td>
                <td class="text-right font-weight-bold text-secondary">${formatarTempoExecucao(aluno.executionTime)}</td>
            `;
            tbodyAlunoRankingEx.appendChild(tr);
        });
    }

    function atualizarBotoesHistorico() {
        if (!navHistoricoSubmissoes) return;
        const total = listaSubmissoesMeta.length;

        if (timerBloqueado) {
            editorCM.setOption('readOnly', true);
            atualizarEstadoBotaoCompilar();
            return;
        }

        const exAtual = listaExercicios[indiceAtual];
        const labelRestaurar = obterLabelRestaurarPorModo(exAtual);

        const elStatusAutoSave = $('statusAutoSave');
        if (total === 0) {
            navHistoricoSubmissoes.style.display = 'none';
            if (elStatusAutoSave) elStatusAutoSave.style.display = 'inline-flex';
            editorCM.setOption('readOnly', false);
            if (btnRestaurarCodigo) {
                btnRestaurarCodigo.innerHTML = `<i class="fas fa-undo-alt mr-1"></i> ${labelRestaurar}`;
                btnRestaurarCodigo.className = 'btn btn-sm btn-outline-secondary py-1 px-3 font-weight-bold shadow-sm';
                btnRestaurarCodigo.title = 'Voltar ao código padrão inicial';
            }
            atualizarEstadoBotaoCompilar();
            return;
        }

        navHistoricoSubmissoes.style.display = 'inline-flex';

        if (indiceSubmissaoAtiva === -1) {
            if (elStatusAutoSave) elStatusAutoSave.style.display = 'inline-flex';
            editorCM.setOption('readOnly', false);

            labelHistoricoSub.innerHTML = '<span class="text-dark"><i class="fas fa-pencil-alt mr-1 text-primary"></i> Rascunho Atual</span>';
            btnSubProximo.disabled = true;
            btnSubProximo.className = 'btn btn-outline-secondary px-2 font-weight-bold disabled';
            if (btnSubIrAtual) {
                btnSubIrAtual.disabled = true;
                btnSubIrAtual.className = 'btn btn-outline-secondary px-2 font-weight-bold disabled';
            }
            if (btnIrSubmissaoAvaliada) {
                btnIrSubmissaoAvaliada.classList.remove('ativo');
            }
            btnSubAnterior.disabled = false;
            btnSubAnterior.className = 'btn btn-outline-primary px-2 font-weight-bold';

            if (btnRestaurarCodigo) {
                btnRestaurarCodigo.innerHTML = `<i class="fas fa-undo-alt mr-1"></i> ${labelRestaurar}`;
                btnRestaurarCodigo.className = 'btn btn-sm btn-outline-secondary py-1 px-3 font-weight-bold shadow-sm';
                btnRestaurarCodigo.title = 'Voltar ao código padrão inicial';
            }
        } else {
            if (elStatusAutoSave) elStatusAutoSave.style.display = 'none';
            editorCM.setOption('readOnly', true);

            const sub = listaSubmissoesMeta[indiceSubmissaoAtiva];
            const ehAvaliada = Boolean(
                sub?.isGradedSubmission ||
                (avaliacaoProfessorAtual?.gradedSubmissionId && String(sub?._id) === String(avaliacaoProfessorAtual.gradedSubmissionId))
            );
            const ehAvisoQualidadeSub = sub.status === 'Accepted with Warnings';
            const badgeCor = sub.isAccepted ? 'text-success' : (ehAvisoQualidadeSub ? 'text-warning' : 'text-danger');
            const iconStatus = sub.isAccepted ? 'fa-check-circle' : (ehAvisoQualidadeSub ? 'fa-exclamation-triangle' : 'fa-times-circle');

            if (ehAvaliada) {
                labelHistoricoSub.innerHTML = `<span class="text-success"><i class="fas fa-award mr-1"></i> Avaliada (${indiceSubmissaoAtiva + 1}/${total})</span>`;
            } else {
                labelHistoricoSub.innerHTML = `<span class="${badgeCor}"><i class="fas ${iconStatus} mr-1"></i> Envio ${indiceSubmissaoAtiva + 1}/${total}</span>`;
            }

            if (btnIrSubmissaoAvaliada) {
                btnIrSubmissaoAvaliada.classList.toggle('ativo', ehAvaliada);
            }

            btnSubAnterior.disabled = (indiceSubmissaoAtiva === 0);
            btnSubAnterior.className = `btn ${indiceSubmissaoAtiva === 0 ? 'btn-outline-secondary disabled' : 'btn-outline-primary'} px-2 font-weight-bold`;

            btnSubProximo.disabled = false;
            btnSubProximo.className = 'btn btn-outline-primary px-2 font-weight-bold';
            if (btnSubIrAtual) {
                btnSubIrAtual.disabled = false;
                btnSubIrAtual.className = 'btn btn-outline-primary px-2 font-weight-bold';
            }

            if (btnRestaurarCodigo) {
                btnRestaurarCodigo.innerHTML = '<i class="fas fa-file-import mr-1"></i> Usar este código no Rascunho';
                btnRestaurarCodigo.className = 'btn btn-sm btn-outline-primary py-1 px-3 font-weight-bold shadow-sm';
                btnRestaurarCodigo.title = 'Substituir seu rascunho atual por este código para continuar programando';
            }
        }

        atualizarEstadoBotaoCompilar();
    }

    async function checarTimerAtividade() {
        if (!activityId || activityId === 'preview' || urlParams.get('mode') === 'preview') return;

        try {
            const modeQuery = urlParams.get('mode') ? `&mode=${urlParams.get('mode')}` : '';
            const res = await fetch(`/judge/atividade/timer-status?activityId=${activityId}${modeQuery}` + (ltiToken ? `&ltik=${ltiToken}` : ''));
            const data = await res.json();

            if (!data.success || !data.hasTimeLimit) return;

            if (!data.started) {
                timerBloqueado = true;
                const spanMinutos = $('modal-tempo-limite-minutos');
                if (spanMinutos) spanMinutos.innerText = data.timeLimitMinutes;

                if (btnSubmit) btnSubmit.disabled = true;
                editorCM.setOption('readOnly', true);

                $('conteudo-principal-aluno')?.classList.add('conteudo-bloqueado-esfumacado');

                window.jQuery('#modalConfirmarInicioTempo').modal('show');
            } else {
                timerBloqueado = false;
                iniciarContagemRegressiva(data.expiresAt, data.serverTime);
            }
        } catch (e) {
            console.error("Erro ao verificar tempo da atividade:", e);
        }
    }

    if (btnConfirmarInicio) {
        btnConfirmarInicio.onclick = async () => {
            btnConfirmarInicio.disabled = true;
            btnConfirmarInicio.innerText = "Iniciando...";

            try {
                const res = await fetch(`/judge/atividade/iniciar-timer` + (ltiToken ? `?ltik=${ltiToken}` : ''), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ activityId })
                });
                const data = await res.json();
                if (res.ok && data.success) {
                    window.jQuery('#modalConfirmarInicioTempo').modal('hide');

                    timerBloqueado = false;
                    $('conteudo-principal-aluno')?.classList.remove('conteudo-bloqueado-esfumacado');

                    editorCM.setOption('readOnly', false);
                    await carregarLista();
                    atualizarEstadoBotaoCompilar();
                    posicionarCursorAposAspas();
                    iniciarContagemRegressiva(data.expiresAt, data.serverTime);
                } else {
                    await pedirConfirmacaoAluno({
                        titulo: "Aviso",
                        mensagem: data.error || "Erro ao iniciar contagem de tempo.",
                        textoConfirmar: "OK",
                        corConfirmar: "btn-secondary",
                        somenteAviso: true
                    });
                    btnConfirmarInicio.disabled = false;
                    btnConfirmarInicio.innerText = "Iniciar Atividade";
                }
            } catch (err) {
                await pedirConfirmacaoAluno({
                    titulo: "Falha de Conexão",
                    mensagem: "Não foi possível conectar ao servidor para iniciar o tempo.",
                    textoConfirmar: "OK",
                    corConfirmar: "btn-secondary",
                    somenteAviso: true
                });
                btnConfirmarInicio.disabled = false;
                btnConfirmarInicio.innerText = "Iniciar Atividade";
            }
        };
    }

    function iniciarContagemRegressiva(expiresAtIso, serverTimeMs) {
        if (!badgeCronometro || !valCronometro) return;
        badgeCronometro.style.display = 'inline-block';

        const expiresAt = new Date(expiresAtIso).getTime();
        const delta = (serverTimeMs || Date.now()) - Date.now();

        if (intervaloTimer) clearInterval(intervaloTimer);

        intervaloTimer = setInterval(async () => {
            const agoraServidor = Date.now() + delta;
            const restanteMs = expiresAt - agoraServidor;

            if (restanteMs <= 0) {
                clearInterval(intervaloTimer);
                intervaloTimer = null;
                timerBloqueado = true;

                valCronometro.innerText = "00:00:00";
                badgeCronometro.className = "badge badge-danger p-2 mr-3 font-weight-bold";
                editorCM.setOption('readOnly', true);

                if (btnSubmit) {
                    btnSubmit.disabled = true;
                    btnSubmit.dataset.esgotado = "true";
                }
                atualizarEstadoBotaoCompilar();

                if (!modalConfirmandoAtivo) {
                    await pedirConfirmacaoAluno({
                        titulo: "Atividade Encerrada",
                        mensagem: "O tempo limite para realização desta atividade encerrou! As submissões foram finalizadas.",
                        textoConfirmar: "Entendido",
                        corConfirmar: "btn-danger",
                        somenteAviso: true
                    });
                }
                return;
            }

            const horas = Math.floor(restanteMs / 3600000);
            const minutos = Math.floor((restanteMs % 3600000) / 60000);
            const segundos = Math.floor((restanteMs % 60000) / 1000);

            valCronometro.innerText = `${horas.toString().padStart(2, '0')}:${minutos.toString().padStart(2, '0')}:${segundos.toString().padStart(2, '0')}`;
        }, 1000);
    }

    async function carregarLista() {
        try {
            let query = '';
            if (exerciseIdParam) {
                query = `exerciseId=${exerciseIdParam}`;
            } else if (listId) {
                query = `listId=${listId}`;
            } else {
                query = `activityId=${activityId}`;
            }

            const res = await fetch(`/judge/atividade/exercicios?${query}` + (ltiToken ? `&ltik=${ltiToken}` : ''));
            const data = await res.json();

            if (res.ok && data.success) {
                const limitAtivo = !!data.aiLimitHintsEnabled;
                configIaAtividade = {
                    aiSyntaxHints: !!data.aiSyntaxHints,
                    aiLogicHints: !!data.aiLogicHints,
                    aiLimitHintsEnabled: limitAtivo,
                    aiMaxHintsPerExercise: (limitAtivo && typeof data.aiMaxHintsPerExercise === 'number' && data.aiMaxHintsPerExercise > 0)
                        ? data.aiMaxHintsPerExercise
                        : null
                };
                if (data.aiHintsUsedByExercise && typeof data.aiHintsUsedByExercise === 'object') {
                    mapaDicasUsadasPorExercicio = { ...data.aiHintsUsedByExercise };
                }
                if (configIaAtividade.aiSyntaxHints || configIaAtividade.aiLogicHints) {
                    verificarCotaParaBotaoIA();
                    if (!intervaloStatusIaAluno) {
                        intervaloStatusIaAluno = setInterval(verificarCotaParaBotaoIA, 60000);
                    }
                }
                enableSyntaxGuideAtividade = data.enableSyntaxGuide !== false;
                useGradingSystemAtividade = Boolean(data.useGradingSystem);
                if (window.SyntaxGuideData && typeof window.SyntaxGuideData.normalizarLinguagem === 'function') {
                    linguagemAtivaGuia = window.SyntaxGuideData.normalizarLinguagem(data.language || (data.lista && data.lista.language) || 'c');
                }
                atualizarVisibilidadeGuiaEstruturas();
                atualizarBotaoAnaliseIA();
                if (data.professorAiWarmth && typeof data.professorAiWarmth === 'object') {
                    professorAiWarmthBase = {
                        max: data.professorAiWarmth.max,
                        isLinkedList: !!data.professorAiWarmth.isLinkedList
                    };
                    mapaTempIaProfessorPorExercicio = (data.professorAiWarmth.currentByExercise && typeof data.professorAiWarmth.currentByExercise === 'object')
                        ? { ...data.professorAiWarmth.currentByExercise }
                        : {};
                    notificarTempIaProfessor();
                } else {
                    professorAiWarmthBase = null;
                    mapaTempIaProfessorPorExercicio = {};
                }
            }

            if (res.ok && data.success && data.lista && data.lista.exercises.length > 0) {
                listaExercicios = data.lista.exercises;
                montarNavegacaoMoodle();
                await selecionarQuestao(0);
                notificarTempIaProfessor();
            }
        } catch (err) {
            console.error("Erro ao carregar lista de exercícios:", err);
        }
    }

    async function atualizarRankingEStatus() {
        const exercicioAtual = listaExercicios[indiceAtual];
        const exId = exercicioAtual ? exercicioAtual._id : (exerciseIdParam || '');

        try {
            const listParam = listId ? `&listId=${listId}` : '';
            const res = await fetch(`/judge/ranking?activityId=${activityId || 'preview'}&exerciseId=${exId}${listParam}` + (ltiToken ? `&ltik=${ltiToken}` : ''));
            const data = await res.json();

            if (!data.success) return;

            if (data.statusMeusExercicios && Object.keys(data.statusMeusExercicios).length > 0) {
                mapaStatusQuestoes = { ...mapaStatusQuestoes, ...data.statusMeusExercicios };
            }
            mapaRankingsPorExercicio = data.rankingPorExercicio || {};

            const bodyDepuracao = $('body-depuracao-livre');
            const boxBloqueada = $('box-depuracao-bloqueada');
            const badgeDepuracao = $('badge-status-depuracao');

            if (data.isEvaluative && !exerciseIdParam) {
                if (bodyDepuracao) bodyDepuracao.style.display = 'none';
                if (boxBloqueada) boxBloqueada.style.display = 'block';
                if (badgeDepuracao) badgeDepuracao.style.display = 'inline-block';

                if (badgeTentativas && contadorTentativas) {
                    badgeTentativas.style.display = 'inline-block';
                    const tentativasFeitas = data.minhasTentativasEx || 0;
                    const limiteMax = data.maxAttempts || 3;

                    const tentativasExibidas = Math.min(tentativasFeitas, limiteMax);
                    contadorTentativas.innerText = `${tentativasExibidas} / ${limiteMax}`;

                    if (tentativasFeitas >= limiteMax) {
                        badgeTentativas.className = "badge badge-danger p-2 mr-3 font-weight-bold";
                        badgeTentativas.innerHTML = `<i class="fas fa-ban mr-1"></i> Tentativas: ${limiteMax} / ${limiteMax}`;
                        if (btnSubmit) {
                            btnSubmit.dataset.esgotado = "true";
                        }
                    } else {
                        badgeTentativas.className = "badge badge-light border text-muted p-2 mr-3 font-weight-bold";
                        badgeTentativas.innerHTML = `<i class="fas fa-history mr-1"></i> Tentativas: <span id="contador-tentativas">${tentativasExibidas} / ${limiteMax}</span>`;
                        if (btnSubmit) {
                            btnSubmit.dataset.esgotado = "false";
                        }
                    }
                }
            } else {
                if (bodyDepuracao) bodyDepuracao.style.display = 'block';
                if (boxBloqueada) boxBloqueada.style.display = 'none';
                if (badgeDepuracao) badgeDepuracao.style.display = 'none';

                if (badgeTentativas) badgeTentativas.style.display = 'none';
                if (btnSubmit) {
                    btnSubmit.dataset.esgotado = "false";
                }
            }

            atualizarEstadoBotaoCompilar();

            if (data.exercicio.minhaPosicao) {
                rankPos.className = "badge badge-success p-2 font-weight-bold";
                rankPos.innerText = `#${data.exercicio.minhaPosicao} de ${data.exercicio.totalResolvidos}`;
                rankTempo.innerText = `Seu melhor tempo: ${formatarTempoExecucao(data.exercicio.meuTempo)}`;
            } else {
                rankPos.className = "badge badge-secondary p-2 font-weight-bold";
                rankPos.innerText = "Pendente";
                rankTempo.innerText = "Você ainda não acertou esta questão.";
            }

            if (data.exercicio.primeiroLugar) {
                rankLiderNome.innerText = data.exercicio.primeiroLugar.userName;
                rankLiderTempo.innerText = `Tempo: ${formatarTempoExecucao(data.exercicio.primeiroLugar.executionTime)}`;
            } else {
                rankLiderNome.innerText = "Nenhum aluno ainda";
                rankLiderTempo.innerText = "-";
            }

            if (containerTop3 && data.geral && data.geral.rankingCompleto) {
                const rankingCompleto = data.geral.rankingCompleto;
                const totalAlunos = data.geral.totalAlunos || rankingCompleto.length;
                const minhaPos = data.geral.minhaPosicaoGeral;

                if (badgeMinhaPos) {
                    if (minhaPos) {
                        badgeMinhaPos.className = "badge badge-primary p-1 font-weight-bold";
                        badgeMinhaPos.innerText = `Posição: #${minhaPos} de ${totalAlunos}`;
                    } else {
                        badgeMinhaPos.className = "badge badge-light border text-muted p-1 font-weight-bold";
                        badgeMinhaPos.innerText = "Posição: -";
                    }
                }

                if (labelPosMinimalista) {
                    labelPosMinimalista.innerText = minhaPos ? `#${minhaPos}` : '#-';
                }
                if (btnTrofeuMinimalista) {
                    btnTrofeuMinimalista.title = minhaPos
                        ? `Sua Posição Geral: #${minhaPos} de ${totalAlunos} (Clique para ver a classificação)`
                        : 'Sua Posição Geral: Pendente (Clique para ver a classificação)';
                }

                containerTop3.innerHTML = '';

                if (rankingCompleto.length === 0) {
                    containerTop3.innerHTML = '<div class="text-center text-muted small py-2">Nenhum acerto registrado.</div>';
                } else {
                    const medalhas = ['🥇', '🥈', '🥉'];
                    const top3 = rankingCompleto.slice(0, 3);

                    top3.forEach((aluno, idx) => {
                        const isEu = (minhaPos === idx + 1);
                        const item = document.createElement('div');
                        item.className = `d-flex justify-content-between align-items-center py-1 border-bottom small ${isEu ? 'bg-light font-weight-bold rounded px-1' : ''}`;
                        item.innerHTML = `
                            <div class="text-truncate mr-2" style="max-width: 140px;">
                                <span class="mr-1">${medalhas[idx]}</span>
                                <span class="${isEu ? 'text-primary' : 'text-dark'}">${escapeHtml(aluno.userName)} ${isEu ? '(Você)' : ''}</span>
                            </div>
                            <div class="text-right text-nowrap">
                                <span class="badge badge-info mr-1">${aluno.totalResolvidos} ex</span>
                                <span class="text-muted font-weight-normal">${aluno.totalResolvidos > 0 ? formatarTempoExecucao(aluno.tempoTotalMs) : '-'}</span>
                            </div>
                        `;
                        containerTop3.appendChild(item);
                    });
                }

                if (boxMinhaPosDestaque && labelMinhaPosGeral) {
                    if (minhaPos && minhaPos > 3) {
                        boxMinhaPosDestaque.style.display = 'block';
                        labelMinhaPosGeral.innerText = `#${minhaPos} de ${totalAlunos}`;
                    } else {
                        boxMinhaPosDestaque.style.display = 'none';
                    }
                }
            }

            if (tbodyModalRanking && data.geral && data.geral.rankingCompleto) {
                tbodyModalRanking.innerHTML = '';
                if (data.geral.rankingCompleto.length === 0) {
                    tbodyModalRanking.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-3">Nenhum envio registrado.</td></tr>';
                } else {
                    data.geral.rankingCompleto.forEach((aluno, idx) => {
                        const tr = document.createElement('tr');
                        tr.innerHTML = `
                            <td class="font-weight-bold">${idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : idx + 1))}</td>
                            <td>${escapeHtml(aluno.userName)}</td>
                            <td class="text-center"><span class="badge badge-info">${aluno.totalResolvidos}</span></td>
                            <td class="text-right text-muted">${aluno.totalResolvidos > 0 ? formatarTempoExecucao(aluno.tempoTotalMs) : '-'}</td>
                        `;
                        tbodyModalRanking.appendChild(tr);
                    });
                }
            }

            if (selectAlunoExRanking) {
                selectAlunoExRanking.innerHTML = '';
                listaExercicios.forEach((ex, idx) => {
                    const opt = document.createElement('option');
                    opt.value = ex._id;
                    opt.innerText = `Exercício ${idx + 1}: ${ex.title}`;
                    if (String(ex._id) === String(exId)) opt.selected = true;
                    selectAlunoExRanking.appendChild(opt);
                });

                selectAlunoExRanking.onchange = renderizarRankingAlunoPorExercicio;
                renderizarRankingAlunoPorExercicio();
            }

            montarNavegacaoMoodle();
        } catch (e) {
            console.error("Erro ao atualizar ranking:", e);
        }
    }

    function validarRascunhoCompativelComExercicio(codigo, ex) {
        if (!codigo || !String(codigo).trim()) return false;
        const { valido } = obterIndicesLinhasTravadas(codigo, ex);
        return valido;
    }

    async function carregarRascunho(exerciseId) {
        const exObj = listaExercicios.find(e => String(e._id) === String(exerciseId)) || listaExercicios[indiceAtual];
        const codigoBaseModo = gerarCodigoInicialExercicio(exObj);

        if (rascunhosSessao[exerciseId] !== undefined) {
            if (validarRascunhoCompativelComExercicio(rascunhosSessao[exerciseId], exObj)) {
                setCodigoNoEditor(rascunhosSessao[exerciseId], exObj);
                return;
            }
            delete rascunhosSessao[exerciseId];
        }

        // Busca o rascunho diretamente do servidor (MinIO), isolado pelo userId autenticado
        try {
            const res = await fetch(`/judge/get-draft?activityId=${activityId || 'preview'}&exerciseId=${exerciseId}` + (ltiToken ? `&ltik=${ltiToken}` : ''));
            const data = await res.json();
            const codigoServidorBruto = res.ok ? data.code : null;
            const codigoServidor = (codigoServidorBruto && validarRascunhoCompativelComExercicio(codigoServidorBruto, exObj))
                ? codigoServidorBruto
                : null;

            if (codigoServidor) {
                setCodigoNoEditor(codigoServidor, exObj);
                rascunhosSessao[exerciseId] = codigoServidor;
                atualizarStatusAutoSave('servidor');
            } else {
                setCodigoNoEditor(codigoBaseModo, exObj);
                rascunhosSessao[exerciseId] = codigoBaseModo;
                atualizarStatusAutoSave('limpar');
            }
        } catch {
            setCodigoNoEditor(codigoBaseModo, exObj);
            rascunhosSessao[exerciseId] = codigoBaseModo;
            atualizarStatusAutoSave('local');
        }
    }

    function formatarNotaAluno(val) {
        if (val === null || val === undefined || val === '') return '-';
        const n = Number(val);
        if (!Number.isFinite(n)) return '-';
        return String(Math.round((n + Number.EPSILON) * 100) / 100);
    }

    function fecharPopoverNotaAluno() {
        if (popoverComentarioProfessor) popoverComentarioProfessor.style.display = 'none';
        if (btnNotaAlunoPill) {
            btnNotaAlunoPill.classList.remove('aberto');
            btnNotaAlunoPill.setAttribute('aria-expanded', 'false');
        }
    }

    let avaliacaoProfessorAtual = null;

    function renderizarNotaProfessorAluno(avaliacao) {
        fecharPopoverNotaAluno();
        avaliacaoProfessorAtual = (avaliacao && typeof avaliacao.grade === 'number') ? avaliacao : null;
        if (!containerNotaAluno) return;

        const exAtual = (Array.isArray(listaExercicios) && indiceAtual >= 0) ? listaExercicios[indiceAtual] : null;
        const temValorQuestao = Boolean(
            useGradingSystemAtividade &&
            exAtual &&
            typeof exAtual.pointsValue === 'number' &&
            Number.isFinite(exAtual.pointsValue) &&
            exAtual.pointsValue > 0
        );

        if (!avaliacaoProfessorAtual) {
            if (badgeValorQuestaoAluno && textoValorQuestaoAluno) {
                if (temValorQuestao) {
                    const unidadePts = Math.abs(exAtual.pointsValue - 1) < 0.001 ? 'ponto' : 'pontos';
                    textoValorQuestaoAluno.textContent = `${formatarNotaAluno(exAtual.pointsValue)} ${unidadePts}`;
                    badgeValorQuestaoAluno.style.display = 'inline-flex';
                } else {
                    badgeValorQuestaoAluno.style.display = 'none';
                    textoValorQuestaoAluno.textContent = '-';
                }
            }
            if (btnNotaAlunoPill) btnNotaAlunoPill.style.display = 'none';
            if (btnIrSubmissaoAvaliada) btnIrSubmissaoAvaliada.style.display = 'none';
            if (textoRevisaoProfessorAluno) textoRevisaoProfessorAluno.textContent = '';
            containerNotaAluno.style.display = temValorQuestao ? 'inline-flex' : 'none';
            return;
        }

        if (badgeValorQuestaoAluno) {
            badgeValorQuestaoAluno.style.display = 'none';
        }
        containerNotaAluno.style.display = 'inline-flex';
        if (btnNotaAlunoPill && textoNotaAluno) {
            btnNotaAlunoPill.style.display = 'inline-flex';
            if (temValorQuestao) {
                const pontosObtidos = Math.round((((avaliacaoProfessorAtual.grade / 10) * exAtual.pointsValue) + Number.EPSILON) * 100) / 100;
                textoNotaAluno.textContent = `Nota: ${formatarNotaAluno(pontosObtidos)}/${formatarNotaAluno(exAtual.pointsValue)}`;
            } else {
                textoNotaAluno.textContent = `Nota: ${formatarNotaAluno(avaliacaoProfessorAtual.grade)}/10`;
            }
        }

        if (btnIrSubmissaoAvaliada) {
            const temSubAvaliada = Boolean(avaliacaoProfessorAtual.gradedSubmissionId);
            btnIrSubmissaoAvaliada.style.display = temSubAvaliada ? 'inline-flex' : 'none';
        }

        const comentario = typeof avaliacaoProfessorAtual.feedback === 'string' ? avaliacaoProfessorAtual.feedback.trim() : '';
        if (comentario) {
            if (blocoComentarioNotaAluno) {
                blocoComentarioNotaAluno.classList.remove('d-none');
                blocoComentarioNotaAluno.classList.add('d-inline-flex');
            }
            if (iconeSetaNotaAluno) iconeSetaNotaAluno.style.display = 'inline-block';
            btnNotaAlunoPill.classList.remove('sem-comentario');
            btnNotaAlunoPill.classList.add('com-comentario');
            btnNotaAlunoPill.title = 'Clique para ler a revisão do professor';
            if (textoRevisaoProfessorAluno) textoRevisaoProfessorAluno.textContent = comentario;
        } else {
            if (blocoComentarioNotaAluno) {
                blocoComentarioNotaAluno.classList.remove('d-inline-flex');
                blocoComentarioNotaAluno.classList.add('d-none');
            }
            if (iconeSetaNotaAluno) iconeSetaNotaAluno.style.display = 'none';
            btnNotaAlunoPill.classList.remove('com-comentario');
            btnNotaAlunoPill.classList.add('sem-comentario');
            btnNotaAlunoPill.title = 'Nota atribuída pelo professor';
            if (textoRevisaoProfessorAluno) textoRevisaoProfessorAluno.textContent = '';
        }
    }

    if (btnNotaAlunoPill && popoverComentarioProfessor) {
        btnNotaAlunoPill.addEventListener('click', (e) => {
            if (!btnNotaAlunoPill.classList.contains('com-comentario')) return;
            e.stopPropagation();
            const estaAberto = popoverComentarioProfessor.style.display === 'block';
            if (estaAberto) {
                fecharPopoverNotaAluno();
            } else {
                popoverComentarioProfessor.style.display = 'block';
                btnNotaAlunoPill.classList.add('aberto');
                btnNotaAlunoPill.setAttribute('aria-expanded', 'true');
            }
        });
    }

    if (btnFecharRevisaoAluno) {
        btnFecharRevisaoAluno.addEventListener('click', (e) => {
            e.stopPropagation();
            fecharPopoverNotaAluno();
        });
    }

    document.addEventListener('click', (e) => {
        if (containerNotaAluno && !containerNotaAluno.contains(e.target)) {
            fecharPopoverNotaAluno();
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            fecharPopoverNotaAluno();
        }
    });

    async function carregarHistoricoSubmissoesExercicio(exerciseId) {
        if (!navHistoricoSubmissoes) return;
        indiceSubmissaoAtiva = -1;

        try {
            const listParam = listId ? `&listId=${listId}` : '';
            const res = await fetch(`/judge/aluno/submissoes?activityId=${activityId || 'preview'}&exerciseId=${exerciseId}${listParam}` + (ltiToken ? `&ltik=${ltiToken}` : ''));
            const data = await res.json();

            if (res.ok && data.success) {
                renderizarNotaProfessorAluno(data.avaliacaoProfessor || null);
            } else {
                renderizarNotaProfessorAluno(null);
            }

            if (res.ok && data.success && data.submissoes && data.submissoes.length > 0) {
                listaSubmissoesMeta = data.submissoes;
                navHistoricoSubmissoes.style.display = 'inline-flex';
                atualizarBotoesHistorico();

                const exIdStr = String(exerciseId);
                const temAcerto = data.submissoes.some(s => s.isAccepted === true);
                const temAvisoQualidade = data.submissoes.some(s => s.status === 'Accepted with Warnings');
                if (temAcerto) {
                    mapaStatusQuestoes[exIdStr] = 'accepted';
                } else if (temAvisoQualidade) {
                    if (mapaStatusQuestoes[exIdStr] !== 'accepted') {
                        mapaStatusQuestoes[exIdStr] = 'warning';
                    }
                } else if (mapaStatusQuestoes[exIdStr] !== 'accepted' && mapaStatusQuestoes[exIdStr] !== 'warning') {
                    mapaStatusQuestoes[exIdStr] = 'wrong';
                }
                montarNavegacaoMoodle();
            } else {
                listaSubmissoesMeta = [];
                navHistoricoSubmissoes.style.display = 'none';
                atualizarBotoesHistorico();
            }
        } catch {
            renderizarNotaProfessorAluno(null);
            listaSubmissoesMeta = [];
            navHistoricoSubmissoes.style.display = 'none';
            atualizarBotoesHistorico();
        }
    }

    async function buscarCarregarCodigoSubmissao(subId, apenasLog = false) {
        if (!apenasLog) {
            setCodigoNoEditor("// Carregando submissão anterior...");
        }
        try {
            const res = await fetch(`/judge/aluno/submissao-codigo?submissionId=${subId}` + (ltiToken ? `&ltik=${ltiToken}` : ''));
            const data = await res.json();
            if (res.ok && data.success) {
                if (!apenasLog) {
                    setCodigoNoEditor(data.code || '');
                } else if (data.code) {
                    const exAtual = listaExercicios[indiceAtual];
                    if (exAtual) {
                        mapaUltimoCodigoCompilado[exAtual._id] = data.code;
                    }
                }
                renderizarFeedbackJuiz(data.resultado, !apenasLog);
            } else if (!apenasLog) {
                setCodigoNoEditor('// Erro ao carregar código desta submissão.');
            }
        } catch {
            if (!apenasLog) {
                setCodigoNoEditor('// Erro de conexão ao carregar código.');
            }
        }
    }

    if (btnSubAnterior) {
        btnSubAnterior.onclick = async () => {
            const exAtual = listaExercicios[indiceAtual];
            if (!exAtual || listaSubmissoesMeta.length === 0) return;

            if (indiceSubmissaoAtiva === -1) {
                flushAutoSave(exAtual._id, editorCM.getValue());
                indiceSubmissaoAtiva = listaSubmissoesMeta.length - 1;
            } else if (indiceSubmissaoAtiva > 0) {
                indiceSubmissaoAtiva--;
            }

            atualizarBotoesHistorico();
            await buscarCarregarCodigoSubmissao(listaSubmissoesMeta[indiceSubmissaoAtiva]._id);
        };
    }

    async function voltarParaRascunhoAtual() {
        const exAtual = listaExercicios[indiceAtual];
        if (!exAtual) return;
        indiceSubmissaoAtiva = -1;
        atualizarBotoesHistorico();
        setCodigoNoEditor(rascunhosSessao[exAtual._id] || '');
        posicionarCursorAposAspas();

        if (listaSubmissoesMeta.length > 0) {
            const ultima = listaSubmissoesMeta[listaSubmissoesMeta.length - 1];
            await buscarCarregarCodigoSubmissao(ultima._id, true);
        } else {
            resultDiv.innerHTML = '';
            removerDestaqueErro();
        }
    }

    if (btnSubProximo) {
        btnSubProximo.onclick = async () => {
            const exAtual = listaExercicios[indiceAtual];
            if (!exAtual) return;

            if (indiceSubmissaoAtiva < listaSubmissoesMeta.length - 1 && indiceSubmissaoAtiva !== -1) {
                indiceSubmissaoAtiva++;
                atualizarBotoesHistorico();
                await buscarCarregarCodigoSubmissao(listaSubmissoesMeta[indiceSubmissaoAtiva]._id);
            } else {
                await voltarParaRascunhoAtual();
            }
        };
    }

    if (btnSubIrAtual) {
        btnSubIrAtual.onclick = voltarParaRascunhoAtual;
    }

    if (btnIrSubmissaoAvaliada) {
        btnIrSubmissaoAvaliada.onclick = async () => {
            const exAtual = listaExercicios[indiceAtual];
            if (!exAtual || !avaliacaoProfessorAtual?.gradedSubmissionId || listaSubmissoesMeta.length === 0) return;

            const targetId = String(avaliacaoProfessorAtual.gradedSubmissionId);
            const idxAvaliada = listaSubmissoesMeta.findIndex(s =>
                String(s._id) === targetId || s.isGradedSubmission === true
            );
            if (idxAvaliada === -1) return;

            if (indiceSubmissaoAtiva === -1) {
                flushAutoSave(exAtual._id, editorCM.getValue());
            }

            indiceSubmissaoAtiva = idxAvaliada;
            atualizarBotoesHistorico();
            await buscarCarregarCodigoSubmissao(listaSubmissoesMeta[idxAvaliada]._id);
        };
    }

    async function selecionarQuestao(index) {
        if (index < 0 || index >= listaExercicios.length) return;

        if (indiceAtual !== -1 && listaExercicios[indiceAtual] && indiceSubmissaoAtiva === -1) {
            const exAnteriorId = listaExercicios[indiceAtual]._id;
            flushAutoSave(exAnteriorId, editorCM.getValue());
        }

        indiceAtual = index;
        const ex = listaExercicios[indiceAtual];
        renderizarNotaProfessorAluno(null);
        notificarTempIaProfessor(ex._id);
        indiceSubmissaoAtiva = -1;
        listaSubmissoesMeta = [];
        atualizarBotoesHistorico();

        if (tituloEl) tituloEl.innerText = ex.title;
        if (descEl) descEl.innerText = ex.description;
        ajustarTipografiaEnunciado();
        if (bodyEnunciadoFoco) bodyEnunciadoFoco.scrollTop = 0;

        if (valTempoLimite && infoTempoLimite) {
            const limiteMs = (ex.timeLimit && Number(ex.timeLimit) > 0) ? Number(ex.timeLimit) : 5000;
            valTempoLimite.innerText = `${limiteMs} ms`;
            infoTempoLimite.style.display = 'inline-block';
        }

        const modoEx = obterModoExercicio(ex);
        const parsedSig = modoEx === 'function' ? parsearAssinaturaFuncao(ex.functionSignature || ex.templateCode) : null;

        if (containerExemplos) {
            containerExemplos.innerHTML = '';
            const testesExibiveis = Array.isArray(ex.tests) ? ex.tests.filter(t => t.isVisible !== false) : [];
            const testesParaMostrar = testesExibiveis.length > 0
                ? testesExibiveis.slice(0, 3)
                : (ex.tests && ex.tests.length > 0 ? [ex.tests[0]] : []);

            if (testesParaMostrar.length === 0) {
                containerExemplos.innerHTML = '<span class="text-muted small">Nenhum exemplo disponível.</span>';
            } else {
                let htmlExemplos = '';
                testesParaMostrar.forEach((t, i) => {
                    const badgeExemplo = testesParaMostrar.length > 1
                        ? `<div class="d-flex justify-content-between align-items-center mb-1"><span class="badge badge-light border text-muted font-weight-bold" style="font-size: 0.75rem;">Exemplo #${i + 1}</span></div>`
                        : '';
                    const divisor = (i > 0) ? '<hr class="my-3 border-dashed">' : '';

                    let textoEntradaExibicao = t.input;
                    let labelEntrada = 'Entrada:';
                    let labelSaida = 'Saída Esperada:';

                    if (modoEx === 'function') {
                        labelEntrada = 'Parâmetros de Entrada:';
                        labelSaida = 'Retorno esperado:';
                        if (parsedSig && parsedSig.params.length > 0) {
                            textoEntradaExibicao = window.FuncaoC.formatarEntradaExibicao(t.input, parsedSig);
                        }
                    }

                    const entradaInfo = formatarEntradaComNumeracao(textoEntradaExibicao);
                    const saidaInfo = formatarSaidaComNumeracao(t.output);
                    const unidadeEntrada = modoEx === 'function'
                        ? (entradaInfo.totalLeituras === 1 ? 'parâmetro' : 'parâmetros')
                        : (entradaInfo.totalLeituras === 1 ? 'leitura' : 'leituras');
                    const badgeLeituras = entradaInfo.totalLeituras > 0
                        ? `<span class="badge badge-light border text-muted ml-auto font-weight-normal" style="font-size: 0.68rem; opacity: 0.85;">${entradaInfo.totalLeituras} ${unidadeEntrada}</span>`
                        : '';
                    const badgeLinhasSaida = saidaInfo.totalLinhas > 0
                        ? `<span class="badge badge-light border text-muted ml-auto font-weight-normal" style="font-size: 0.68rem; opacity: 0.85;">${saidaInfo.totalLinhas} ${saidaInfo.totalLinhas === 1 ? 'linha' : 'linhas'}</span>`
                        : '';
                    htmlExemplos += `
                        ${divisor}
                        ${badgeExemplo}
                        <div class="mb-2">
                            <div class="d-flex align-items-center mb-1" style="padding-left: 24px;">
                                <label class="small font-weight-bold text-muted text-uppercase mb-0" style="font-size: 0.72rem;">
                                    ${labelEntrada}
                                </label>
                                ${badgeLeituras}
                            </div>
                            ${entradaInfo.html}
                        </div>
                        <div>
                            <div class="d-flex align-items-center mb-1" style="padding-left: 24px;">
                                <label class="small font-weight-bold text-muted text-uppercase mb-0" style="font-size: 0.72rem;">
                                    ${labelSaida}
                                </label>
                                ${badgeLinhasSaida}
                            </div>
                            ${saidaInfo.html}
                        </div>
                    `;
                });

                if (modoEx === 'function') {
                    htmlExemplos += `
                        <div class="alert alert-light border small text-muted p-2 mt-3 mb-0" style="font-size: 0.78rem; line-height: 1.45;">
                            <i class="fas fa-info-circle text-info mr-1"></i> <strong>Atenção:</strong> Programe apenas o corpo da função e retorne o resultado usando "return". As linhas com cadeado são protegidas.
                        </div>
                    `;
                } else if (modoEx === 'main_custom') {
                    htmlExemplos += `
                        <div class="alert alert-light border small text-muted p-2 mt-3 mb-0" style="font-size: 0.78rem; line-height: 1.45;">
                            <i class="fas fa-info-circle text-info mr-1"></i> <strong>Atenção:</strong> As entradas do programa correspondem aos comandos de leitura ("scanf"). As linhas com cadeado são protegidas e o corretor avalia exclusivamente o que for impresso pelo(s) "printf" travado(s) no código.
                        </div>
                    `;
                } else {
                    htmlExemplos += `
                        <div class="alert alert-light border small text-muted p-2 mt-3 mb-0" style="font-size: 0.78rem; line-height: 1.45;">
                            <i class="fas fa-info-circle text-info mr-1"></i> <strong>Atenção:</strong> As entradas do programa correspondem aos comandos de leitura ("scanf") e as saídas aos comandos de impressão ("printf"). Elas devem seguir <strong>exatamente</strong> o formato do exemplo (atente-se a maiúsculas/minúsculas, espaços e quebras de linha).
                        </div>
                    `;
                }

                containerExemplos.innerHTML = htmlExemplos;
            }
        }

        resultDiv.innerHTML = '';
        if (resultTesteCustom) resultTesteCustom.innerHTML = '';
        ultimaFalhaParaIA = null;
        if (jobFilaIaAtivo || enviandoRequisicaoIA) {
            tokenCompilacaoEmAndamentoIA = null;
            exercicioCompilacaoEmAndamentoIA = null;
            limparTimerReabilitarDicaCancelada();
            cancelarEsperaFilaIA(true, true);
        } else {
            const painelIaEl = $('painel-dica-didatica-ia');
            if (painelIaEl) painelIaEl.innerHTML = '';
        }
        removerDestaqueErro();
        atualizarStatusAutoSave('limpar');

        await Promise.all([
            carregarRascunho(ex._id),
            carregarHistoricoSubmissoesExercicio(ex._id)
        ]);
        await atualizarRankingEStatus();

        if (listaSubmissoesMeta && listaSubmissoesMeta.length > 0) {
            const ultimaSubmissao = listaSubmissoesMeta[listaSubmissoesMeta.length - 1];
            await buscarCarregarCodigoSubmissao(ultimaSubmissao._id, true);
        }

        if (btnAnterior) btnAnterior.disabled = (indiceAtual === 0);
        if (btnProximo) btnProximo.disabled = (indiceAtual === listaExercicios.length - 1);

        if (customInputStdin) {
            if (modoEx === 'function' && parsedSig && parsedSig.params.length > 0) {
                customInputStdin.placeholder = parsedSig.params.map(p => {
                    if (p.kind === 'vector') return `{1, 4, 4}`;
                    if (p.kind === 'matrix') return `{{1, 2}, {3, 4}}`;
                    if (p.kind === 'string') return `"texto"`;
                    return `10`;
                }).join('\n');
            } else {
                customInputStdin.placeholder = 'Digite os valores lidos pelo seu programa...';
            }
        }

        ajustarAlturaEditorModoFoco();
        posicionarCursorAposAspas();
        atualizarEstadoBotaoCompilar();
        atualizarEstadoBotaoTesteCustom();
        atualizarBotaoAnaliseIA();
    }

    if (btnAnterior) btnAnterior.onclick = () => selecionarQuestao(indiceAtual - 1);
    if (btnProximo) btnProximo.onclick = () => selecionarQuestao(indiceAtual + 1);

    if (window.jQuery) {
        window.jQuery('#modalRankingGeral').on('show.bs.modal', function () {
            atualizarRankingEStatus();
        });
    }

    function salvarEstadoAoSair() {
        if (indiceAtual !== -1 && listaExercicios[indiceAtual] && indiceSubmissaoAtiva === -1) {
            const exId = listaExercicios[indiceAtual]._id;
            const code = editorCM ? editorCM.getValue() : '';
            if (exId) {
                rascunhosSessao[exId] = code;
                if (temAlteracaoPendenteServidor && navigator.sendBeacon) {
                    try {
                        const url = '/judge/save-draft' + (ltiToken ? `?ltik=${ltiToken}` : '');
                        const blob = new Blob([JSON.stringify({
                            exerciseId: exId,
                            code: code,
                            activityId: activityId || 'preview'
                        })], { type: 'application/json' });
                        navigator.sendBeacon(url, blob);
                    } catch (e) {
                        console.warn("Erro ao enviar beacon de rascunho:", e);
                    }
                }
            }
        }
    }

    window.addEventListener('beforeunload', salvarEstadoAoSair);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            salvarEstadoAoSair();
        }
    });

    if (btnSairMoodle) {
        btnSairMoodle.addEventListener('click', () => {
            if (submissaoEmAndamento && typeof cancelarSubmissaoAtiva === 'function') {
                cancelarSubmissaoAtiva();
            }
            salvarEstadoAoSair();

            if (ehPreviewProfessor && window.parent && window.parent !== window) {
                try {
                    const btnVoltar = window.parent.document.getElementById('btnVoltarConfig');
                    if (btnVoltar) {
                        btnVoltar.click();
                        return;
                    }
                } catch { }
            }

            if (/^https?:\/\//i.test(moodleReturnUrl)) {
                if (window.top && window.top !== window.self) {
                    try {
                        window.top.location.href = moodleReturnUrl;
                        return;
                    } catch { }
                }
                window.location.href = moodleReturnUrl;
                return;
            }

            if (window.history.length > 1) {
                window.history.back();
            } else {
                window.close();
            }
        });
    }

    await checarTimerAtividade();
    if (!timerBloqueado) {
        await carregarLista();
    }
});
