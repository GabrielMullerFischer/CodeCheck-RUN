document.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const ltiToken = urlParams.get('ltik') || document.querySelector('meta[name="ltik"]')?.content || '';
    const moodleReturnUrl = (document.querySelector('meta[name="moodle-return-url"]')?.content || '').trim();

    function comLtik(url) {
        if (!ltiToken) return url;
        const sep = url.includes('?') ? '&' : '?';
        return `${url}${sep}ltik=${encodeURIComponent(ltiToken)}`;
    }

    // =========================================================================
    // 1. Estado, Constantes, Referências DOM e Utilitários Gerais
    // =========================================================================
    const $ = (id) => document.getElementById(id);

    const btnSairMoodleProfessor = $('btnSairMoodleProfessor');
    if (btnSairMoodleProfessor) {
        btnSairMoodleProfessor.addEventListener('click', () => {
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

    function atualizarEstadoBotaoExplicacao(btn, aberto) {
        if (!btn) return;
        btn.setAttribute('aria-expanded', aberto ? 'true' : 'false');
        const icone = btn.querySelector('i');
        if (icone) {
            icone.className = aberto ? 'fas fa-chevron-up' : 'fas fa-chevron-down';
        }
    }

    function recolherExplicacoesRegras(container) {
        const raiz = container || document;
        raiz.querySelectorAll('.btn-toggle-regra-desc').forEach((btn) => {
            const seletor = btn.getAttribute('data-target');
            const alvo = seletor ? document.querySelector(seletor) : null;
            if (alvo) alvo.style.display = 'none';
            atualizarEstadoBotaoExplicacao(btn, false);
        });
    }

    function inicializarTogglesExplicacaoRegras() {
        if (document.documentElement.dataset.ccToggleRegraBound === '1') return;
        document.documentElement.dataset.ccToggleRegraBound = '1';
        document.addEventListener('click', (e) => {
            const btn = e.target && typeof e.target.closest === 'function'
                ? e.target.closest('.btn-toggle-regra-desc')
                : null;
            if (!btn) return;
            e.preventDefault();
            e.stopPropagation();
            const seletor = btn.getAttribute('data-target');
            const alvo = seletor ? document.querySelector(seletor) : null;
            if (!alvo) return;
            const estaVisivel = alvo.style.display !== 'none' && window.getComputedStyle(alvo).display !== 'none';
            const proximoAberto = !estaVisivel;
            alvo.classList.remove('d-none');
            alvo.style.display = proximoAberto ? 'block' : 'none';
            atualizarEstadoBotaoExplicacao(btn, proximoAberto);
            if (!proximoAberto && window.jQuery && typeof window.jQuery.fn.popover === 'function') {
                window.jQuery(alvo).find('.btn-ia-warmth-popover').popover('hide');
            }
        });
    }

    inicializarTogglesExplicacaoRegras();

    const dom = {
        layout: {
            setupProfessor: $('setup-professor'),
            areaPreview: $('area-preview'),
            iframeAluno: $('iframe-aluno'),
            btnVoltarConfig: $('btnVoltarConfig'),
            barraRegrasPreviewProf: $('barra-regras-preview-prof'),
            badgeRegraGuiaPreview: $('badge-regra-guia-preview'),
            badgeRegraTentativasPreview: $('badge-regra-tentativas-preview'),
            badgeRegraTempoPreview: $('badge-regra-tempo-preview'),
            badgeRegraAvisosPreview: $('badge-regra-avisos-preview'),
            badgeTempIaPreview: $('badge-temp-ia-preview'),
            iconeTempIaPreview: $('icone-temp-ia-preview'),
            textoTempIaPreview: $('texto-temp-ia-preview'),
            tabGerenciarLink: $('tab-gerenciar-link'),
            tabArquivosLink: $('tab-arquivos-link'),
            subtabMinhasListasLink: $('subtab-minhas-listas-link'),
            subtabMeusExerciciosLink: $('subtab-meus-exercicios-link')
        },
        arquivos: {
            containerExercicios: $('container-exercicios-disponiveis'),
            contadorEl: $('contador-selecionados'),
            containerListas: $('container-listas-salvas'),
            btnVincularLista: $('btnVincularLista'),
            btnSalvarNovaLista: $('btnSalvarNovaLista'),
            nomeNovaLista: $('nome-nova-lista'),
            inputBuscaLista: $('input-busca-lista'),
            inputBuscaExercicio: $('input-busca-exercicio'),
            inputBuscaBancoUniversal: $('input-busca-banco-universal'),
            inputBuscaBancoEx: $('input-busca-banco-ex'),
            containerBancoUniversal: $('container-banco-universal'),
            containerBancoEx: $('container-banco-exercicios-comunidade'),
            btnIrCriarLista: $('btnIrCriarLista'),
            barraNavegacaoPasta: $('barra-navegacao-pasta'),
            btnVoltarPastas: $('btnVoltarPastas'),
            tituloPastaAtiva: $('titulo-pasta-ativa'),
            contadorPastaAtiva: $('contador-pasta-ativa'),
            btnToggleResumoSelecionados: $('btnToggleResumoSelecionados'),
            painelSelecionadosExpandido: $('painel-selecionados-expandido'),
            iconeExpandirSelecionados: $('icone-expandir-selecionados'),
            btnCancelarEdicaoLista: $('btnCancelarEdicaoLista'),
            badgeModoEdicaoLista: $('badge-modo-edicao-lista'),
            btnAbrirModalNovoExercicio: $('btnAbrirModalNovoExercicio')
        },
        regrasAtividade: {
            chkLimiteTentativas: $('chk-limite-tentativas'),
            boxTentativas: $('box-tentativas'),
            inputMaxTentativas: $('input-max-tentativas'),
            chkTempoAtividade: $('chk-tempo-atividade'),
            boxTempoAtividade: $('box-tempo-atividade'),
            inputTempoAtividade: $('input-tempo-atividade'),
            chkGuiaEstruturas: $('chk-guia-estruturas'),
            chkSuporteIA: $('chk-suporte-ia'),
            btnToggleBoxSuporteIA: $('btn-toggle-box-suporte-ia'),
            boxSuporteIA: $('box-suporte-ia'),
            chkIaSyntax: $('chk-ia-syntax'),
            chkIaLogic: $('chk-ia-logic'),
            chkIaLimitHints: $('chk-ia-limit-hints'),
            boxIaMaxHints: $('box-ia-max-hints'),
            inputIaMaxHints: $('input-ia-max-hints'),
            selectIaMaxWarmth: $('select-ia-max-warmth'),
            badgeCotaIA: $('badge-cota-ia'),
            modalAtivChkTentativas: $('modal-ativ-chk-tentativas'),
            modalAtivBoxTentativas: $('modal-ativ-box-tentativas'),
            modalAtivInputTentativas: $('modal-ativ-input-tentativas'),
            modalAtivChkTempo: $('modal-ativ-chk-tempo'),
            modalAtivBoxTempo: $('modal-ativ-box-tempo'),
            modalAtivInputTempo: $('modal-ativ-input-tempo'),
            modalAtivChkGuiaEstruturas: $('modal-ativ-chk-guia-estruturas'),
            modalAtivChkSistemaNotas: $('modal-ativ-chk-sistema-notas'),
            modalAtivChkSuporteIA: $('modal-ativ-chk-suporte-ia'),
            modalAtivBtnToggleBoxSuporteIA: $('modal-ativ-btn-toggle-box-suporte-ia'),
            modalAtivBoxSuporteIA: $('modal-ativ-box-suporte-ia'),
            modalAtivChkIaSyntax: $('modal-ativ-chk-ia-syntax'),
            modalAtivChkIaLogic: $('modal-ativ-chk-ia-logic'),
            modalAtivChkIaLimitHints: $('modal-ativ-chk-ia-limit-hints'),
            modalAtivBoxIaMaxHints: $('modal-ativ-box-ia-max-hints'),
            modalAtivInputIaMaxHints: $('modal-ativ-input-ia-max-hints'),
            modalAtivSelectIaMaxWarmth: $('modal-ativ-select-ia-max-warmth'),
            btnSalvarConfigAtividadeModal: $('btnSalvarConfigAtividadeModal')
        },
        gerenciarTurma: {
            btnAtualizarTurma: $('btnAtualizarTurma'),
            btnConfigurarPesosLista: $('btnConfigurarPesosLista'),
            btnSubmeterSelecionadasMoodle: $('btnSubmeterSelecionadasMoodle'),
            btnSubmeterPendentesMoodle: $('btnSubmeterPendentesMoodle'),
            countSelecionadasMoodle: $('count-selecionadas-moodle'),
            countPendentesMoodle: $('count-pendentes-moodle'),
            chkSelecionarTodosAlunos: $('chk-selecionar-todos-alunos'),
            tbodyAlunosProgresso: $('tbody-alunos-progresso'),
            tbodyRanking: $('tbody-ranking-turma'),
            nomeAtividadeGerenciar: $('nome-atividade-gerenciar'),
            btnEditarAtividadeAtiva: $('btnEditarAtividadeAtiva'),
            btnPreview: $('btnPreview'),
            btnDesvincularAtividade: $('btnDesvincularAtividade'),
            circleTaxaAcerto: $('circle-taxa-acerto'),
            gaugeTaxaAcerto: $('gauge-taxa-acerto'),
            selectProfExRanking: $('select-prof-ex-ranking'),
            tbodyProfRankingEx: $('tbody-prof-ranking-exercicio'),
            cardProfLiderEx: $('card-prof-lider-ex'),
            profLiderNome: $('prof-lider-nome'),
            profLiderTempo: $('prof-lider-tempo')
        },
        modalExercicio: {
            modalContainerTestes: $('modal-container-testes'),
            modalBtnMaisTeste: $('modalBtnMaisTeste'),
            btnLimparTodosTestes: $('btnLimparTodosTestes'),
            modalBtnCancelarEx: $('modalBtnCancelarEx'),
            modalBtnSalvarAoTerminar: $('modalBtnSalvarAoTerminar'),
            modalBtnSalvarEx: $('modalBtnSalvarEx'),
            bannerGeracaoBackground: $('banner-geracao-background'),
            textoBannerGeracaoBackground: $('texto-banner-geracao-background'),
            btnCancelarGeracaoBackground: $('btnCancelarGeracaoBackground'),
            inputModalPasta: $('modal-pasta'),
            indicadorPastaExistente: $('indicador-pasta-existente'),
            menuDropdownPastas: $('menuDropdownPastas'),
            chkDefinirTempo: $('chk-definir-tempo-limite'),
            boxCampoTempo: $('box-campo-tempo-limite'),
            labelMaxTempo: $('label-max-tempo-limite'),
            textareaTemplateMain: $('modal-template-code'),
            textareaTemplateFunc: $('modal-function-template'),
            inputFunctionTemplateEl: $('modal-function-template'),
            btnCopiarModeloTemplateEl: $('btnCopiarModeloTemplate'),
            btnRestaurarModeloTemplateEl: $('btnRestaurarModeloTemplate'),
            btnCopiarModeloFuncaoEl: $('btnCopiarModeloFuncao'),
            btnRestaurarModeloFuncaoEl: $('btnRestaurarModeloFuncao')
        },
        iaGeracao: {
            btnAbrirModalImportarListaIA: $('btnAbrirModalImportarListaIA'),
            btnCopiarPromptListaIA: $('btnCopiarPromptListaIA'),
            btnGerarListaDiretaIA: $('btnGerarListaDiretaIA'),
            badgeListaGeradaIA: $('badgeListaGeradaIA'),
            btnConfirmarImportarListaIA: $('btnConfirmarImportarListaIA'),
            inputImportarListaIATitulo: $('inputImportarListaIATitulo'),
            inputImportarListaIAQtd: $('inputImportarListaIAQtd'),
            inputImportarListaIAAssunto: $('inputImportarListaIAAssunto'),
            txtImportarListaJSON: $('txtImportarListaJSON'),
            btnToggleImportarTestesIA: $('btnToggleImportarTestesIA'),
            inputQtdTestesIA: $('input-qtd-testes-ia'),
            btnGerarTestesIA: $('btnGerarTestesIA'),
            btnCancelarGerarTestesIA: $('btnCancelarGerarTestesIA'),
            boxImportarTestesIA: $('box-importar-testes-ia'),
            btnCopiarPromptTestesIA: $('btnCopiarPromptTestesIA'),
            btnAplicarImportacaoTestes: $('btnAplicarImportacaoTestes'),
            btnFecharImportarTestesIA: $('btnFecharImportarTestesIA'),
            txtImportarTestesJSON: $('txtImportarTestesJSON')
        },
        conflitosImportacao: {
            modalConflitosImportacao: window.jQuery('#modalResolverConflitosImportacao'),
            boxConflitoNomeLista: $('boxConflitoNomeLista'),
            inputConflitoNomeLista: $('inputConflitoNomeLista'),
            boxConflitoExercicios: $('boxConflitoExercicios'),
            containerConflitosExercicios: $('containerConflitosExercicios'),
            btnSalvarConflitosImportacao: $('btnSalvarConflitosImportacao'),
            modalRenomearEx: window.jQuery('#modalRenomearExercicioImportado'),
            inputNomeExConflito: $('inputNomeExercicioConflito'),
            btnConfirmarNovoNomeEx: $('btnConfirmarNovoNomeExercicio'),
            msgConflitoEx: $('msgConflitoExercicio')
        },
        inspecaoAluno: {
            textareaInspecao: $('modalInspecionarEditor'),
            selectTemaProf: $('select-tema-editor-prof'),
            btnCopiarCodigoAluno: $('btnCopiarCodigoAluno')
        }
    };

    const {
        setupProfessor, areaPreview, iframeAluno, btnVoltarConfig,
        barraRegrasPreviewProf, badgeRegraGuiaPreview, badgeRegraTentativasPreview, badgeRegraTempoPreview,
        badgeRegraAvisosPreview, badgeTempIaPreview, iconeTempIaPreview, textoTempIaPreview,
        tabGerenciarLink, tabArquivosLink, subtabMinhasListasLink, subtabMeusExerciciosLink
    } = dom.layout;
    const {
        containerExercicios, contadorEl, containerListas, btnVincularLista,
        btnSalvarNovaLista, nomeNovaLista, inputBuscaLista, inputBuscaExercicio,
        inputBuscaBancoUniversal, inputBuscaBancoEx, containerBancoUniversal,
        containerBancoEx, btnIrCriarLista, barraNavegacaoPasta, btnVoltarPastas,
        tituloPastaAtiva, contadorPastaAtiva, btnToggleResumoSelecionados,
        painelSelecionadosExpandido, iconeExpandirSelecionados,
        btnCancelarEdicaoLista, badgeModoEdicaoLista, btnAbrirModalNovoExercicio
    } = dom.arquivos;
    const {
        chkLimiteTentativas, boxTentativas, inputMaxTentativas, chkTempoAtividade,
        boxTempoAtividade, inputTempoAtividade, chkGuiaEstruturas, chkSuporteIA,
        btnToggleBoxSuporteIA, boxSuporteIA, chkIaSyntax, chkIaLogic, chkIaLimitHints, boxIaMaxHints,
        inputIaMaxHints, selectIaMaxWarmth, badgeCotaIA, modalAtivChkTentativas,
        modalAtivBoxTentativas, modalAtivInputTentativas, modalAtivChkTempo,
        modalAtivBoxTempo, modalAtivInputTempo, modalAtivChkGuiaEstruturas, modalAtivChkSistemaNotas,
        modalAtivChkSuporteIA, modalAtivBtnToggleBoxSuporteIA, modalAtivBoxSuporteIA, modalAtivChkIaSyntax,
        modalAtivChkIaLogic, modalAtivChkIaLimitHints, modalAtivBoxIaMaxHints,
        modalAtivInputIaMaxHints, modalAtivSelectIaMaxWarmth, btnSalvarConfigAtividadeModal
    } = dom.regrasAtividade;
    const {
        btnAtualizarTurma, btnConfigurarPesosLista, btnSubmeterSelecionadasMoodle,
        btnSubmeterPendentesMoodle, countSelecionadasMoodle, countPendentesMoodle,
        chkSelecionarTodosAlunos,
        tbodyAlunosProgresso, tbodyRanking, nomeAtividadeGerenciar,
        btnEditarAtividadeAtiva, btnPreview, btnDesvincularAtividade, circleTaxaAcerto,
        gaugeTaxaAcerto, selectProfExRanking, tbodyProfRankingEx,
        cardProfLiderEx, profLiderNome, profLiderTempo
    } = dom.gerenciarTurma;
    const {
        modalContainerTestes, modalBtnMaisTeste, btnLimparTodosTestes,
        modalBtnCancelarEx, modalBtnSalvarAoTerminar, modalBtnSalvarEx,
        bannerGeracaoBackground, textoBannerGeracaoBackground,
        btnCancelarGeracaoBackground, inputModalPasta, indicadorPastaExistente,
        menuDropdownPastas, chkDefinirTempo, boxCampoTempo, labelMaxTempo,
        textareaTemplateMain, textareaTemplateFunc, inputFunctionTemplateEl,
        btnCopiarModeloTemplateEl, btnRestaurarModeloTemplateEl,
        btnCopiarModeloFuncaoEl, btnRestaurarModeloFuncaoEl
    } = dom.modalExercicio;
    const {
        btnAbrirModalImportarListaIA, btnCopiarPromptListaIA, btnGerarListaDiretaIA,
        badgeListaGeradaIA, btnConfirmarImportarListaIA, inputImportarListaIATitulo,
        inputImportarListaIAQtd, inputImportarListaIAAssunto, txtImportarListaJSON,
        btnToggleImportarTestesIA, inputQtdTestesIA, btnGerarTestesIA,
        btnCancelarGerarTestesIA, boxImportarTestesIA, btnCopiarPromptTestesIA,
        btnAplicarImportacaoTestes, btnFecharImportarTestesIA, txtImportarTestesJSON
    } = dom.iaGeracao;
    const {
        modalConflitosImportacao, boxConflitoNomeLista, inputConflitoNomeLista,
        boxConflitoExercicios, containerConflitosExercicios,
        btnSalvarConflitosImportacao, modalRenomearEx, inputNomeExConflito,
        btnConfirmarNovoNomeEx, msgConflitoEx
    } = dom.conflitosImportacao;
    const { textareaInspecao, selectTemaProf, btnCopiarCodigoAluno } = dom.inspecaoAluno;

    let listaIdConflitoAtual = null;
    let exIdPendenteRenomear = null;
    window.todosMeusExerciciosCache = window.todosMeusExerciciosCache || [];
    window.exerciciosComunidadeCache = window.exerciciosComunidadeCache || [];
    window.listasComunidadeCache = window.listasComunidadeCache || [];
    window.minhasListasCache = window.minhasListasCache || [];

    let minhasListasCarregadas = false;
    let promessaMinhasListas = null;
    let reqMinhasListasSeq = 0;
    let meusExerciciosCarregados = false;
    let promessaMeusExercicios = null;
    let reqMeusExerciciosSeq = 0;
    let bancoListasCarregado = false;
    let promessaBancoListas = null;
    let reqBancoListasSeq = 0;
    let bancoExerciciosCarregado = false;
    let promessaBancoExercicios = null;
    let reqBancoExerciciosSeq = 0;
    let reqInspecaoExercicioSeq = 0;
    let reqInspecaoListaSeq = 0;

    let backgroundJobState = null;
    let isSavingBackground = false;
    let minimizandoParaBackground = false;
    let execucaoAtualEmBackground = false;
    let totalAlvoExecucaoAtual = 0;
    let geradosExecucaoAtual = 0;

    let exerciciosSelecionadosNovaLista = [];
    let pesosListaEdicao = {};
    let pesosListaEdicaoManual = false;
    let pesosListaAtiva = {};

    function calcularDistribuicaoIgual10(qtd) {
        if (!Number.isInteger(qtd) || qtd <= 0) return [];
        const totalCents = 1000;
        const baseCents = Math.floor(totalCents / qtd);
        const resto = totalCents - baseCents * qtd;
        const valores = [];
        for (let i = 0; i < qtd; i++) {
            const cents = baseCents + (i < resto ? 1 : 0);
            valores.push(Math.round(cents) / 100);
        }
        return valores;
    }

    function normalizarPesosParaEscala10(ids, rawMap) {
        const result = {};
        if (!Array.isArray(ids) || ids.length === 0) return result;
        const mapa = rawMap && typeof rawMap === 'object' ? rawMap : {};
        const brutos = ids.map((id) => {
            const v = Number(mapa[id]);
            return (Number.isFinite(v) && v > 0) ? v : null;
        });

        if (brutos.every(v => v === null)) {
            const iguais = calcularDistribuicaoIgual10(ids.length);
            ids.forEach((id, idx) => {
                result[id] = iguais[idx];
            });
            return result;
        }

        const preenchidos = brutos.map(v => (v !== null ? v : 1));
        const soma = preenchidos.reduce((acc, v) => acc + v, 0);
        if (soma <= 0) {
            const iguais = calcularDistribuicaoIgual10(ids.length);
            ids.forEach((id, idx) => {
                result[id] = iguais[idx];
            });
            return result;
        }

        if (Math.abs(soma - 10) <= 0.02) {
            ids.forEach((id, idx) => {
                result[id] = Math.max(0.1, Math.round(preenchidos[idx] * 100) / 100);
            });
            return result;
        }

        const cents = preenchidos.map(v => Math.max(10, Math.round((v / soma) * 1000)));
        const somaCents = cents.reduce((acc, c) => acc + c, 0);
        if (somaCents !== 1000 && cents.length > 0) {
            const idxMaior = cents.reduce((best, val, i) => (val > cents[best] ? i : best), 0);
            if (cents[idxMaior] + (1000 - somaCents) >= 10) {
                cents[idxMaior] += (1000 - somaCents);
            }
        }
        ids.forEach((id, idx) => {
            result[id] = Math.round(cents[idx]) / 100;
        });
        return result;
    }

    function formatarStatusSoma10(soma) {
        if (!Number.isFinite(soma) || soma <= 0) {
            return { texto: 'Defina os valores', classe: 'badge-secondary' };
        }
        if (Math.abs(soma - 10) < 0.02) {
            return { texto: '10 pts fechados', classe: 'badge-success' };
        }
        return { texto: 'Proporcional (10 pts)', classe: 'badge-warning text-dark' };
    }
    let alunosSelecionadosMoodle = new Set();
    let ltiAgsDisponivelAtiv = false;
    let pastaAtivaExercicios = null;
    let resumoSelecionadosExpandido = false;
    let listaEmEdicaoId = null;
    let idListaAtivaVinculada = null;
    let listaAtivaObjeto = null;
    let dadosTurmaCarregados = [];
    let rankingPorExercicioCarregado = {};
    let submissaoAtivaParaCompilar = null;
    let alunoSelecionado = null;
    let listaExerciciosModal = [];
    let indiceExercicioModal = 0;
    let metricasGlobaisExercicios = [];
    let totalExerciciosAtividade = 0;
    let maxExecutionTimeLimitMs = 120000;
    let maxSubmissionHistory = 100;
    let modalOrigemRetorno = null;
    const AI_FETCH_TIMEOUT_MS = 185000;
    let sincronizandoStatusIA = false;
    let loteTestesIaAtual = 0;
    let gerandoTestesIaEmAndamento = false;
    let controllerGeracaoTestesIA = null;
    let jobGerarTestesIaAtivo = null;
    let avisoCancelamentoTestesExibido = false;
    let animTaxaAcertoFrame = null;

    const TEMPLATE_PADRAO_MAIN_CUSTOM = `#include <stdio.h>

int main() {
    int resultado = 0;
    // Espaco livre para o aluno programar
    
###    printf("%d\\n", resultado);
***    return 0;
}`;

    const TEMPLATE_PADRAO_MODO_FUNCAO = `***int somar(int a, int b) {
    int resultado = 0;
    // Espaco livre para o aluno programar
    
***    return resultado;
***}`;

    function formatarTextoTempoMaximo(ms) {
        if (!ms) return '';
        if (ms >= 3600000) {
            const h = (ms / 3600000).toFixed(1).replace('.0', '');
            return `Máximo permitido: ${ms.toLocaleString()} ms - equivalente a ${h} ${h === '1' ? 'hora' : 'horas'}`;
        } else if (ms >= 60000) {
            const m = (ms / 60000).toFixed(1).replace('.0', '');
            return `Máximo permitido: ${ms.toLocaleString()} ms - equivalente a ${m} ${m === '1' ? 'minuto' : 'minutos'}`;
        } else {
            const s = (ms / 1000).toFixed(1).replace('.0', '');
            return `Máximo permitido: ${ms.toLocaleString()} ms - equivalente a ${s} segundos`;
        }
    }

    function formatarTempo(ms) {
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

    document.addEventListener('wheel', (e) => {
        if (document.activeElement.type === 'number') {
            document.activeElement.blur();
        }
    });

    function mostrarToast(mensagem, tipo = 'success', duracao = 3500) {
        const container = $('toast-container');
        if (!container) return;

        const icones = {
            success: 'fa-check-circle',
            danger: 'fa-times-circle',
            warning: 'fa-exclamation-triangle',
            info: 'fa-info-circle'
        };

        const toast = document.createElement('div');
        toast.className = `toast-custom toast-${tipo}`;
        toast.innerHTML = `
            <div class="d-flex align-items-center">
                <i class="fas ${icones[tipo] || 'fa-info-circle'} mr-2" style="font-size: 1.15rem;"></i>
                <span>${escapeHtml(mensagem)}</span>
            </div>
            <button type="button" style="background: none; border: none; color: inherit; opacity: 0.65; font-size: 1.3rem; cursor: pointer; line-height: 1; padding-left: 14px;">&times;</button>
        `;

        const fechar = () => {
            toast.style.animation = 'fadeOutToast 0.25s ease forwards';
            setTimeout(() => toast.remove(), 250);
        };

        toast.querySelector('button').onclick = fechar;
        container.appendChild(toast);
        setTimeout(fechar, duracao);
    }

    function confirmarAcao({
        titulo = 'Você tem certeza?',
        mensagem = 'Esta ação não poderá ser desfeita.',
        textoConfirmar = 'Confirmar',
        textoCancelar = 'Cancelar',
        corConfirmar = 'btn-danger',
        icone = 'fa-exclamation-triangle text-danger'
    } = {}) {
        return new Promise((resolve) => {
            const modalEl = window.jQuery('#modalConfirmacaoGenerica');
            $('modalConfirmTitulo').innerText = titulo;
            $('modalConfirmMensagem').innerText = mensagem;
            $('modalConfirmIcone').innerHTML = `<i class="fas ${icone}"></i>`;

            const btnCancelar = $('btnModalConfirmCancelar');
            if (btnCancelar) {
                btnCancelar.innerText = textoCancelar;
            }

            const btnAcao = $('btnModalConfirmAcao');
            btnAcao.className = `btn ${corConfirmar} px-4 font-weight-bold shadow-sm`;
            btnAcao.innerText = textoConfirmar;

            let confirmou = false;

            btnAcao.onclick = () => {
                confirmou = true;
                modalEl.modal('hide');
            };

            modalEl.off('hidden.bs.modal').on('hidden.bs.modal', () => {
                if (window.jQuery('.modal.show').length > 0) {
                    window.jQuery('body').addClass('modal-open');
                }
                resolve(confirmou);
            });

            modalEl.modal('show');
        });
    }

    function escapeHtml(str) {
        if (!str && str !== 0) return '';
        return String(str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function normalizarTextoBusca(str) {
        return String(str || '')
            .trim()
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
    }

    function normalizarNomePastaCliente(raw) {
        if (typeof raw !== 'string') return 'Outros';
        const limpo = raw.trim().slice(0, 80);
        return limpo || 'Outros';
    }

    function extrairJSONLeniente(texto) {
        if (!texto || typeof texto !== 'string') return null;
        let limpo = texto.trim();
        const matchBloco = limpo.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
        if (matchBloco && matchBloco[1]) {
            limpo = matchBloco[1].trim();
        }
        const primeiroColchete = limpo.indexOf('[');
        const primeiraChave = limpo.indexOf('{');
        let inicio = -1;
        let fim = -1;
        if (primeiroColchete !== -1 && (primeiraChave === -1 || primeiroColchete < primeiraChave)) {
            inicio = primeiroColchete;
            fim = limpo.lastIndexOf(']');
        } else if (primeiraChave !== -1) {
            inicio = primeiraChave;
            fim = limpo.lastIndexOf('}');
        }
        if (inicio !== -1 && fim !== -1 && fim >= inicio) {
            limpo = limpo.substring(inicio, fim + 1);
        }
        return JSON.parse(limpo);
    }

    async function copiarParaAreaTransferencia(texto, mensagemSucesso = "Copiado para a área de transferência!") {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(texto);
            } else {
                const ta = document.createElement('textarea');
                ta.value = texto;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.focus();
                ta.select();
                document.execCommand('copy');
                document.body.removeChild(ta);
            }
            mostrarToast(mensagemSucesso, 'success');
        } catch (e) {
            console.error("Erro ao copiar para clipboard:", e);
            mostrarToast("Não foi possível copiar automaticamente. Selecione e copie manualmente.", "warning");
        }
    }

    function aguardarComAbort(ms, signal) {
        return new Promise((resolve, reject) => {
            if (signal && signal.aborted) {
                const err = new Error('Operação cancelada.');
                err.cancelled = true;
                reject(err);
                return;
            }
            const timer = setTimeout(() => {
                if (signal) signal.removeEventListener('abort', onAbort);
                resolve();
            }, ms);
            const onAbort = () => {
                clearTimeout(timer);
                const err = new Error('Operação cancelada.');
                err.cancelled = true;
                reject(err);
            };
            if (signal) {
                signal.addEventListener('abort', onAbort, { once: true });
            }
        });
    }

    async function fetchComTimeout(url, options = {}, timeoutMs = AI_FETCH_TIMEOUT_MS) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            return await fetch(url, { ...options, signal: controller.signal });
        } finally {
            clearTimeout(timer);
        }
    }

    // =========================================================================
    // 2. Editores CodeMirror (Inspeção e Templates) e Visualização de Exercícios
    // =========================================================================
    const TEMAS_CODEMIRROR_VALIDOS = new Set(
        (window.CodeCheckCSyntax && Array.isArray(window.CodeCheckCSyntax.TEMAS_VALIDOS))
            ? window.CodeCheckCSyntax.TEMAS_VALIDOS
            : [
                'vscode-dark', 'tokyo-night', 'dracula', 'monokai', 'material-darker',
                'darcula', 'nord', 'ayu-mirage', 'cobalt', 'default', 'eclipse', 'idea'
            ]
    );
    const temaProfSalvoRaw = localStorage.getItem('codecheck_prof_editor_theme') || 'dracula';
    const temaProfSalvo = TEMAS_CODEMIRROR_VALIDOS.has(temaProfSalvoRaw) ? temaProfSalvoRaw : 'dracula';
    if (selectTemaProf) selectTemaProf.value = temaProfSalvo;
    document.querySelectorAll('.select-tema-template-cm').forEach(sel => {
        sel.value = temaProfSalvo;
    });

    function atualizarMarcadoresTravaProfCM(cmInstance) {
        if (!cmInstance) return;
        cmInstance.clearGutter('locked-gutter');
        const total = cmInstance.lineCount();
        for (let i = 0; i < total; i++) {
            const texto = cmInstance.getLine(i) || '';
            cmInstance.removeLineClass(i, 'background', 'cm-prof-locked-line');
            cmInstance.removeLineClass(i, 'background', 'cm-prof-output-line');
            if (/^\s*###/.test(texto)) {
                const marker = document.createElement('div');
                marker.style.textAlign = 'center';
                marker.innerHTML = '<span class="d-inline-flex align-items-center justify-content-center" style="gap: 3px;" title="Esse print é usado para a validação"><i class="fas fa-lock text-success" style="font-size: 0.72rem;"></i><span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:#28a745;box-shadow:0 0 3px #28a745;"></span></span>';
                cmInstance.setGutterMarker(i, 'locked-gutter', marker);
                cmInstance.addLineClass(i, 'background', 'cm-prof-output-line');
            } else if (/^\s*\*\*\*/.test(texto)) {
                const marker = document.createElement('div');
                marker.style.textAlign = 'center';
                marker.innerHTML = '<i class="fas fa-lock text-muted" style="font-size: 0.72rem; opacity: 0.75;" title="Linha travada para o aluno"></i>';
                cmInstance.setGutterMarker(i, 'locked-gutter', marker);
                cmInstance.addLineClass(i, 'background', 'cm-prof-locked-line');
            }
        }
    }

    let editorInspecaoCM = null;
    let linhasAvisoInspecaoDestacadas = [];
    function limparDestaqueLinhasInspecao() {
        if (!editorInspecaoCM || linhasAvisoInspecaoDestacadas.length === 0) {
            linhasAvisoInspecaoDestacadas = [];
            return;
        }
        linhasAvisoInspecaoDestacadas.forEach(handle => {
            try {
                editorInspecaoCM.removeLineClass(handle, 'background', 'linha-aviso-qualidade-cm');
            } catch (_) { }
        });
        linhasAvisoInspecaoDestacadas = [];
    }
    function destacarLinhasAvisoInspecao(linhas) {
        limparDestaqueLinhasInspecao();
        if (!editorInspecaoCM || !Array.isArray(linhas) || linhas.length === 0) return;
        const totalLinhas = editorInspecaoCM.lineCount();
        const vistas = new Set();
        linhas.forEach(n => {
            const num = Number(n);
            if (!Number.isInteger(num) || num < 1 || num > totalLinhas || vistas.has(num)) return;
            vistas.add(num);
            const handle = editorInspecaoCM.addLineClass(num - 1, 'background', 'linha-aviso-qualidade-cm');
            if (handle) linhasAvisoInspecaoDestacadas.push(handle);
        });
    }
    if (textareaInspecao && window.CodeMirror) {
        editorInspecaoCM = CodeMirror.fromTextArea(textareaInspecao, {
            mode: 'text/x-csrc',
            theme: temaProfSalvo,
            lineNumbers: true,
            readOnly: false,
            indentUnit: 4,
            tabSize: 4
        });
        if (window.CodeCheckCSyntax && typeof window.CodeCheckCSyntax.aplicarRealceSematicoC === 'function') {
            window.CodeCheckCSyntax.aplicarRealceSematicoC(editorInspecaoCM);
        }
    }

    let editorTemplateMainCM = null;
    let editorTemplateFuncCM = null;

    if (textareaTemplateMain && window.CodeMirror) {
        editorTemplateMainCM = CodeMirror.fromTextArea(textareaTemplateMain, {
            mode: 'text/x-csrc',
            theme: temaProfSalvo,
            lineNumbers: true,
            gutters: ['CodeMirror-linenumbers', 'locked-gutter'],
            autoCloseBrackets: true,
            indentUnit: 4,
            tabSize: 4,
            indentWithTabs: false
        });
        if (window.CodeCheckCSyntax && typeof window.CodeCheckCSyntax.aplicarRealceSematicoC === 'function') {
            window.CodeCheckCSyntax.aplicarRealceSematicoC(editorTemplateMainCM);
        }
        editorTemplateMainCM.on('change', (cm) => {
            textareaTemplateMain.value = cm.getValue();
            atualizarMarcadoresTravaProfCM(cm);
        });
    }

    if (textareaTemplateFunc && window.CodeMirror) {
        editorTemplateFuncCM = CodeMirror.fromTextArea(textareaTemplateFunc, {
            mode: 'text/x-csrc',
            theme: temaProfSalvo,
            lineNumbers: true,
            gutters: ['CodeMirror-linenumbers', 'locked-gutter'],
            autoCloseBrackets: true,
            indentUnit: 4,
            tabSize: 4,
            indentWithTabs: false
        });
        if (window.CodeCheckCSyntax && typeof window.CodeCheckCSyntax.aplicarRealceSematicoC === 'function') {
            window.CodeCheckCSyntax.aplicarRealceSematicoC(editorTemplateFuncCM);
        }
        editorTemplateFuncCM.on('change', (cm) => {
            textareaTemplateFunc.value = cm.getValue();
            atualizarMarcadoresTravaProfCM(cm);
            if (typeof atualizarVisibilidadeFloatPrecision === 'function') {
                atualizarVisibilidadeFloatPrecision();
            }
            if (typeof atualizarTodosItensTesteModo === 'function') {
                atualizarTodosItensTesteModo();
            }
        });
    }

    if (window.ResizeObserver) {
        const roProfTemplate = new ResizeObserver(() => {
            if (editorTemplateMainCM) editorTemplateMainCM.refresh();
            if (editorTemplateFuncCM) editorTemplateFuncCM.refresh();
        });
        document.querySelectorAll('.cm-template-wrapper').forEach(el => roProfTemplate.observe(el));
    }

    function definirValorTemplateMain(valor) {
        const v = String(valor || '');
        if (textareaTemplateMain) textareaTemplateMain.value = v;
        if (editorTemplateMainCM && editorTemplateMainCM.getValue() !== v) {
            editorTemplateMainCM.setValue(v);
        }
        if (editorTemplateMainCM) {
            atualizarMarcadoresTravaProfCM(editorTemplateMainCM);
            setTimeout(() => editorTemplateMainCM.refresh(), 20);
        }
    }

    function definirValorTemplateFuncao(valor) {
        const v = String(valor || '');
        if (textareaTemplateFunc) textareaTemplateFunc.value = v;
        if (editorTemplateFuncCM && editorTemplateFuncCM.getValue() !== v) {
            editorTemplateFuncCM.setValue(v);
        }
        if (editorTemplateFuncCM) {
            atualizarMarcadoresTravaProfCM(editorTemplateFuncCM);
            setTimeout(() => editorTemplateFuncCM.refresh(), 20);
        }
    }

    function aplicarTemaEditoresProf(novoTema) {
        const temaSeguro = TEMAS_CODEMIRROR_VALIDOS.has(novoTema) ? novoTema : 'dracula';
        if (selectTemaProf) selectTemaProf.value = temaSeguro;
        document.querySelectorAll('.select-tema-template-cm').forEach(sel => {
            sel.value = temaSeguro;
        });
        if (editorInspecaoCM) editorInspecaoCM.setOption('theme', temaSeguro);
        if (editorTemplateMainCM) editorTemplateMainCM.setOption('theme', temaSeguro);
        if (editorTemplateFuncCM) editorTemplateFuncCM.setOption('theme', temaSeguro);
        localStorage.setItem('codecheck_prof_editor_theme', temaSeguro);
    }

    if (selectTemaProf) {
        selectTemaProf.addEventListener('change', () => {
            aplicarTemaEditoresProf(selectTemaProf.value);
        });
    }

    document.querySelectorAll('.select-tema-template-cm').forEach(sel => {
        sel.addEventListener('change', () => {
            aplicarTemaEditoresProf(sel.value);
        });
    });

    if (btnCopiarCodigoAluno && editorInspecaoCM) {
        btnCopiarCodigoAluno.onclick = async () => {
            const codigo = editorInspecaoCM.getValue();
            if (!codigo || codigo.startsWith('//')) return;

            try {
                await navigator.clipboard.writeText(codigo);
                const textoOriginal = btnCopiarCodigoAluno.innerHTML;
                btnCopiarCodigoAluno.innerHTML = '<i class="fas fa-check text-success mr-1"></i> Copiado!';
                btnCopiarCodigoAluno.classList.remove('btn-outline-secondary');
                btnCopiarCodigoAluno.classList.add('btn-outline-success');
                mostrarToast("Código copiado para a área de transferência!", "success", 2000);

                setTimeout(() => {
                    btnCopiarCodigoAluno.innerHTML = textoOriginal;
                    btnCopiarCodigoAluno.classList.remove('btn-outline-success');
                    btnCopiarCodigoAluno.classList.add('btn-outline-secondary');
                }, 2000);
            } catch (err) {
                mostrarToast("Não foi possível copiar o código automaticamente.", "warning");
            }
        };
    }

    const CHAVE_SPLIT_DOSSIE = 'codecheck_prof_dossie_split_pct';
    const CHAVE_ALTURA_EDITOR_DOSSIE = 'codecheck_prof_dossie_editor_height';
    const SPLIT_DOSSIE_PADRAO = 42;
    const ALTURA_EDITOR_DOSSIE_PADRAO = 400;

    const dossieSplitContainerEl = $('dossie-split-container');
    const splitterDossieProfEl = $('splitter-dossie-prof');
    const resizerAlturaEditorDossieEl = $('resizer-altura-editor-dossie');

    function aplicarDimensoesSalvasDossie() {
        if (dossieSplitContainerEl) {
            let pct = SPLIT_DOSSIE_PADRAO;
            try {
                const savedPct = parseFloat(localStorage.getItem(CHAVE_SPLIT_DOSSIE));
                if (Number.isFinite(savedPct)) {
                    pct = Math.min(62, Math.max(26, savedPct));
                }
            } catch { }
            dossieSplitContainerEl.style.setProperty('--dossie-left-width', `${pct.toFixed(2)}%`);
        }

        if (editorInspecaoCM) {
            let altura = ALTURA_EDITOR_DOSSIE_PADRAO;
            try {
                const savedHeight = parseInt(localStorage.getItem(CHAVE_ALTURA_EDITOR_DOSSIE), 10);
                if (Number.isFinite(savedHeight)) {
                    altura = Math.min(780, Math.max(200, savedHeight));
                }
            } catch { }
            editorInspecaoCM.setSize(null, `${altura}px`);
            editorInspecaoCM.refresh();
        }
    }

    aplicarDimensoesSalvasDossie();

    if (splitterDossieProfEl && dossieSplitContainerEl) {
        let arrastandoSplitDossie = false;

        const iniciarSplitDossie = () => {
            arrastandoSplitDossie = true;
            splitterDossieProfEl.classList.add('arrastando');
            document.body.classList.add('arrastando-splitter');
        };

        const moverSplitDossie = (clientX) => {
            if (!arrastandoSplitDossie) return;
            const rect = dossieSplitContainerEl.getBoundingClientRect();
            if (!rect.width) return;
            const bruto = ((clientX - rect.left) / rect.width) * 100;
            const pct = Math.min(62, Math.max(26, bruto));
            dossieSplitContainerEl.style.setProperty('--dossie-left-width', `${pct.toFixed(2)}%`);
            if (editorInspecaoCM) editorInspecaoCM.refresh();
        };

        const finalizarSplitDossie = () => {
            if (!arrastandoSplitDossie) return;
            arrastandoSplitDossie = false;
            splitterDossieProfEl.classList.remove('arrastando');
            document.body.classList.remove('arrastando-splitter');
            const valAtual = dossieSplitContainerEl.style.getPropertyValue('--dossie-left-width');
            if (valAtual) {
                try {
                    localStorage.setItem(CHAVE_SPLIT_DOSSIE, String(parseFloat(valAtual)));
                } catch { }
            }
            if (editorInspecaoCM) editorInspecaoCM.refresh();
        };

        splitterDossieProfEl.addEventListener('mousedown', (e) => {
            e.preventDefault();
            iniciarSplitDossie();
        });

        window.addEventListener('mousemove', (e) => {
            if (arrastandoSplitDossie) moverSplitDossie(e.clientX);
        });

        window.addEventListener('mouseup', finalizarSplitDossie);

        splitterDossieProfEl.addEventListener('touchstart', () => {
            iniciarSplitDossie();
        }, { passive: true });

        window.addEventListener('touchmove', (e) => {
            if (arrastandoSplitDossie && e.touches && e.touches.length > 0) {
                moverSplitDossie(e.touches[0].clientX);
            }
        }, { passive: true });

        window.addEventListener('touchend', finalizarSplitDossie);

        splitterDossieProfEl.addEventListener('dblclick', () => {
            try {
                localStorage.removeItem(CHAVE_SPLIT_DOSSIE);
            } catch { }
            dossieSplitContainerEl.style.setProperty('--dossie-left-width', `${SPLIT_DOSSIE_PADRAO}%`);
            if (editorInspecaoCM) editorInspecaoCM.refresh();
        });
    }

    if (resizerAlturaEditorDossieEl) {
        let arrastandoAlturaDossie = false;
        let inicioYDossie = 0;
        let alturaInicialDossie = ALTURA_EDITOR_DOSSIE_PADRAO;

        const iniciarAlturaDossie = (clientY) => {
            if (!editorInspecaoCM) return;
            arrastandoAlturaDossie = true;
            inicioYDossie = clientY;
            const wrapper = editorInspecaoCM.getWrapperElement();
            alturaInicialDossie = wrapper ? wrapper.offsetHeight : ALTURA_EDITOR_DOSSIE_PADRAO;
            resizerAlturaEditorDossieEl.classList.add('arrastando');
            document.body.classList.add('arrastando-altura-editor');
        };

        const moverAlturaDossie = (clientY) => {
            if (!arrastandoAlturaDossie || !editorInspecaoCM) return;
            const deltaY = clientY - inicioYDossie;
            const novaAltura = Math.min(780, Math.max(200, Math.round(alturaInicialDossie + deltaY)));
            editorInspecaoCM.setSize(null, `${novaAltura}px`);
            editorInspecaoCM.refresh();
        };

        const finalizarAlturaDossie = () => {
            if (!arrastandoAlturaDossie || !editorInspecaoCM) return;
            arrastandoAlturaDossie = false;
            resizerAlturaEditorDossieEl.classList.remove('arrastando');
            document.body.classList.remove('arrastando-altura-editor');
            const wrapper = editorInspecaoCM.getWrapperElement();
            if (wrapper) {
                try {
                    localStorage.setItem(CHAVE_ALTURA_EDITOR_DOSSIE, String(wrapper.offsetHeight));
                } catch { }
            }
            editorInspecaoCM.refresh();
        };

        resizerAlturaEditorDossieEl.addEventListener('mousedown', (e) => {
            e.preventDefault();
            iniciarAlturaDossie(e.clientY);
        });

        window.addEventListener('mousemove', (e) => {
            if (arrastandoAlturaDossie) moverAlturaDossie(e.clientY);
        });

        window.addEventListener('mouseup', finalizarAlturaDossie);

        resizerAlturaEditorDossieEl.addEventListener('touchstart', (e) => {
            if (e.touches && e.touches.length > 0) {
                iniciarAlturaDossie(e.touches[0].clientY);
            }
        }, { passive: true });

        window.addEventListener('touchmove', (e) => {
            if (arrastandoAlturaDossie && e.touches && e.touches.length > 0) {
                moverAlturaDossie(e.touches[0].clientY);
            }
        }, { passive: true });

        window.addEventListener('touchend', finalizarAlturaDossie);

        resizerAlturaEditorDossieEl.addEventListener('dblclick', () => {
            if (!editorInspecaoCM) return;
            try {
                localStorage.removeItem(CHAVE_ALTURA_EDITOR_DOSSIE);
            } catch { }
            editorInspecaoCM.setSize(null, `${ALTURA_EDITOR_DOSSIE_PADRAO}px`);
            editorInspecaoCM.refresh();
        });
    }

    window.jQuery('#modalHistoricoAluno').on('shown.bs.modal', () => {
        aplicarDimensoesSalvasDossie();
        if (editorInspecaoCM) {
            editorInspecaoCM.refresh();
            setTimeout(() => {
                aplicarDimensoesSalvasDossie();
            }, 80);
        }
    });

    window.jQuery('#modalHistoricoAluno').on('hidden.bs.modal', () => {
        fecharPainelComentarioDossie();
    });

    function prepararModalVerExercicioCarregando(showImportButton, isRetornoParaLista) {
        const tituloEl = $('modalVerExTitulo');
        const metaBadgesEl = $('modalVerExMetaBadges');
        const descEl = $('modalVerExDescricao');
        const templateContainerEl = $('modalVerExTemplateContainer');
        const sigInfoEl = $('modalVerExSignatureInfo');
        const templateCodeEl = $('modalVerExTemplateCode');
        const tempoEl = $('modalVerExTempoLimite');
        const testeLabelEl = $('modalVerExTesteLabel');
        const testeEl = $('modalVerExTeste');
        const btnFechar = $('btnFecharModalVerEx');
        const btnTestar = $('modalBtnTestarExAberto');
        const btnImportar = $('modalBtnCopiarExAberto');

        if (tituloEl) {
            tituloEl.innerHTML = '<i class="fas fa-file-code text-primary mr-2"></i> Carregando...';
        }
        if (metaBadgesEl) {
            metaBadgesEl.innerHTML = '';
        }
        if (tempoEl) {
            tempoEl.innerText = '...';
        }
        if (descEl) {
            descEl.innerHTML = '<div class="text-center text-muted py-3"><i class="fas fa-spinner fa-spin mr-2"></i>Carregando enunciado...</div>';
        }
        if (templateContainerEl) {
            templateContainerEl.style.display = 'none';
        }
        if (sigInfoEl) {
            sigInfoEl.textContent = '';
        }
        if (templateCodeEl) {
            templateCodeEl.textContent = '';
        }
        if (testeLabelEl) {
            testeLabelEl.innerHTML = '<i class="fas fa-vial mr-1"></i> Exemplo de Caso de Teste:';
        }
        if (testeEl) {
            testeEl.innerHTML = '<div class="text-center text-muted py-2"><i class="fas fa-spinner fa-spin mr-2"></i>Carregando caso de teste...</div>';
        }
        if (btnFechar) {
            if (isRetornoParaLista) {
                btnFechar.innerHTML = '<i class="fas fa-arrow-left mr-1"></i> Voltar';
            } else {
                btnFechar.innerText = 'Fechar';
            }
        }
        if (btnTestar) {
            btnTestar.disabled = true;
            btnTestar.onclick = null;
        }
        if (btnImportar) {
            btnImportar.style.display = showImportButton ? 'inline-block' : 'none';
            btnImportar.disabled = true;
            btnImportar.onclick = null;
        }
    }

    function mostrarErroModalVerExercicio(mensagem) {
        const tituloEl = $('modalVerExTitulo');
        const metaBadgesEl = $('modalVerExMetaBadges');
        const descEl = $('modalVerExDescricao');
        const templateContainerEl = $('modalVerExTemplateContainer');
        const tempoEl = $('modalVerExTempoLimite');
        const testeEl = $('modalVerExTeste');

        if (tituloEl) {
            tituloEl.innerHTML = '<i class="fas fa-file-code text-primary mr-2"></i> Erro ao carregar exercício';
        }
        if (metaBadgesEl) {
            metaBadgesEl.innerHTML = '';
        }
        if (tempoEl) {
            tempoEl.innerText = '-';
        }
        if (descEl) {
            descEl.innerHTML = `<div class="text-danger">${escapeHtml(mensagem)}</div>`;
        }
        if (templateContainerEl) {
            templateContainerEl.style.display = 'none';
        }
        if (testeEl) {
            testeEl.innerHTML = '<span class="text-muted">-</span>';
        }
        mostrarToast(mensagem, 'danger');
    }

    async function exibirDetalhesExercicioModal(exerciseId, showImportButton = false, modalOrigem = null) {
        if (!exerciseId) return;
        const seq = ++reqInspecaoExercicioSeq;
        const isRetornoParaLista = !!(modalOrigem && window.jQuery(modalOrigem).hasClass('show'));

        if (isRetornoParaLista) {
            modalOrigemRetorno = modalOrigem;
            await new Promise(resolve => {
                window.jQuery(modalOrigem).one('hidden.bs.modal', resolve).modal('hide');
            });
        } else {
            modalOrigemRetorno = null;
        }

        if (seq !== reqInspecaoExercicioSeq) return;

        prepararModalVerExercicioCarregando(showImportButton, isRetornoParaLista);
        window.jQuery('#modalVerExercicioIndividual').modal('show');

        try {
            const res = await fetch(comLtik(`/judge/professor/exercicios/${encodeURIComponent(exerciseId)}?mode=inspect`));
            let data = {};
            try {
                data = await res.json();
            } catch (_) {
                data = {};
            }
            if (seq !== reqInspecaoExercicioSeq) return;

            if (!res.ok || !data.success || !data.exercicio) {
                mostrarErroModalVerExercicio(data.error || 'Não foi possível carregar os detalhes do exercício.');
                return;
            }

            abrirModalUnificado(data.exercicio, showImportButton, isRetornoParaLista);
        } catch (err) {
            if (seq !== reqInspecaoExercicioSeq) return;
            mostrarErroModalVerExercicio('Erro de conexão ao buscar exercício no banco de dados.');
        }
    }

    function normalizarModoExercicio(modo) {
        if (modo === 'main_custom' || modo === 'function') return modo;
        return 'main_default';
    }

    function obterBadgeModoExercicio() {
        return '';
    }

    function parsearAssinaturaFuncao(sigOuTemplate) {
        if (!sigOuTemplate || typeof sigOuTemplate !== 'string' || !window.FuncaoC) return null;
        const r = window.FuncaoC.parsearAssinatura(sigOuTemplate);
        if (r && r.valido) return r;
        if (r && r.isVoid) return { isVoid: true, error: 'Funções do tipo void não são suportadas no Modo Função. Utilize o Modo Main Personalizada.' };
        return null;
    }

    function habilitarTabEmTextarea(textareaEl) {
        if (!textareaEl) return;
        textareaEl.addEventListener('keydown', function (e) {
            if (e.key === 'Tab') {
                e.preventDefault();
                const start = this.selectionStart;
                const end = this.selectionEnd;
                const val = this.value;
                this.value = val.substring(0, start) + '    ' + val.substring(end);
                this.selectionStart = this.selectionEnd = start + 4;
            }
        });
    }

    habilitarTabEmTextarea($('modal-template-code'));
    habilitarTabEmTextarea($('modal-function-template'));
    habilitarTabEmTextarea($('modal-desc'));

    function formatarEntradaComComentariosProf(rawInput) {
        if (!rawInput || !String(rawInput).trim()) {
            return '<em>(Vazio / sem entrada)</em>';
        }
        const linhas = String(rawInput).replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n$/, '').split('\n');
        return linhas.map(linha => {
            const trim = linha.trim();
            if (trim.startsWith('//')) {
                return `<span style="font-style: italic; opacity: 0.7; color: #6c757d;">${escapeHtml(linha)}</span>`;
            }
            const idx = linha.indexOf('//');
            if (idx >= 0) {
                const parteValor = linha.substring(0, idx);
                const parteComent = linha.substring(idx);
                if (!parteValor.trim()) {
                    return `<span style="font-style: italic; opacity: 0.7; color: #6c757d;">${escapeHtml(linha)}</span>`;
                }
                return `${escapeHtml(parteValor)}<span style="font-style: italic; opacity: 0.7; color: #6c757d;">${escapeHtml(parteComent)}</span>`;
            }
            return escapeHtml(linha);
        }).join('\n');
    }

    function formatarTemplateComTravasProf(templateCode) {
        const linhas = String(templateCode || '').replace(/\r/g, '').split('\n');
        return linhas.map(linha => {
            const ehPrintfOficial = /^\s*###/.test(linha);
            const ehTravada = /^\s*(?:\*\*\*|###)/.test(linha);
            const limpa = linha.replace(/^(\s*)(?:\*\*\*|###)\s?/, '$1');
            if (ehPrintfOficial) {
                return `<span class="d-block px-1 rounded" style="background-color: #e7f3ff; color: #00407a; font-weight: 600;" title="Linha travada (printf oficial)">[###] ${escapeHtml(limpa)}</span>`;
            }
            if (ehTravada) {
                return `<span class="d-block px-1 rounded" style="background-color: #eef1f4; color: #495057;" title="Linha travada para o aluno">[***] ${escapeHtml(limpa)}</span>`;
            }
            return `<span class="d-block px-1">${limpa ? escapeHtml(limpa) : '&nbsp;'}</span>`;
        }).join('');
    }

    function obterLabelModoExercicio(modo) {
        if (modo === 'main_custom') return 'Main Personalizada';
        if (modo === 'function') return 'Modo Função';
        return 'Main Padrão';
    }

    function abrirModalUnificado(ex, showImportButton, isRetornoParaLista) {
        const modoEx = normalizarModoExercicio(ex.exerciseMode);
        const pastaNome = normalizarNomePastaCliente(ex.folder);
        $('modalVerExTitulo').innerHTML = `<i class="fas fa-file-code text-primary mr-2"></i> ${escapeHtml(ex.title)} ${obterBadgeModoExercicio(ex)}`;
        $('modalVerExDescricao').innerText = ex.description || 'Sem descrição cadastrada.';
        $('modalVerExTempoLimite').innerText = `${ex.timeLimit || 5000} ms`;

        const metaBadgesEl = $('modalVerExMetaBadges');
        if (metaBadgesEl) {
            metaBadgesEl.innerHTML = `
                <span class="badge badge-light border text-secondary px-2 py-1"><i class="fas fa-folder mr-1 text-warning"></i>${escapeHtml(pastaNome)}</span>
                <span class="badge badge-light border text-primary px-2 py-1"><i class="fas fa-code mr-1"></i>${escapeHtml(obterLabelModoExercicio(modoEx))}</span>
            `;
        }

        const templateContainerEl = $('modalVerExTemplateContainer');
        const sigInfoEl = $('modalVerExSignatureInfo');
        const templateCodeEl = $('modalVerExTemplateCode');
        const parsedSig = modoEx === 'function' ? parsearAssinaturaFuncao(ex.functionSignature || ex.templateCode) : null;

        if (templateContainerEl && templateCodeEl) {
            if (modoEx === 'main_custom' || modoEx === 'function') {
                templateContainerEl.style.display = 'block';
                if (sigInfoEl) {
                    if (modoEx === 'function') {
                        const sigTexto = ex.functionSignature || (parsedSig && parsedSig.cleanSignature) || '';
                        const isFloat = parsedSig && (parsedSig.returnType === 'float' || parsedSig.returnType === 'double');
                        const precTxt = isFloat ? ` (${typeof ex.floatPrecision === 'number' ? ex.floatPrecision : 2} casas decimais)` : '';
                        sigInfoEl.textContent = sigTexto ? `${sigTexto}${precTxt}` : '';
                    } else {
                        sigInfoEl.textContent = 'Regiões com [***] e [###] são travadas';
                    }
                }
                templateCodeEl.innerHTML = formatarTemplateComTravasProf(ex.templateCode || '');
            } else {
                templateContainerEl.style.display = 'none';
                if (sigInfoEl) sigInfoEl.textContent = '';
                templateCodeEl.textContent = '';
            }
        }

        const testeLabelEl = $('modalVerExTesteLabel');
        const containerTeste = $('modalVerExTeste');
        const testesVisiveis = Array.isArray(ex.tests) ? ex.tests : [];
        if (testeLabelEl) {
            testeLabelEl.innerHTML = testesVisiveis.length > 1
                ? `<i class="fas fa-vial mr-1"></i> Exemplos de Casos de Teste (${testesVisiveis.length}):`
                : '<i class="fas fa-vial mr-1"></i> Exemplo de Caso de Teste:';
        }

        if (testesVisiveis.length > 0) {
            const labelSaida = (modoEx === 'function' && parsedSig && parsedSig.params && parsedSig.params.length > 0)
                ? 'Retorno Esperado (return):'
                : 'Saída Esperada:';

            const blocosTestes = testesVisiveis.map((t, idx) => {
                let entradaHTML = `<pre class="bg-light p-2 border rounded mb-0 text-dark" style="font-size: 0.85rem;">${formatarEntradaComComentariosProf(t.input)}</pre>`;
                if (modoEx === 'function' && parsedSig && parsedSig.params.length > 0) {
                    const pares = window.FuncaoC.formatarEntradaExibicao(t.input, parsedSig);
                    entradaHTML = `<pre class="bg-light p-2 border rounded mb-0 text-dark" style="font-size: 0.85rem;">${pares ? escapeHtml(pares) : '<em>(Vazio)</em>'}</pre>`;
                }
                return `
                    <div class="${idx > 0 ? 'mt-2 pt-2 border-top' : ''}">
                        ${testesVisiveis.length > 1 ? `<div class="small font-weight-bold text-primary mb-1">Exemplo #${idx + 1}</div>` : ''}
                        <div class="row">
                            <div class="col-md-6 mb-1 mb-md-0">
                                <strong class="d-block text-muted">Entrada:</strong>
                                ${entradaHTML}
                            </div>
                            <div class="col-md-6">
                                <strong class="d-block text-muted">${labelSaida}</strong>
                                <pre class="bg-light p-2 border rounded mb-0 text-dark" style="font-size: 0.85rem;">${t.output ? escapeHtml(t.output) : '<em>(Vazio)</em>'}</pre>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

            let avisoProfessor = '';
            if (modoEx === 'function') {
                avisoProfessor = '<div class="alert alert-light border small text-muted p-2 mt-2 mb-0" style="font-size: 0.78rem;"><i class="fas fa-info-circle text-info mr-1"></i> <strong>Atenção:</strong> O aluno implementa apenas o corpo da função e retorna o resultado com "return". As linhas com cadeado são protegidas.</div>';
            } else if (modoEx === 'main_custom') {
                avisoProfessor = '<div class="alert alert-light border small text-muted p-2 mt-2 mb-0" style="font-size: 0.78rem;"><i class="fas fa-info-circle text-info mr-1"></i> <strong>Atenção:</strong> As entradas correspondem aos comandos de leitura ("scanf"). As linhas com cadeado são protegidas e o corretor avalia exclusivamente o que for impresso pelo(s) "printf" travado(s) no código.</div>';
            } else {
                avisoProfessor = '<div class="alert alert-light border small text-muted p-2 mt-2 mb-0" style="font-size: 0.78rem;"><i class="fas fa-info-circle text-info mr-1"></i> <strong>Atenção:</strong> As entradas do programa correspondem aos comandos de leitura ("scanf") e as saídas aos comandos de impressão ("printf").</div>';
            }

            containerTeste.innerHTML = `${blocosTestes}${avisoProfessor}`;
        } else {
            containerTeste.innerHTML = '<span class="text-muted">Nenhum caso de teste disponível para exibição.</span>';
        }

        const btnFechar = $('btnFecharModalVerEx');
        if (btnFechar) {
            if (isRetornoParaLista) {
                btnFechar.innerHTML = '<i class="fas fa-arrow-left mr-1"></i> Voltar';
            } else {
                btnFechar.innerText = 'Fechar';
            }
        }

        const btnTestar = $('modalBtnTestarExAberto');
        if (btnTestar) {
            btnTestar.disabled = false;
            btnTestar.onclick = () => {
                modalOrigemRetorno = null;
                window.jQuery('#modalVerExercicioIndividual').modal('hide');
                abrirVisualizadorAluno(`exerciseId=${ex._id}`);
            };
        }

        const btnImportar = $('modalBtnCopiarExAberto');
        if (btnImportar) {
            btnImportar.style.display = showImportButton ? 'inline-block' : 'none';
            btnImportar.disabled = !showImportButton;
            if (showImportButton) {
                btnImportar.onclick = () => {
                    modalOrigemRetorno = null;
                    window.jQuery('#modalVerExercicioIndividual').modal('hide');
                    executarImportacaoExercicio(ex._id);
                };
            }
        }

        if (!window.jQuery('#modalVerExercicioIndividual').hasClass('show')) {
            window.jQuery('#modalVerExercicioIndividual').modal('show');
        }
    }

    window.jQuery('#modalVerExercicioIndividual').on('hidden.bs.modal', function () {
        if (modalOrigemRetorno) {
            const destino = modalOrigemRetorno;
            modalOrigemRetorno = null;
            setTimeout(() => {
                window.jQuery(destino).modal('show');
            }, 50);
        }
    });

    // =========================================================================
    // 3. Configuração de Regras da Atividade e Status da IA Local
    // =========================================================================
    if (chkLimiteTentativas && boxTentativas) {
        chkLimiteTentativas.addEventListener('change', () => {
            boxTentativas.style.display = chkLimiteTentativas.checked ? 'flex' : 'none';
        });
    }

    if (chkTempoAtividade && boxTempoAtividade) {
        chkTempoAtividade.addEventListener('change', () => {
            boxTempoAtividade.style.display = chkTempoAtividade.checked ? 'flex' : 'none';
        });
    }

    if (modalAtivChkTentativas && modalAtivBoxTentativas) {
        modalAtivChkTentativas.onchange = () => {
            modalAtivBoxTentativas.style.display = modalAtivChkTentativas.checked ? 'flex' : 'none';
        };
    }

    if (modalAtivChkTempo && modalAtivBoxTempo) {
        modalAtivChkTempo.onchange = () => {
            modalAtivBoxTempo.style.display = modalAtivChkTempo.checked ? 'flex' : 'none';
        };
    }

    function normalizarWarmthProf(v) {
        const n = parseInt(v, 10);
        return (n === 1 || n === 2 || n === 3) ? n : 2;
    }

    function fecharPopoversTemperatura(raiz) {
        if (!window.jQuery || typeof window.jQuery.fn.popover !== 'function') return;
        const alvo = raiz ? window.jQuery(raiz).find('.btn-ia-warmth-popover') : window.jQuery('.btn-ia-warmth-popover');
        if (alvo.length) alvo.popover('hide');
    }

    function sincronizarBotaoSubbox(btnToggle, box, ativo, recolher) {
        if (btnToggle) {
            btnToggle.style.display = ativo ? 'inline-flex' : 'none';
        }
        if (!ativo || recolher) {
            if (box) {
                box.style.display = 'none';
                fecharPopoversTemperatura(box);
            }
            if (btnToggle) {
                atualizarEstadoBotaoExplicacao(btnToggle, false);
            }
        }
    }

    function configurarToggleSuporteIA(chkMaster, box, btnToggle, chkSyntax, chkLogic, chkLimit, boxLimit, inputLimit, selectWarmth) {
        if (!chkMaster || !box) return;
        chkMaster.addEventListener('change', () => {
            if (chkMaster.checked) {
                sincronizarBotaoSubbox(btnToggle, box, true, false);
                if (chkSyntax && chkLogic && !chkSyntax.checked && !chkLogic.checked) {
                    chkSyntax.checked = true;
                    chkLogic.checked = true;
                }
                if (chkLimit && boxLimit) {
                    boxLimit.style.display = chkLimit.checked ? 'flex' : 'none';
                }
                if (selectWarmth && !['1', '2', '3'].includes(String(selectWarmth.value))) {
                    selectWarmth.value = '2';
                }
            } else {
                sincronizarBotaoSubbox(btnToggle, box, false, true);
                if (chkSyntax) chkSyntax.checked = false;
                if (chkLogic) chkLogic.checked = false;
                if (chkLimit) chkLimit.checked = false;
                if (boxLimit) boxLimit.style.display = 'none';
            }
        });
        if (chkLimit && boxLimit) {
            chkLimit.addEventListener('change', () => {
                boxLimit.style.display = chkLimit.checked ? 'flex' : 'none';
                if (chkLimit.checked && inputLimit && !inputLimit.value) {
                    inputLimit.value = '5';
                }
            });
        }
    }

    configurarToggleSuporteIA(chkSuporteIA, boxSuporteIA, btnToggleBoxSuporteIA, chkIaSyntax, chkIaLogic, chkIaLimitHints, boxIaMaxHints, inputIaMaxHints, selectIaMaxWarmth);
    configurarToggleSuporteIA(modalAtivChkSuporteIA, modalAtivBoxSuporteIA, modalAtivBtnToggleBoxSuporteIA, modalAtivChkIaSyntax, modalAtivChkIaLogic, modalAtivChkIaLimitHints, modalAtivBoxIaMaxHints, modalAtivInputIaMaxHints, modalAtivSelectIaMaxWarmth);

    const QUALITY_WARNING_KEYS = ['uninitialized', 'returnType', 'unusedVariable', 'signCompare', 'shadow', 'missingFree'];

    const chkAvisosQualidade = $('chk-avisos-qualidade');
    const btnToggleBoxAvisosQualidade = $('btn-toggle-box-avisos-qualidade');
    const boxAvisosQualidade = $('box-avisos-qualidade');
    const chkQwShowHints = $('chk-qw-show-hints');
    const mapaCheckboxesQualidadePainel = {
        uninitialized: $('chk-qw-uninitialized'),
        returnType: $('chk-qw-return-type'),
        unusedVariable: $('chk-qw-unused-variable'),
        signCompare: $('chk-qw-sign-compare'),
        shadow: $('chk-qw-shadow'),
        missingFree: $('chk-qw-missing-free')
    };

    const modalAtivChkAvisosQualidade = $('modal-ativ-chk-avisos-qualidade');
    const modalAtivBtnToggleBoxAvisosQualidade = $('modal-ativ-btn-toggle-box-avisos-qualidade');
    const modalAtivBoxAvisosQualidade = $('modal-ativ-box-avisos-qualidade');
    const modalAtivChkQwShowHints = $('modal-ativ-chk-qw-show-hints');
    const mapaCheckboxesQualidadeModal = {
        uninitialized: $('modal-ativ-chk-qw-uninitialized'),
        returnType: $('modal-ativ-chk-qw-return-type'),
        unusedVariable: $('modal-ativ-chk-qw-unused-variable'),
        signCompare: $('modal-ativ-chk-qw-sign-compare'),
        shadow: $('modal-ativ-chk-qw-shadow'),
        missingFree: $('modal-ativ-chk-qw-missing-free')
    };

    function configurarToggleAvisosQualidade(chkMaster, box, btnToggle, checkboxesMap) {
        if (!chkMaster || !box) return;
        const inputs = QUALITY_WARNING_KEYS.map(k => checkboxesMap[k]).filter(Boolean);
        chkMaster.addEventListener('change', () => {
            if (chkMaster.checked) {
                sincronizarBotaoSubbox(btnToggle, box, true, false);
                const algumaMarcada = inputs.some(el => el.checked);
                if (!algumaMarcada) {
                    inputs.forEach(el => { el.checked = true; });
                }
            } else {
                sincronizarBotaoSubbox(btnToggle, box, false, true);
            }
        });
        inputs.forEach(inp => {
            inp.addEventListener('change', () => {
                const algumaMarcada = inputs.some(el => el.checked);
                if (!algumaMarcada && chkMaster.checked) {
                    chkMaster.checked = false;
                    sincronizarBotaoSubbox(btnToggle, box, false, true);
                }
            });
        });
    }

    function lerRegrasQualidadeUI(chkMaster, checkboxesMap, chkShowHints) {
        const ativo = chkMaster ? chkMaster.checked : true;
        const rules = {};
        QUALITY_WARNING_KEYS.forEach(k => {
            const el = checkboxesMap[k];
            rules[k] = el ? !!el.checked : true;
        });
        return {
            enableQualityWarnings: ativo,
            showQualityWarningHints: chkShowHints ? !!chkShowHints.checked : true,
            qualityWarningRules: rules
        };
    }

    function aplicarRegrasQualidadeUI(chkMaster, box, btnToggle, checkboxesMap, ativoRaw, rulesRaw, chkShowHints, showHintsRaw) {
        const ativo = ativoRaw !== false;
        const rulesObj = (rulesRaw && typeof rulesRaw === 'object') ? rulesRaw : {};
        if (chkMaster) chkMaster.checked = ativo;
        sincronizarBotaoSubbox(btnToggle, box, ativo, true);
        QUALITY_WARNING_KEYS.forEach(k => {
            const el = checkboxesMap[k];
            if (el) el.checked = rulesObj[k] !== false;
        });
        if (chkShowHints) chkShowHints.checked = showHintsRaw !== false;
    }

    configurarToggleAvisosQualidade(chkAvisosQualidade, boxAvisosQualidade, btnToggleBoxAvisosQualidade, mapaCheckboxesQualidadePainel);
    configurarToggleAvisosQualidade(modalAtivChkAvisosQualidade, modalAtivBoxAvisosQualidade, modalAtivBtnToggleBoxAvisosQualidade, mapaCheckboxesQualidadeModal);

    if (window.jQuery && typeof window.jQuery.fn.tooltip === 'function') {
        window.jQuery('[data-toggle="tooltip"]').tooltip({
            container: 'body',
            boundary: 'viewport',
            trigger: 'hover focus',
            template: '<div class="tooltip prof-qw-tooltip" role="tooltip"><div class="arrow"></div><div class="tooltip-inner"></div></div>'
        });
    }

    if (window.jQuery && typeof window.jQuery.fn.popover === 'function') {
        const tplPopoverTemp = document.getElementById('tpl-popover-ia-temperatura');
        const htmlPopoverTemp = tplPopoverTemp ? tplPopoverTemp.innerHTML : '';
        window.jQuery('.btn-ia-warmth-popover').popover({
            container: 'body',
            boundary: 'viewport',
            html: true,
            sanitize: false,
            placement: 'left',
            trigger: 'click',
            title: 'Como funciona a temperatura da IA',
            content: () => htmlPopoverTemp,
            template: '<div class="popover prof-ia-warmth-popover" role="tooltip"><div class="arrow"></div><h3 class="popover-header"></h3><div class="popover-body"></div></div>'
        }).on('show.bs.popover', function () {
            if (typeof window.jQuery.fn.tooltip === 'function') {
                window.jQuery(this).closest('[data-toggle="tooltip"]').tooltip('hide');
            }
        });

        document.addEventListener('click', (e) => {
            const target = e.target;
            if (!target || typeof target.closest !== 'function') return;
            if (target.closest('.btn-ia-warmth-popover') || target.closest('.prof-ia-warmth-popover')) return;
            fecharPopoversTemperatura();
        });

        window.jQuery('#modalEditarAtividade').on('hidden.bs.modal', () => {
            fecharPopoversTemperatura();
        });
    }

    function aplicarBadgeStatusIA(data) {
        if (!badgeCotaIA) return;
        const disponivel = !!(data && data.available);
        const modelo = (data && data.model) ? String(data.model) : 'local';
        const totalFila = typeof data?.totalInQueue === 'number'
            ? data.totalInQueue
            : (typeof data?.queue?.totalInQueue === 'number' ? data.queue.totalInQueue : 0);
        const aguardando = typeof data?.queued === 'number'
            ? data.queued
            : (typeof data?.queue?.queued === 'number' ? data.queue.queued : 0);

        let textoBadge;
        let badgeClasses;
        if (!disponivel) {
            textoBadge = 'IA: Offline';
            badgeClasses = 'badge badge-light border border-danger text-danger badge-ia-topbar';
        } else if (totalFila > 0) {
            textoBadge = `IA: Online (Fila: ${totalFila})`;
            badgeClasses = 'badge badge-light border border-success text-success badge-ia-topbar';
        } else {
            textoBadge = 'IA: Online';
            badgeClasses = 'badge badge-light border border-success text-success badge-ia-topbar';
        }

        const textoPopover = disponivel
            ? `Modelo ativo no Ollama: ${modelo}. ${totalFila > 0 ? `Online (${totalFila} na fila).` : 'Online.'}`
            : `Serviço Ollama offline (modelo configurado: ${modelo}).`;

        badgeCotaIA.textContent = textoBadge;
        badgeCotaIA.className = badgeClasses;
        badgeCotaIA.setAttribute('data-content', textoPopover);

        if (window.jQuery && typeof window.jQuery(badgeCotaIA).popover === 'function') {
            const popoverInst = window.jQuery(badgeCotaIA).data('bs.popover');
            if (popoverInst) {
                popoverInst.config.title = 'IA Local (Ollama)';
                popoverInst.config.content = textoPopover;
                if (popoverInst.tip) {
                    const bodyEl = popoverInst.tip.querySelector('.popover-body');
                    if (bodyEl) bodyEl.textContent = textoPopover;
                }
            } else {
                window.jQuery(badgeCotaIA).popover({
                    trigger: 'hover focus click',
                    placement: 'left',
                    title: 'IA Local (Ollama)',
                    content: textoPopover
                });
            }
        }
    }

    async function atualizarStatusCotaIA() {
        if (!badgeCotaIA || sincronizandoStatusIA) return;
        sincronizandoStatusIA = true;
        try {
            const res = await fetch(comLtik('/api/ai-quota'));
            if (!res.ok) {
                aplicarBadgeStatusIA({ available: false, model: 'indisponível' });
                return;
            }
            const data = await res.json();
            aplicarBadgeStatusIA(data);
        } catch (err) {
            aplicarBadgeStatusIA({ available: false, model: 'indisponível' });
        } finally {
            sincronizandoStatusIA = false;
        }
    }

    if (chkDefinirTempo && boxCampoTempo) {
        chkDefinirTempo.addEventListener('change', () => {
            boxCampoTempo.style.display = chkDefinirTempo.checked ? 'block' : 'none';
            if (chkDefinirTempo.checked) {
                const inputTempo = $('modal-tempo-limite');
                if (inputTempo && !inputTempo.value) inputTempo.value = '5000';
            }
        });
    }

    if (btnEditarAtividadeAtiva) {
        btnEditarAtividadeAtiva.onclick = () => {
            if (!idListaAtivaVinculada) {
                mostrarToast("Nenhuma atividade vinculada no momento.", "warning");
                return;
            }

            const cfg = window.atividadeAtivaConfig || {};
            if (modalAtivChkTentativas) {
                modalAtivChkTentativas.checked = !!cfg.isEvaluative;
                modalAtivBoxTentativas.style.display = cfg.isEvaluative ? 'flex' : 'none';
                modalAtivInputTentativas.value = cfg.maxAttempts || 3;
            }

            if (modalAtivChkTempo) {
                modalAtivChkTempo.checked = !!cfg.hasTimeLimit;
                modalAtivBoxTempo.style.display = cfg.hasTimeLimit ? 'flex' : 'none';
                modalAtivInputTempo.value = cfg.timeLimitMinutes || 60;
            }

            if (modalAtivChkGuiaEstruturas) {
                modalAtivChkGuiaEstruturas.checked = cfg.enableSyntaxGuide !== false;
            }
            if (modalAtivChkSistemaNotas) {
                modalAtivChkSistemaNotas.checked = !!cfg.useGradingSystem;
            }

            recolherExplicacoesRegras($('modalEditarAtividade'));

            const suporteAtivoModal = !!(cfg.aiSyntaxHints || cfg.aiLogicHints);
            if (modalAtivChkSuporteIA) {
                modalAtivChkSuporteIA.checked = suporteAtivoModal;
                sincronizarBotaoSubbox(modalAtivBtnToggleBoxSuporteIA, modalAtivBoxSuporteIA, suporteAtivoModal, true);
            }
            if (modalAtivChkIaSyntax) modalAtivChkIaSyntax.checked = !!cfg.aiSyntaxHints;
            if (modalAtivChkIaLogic) modalAtivChkIaLogic.checked = !!cfg.aiLogicHints;
            if (modalAtivChkIaLimitHints) {
                modalAtivChkIaLimitHints.checked = suporteAtivoModal && !!cfg.aiLimitHintsEnabled;
                if (modalAtivBoxIaMaxHints) modalAtivBoxIaMaxHints.style.display = modalAtivChkIaLimitHints.checked ? 'flex' : 'none';
            }
            if (modalAtivInputIaMaxHints) modalAtivInputIaMaxHints.value = cfg.aiMaxHintsPerExercise || 5;
            if (modalAtivSelectIaMaxWarmth) modalAtivSelectIaMaxWarmth.value = String(normalizarWarmthProf(cfg.aiMaxWarmthLevel));
            aplicarRegrasQualidadeUI(
                modalAtivChkAvisosQualidade,
                modalAtivBoxAvisosQualidade,
                modalAtivBtnToggleBoxAvisosQualidade,
                mapaCheckboxesQualidadeModal,
                cfg.enableQualityWarnings,
                cfg.qualityWarningRules,
                modalAtivChkQwShowHints,
                cfg.showQualityWarningHints
            );

            window.jQuery('#modalEditarAtividade').modal('show');
        };
    }

    if (btnSalvarConfigAtividadeModal) {
        btnSalvarConfigAtividadeModal.onclick = async () => {
            const activityIdMeta = document.querySelector('meta[name="activity-id"]');
            const activityId = activityIdMeta ? activityIdMeta.content.trim() : '';
            if (!activityId) return;

            const isEvaluativeModal = !!(modalAtivChkTentativas && modalAtivChkTentativas.checked);
            const maxAttemptsModal = parseInt(modalAtivInputTentativas?.value, 10) || 3;
            const suporteAtivo = !!(modalAtivChkSuporteIA && modalAtivChkSuporteIA.checked);
            const aiSyntaxModal = suporteAtivo && !!(modalAtivChkIaSyntax && modalAtivChkIaSyntax.checked);
            const aiLogicModal = suporteAtivo && !!(modalAtivChkIaLogic && modalAtivChkIaLogic.checked);
            const aiLimitHintsModal = (aiSyntaxModal || aiLogicModal) && !!(modalAtivChkIaLimitHints && modalAtivChkIaLimitHints.checked);
            const aiMaxHintsModal = parseInt(modalAtivInputIaMaxHints?.value, 10) || 5;
            const aiMaxWarmthModal = normalizarWarmthProf(modalAtivSelectIaMaxWarmth?.value);

            if ((isEvaluativeModal && maxAttemptsModal > 200) || (aiLimitHintsModal && aiMaxHintsModal > 200)) {
                mostrarToast("O teto máximo quando o limite de tentativas está ativo é 200.", "danger");
                return;
            }

            btnSalvarConfigAtividadeModal.disabled = true;
            btnSalvarConfigAtividadeModal.innerText = "Salvando...";

            try {
                const res = await fetch(comLtik('/judge/atividade/config'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        activityId,
                        isEvaluative: isEvaluativeModal,
                        maxAttempts: maxAttemptsModal,
                        hasTimeLimit: modalAtivChkTempo.checked,
                        timeLimitMinutes: parseInt(modalAtivInputTempo.value, 10) || 0,
                        aiSyntaxHints: aiSyntaxModal,
                        aiLogicHints: aiLogicModal,
                        aiLimitHintsEnabled: aiLimitHintsModal,
                        aiMaxHintsPerExercise: Math.max(aiMaxHintsModal, 1),
                        aiMaxWarmthLevel: aiMaxWarmthModal,
                        enableSyntaxGuide: !!(modalAtivChkGuiaEstruturas && modalAtivChkGuiaEstruturas.checked),
                        useGradingSystem: !!(modalAtivChkSistemaNotas && modalAtivChkSistemaNotas.checked),
                        ...lerRegrasQualidadeUI(modalAtivChkAvisosQualidade, mapaCheckboxesQualidadeModal, modalAtivChkQwShowHints)
                    })
                });

                let data = {};
                try {
                    data = await res.json();
                } catch (_) {
                    data = { error: await res.text() };
                }
                if (res.ok && data.success) {
                    window.jQuery('#modalEditarAtividade').modal('hide');
                    mostrarToast("Regras da atividade salvas com sucesso!", "success");
                    await carregarEstadoInicial();
                } else {
                    mostrarToast(data.error || "Erro ao salvar regras.", "danger");
                }
            } catch (err) {
                mostrarToast("Erro de conexão ao salvar regras.", "danger");
            } finally {
                btnSalvarConfigAtividadeModal.disabled = false;
                btnSalvarConfigAtividadeModal.innerText = "Salvar Regras da Atividade";
            }
        };
    }

    if (btnVincularLista) {
        btnVincularLista.onclick = async () => {
            const rad = document.querySelector('input[name="listaSelecionada"]:checked');
            const activityIdMeta = document.querySelector('meta[name="activity-id"]');
            const activityId = activityIdMeta ? activityIdMeta.content.trim() : '';
            if (!rad) {
                mostrarToast("Selecione uma lista de atividades primeiro.", "warning");
                return;
            }

            const isEvaluative = chkLimiteTentativas ? chkLimiteTentativas.checked : false;
            const maxAttempts = inputMaxTentativas ? parseInt(inputMaxTentativas.value, 10) || 3 : 3;
            const hasTimeLimit = chkTempoAtividade ? chkTempoAtividade.checked : false;
            const timeLimitMinutes = inputTempoAtividade ? parseInt(inputTempoAtividade.value, 10) || 0 : 0;
            const suporteIaAtivo = !!(chkSuporteIA && chkSuporteIA.checked);
            const aiSyntaxHints = suporteIaAtivo && !!(chkIaSyntax && chkIaSyntax.checked);
            const aiLogicHints = suporteIaAtivo && !!(chkIaLogic && chkIaLogic.checked);
            const aiLimitHintsEnabled = (aiSyntaxHints || aiLogicHints) && !!(chkIaLimitHints && chkIaLimitHints.checked);
            const aiMaxHintsPerExercise = Math.max(parseInt(inputIaMaxHints?.value, 10) || 5, 1);
            const aiMaxWarmthLevel = normalizarWarmthProf(selectIaMaxWarmth?.value);
            const enableSyntaxGuide = chkGuiaEstruturas ? chkGuiaEstruturas.checked : true;
            const cfgQualidadePainel = lerRegrasQualidadeUI(chkAvisosQualidade, mapaCheckboxesQualidadePainel, chkQwShowHints);

            if ((isEvaluative && maxAttempts > 200) || (aiLimitHintsEnabled && aiMaxHintsPerExercise > 200)) {
                mostrarToast("O teto máximo quando o limite de tentativas está ativo é 200.", "danger");
                return;
            }

            async function executarVinculo(forcar = false) {
                let listaVinculadaComSucesso = false;
                btnVincularLista.disabled = true;
                btnVincularLista.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i> Submetendo...';
                try {
                    const res = await fetch(comLtik('/judge/atividade/vincular'), {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            activityId,
                            listId: rad.value,
                            isEvaluative,
                            maxAttempts,
                            hasTimeLimit,
                            timeLimitMinutes,
                            aiSyntaxHints,
                            aiLogicHints,
                            aiLimitHintsEnabled,
                            aiMaxHintsPerExercise,
                            aiMaxWarmthLevel,
                            enableSyntaxGuide,
                            ...cfgQualidadePainel,
                            force: forcar
                        })
                    });
                    let data = {};
                    try {
                        data = await res.json();
                    } catch (_) {
                        data = { error: await res.text() };
                    }
                    if (data.requiresConfirmation) {
                        const confirmou = await confirmarAcao({
                            titulo: 'Substituição de Lista Ativa',
                            mensagem: data.message,
                            textoConfirmar: 'Sim, Trocar Lista',
                            corConfirmar: 'btn-warning text-dark',
                            icone: 'fa-exclamation-triangle text-warning'
                        });

                        if (confirmou) {
                            await executarVinculo(true);
                        }
                        return;
                    }
                    if (res.ok && data.success) {
                        mostrarToast("Lista de atividades submetida com sucesso!", "success");
                        await carregarEstadoInicial(true);
                        listaVinculadaComSucesso = true;
                    } else {
                        mostrarToast(data.error || "Não autorizado", "danger");
                    }
                } catch (err) {
                    mostrarToast("Erro de conexão ao vincular atividade.", "danger");
                } finally {
                    btnVincularLista.disabled = false;
                    btnVincularLista.innerHTML = '<i class="fas fa-check-circle mr-2"></i> Submeter Lista de Atividades';
                }

                if (listaVinculadaComSucesso) {
                    const usarNotas = await confirmarAcao({
                        titulo: 'Sistema de Notas',
                        mensagem: 'Você vai usar o sistema de notas nesta atividade?\n\nSe escolher "Sim", o valor de cada questão (total de 10 pts) ficará visível para os alunos e você poderá ajustá-los agora.',
                        textoConfirmar: 'Sim, Configurar Valores',
                        textoCancelar: 'Não',
                        corConfirmar: 'btn-primary',
                        icone: 'fa-balance-scale text-primary'
                    });
                    const ativarSistemaNotas = Boolean(usarNotas);
                    try {
                        await fetch(comLtik('/judge/atividade/sistema-notas'), {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ activityId, useGradingSystem: ativarSistemaNotas })
                        });
                        if (window.atividadeAtivaConfig) {
                            window.atividadeAtivaConfig.useGradingSystem = ativarSistemaNotas;
                        }
                    } catch { }
                    if (ativarSistemaNotas) {
                        await abrirModalPesosListaAtiva({ forcarRecarga: true });
                    }
                }
            }
            await executarVinculo(false);
        };
    }

    // =========================================================================
    // 4. Biblioteca de Arquivos, Pastas, Listas e Importação da Comunidade
    // =========================================================================
    function obterPastasExistentes() {
        const mapa = new Map();
        const lista = window.todosMeusExerciciosCache || [];
        lista.forEach(ex => {
            const nome = normalizarNomePastaCliente(ex.folder);
            const chave = nome.toLowerCase();
            if (!mapa.has(chave)) {
                mapa.set(chave, nome);
            }
        });
        if (!mapa.has('outros')) {
            mapa.set('outros', 'Outros');
        }
        return Array.from(mapa.values()).sort((a, b) => {
            if (a.toLowerCase() === 'outros') return 1;
            if (b.toLowerCase() === 'outros') return -1;
            return a.localeCompare(b, undefined, { sensitivity: 'base' });
        });
    }

    function validarVisualPastaModal() {
        if (!inputModalPasta) return;
        const digitado = inputModalPasta.value.trim();
        const pastas = obterPastasExistentes();
        const encontrada = digitado
            ? pastas.find(p => p.toLowerCase() === digitado.toLowerCase())
            : null;

        if (encontrada) {
            inputModalPasta.classList.add('pasta-input-encontrada');
            if (indicadorPastaExistente) indicadorPastaExistente.style.display = 'inline';
        } else {
            inputModalPasta.classList.remove('pasta-input-encontrada');
            if (indicadorPastaExistente) indicadorPastaExistente.style.display = 'none';
        }
    }

    function atualizarDropdownPastasModal() {
        if (!menuDropdownPastas) return;
        const pastas = obterPastasExistentes();
        menuDropdownPastas.innerHTML = '';
        pastas.forEach(nomePasta => {
            const btnItem = document.createElement('button');
            btnItem.type = 'button';
            btnItem.className = 'dropdown-item small font-weight-bold';
            btnItem.textContent = nomePasta;
            btnItem.onclick = () => {
                if (inputModalPasta) {
                    inputModalPasta.value = nomePasta;
                    validarVisualPastaModal();
                }
            };
            menuDropdownPastas.appendChild(btnItem);
        });
    }

    if (inputModalPasta) {
        inputModalPasta.addEventListener('input', validarVisualPastaModal);
        inputModalPasta.addEventListener('focus', () => {
            atualizarDropdownPastasModal();
            validarVisualPastaModal();
        });
    }

    function irParaMeusArquivos(subaba = 'listas') {
        if (window.jQuery && tabArquivosLink) {
            window.jQuery(tabArquivosLink).tab('show');
        }
        if (window.jQuery) {
            if (subaba === 'exercicios' && subtabMeusExerciciosLink) {
                window.jQuery(subtabMeusExerciciosLink).tab('show');
                const pillMeusEx = $('pill-meus-ex');
                if (pillMeusEx) window.jQuery(pillMeusEx).tab('show');
            } else if (subtabMinhasListasLink) {
                window.jQuery(subtabMinhasListasLink).tab('show');
            }
        }
    }

    function sairModoEdicaoLista() {
        listaEmEdicaoId = null;
        if (nomeNovaLista) nomeNovaLista.value = '';
        const chkPriv = $('chk-lista-privada');
        if (chkPriv) chkPriv.checked = false;
        exerciciosSelecionadosNovaLista = [];
        pesosListaEdicao = {};
        pesosListaEdicaoManual = false;
        if (badgeModoEdicaoLista) {
            badgeModoEdicaoLista.style.display = 'none';
            badgeModoEdicaoLista.textContent = '';
        }
        if (btnCancelarEdicaoLista) btnCancelarEdicaoLista.style.display = 'none';
        if (btnSalvarNovaLista) btnSalvarNovaLista.textContent = 'Salvar Nova Lista';
        atualizarBadgesCriarLista();
    }

    function iniciarModoCriarLista() {
        sairModoEdicaoLista();
        irParaMeusArquivos('exercicios');
        garantirMeusExerciciosCarregados(false);
        if (nomeNovaLista) {
            setTimeout(() => nomeNovaLista.focus(), 100);
        }
    }

    async function iniciarModoEditarListaNaTela(listId) {
        await garantirMinhasListasCarregadas(false);
        const lista = (window.minhasListasCache || []).find(l => String(l._id) === String(listId));
        if (!lista) return;

        listaEmEdicaoId = String(lista._id);
        if (nomeNovaLista) nomeNovaLista.value = lista.title || '';
        const chkPriv = $('chk-lista-privada');
        if (chkPriv) chkPriv.checked = (lista.isPublic === false);
        exerciciosSelecionadosNovaLista = Array.isArray(lista.exercises)
            ? lista.exercises.map(ex => String(ex._id || ex))
            : [];
        const pesosOrig = lista.exerciseWeights && typeof lista.exerciseWeights === 'object' ? lista.exerciseWeights : {};
        pesosListaEdicao = normalizarPesosParaEscala10(exerciciosSelecionadosNovaLista, pesosOrig);
        if (exerciciosSelecionadosNovaLista.length > 0) {
            const esperadoIgual = 10 / exerciciosSelecionadosNovaLista.length;
            pesosListaEdicaoManual = exerciciosSelecionadosNovaLista.some(
                exId => Math.abs(Number(pesosListaEdicao[exId]) - esperadoIgual) > 0.02
            );
        } else {
            pesosListaEdicaoManual = false;
        }

        if (badgeModoEdicaoLista) {
            badgeModoEdicaoLista.textContent = `Editando: ${lista.title}`;
            badgeModoEdicaoLista.style.display = 'inline-block';
        }
        if (btnCancelarEdicaoLista) btnCancelarEdicaoLista.style.display = 'inline-block';
        if (btnSalvarNovaLista) btnSalvarNovaLista.textContent = 'Salvar Alterações';

        irParaMeusArquivos('exercicios');
        await garantirMeusExerciciosCarregados(false);
        renderizarMeusExercicios(window.todosMeusExerciciosCache || []);
    }

    if (btnIrCriarLista) {
        btnIrCriarLista.onclick = iniciarModoCriarLista;
    }

    if (btnCancelarEdicaoLista) {
        btnCancelarEdicaoLista.onclick = () => {
            sairModoEdicaoLista();
            irParaMeusArquivos('listas');
        };
    }

    if (btnVoltarPastas) {
        btnVoltarPastas.onclick = () => {
            pastaAtivaExercicios = null;
            renderizarMeusExercicios(window.todosMeusExerciciosCache || []);
        };
    }

    if (btnToggleResumoSelecionados) {
        const alternarResumo = () => {
            resumoSelecionadosExpandido = !resumoSelecionadosExpandido;
            renderizarResumoSelecionadosInferior();
        };
        btnToggleResumoSelecionados.onclick = alternarResumo;
        btnToggleResumoSelecionados.onkeydown = (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                alternarResumo();
            }
        };
    }

    if (btnAbrirModalNovoExercicio) {
        btnAbrirModalNovoExercicio.onclick = async () => {
            if (!(await verificarConcorrenciaBackgroundAntesDeAbrirModal())) return;
            limparModalNovoExercicio();
            if (!meusExerciciosCarregados) {
                await garantirMeusExerciciosCarregados(false);
            }
            atualizarDropdownPastasModal();
            if (inputModalPasta && pastaAtivaExercicios) {
                inputModalPasta.value = pastaAtivaExercicios;
            }
            validarVisualPastaModal();
            $('modalExercicioTituloCabecalho').textContent = 'Cadastrar Novo Exercício';
            window.jQuery('#modalNovoExercicio').modal('show');
        };
    }

    function renderizarResumoSelecionadosInferior() {
        if (contadorEl) {
            contadorEl.textContent = `Exercícios selecionados: ${exerciciosSelecionadosNovaLista.length}`;
        }
        if (iconeExpandirSelecionados) {
            iconeExpandirSelecionados.className = resumoSelecionadosExpandido
                ? 'fas fa-chevron-up ml-1'
                : 'fas fa-chevron-down ml-1';
        }
        if (!painelSelecionadosExpandido) return;

        if (!resumoSelecionadosExpandido) {
            painelSelecionadosExpandido.style.display = 'none';
            return;
        }

        if (window.jQuery && typeof window.jQuery.fn.tooltip === 'function') {
            window.jQuery(painelSelecionadosExpandido).find('[data-toggle="tooltip"]').tooltip('dispose');
        }
        painelSelecionadosExpandido.style.display = 'block';
        painelSelecionadosExpandido.innerHTML = '';

        if (exerciciosSelecionadosNovaLista.length === 0) {
            painelSelecionadosExpandido.innerHTML = '<div class="p-3 small text-muted text-center">Nenhum exercício selecionado.</div>';
            return;
        }

        const topoBarra = document.createElement('div');
        topoBarra.className = 'd-flex justify-content-between align-items-center px-3 py-2 bg-light border-bottom small flex-wrap';
        topoBarra.style.gap = '8px';
        topoBarra.innerHTML = `
            <div class="d-flex align-items-center flex-wrap" style="gap: 6px;">
                <span class="text-muted font-weight-bold">Ordem e Valor das Questões</span>
                <span id="badge-total-pontos-edicao" class="badge border font-weight-bold"></span>
                <button type="button" class="prof-qw-help"
                    aria-label="Explicação: Ordem e Valor das Questões"
                    data-toggle="tooltip" data-placement="top" data-container="body"
                    title="Defina quantos pontos cada questão vale na lista (padrão soma 10 pts, ex.: 1.5 e 8.5). Na correção, cada questão vale de 0 a 10 e o sistema calcula a média proporcional automaticamente.">
                    <i class="fas fa-question-circle"></i>
                </button>
            </div>
            <button type="button" id="btnIgualarPesosEdicaoLista" class="btn btn-outline-secondary btn-igualar-pontos">
                <i class="fas fa-equals"></i> Dividir Igualmente (10 pts)
            </button>
        `;
        painelSelecionadosExpandido.appendChild(topoBarra);

        if (window.jQuery && typeof window.jQuery.fn.tooltip === 'function') {
            window.jQuery(topoBarra).find('[data-toggle="tooltip"]').tooltip({
                container: 'body',
                boundary: 'viewport',
                trigger: 'hover focus',
                template: '<div class="tooltip prof-qw-tooltip" role="tooltip"><div class="arrow"></div><div class="tooltip-inner"></div></div>'
            });
        }

        const atualizarBadgeTotalEdicao = () => {
            const badgeTotal = $('badge-total-pontos-edicao');
            if (!badgeTotal) return;
            let soma = 0;
            exerciciosSelecionadosNovaLista.forEach(id => {
                const v = Number(pesosListaEdicao[id]);
                if (Number.isFinite(v) && v > 0) soma += v;
            });
            const status = formatarStatusSoma10(soma);
            badgeTotal.className = `badge ${status.classe} font-weight-bold`;
            badgeTotal.textContent = `Total: ${formatarNotaListaProf(soma)} pts`;
            badgeTotal.title = status.texto;
        };

        const todosEx = window.todosMeusExerciciosCache || [];
        exerciciosSelecionadosNovaLista.forEach((exId, idx) => {
            const ex = todosEx.find(e => String(e._id) === String(exId));
            const titulo = ex ? ex.title : `Exercício #${idx + 1}`;
            const pasta = ex ? normalizarNomePastaCliente(ex.folder) : 'Outros';
            const pesoAtual = (Number.isFinite(Number(pesosListaEdicao[exId])) && Number(pesosListaEdicao[exId]) > 0)
                ? Number(pesosListaEdicao[exId])
                : 1;

            const row = document.createElement('div');
            row.className = 'item-resumo-selecionado';
            row.innerHTML = `
                <div class="d-flex align-items-center text-truncate" style="gap: 8px; min-width: 0;">
                    <span class="badge badge-primary font-weight-bold" style="min-width: 24px;">${idx + 1}</span>
                    <div class="text-truncate" style="min-width: 0;">
                        <div class="small font-weight-bold text-dark text-truncate">${escapeHtml(titulo)}</div>
                        <div class="text-muted" style="font-size: 0.74rem;">${escapeHtml(pasta)}</div>
                    </div>
                </div>
                <div class="d-flex align-items-center flex-shrink-0" style="gap: 6px;">
                    <div class="d-flex align-items-center" style="gap: 5px;" title="Valor desta questão na composição dos 10 pts da lista">
                        <span class="text-muted small font-weight-bold">Valor:</span>
                        <input type="number" class="form-control form-control-sm input-valor-questao input-peso-ex-lista"
                            data-exid="${escapeHtml(exId)}" min="0.1" max="100" step="0.5" value="${pesoAtual}"
                            onwheel="this.blur()">
                        <span class="text-muted small font-weight-bold">pts</span>
                    </div>
                    <button type="button" class="btn btn-outline-secondary btn-lista-ordem btn-subir-sel" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} title="Mover para cima">
                        <i class="fas fa-chevron-up"></i>
                    </button>
                    <button type="button" class="btn btn-outline-secondary btn-lista-ordem btn-descer-sel" data-idx="${idx}" ${idx === exerciciosSelecionadosNovaLista.length - 1 ? 'disabled' : ''} title="Mover para baixo">
                        <i class="fas fa-chevron-down"></i>
                    </button>
                    <button type="button" class="btn btn-outline-danger btn-lista-ordem btn-remover-sel" data-exid="${escapeHtml(exId)}" title="Remover da lista">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
            `;
            painelSelecionadosExpandido.appendChild(row);
        });

        atualizarBadgeTotalEdicao();

        const btnIgualarEdicao = $('btnIgualarPesosEdicaoLista');
        if (btnIgualarEdicao) {
            btnIgualarEdicao.onclick = () => {
                pesosListaEdicaoManual = false;
                const dist = calcularDistribuicaoIgual10(exerciciosSelecionadosNovaLista.length);
                exerciciosSelecionadosNovaLista.forEach((exId, i) => {
                    pesosListaEdicao[exId] = dist[i];
                });
                painelSelecionadosExpandido.querySelectorAll('.input-peso-ex-lista').forEach(inp => {
                    const exId = inp.dataset.exid;
                    if (Object.prototype.hasOwnProperty.call(pesosListaEdicao, exId)) {
                        inp.value = String(pesosListaEdicao[exId]);
                    }
                });
                atualizarBadgeTotalEdicao();
            };
        }
        painelSelecionadosExpandido.querySelectorAll('.input-peso-ex-lista').forEach(inp => {
            inp.addEventListener('input', () => {
                const v = parseFloat(inp.value);
                if (Number.isFinite(v) && v > 0) {
                    pesosListaEdicao[inp.dataset.exid] = Math.min(100, Math.round(v * 100) / 100);
                    pesosListaEdicaoManual = true;
                }
                atualizarBadgeTotalEdicao();
            });
            inp.addEventListener('change', () => {
                const v = parseFloat(inp.value);
                const valNorm = (Number.isFinite(v) && v > 0) ? Math.min(100, Math.round(v * 100) / 100) : 0.1;
                inp.value = valNorm;
                pesosListaEdicao[inp.dataset.exid] = valNorm;
                pesosListaEdicaoManual = true;
                atualizarBadgeTotalEdicao();
            });
        });

        painelSelecionadosExpandido.querySelectorAll('.btn-subir-sel').forEach(btn => {
            btn.onclick = () => {
                const i = parseInt(btn.dataset.idx, 10);
                if (i > 0) {
                    const tmp = exerciciosSelecionadosNovaLista[i - 1];
                    exerciciosSelecionadosNovaLista[i - 1] = exerciciosSelecionadosNovaLista[i];
                    exerciciosSelecionadosNovaLista[i] = tmp;
                    atualizarBadgesCriarLista();
                }
            };
        });
        painelSelecionadosExpandido.querySelectorAll('.btn-descer-sel').forEach(btn => {
            btn.onclick = () => {
                const i = parseInt(btn.dataset.idx, 10);
                if (i < exerciciosSelecionadosNovaLista.length - 1) {
                    const tmp = exerciciosSelecionadosNovaLista[i + 1];
                    exerciciosSelecionadosNovaLista[i + 1] = exerciciosSelecionadosNovaLista[i];
                    exerciciosSelecionadosNovaLista[i] = tmp;
                    atualizarBadgesCriarLista();
                }
            };
        });
        painelSelecionadosExpandido.querySelectorAll('.btn-remover-sel').forEach(btn => {
            btn.onclick = () => {
                alternarSelecaoExercicioNovaLista(btn.dataset.exid);
            };
        });
    }

    function atualizarBadgesCriarLista() {
        if (containerExercicios) {
            const itens = containerExercicios.querySelectorAll('.item-exercicio-criacao');
            itens.forEach(item => {
                const exId = item.dataset.exid;
                const badge = item.querySelector('.badge-ordem-selecao');
                const chk = item.querySelector('.chk-exercicio');
                const idx = exerciciosSelecionadosNovaLista.indexOf(exId);
                if (idx !== -1) {
                    const num = idx + 1;
                    item.classList.add('item-exercicio-selecionado');
                    if (badge) {
                        badge.classList.add('selecionado');
                        badge.innerText = num;
                        badge.setAttribute('title', `${num}º exercício na lista (clique para remover)`);
                    }
                    if (chk) chk.checked = true;
                } else {
                    item.classList.remove('item-exercicio-selecionado');
                    if (badge) {
                        badge.classList.remove('selecionado');
                        badge.innerText = '';
                        badge.setAttribute('title', 'Clique para adicionar à lista');
                    }
                    if (chk) chk.checked = false;
                }
            });
        }
        atualizarContador();
    }

    function alternarSelecaoExercicioNovaLista(exId) {
        const idStr = String(exId);
        const idx = exerciciosSelecionadosNovaLista.indexOf(idStr);
        if (idx !== -1) {
            exerciciosSelecionadosNovaLista.splice(idx, 1);
            delete pesosListaEdicao[idStr];
        } else {
            exerciciosSelecionadosNovaLista.push(idStr);
            if (pesosListaEdicaoManual) {
                const sugestao = Math.max(0.5, Math.round((10 / Math.max(1, exerciciosSelecionadosNovaLista.length)) * 100) / 100);
                if (!pesosListaEdicao[idStr]) pesosListaEdicao[idStr] = sugestao;
            }
        }
        if (!pesosListaEdicaoManual) {
            const dist = calcularDistribuicaoIgual10(exerciciosSelecionadosNovaLista.length);
            exerciciosSelecionadosNovaLista.forEach((id, i) => {
                pesosListaEdicao[id] = dist[i];
            });
        }
        atualizarBadgesCriarLista();
    }

    function atualizarContador() {
        renderizarResumoSelecionadosInferior();
    }

    let previewEhListaVinculada = false;

    function definirChipRegraPreview(el, visivel, classeEstado, iconClass, texto) {
        if (!el) return;
        if (!visivel) {
            el.classList.add('d-none');
            el.classList.remove('d-inline-flex', 'preview-regra-chip-ativo', 'preview-regra-chip-inativo', 'preview-regra-chip-ia');
            return;
        }
        el.className = `preview-regra-chip ${classeEstado} d-inline-flex`;
        el.innerHTML = `<i class="${iconClass}" aria-hidden="true"></i><span>${escapeHtml(texto)}</span>`;
    }

    function atualizarVisibilidadeMuralPreview() {
        if (!barraRegrasPreviewProf) return;
        const temChipVisivel = [
            badgeRegraGuiaPreview,
            badgeRegraTentativasPreview,
            badgeRegraTempoPreview,
            badgeRegraAvisosPreview,
            badgeTempIaPreview
        ].some(el => el && !el.classList.contains('d-none'));

        if (temChipVisivel) {
            barraRegrasPreviewProf.classList.remove('d-none');
            barraRegrasPreviewProf.classList.add('d-flex');
        } else {
            barraRegrasPreviewProf.classList.add('d-none');
            barraRegrasPreviewProf.classList.remove('d-flex');
        }
    }

    function atualizarMuralRegrasPreview(isLinkedList) {
        if (!isLinkedList) {
            definirChipRegraPreview(badgeRegraGuiaPreview, false);
            definirChipRegraPreview(badgeRegraTentativasPreview, false);
            definirChipRegraPreview(badgeRegraTempoPreview, false);
            definirChipRegraPreview(badgeRegraAvisosPreview, false);
            atualizarVisibilidadeMuralPreview();
            return;
        }

        const cfg = window.atividadeAtivaConfig || {};
        const guiaAtivo = cfg.enableSyntaxGuide !== false;
        definirChipRegraPreview(
            badgeRegraGuiaPreview,
            true,
            guiaAtivo ? 'preview-regra-chip-ativo' : 'preview-regra-chip-inativo',
            'fas fa-book',
            guiaAtivo
                ? 'Guia de estruturas básicas: Ativado'
                : 'Guia de estruturas básicas: Desativado'
        );

        const tentativasAtivo = !!cfg.isEvaluative;
        const maxTent = Number(cfg.maxAttempts) || 3;
        definirChipRegraPreview(
            badgeRegraTentativasPreview,
            true,
            tentativasAtivo ? 'preview-regra-chip-ativo' : 'preview-regra-chip-inativo',
            'fas fa-redo-alt',
            tentativasAtivo
                ? `Limite de tentativas por exercício: ${maxTent}`
                : 'Limite de tentativas por exercício: Desativado'
        );

        const tempoMin = parseInt(cfg.timeLimitMinutes, 10) || 0;
        const tempoAtivo = !!cfg.hasTimeLimit && tempoMin > 0;
        definirChipRegraPreview(
            badgeRegraTempoPreview,
            true,
            tempoAtivo ? 'preview-regra-chip-ativo' : 'preview-regra-chip-inativo',
            'fas fa-stopwatch',
            tempoAtivo
                ? `Tempo limite para realizar a atividade: ${tempoMin} min`
                : 'Tempo limite para realizar a atividade: Desativado'
        );

        const avisosAtivo = cfg.enableQualityWarnings !== false;
        definirChipRegraPreview(
            badgeRegraAvisosPreview,
            true,
            avisosAtivo ? 'preview-regra-chip-ativo' : 'preview-regra-chip-inativo',
            'fas fa-shield-alt',
            avisosAtivo
                ? 'Validar avisos de código: Ativado'
                : 'Validar avisos de código: Desativado'
        );

        atualizarBadgeTempIaPreview({
            max: normalizarWarmthProf(cfg.aiMaxWarmthLevel),
            current: null,
            isLinkedList: true
        });
    }

    function atualizarBadgeTempIaPreview(info) {
        if (!badgeTempIaPreview) return;

        const cfg = window.atividadeAtivaConfig || {};
        const iaDesativadaNaLista = previewEhListaVinculada && !cfg.aiSyntaxHints && !cfg.aiLogicHints;

        if (!info || typeof info.max !== 'number') {
            if (iaDesativadaNaLista) {
                badgeTempIaPreview.className = 'preview-regra-chip preview-regra-chip-inativo d-inline-flex';
                if (iconeTempIaPreview) iconeTempIaPreview.className = 'fas fa-ban';
                if (textoTempIaPreview) textoTempIaPreview.textContent = 'IA: Desativada';
                badgeTempIaPreview.title = 'Suporte com IA desativado nas regras desta atividade.';
            } else {
                badgeTempIaPreview.classList.add('d-none');
                badgeTempIaPreview.classList.remove('d-inline-flex');
            }
            atualizarVisibilidadeMuralPreview();
            return;
        }

        if (iaDesativadaNaLista) {
            badgeTempIaPreview.className = 'preview-regra-chip preview-regra-chip-inativo d-inline-flex';
            if (iconeTempIaPreview) iconeTempIaPreview.className = 'fas fa-ban';
            if (textoTempIaPreview) textoTempIaPreview.textContent = 'IA: Desativada';
            badgeTempIaPreview.title = 'Suporte com IA desativado nas regras desta atividade.';
            atualizarVisibilidadeMuralPreview();
            return;
        }

        const max = Math.min(3, Math.max(1, Number(info.max) || 3));
        const current = (typeof info.current === 'number' && info.current >= 1)
            ? Math.min(max, Math.round(info.current))
            : null;
        const isLinked = !!info.isLinkedList || previewEhListaVinculada;

        badgeTempIaPreview.className = 'preview-regra-chip preview-regra-chip-ia d-inline-flex';

        if (textoTempIaPreview) {
            textoTempIaPreview.textContent = current !== null
                ? `IA: Temp. ${current}/${max}`
                : `IA: Temp. máx. ${max}`;
        }

        if (iconeTempIaPreview) {
            if (current === 3) {
                iconeTempIaPreview.className = 'fas fa-thermometer-full text-danger';
            } else if (current === 1) {
                iconeTempIaPreview.className = 'fas fa-thermometer-quarter text-info';
            } else {
                iconeTempIaPreview.className = 'fas fa-thermometer-half text-warning';
            }
        }

        badgeTempIaPreview.title = isLinked
            ? `Visível apenas para o professor — Lista vinculada à atividade. Temperatura máxima: ${max}.`
            : `Visível apenas para o professor — Modo de teste fora da lista vinculada. Temperatura máxima: ${max}.`;

        atualizarVisibilidadeMuralPreview();
    }

    function abrirVisualizadorAluno(paramsQuery) {
        const qp = new URLSearchParams(paramsQuery || '');
        const listIdParam = qp.get('listId');
        previewEhListaVinculada = Boolean(idListaAtivaVinculada && listIdParam && String(listIdParam) === String(idListaAtivaVinculada));

        atualizarMuralRegrasPreview(previewEhListaVinculada);
        if (!previewEhListaVinculada) {
            atualizarBadgeTempIaPreview(null);
        }

        if (setupProfessor) setupProfessor.style.display = 'none';
        if (areaPreview) areaPreview.style.display = 'block';
        const targetUrl = `/?mode=preview&${paramsQuery}` + (ltiToken ? `&ltik=${ltiToken}` : '');
        if (iframeAluno) iframeAluno.src = targetUrl;
    }

    window.addEventListener('message', (event) => {
        if (event.origin !== window.location.origin) return;
        const msg = event.data;
        if (msg && msg.type === 'codecheck:professorAiWarmth') {
            atualizarBadgeTempIaPreview(msg.payload);
        }
    });

    function obterActivityIdAtual() {
        const activityIdMeta = document.querySelector('meta[name="activity-id"]');
        return activityIdMeta ? activityIdMeta.content.trim() : '';
    }

    function mostrarCarregandoContainer(containerEl, texto = 'Carregando...') {
        if (!containerEl) return;
        containerEl.innerHTML = `
            <div class="text-center text-muted py-5">
                <i class="fas fa-spinner fa-spin mr-2"></i>${escapeHtml(texto)}
            </div>
        `;
    }

    function mostrarErroCarregamentoContainer(containerEl, texto, onTentarNovamente) {
        if (!containerEl) return;
        containerEl.innerHTML = `
            <div class="text-center text-muted py-5">
                <div class="mb-2 text-danger small">${escapeHtml(texto)}</div>
                <button type="button" class="btn btn-sm btn-outline-secondary btn-tentar-novamente-aba">
                    <i class="fas fa-sync-alt mr-1"></i> Tentar novamente
                </button>
            </div>
        `;
        const btnRetry = containerEl.querySelector('.btn-tentar-novamente-aba');
        if (btnRetry && typeof onTentarNovamente === 'function') {
            btnRetry.onclick = () => onTentarNovamente();
        }
    }

    function reaplicarFiltroBusca(inputEl) {
        if (inputEl && inputEl.value && inputEl.value.trim()) {
            inputEl.dispatchEvent(new Event('input'));
        }
    }

    function invalidarCachesAbasLazy() {
        minhasListasCarregadas = false;
        meusExerciciosCarregados = false;
        bancoListasCarregado = false;
        bancoExerciciosCarregado = false;
    }

    async function garantirMinhasListasCarregadas(force = false) {
        if (minhasListasCarregadas && !force) {
            return window.minhasListasCache || [];
        }
        if (promessaMinhasListas && !force) {
            return promessaMinhasListas;
        }

        const seq = ++reqMinhasListasSeq;
        mostrarCarregandoContainer(containerListas, 'Carregando listas...');

        const activityId = obterActivityIdAtual();
        promessaMinhasListas = (async () => {
            try {
                const res = await fetch(comLtik(`/judge/professor/minhas-listas?activityId=${encodeURIComponent(activityId)}`));
                const data = await res.json();
                if (seq !== reqMinhasListasSeq) return window.minhasListasCache || [];

                if (!res.ok || !data.success) {
                    mostrarErroCarregamentoContainer(
                        containerListas,
                        data.error || 'Erro ao carregar suas listas.',
                        () => garantirMinhasListasCarregadas(true)
                    );
                    return window.minhasListasCache || [];
                }

                window.minhasListasCache = data.minhasListas || [];
                minhasListasCarregadas = true;
                renderizarMinhasListas(window.minhasListasCache);
                reaplicarFiltroBusca(inputBuscaLista);
                return window.minhasListasCache;
            } catch (err) {
                if (seq !== reqMinhasListasSeq) return window.minhasListasCache || [];
                mostrarErroCarregamentoContainer(
                    containerListas,
                    'Erro de conexão ao carregar suas listas.',
                    () => garantirMinhasListasCarregadas(true)
                );
                return window.minhasListasCache || [];
            } finally {
                if (seq === reqMinhasListasSeq) {
                    promessaMinhasListas = null;
                }
            }
        })();

        return promessaMinhasListas;
    }

    async function garantirMeusExerciciosCarregados(force = false) {
        if (meusExerciciosCarregados && !force) {
            return window.todosMeusExerciciosCache || [];
        }
        if (promessaMeusExercicios && !force) {
            return promessaMeusExercicios;
        }

        const seq = ++reqMeusExerciciosSeq;
        if (barraNavegacaoPasta) {
            barraNavegacaoPasta.style.setProperty('display', 'none', 'important');
        }
        mostrarCarregandoContainer(containerExercicios, 'Carregando exercícios...');

        const activityId = obterActivityIdAtual();
        promessaMeusExercicios = (async () => {
            try {
                const res = await fetch(comLtik(`/judge/professor/meus-exercicios?activityId=${encodeURIComponent(activityId)}`));
                const data = await res.json();
                if (seq !== reqMeusExerciciosSeq) return window.todosMeusExerciciosCache || [];

                if (!res.ok || !data.success) {
                    mostrarErroCarregamentoContainer(
                        containerExercicios,
                        data.error || 'Erro ao carregar seus exercícios.',
                        () => garantirMeusExerciciosCarregados(true)
                    );
                    return window.todosMeusExerciciosCache || [];
                }

                window.todosMeusExerciciosCache = data.meusExercicios || [];
                meusExerciciosCarregados = true;
                renderizarMeusExercicios(window.todosMeusExerciciosCache);
                return window.todosMeusExerciciosCache;
            } catch (err) {
                if (seq !== reqMeusExerciciosSeq) return window.todosMeusExerciciosCache || [];
                mostrarErroCarregamentoContainer(
                    containerExercicios,
                    'Erro de conexão ao carregar seus exercícios.',
                    () => garantirMeusExerciciosCarregados(true)
                );
                return window.todosMeusExerciciosCache || [];
            } finally {
                if (seq === reqMeusExerciciosSeq) {
                    promessaMeusExercicios = null;
                }
            }
        })();

        return promessaMeusExercicios;
    }

    async function garantirBancoListasCarregado(force = false) {
        if (bancoListasCarregado && !force) {
            return window.listasComunidadeCache || [];
        }
        if (promessaBancoListas && !force) {
            return promessaBancoListas;
        }

        const seq = ++reqBancoListasSeq;
        mostrarCarregandoContainer(containerBancoUniversal, 'Carregando listas...');

        const activityId = obterActivityIdAtual();
        promessaBancoListas = (async () => {
            try {
                const res = await fetch(comLtik(`/judge/professor/banco-listas?activityId=${encodeURIComponent(activityId)}`));
                const data = await res.json();
                if (seq !== reqBancoListasSeq) return window.listasComunidadeCache || [];

                if (!res.ok || !data.success) {
                    mostrarErroCarregamentoContainer(
                        containerBancoUniversal,
                        data.error || 'Erro ao carregar o Banco Universal de Listas.',
                        () => garantirBancoListasCarregado(true)
                    );
                    return window.listasComunidadeCache || [];
                }

                bancoListasCarregado = true;
                renderizarBancoListas(data.bancoUniversalListas || []);
                reaplicarFiltroBusca(inputBuscaBancoUniversal);
                return window.listasComunidadeCache;
            } catch (err) {
                if (seq !== reqBancoListasSeq) return window.listasComunidadeCache || [];
                mostrarErroCarregamentoContainer(
                    containerBancoUniversal,
                    'Erro de conexão ao carregar o Banco Universal de Listas.',
                    () => garantirBancoListasCarregado(true)
                );
                return window.listasComunidadeCache || [];
            } finally {
                if (seq === reqBancoListasSeq) {
                    promessaBancoListas = null;
                }
            }
        })();

        return promessaBancoListas;
    }

    async function garantirBancoExerciciosCarregado(force = false) {
        if (bancoExerciciosCarregado && !force) {
            return window.exerciciosComunidadeCache || [];
        }
        if (promessaBancoExercicios && !force) {
            return promessaBancoExercicios;
        }

        const seq = ++reqBancoExerciciosSeq;
        mostrarCarregandoContainer(containerBancoEx, 'Carregando exercícios...');

        const activityId = obterActivityIdAtual();
        promessaBancoExercicios = (async () => {
            try {
                const res = await fetch(comLtik(`/judge/professor/banco-exercicios?activityId=${encodeURIComponent(activityId)}`));
                const data = await res.json();
                if (seq !== reqBancoExerciciosSeq) return window.exerciciosComunidadeCache || [];

                if (!res.ok || !data.success) {
                    mostrarErroCarregamentoContainer(
                        containerBancoEx,
                        data.error || 'Erro ao carregar o Banco Universal de Exercícios.',
                        () => garantirBancoExerciciosCarregado(true)
                    );
                    return window.exerciciosComunidadeCache || [];
                }

                bancoExerciciosCarregado = true;
                renderizarBancoExercicios(data.bancoUniversalExercicios || []);
                reaplicarFiltroBusca(inputBuscaBancoEx);
                return window.exerciciosComunidadeCache;
            } catch (err) {
                if (seq !== reqBancoExerciciosSeq) return window.exerciciosComunidadeCache || [];
                mostrarErroCarregamentoContainer(
                    containerBancoEx,
                    'Erro de conexão ao carregar o Banco Universal de Exercícios.',
                    () => garantirBancoExerciciosCarregado(true)
                );
                return window.exerciciosComunidadeCache || [];
            } finally {
                if (seq === reqBancoExerciciosSeq) {
                    promessaBancoExercicios = null;
                }
            }
        })();

        return promessaBancoExercicios;
    }

    async function sincronizarAbaArquivosVisivel(force = false) {
        const tabArquivos = $('tab-arquivos');
        if (!tabArquivos || !tabArquivos.classList.contains('active')) return;

        const paneMinhasListas = $('pane-minhas-listas');
        const tabBancoUniversal = $('tab-banco-universal');
        const paneMeusExercicios = $('pane-meus-exercicios');
        const tabMeusExercicios = $('tab-meus-exercicios');
        const tabBancoExercicios = $('tab-banco-exercicios');

        if (paneMinhasListas && paneMinhasListas.classList.contains('active')) {
            const tabMinhasListas = $('tab-minhas-listas');
            if (tabMinhasListas && tabMinhasListas.classList.contains('active')) {
                await garantirMinhasListasCarregadas(force);
            } else if (tabBancoUniversal && tabBancoUniversal.classList.contains('active')) {
                await garantirBancoListasCarregado(force);
            }
        }

        if (paneMeusExercicios && paneMeusExercicios.classList.contains('active')) {
            if (tabMeusExercicios && tabMeusExercicios.classList.contains('active')) {
                await garantirMeusExerciciosCarregados(force);
            } else if (tabBancoExercicios && tabBancoExercicios.classList.contains('active')) {
                await garantirBancoExerciciosCarregado(force);
            }
        }
    }

    function ativarAbaPrincipal(destino) {
        const tabGerenciar = $('tab-gerenciar');
        const tabArquivos = $('tab-arquivos');
        const irGerenciar = destino === 'gerenciar';

        if (irGerenciar && tabGerenciarLink) {
            tabGerenciarLink.classList.remove('disabled');
            tabGerenciarLink.removeAttribute('title');
        }

        const linkAlvo = irGerenciar ? tabGerenciarLink : tabArquivosLink;
        if (window.jQuery && linkAlvo && typeof window.jQuery(linkAlvo).tab === 'function') {
            try {
                window.jQuery(linkAlvo).tab('show');
            } catch { }
        }

        if (tabGerenciarLink) {
            tabGerenciarLink.classList.toggle('active', irGerenciar);
            tabGerenciarLink.setAttribute('aria-selected', irGerenciar ? 'true' : 'false');
        }
        if (tabArquivosLink) {
            tabArquivosLink.classList.toggle('active', !irGerenciar);
            tabArquivosLink.setAttribute('aria-selected', !irGerenciar ? 'true' : 'false');
        }
        if (tabGerenciar) {
            tabGerenciar.classList.toggle('active', irGerenciar);
            tabGerenciar.classList.toggle('show', irGerenciar);
        }
        if (tabArquivos) {
            tabArquivos.classList.toggle('active', !irGerenciar);
            tabArquivos.classList.toggle('show', !irGerenciar);
        }
    }

    async function carregarEstadoInicial(isInitialLoad = false) {
        const activityId = obterActivityIdAtual();
        const nenhumaAbaPrincipalAtiva = () => {
            const tabGerenciar = $('tab-gerenciar');
            const tabArquivos = $('tab-arquivos');
            return !(tabGerenciar && tabGerenciar.classList.contains('active'))
                && !(tabArquivos && tabArquivos.classList.contains('active'));
        };

        try {
            const res = await fetch(comLtik(`/judge/professor/dados?activityId=${encodeURIComponent(activityId)}`));
            const data = await res.json();
            if (!res.ok || !data.success) {
                if (isInitialLoad || nenhumaAbaPrincipalAtiva()) {
                    ativarAbaPrincipal('arquivos');
                    await sincronizarAbaArquivosVisivel(false);
                }
                return;
            }

            idListaAtivaVinculada = data.listaVinculadaId || null;
            listaAtivaObjeto = data.listaVinculada || null;

            if (data.maxExecutionTimeLimitMs) {
                maxExecutionTimeLimitMs = data.maxExecutionTimeLimitMs;
                if (labelMaxTempo) {
                    labelMaxTempo.innerText = formatarTextoTempoMaximo(maxExecutionTimeLimitMs);
                }
                const inputTempoEl = $('modal-tempo-limite');
                if (inputTempoEl) {
                    inputTempoEl.max = maxExecutionTimeLimitMs;
                }
            }
            if (data.maxSubmissionHistory) {
                maxSubmissionHistory = data.maxSubmissionHistory;
            }

            window.atividadeAtivaConfig = {
                isEvaluative: !!data.isEvaluative,
                maxAttempts: data.maxAttempts || 3,
                hasTimeLimit: !!data.hasTimeLimit,
                timeLimitMinutes: data.timeLimitMinutes || 60,
                aiSyntaxHints: !!data.aiSyntaxHints,
                aiLogicHints: !!data.aiLogicHints,
                aiLimitHintsEnabled: !!data.aiLimitHintsEnabled,
                aiMaxHintsPerExercise: data.aiMaxHintsPerExercise || data.defaultAiMaxHints || 5,
                aiMaxWarmthLevel: normalizarWarmthProf(data.aiMaxWarmthLevel),
                enableSyntaxGuide: data.enableSyntaxGuide !== false,
                useGradingSystem: Boolean(data.useGradingSystem),
                enableQualityWarnings: data.enableQualityWarnings !== false,
                showQualityWarningHints: data.showQualityWarningHints !== false,
                qualityWarningRules: (data.qualityWarningRules && typeof data.qualityWarningRules === 'object')
                    ? data.qualityWarningRules
                    : { uninitialized: true, returnType: true, unusedVariable: true, signCompare: true, shadow: true, missingFree: true }
            };

            invalidarCachesAbasLazy();

            if (chkLimiteTentativas) {
                chkLimiteTentativas.checked = !!data.isEvaluative;
                if (boxTentativas) boxTentativas.style.display = chkLimiteTentativas.checked ? 'flex' : 'none';
            }
            if (inputMaxTentativas) {
                inputMaxTentativas.value = data.maxAttempts || 3;
            }

            if (chkTempoAtividade) {
                chkTempoAtividade.checked = !!data.hasTimeLimit;
                if (boxTempoAtividade) boxTempoAtividade.style.display = chkTempoAtividade.checked ? 'flex' : 'none';
            }
            if (inputTempoAtividade) {
                inputTempoAtividade.value = data.timeLimitMinutes || 60;
            }

            if (chkGuiaEstruturas) {
                chkGuiaEstruturas.checked = data.enableSyntaxGuide !== false;
            }

            const suporteIaAtivo = !!(data.aiSyntaxHints || data.aiLogicHints);
            if (chkSuporteIA) {
                chkSuporteIA.checked = suporteIaAtivo;
                sincronizarBotaoSubbox(btnToggleBoxSuporteIA, boxSuporteIA, suporteIaAtivo, true);
            }
            if (chkIaSyntax) chkIaSyntax.checked = !!data.aiSyntaxHints;
            if (chkIaLogic) chkIaLogic.checked = !!data.aiLogicHints;
            if (chkIaLimitHints) {
                chkIaLimitHints.checked = suporteIaAtivo && !!data.aiLimitHintsEnabled;
                if (boxIaMaxHints) boxIaMaxHints.style.display = chkIaLimitHints.checked ? 'flex' : 'none';
            }
            if (inputIaMaxHints) inputIaMaxHints.value = data.aiMaxHintsPerExercise || data.defaultAiMaxHints || 5;
            if (selectIaMaxWarmth) selectIaMaxWarmth.value = String(normalizarWarmthProf(data.aiMaxWarmthLevel));
            aplicarRegrasQualidadeUI(
                chkAvisosQualidade,
                boxAvisosQualidade,
                btnToggleBoxAvisosQualidade,
                mapaCheckboxesQualidadePainel,
                window.atividadeAtivaConfig.enableQualityWarnings,
                window.atividadeAtivaConfig.qualityWarningRules,
                chkQwShowHints,
                window.atividadeAtivaConfig.showQualityWarningHints
            );

            if (idListaAtivaVinculada && listaAtivaObjeto) {
                if (tabGerenciarLink) {
                    tabGerenciarLink.classList.remove('disabled');
                    tabGerenciarLink.removeAttribute('title');
                }
                if (nomeAtividadeGerenciar) {
                    nomeAtividadeGerenciar.innerText = listaAtivaObjeto.title || 'Lista Vinculada';
                }

                if (isInitialLoad || nenhumaAbaPrincipalAtiva()) {
                    ativarAbaPrincipal('gerenciar');
                }

                const abaGerenciarAtiva = tabGerenciarLink && tabGerenciarLink.classList.contains('active');
                if (isInitialLoad || abaGerenciarAtiva) {
                    await carregarMetricasTurma();
                }
            } else {
                if (tabGerenciarLink) {
                    tabGerenciarLink.classList.add('disabled');
                    tabGerenciarLink.setAttribute('title', 'Vincule uma lista primeiro para liberar esta aba');
                }

                const gerenciarEstavaAtiva = tabGerenciarLink && tabGerenciarLink.classList.contains('active');
                if (isInitialLoad || gerenciarEstavaAtiva || nenhumaAbaPrincipalAtiva()) {
                    ativarAbaPrincipal('arquivos');
                }
            }

            await sincronizarAbaArquivosVisivel(!isInitialLoad);
        } catch (err) {
            console.error("Erro ao carregar listas do banco:", err);
            if (isInitialLoad || nenhumaAbaPrincipalAtiva()) {
                ativarAbaPrincipal('arquivos');
            }
        }
    }

    function criarElementoExercicioRow(ex, mostrarPastaDiscreta = false) {
        const isPub = ex.isPublic !== false;
        const exIdSafe = escapeHtml(ex._id);
        const pastaNome = normalizarNomePastaCliente(ex.folder);
        const div = document.createElement('div');
        div.className = 'list-group-item list-group-item-action border-0 border-bottom d-flex justify-content-between align-items-center py-2 item-exercicio-criacao';
        div.dataset.exid = String(ex._id);
        div.innerHTML = `
            <div class="d-flex align-items-center mr-2 cursor-pointer btn-toggle-selecao-ex" data-exid="${exIdSafe}" style="flex-grow: 1; min-width: 0; user-select: none; overflow: visible; padding: 2px 0;">
                <input type="checkbox" class="chk-exercicio d-none" id="ex_${exIdSafe}" value="${exIdSafe}">
                <span class="badge-ordem-selecao" id="badge_ex_${exIdSafe}" title="Clique para adicionar à lista"></span>
                <div class="ml-1 text-truncate" style="min-width: 0;">
                    <div class="text-truncate">
                        <strong style="font-size: 1.02rem;">${escapeHtml(ex.title)}</strong>
                        <span class="badge badge-light border ml-1 font-weight-normal">${escapeHtml(ex.timeLimit || 5000)} ms</span>
                        ${obterBadgeModoExercicio(ex)}
                    </div>
                    ${mostrarPastaDiscreta ? `<div class="small text-muted" style="font-size: 0.78rem;">${escapeHtml(pastaNome)}</div>` : ''}
                </div>
            </div>
            <div class="text-nowrap d-flex align-items-center">
                ${isPub
                ? '<span class="badge badge-light border text-secondary mr-2 font-weight-bold px-2 py-1">Público</span>'
                : '<span class="badge badge-privada mr-2 font-weight-bold px-2 py-1">Privado</span>'}
                <button type="button" class="btn btn-outline-info btn-action-compact mr-1 btn-ver-meu-ex shadow-sm" data-exid="${exIdSafe}" title="Ver enunciado e detalhes">
                    <i class="fas fa-eye"></i>
                </button>
                <button type="button" class="btn btn-outline-success btn-action-compact mr-1 btn-testar-ex shadow-sm" data-exid="${exIdSafe}" title="Testar no Modo Aluno">
                    <i class="fas fa-play"></i>
                </button>
                <button type="button" class="btn btn-outline-primary btn-action-compact mr-1 btn-editar-ex shadow-sm" data-exid="${exIdSafe}" title="Editar este exercício">
                    <i class="fas fa-pencil-alt"></i>
                </button>
                <button type="button" class="btn btn-outline-danger btn-action-compact btn-excluir-ex shadow-sm" data-exid="${exIdSafe}" title="Excluir este exercício">
                    <i class="fas fa-trash-alt"></i>
                </button>
            </div>
        `;
        return div;
    }

    function vincularEventosExerciciosLista() {
        if (!containerExercicios) return;
        containerExercicios.querySelectorAll('.btn-toggle-selecao-ex').forEach(item => {
            item.onclick = (e) => {
                e.preventDefault();
                alternarSelecaoExercicioNovaLista(item.dataset.exid);
            };
        });
        containerExercicios.querySelectorAll('.btn-ver-meu-ex').forEach(btn => {
            btn.onclick = () => exibirDetalhesExercicioModal(btn.dataset.exid, false);
        });
        containerExercicios.querySelectorAll('.btn-testar-ex').forEach(btn => {
            btn.onclick = () => abrirVisualizadorAluno(`exerciseId=${btn.dataset.exid}`);
        });
        containerExercicios.querySelectorAll('.btn-editar-ex').forEach(btn => {
            btn.onclick = () => abrirModalEditarExercicio(btn.dataset.exid, btn);
        });
        containerExercicios.querySelectorAll('.btn-excluir-ex').forEach(btn => {
            btn.onclick = () => solicitarExclusaoExercicio(btn.dataset.exid);
        });
    }

    function renderizarMeusExercicios(meusEx) {
        if (!containerExercicios) return;
        containerExercicios.innerHTML = '';

        const listaEx = Array.isArray(meusEx) ? meusEx : [];
        if (listaEx.length === 0) {
            exerciciosSelecionadosNovaLista = [];
            pastaAtivaExercicios = null;
            if (barraNavegacaoPasta) barraNavegacaoPasta.style.setProperty('display', 'none', 'important');
            containerExercicios.innerHTML = '<p class="text-muted p-3 mb-0 text-center">Nenhum exercício cadastrado ainda.</p>';
            atualizarDropdownPastasModal();
            atualizarContador();
            return;
        }

        // Mantém apenas os exercícios selecionados que ainda existem
        exerciciosSelecionadosNovaLista = exerciciosSelecionadosNovaLista.filter(id =>
            listaEx.some(e => String(e._id) === String(id))
        );
        atualizarDropdownPastasModal();

        const termoBusca = normalizarTextoBusca(inputBuscaExercicio ? inputBuscaExercicio.value : '');

        // Modo 1: Busca global em todas as pastas simultaneamente
        if (termoBusca) {
            if (barraNavegacaoPasta) barraNavegacaoPasta.style.setProperty('display', 'none', 'important');
            const filtrados = listaEx
                .filter(ex => {
                    const tit = normalizarTextoBusca(ex.title);
                    const pas = normalizarTextoBusca(normalizarNomePastaCliente(ex.folder));
                    return tit.includes(termoBusca) || pas.includes(termoBusca);
                })
                .sort((a, b) => (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base' }));

            if (filtrados.length === 0) {
                containerExercicios.innerHTML = '<div class="text-center text-muted p-4 small">Nenhum exercício encontrado em nenhuma pasta para esta pesquisa.</div>';
                atualizarContador();
                return;
            }

            filtrados.forEach(ex => {
                containerExercicios.appendChild(criarElementoExercicioRow(ex, true));
            });
            vincularEventosExerciciosLista();
            atualizarBadgesCriarLista();
            return;
        }

        // Agrupa exercícios por pasta (case-insensitive, preservando grafia original)
        const pastasMap = new Map();
        listaEx.forEach(ex => {
            const nomePasta = normalizarNomePastaCliente(ex.folder);
            const chave = nomePasta.toLowerCase();
            if (!pastasMap.has(chave)) {
                pastasMap.set(chave, { nome: nomePasta, exercicios: [] });
            }
            pastasMap.get(chave).exercicios.push(ex);
        });

        // Verifica se a pasta ativa ainda existe
        if (pastaAtivaExercicios && !pastasMap.has(pastaAtivaExercicios.toLowerCase())) {
            pastaAtivaExercicios = null;
        }

        // Modo 2: Grade compacta de pastas
        if (!pastaAtivaExercicios) {
            if (barraNavegacaoPasta) barraNavegacaoPasta.style.setProperty('display', 'none', 'important');
            const pastasOrdenadas = Array.from(pastasMap.values()).sort((a, b) => {
                if (a.nome.toLowerCase() === 'outros') return 1;
                if (b.nome.toLowerCase() === 'outros') return -1;
                return a.nome.localeCompare(b.nome, undefined, { sensitivity: 'base' });
            });

            const grid = document.createElement('div');
            grid.className = 'pasta-grid';
            pastasOrdenadas.forEach(grupo => {
                const totalEx = grupo.exercicios.length;
                const qtdSelNaPasta = grupo.exercicios.filter(ex =>
                    exerciciosSelecionadosNovaLista.includes(String(ex._id))
                ).length;

                const card = document.createElement('div');
                card.className = `pasta-card${qtdSelNaPasta > 0 ? ' pasta-com-selecionados' : ''}`;
                card.setAttribute('role', 'button');
                card.setAttribute('tabindex', '0');
                card.dataset.pasta = grupo.nome;
                card.innerHTML = `
                    <div class="d-flex justify-content-between align-items-start" style="gap: 6px;">
                        <span class="pasta-card-titulo">${escapeHtml(grupo.nome)}</span>
                        ${qtdSelNaPasta > 0 ? `<span class="badge badge-primary font-weight-bold">${qtdSelNaPasta}</span>` : ''}
                    </div>
                    <div class="small text-muted mt-2">
                        ${totalEx} ${totalEx === 1 ? 'exercício' : 'exercícios'}
                    </div>
                `;
                const abrirPasta = () => {
                    pastaAtivaExercicios = grupo.nome;
                    renderizarMeusExercicios(window.todosMeusExerciciosCache || []);
                };
                card.onclick = abrirPasta;
                card.onkeydown = (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        abrirPasta();
                    }
                };
                grid.appendChild(card);
            });

            containerExercicios.appendChild(grid);
            atualizarContador();
            return;
        }

        // Modo 3: Dentro de uma pasta aberta
        const grupoAtivo = pastasMap.get(pastaAtivaExercicios.toLowerCase());
        const exerciciosDaPasta = [...grupoAtivo.exercicios].sort((a, b) =>
            (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base' })
        );

        if (barraNavegacaoPasta) barraNavegacaoPasta.style.setProperty('display', 'flex', 'important');
        if (tituloPastaAtiva) tituloPastaAtiva.textContent = grupoAtivo.nome;
        if (contadorPastaAtiva) {
            contadorPastaAtiva.textContent = `${exerciciosDaPasta.length} ${exerciciosDaPasta.length === 1 ? 'exercício' : 'exercícios'}`;
        }

        exerciciosDaPasta.forEach(ex => {
            containerExercicios.appendChild(criarElementoExercicioRow(ex, false));
        });
        vincularEventosExerciciosLista();
        atualizarBadgesCriarLista();
    }

    function renderizarBancoExercicios(bancoEx) {
        const listaOrdenada = [...bancoEx].sort((a, b) =>
            (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base' })
        );
        window.exerciciosComunidadeCache = listaOrdenada;
        if (!containerBancoEx) return;
        containerBancoEx.innerHTML = '';

        if (listaOrdenada.length === 0) {
            containerBancoEx.innerHTML = '<p class="text-muted p-3 mb-0 text-center">Nenhum exercício compartilhado ainda.</p>';
            return;
        }

        listaOrdenada.forEach(ex => {
            const isOficial = ex.authorId === 'codecheck_oficial';
            const exIdSafe = escapeHtml(ex._id);
            const pastaNome = normalizarNomePastaCliente(ex.folder);
            const div = document.createElement('div');
            div.className = `list-group-item list-group-item-action border-0 border-bottom d-flex justify-content-between align-items-center py-3 ${isOficial ? 'bg-white' : ''}`;
            div.innerHTML = `
                <div class="text-truncate mr-2" style="min-width: 0;">
                    <div class="text-truncate">
                        <strong class="text-dark" style="font-size: 1.02rem;">${escapeHtml(ex.title)}</strong>
                        <span class="badge badge-light border ml-1">${escapeHtml(ex.timeLimit || 5000)} ms</span>
                        ${obterBadgeModoExercicio(ex)}
                        ${isOficial
                    ? '<span class="badge badge-primary font-weight-bold ml-2 shadow-sm"><i class="fas fa-certificate text-warning mr-1"></i>CodeCheck-RUN</span>'
                    : `<small class="text-muted ml-2"><i class="fas fa-user-edit mr-1"></i>${escapeHtml(ex.authorName || 'Professor')}</small>`
                }
                    </div>
                    <div class="small text-muted text-truncate" style="font-size: 0.78rem;">${escapeHtml(pastaNome)}</div>
                </div>
                <div class="text-nowrap d-flex align-items-center">
                    <button type="button" class="btn btn-outline-info btn-action-compact mr-1 btn-ver-ex shadow-sm" data-exid="${exIdSafe}" title="Ver enunciado e detalhes">
                        <i class="fas fa-eye"></i>
                    </button>
                    <button type="button" class="btn btn-outline-success btn-action-compact mr-1 btn-testar-ex-comunidade shadow-sm" data-exid="${exIdSafe}" title="Testar no Modo Aluno">
                        <i class="fas fa-play"></i>
                    </button>
                    <button type="button" class="btn btn-outline-orange btn-action-compact btn-importar-ex shadow-sm" data-exid="${exIdSafe}" title="Importar para Meus Exercícios">
                        <i class="fas fa-file-import"></i>
                    </button>
                </div>
            `;
            containerBancoEx.appendChild(div);
        });

        containerBancoEx.querySelectorAll('.btn-testar-ex-comunidade').forEach(btn => {
            btn.onclick = () => abrirVisualizadorAluno(`exerciseId=${btn.dataset.exid}`);
        });

        containerBancoEx.querySelectorAll('.btn-ver-ex').forEach(btn => {
            btn.onclick = () => exibirDetalhesExercicioModal(btn.dataset.exid, true);
        });

        containerBancoEx.querySelectorAll('.btn-importar-ex').forEach(btn => {
            btn.onclick = async () => {
                const exerciseId = btn.dataset.exid;
                btn.disabled = true;
                btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
                await executarImportacaoExercicio(exerciseId, null);
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-file-import"></i>';
            };
        });
    }

    async function executarImportacaoExercicio(exerciseId, customTitle = null) {
        try {
            const res = await fetch(comLtik('/judge/professor/exercicio/importar'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ exerciseId, customTitle })
            });
            const data = await res.json();

            if (data.requiresNewTitle) {
                exIdPendenteRenomear = exerciseId;
                if (msgConflitoEx) {
                    msgConflitoEx.innerHTML = `Você já possui um exercício chamado <strong>"${escapeHtml(data.currentTitle)}"</strong> em Meus Exercícios. Digite um novo nome para esta cópia:`;
                }
                if (inputNomeExConflito) {
                    inputNomeExConflito.value = `${data.currentTitle} - Cópia`;
                }
                modalRenomearEx.modal('show');
                return;
            }

            if (res.ok && data.success) {
                mostrarToast("Exercício importado com sucesso!", "success");
                await carregarEstadoInicial();
            } else {
                mostrarToast(data.error || "Erro ao importar exercício.", "danger");
            }
        } catch (err) {
            mostrarToast("Erro de conexão ao importar exercício.", "danger");
        }
    }

    if (btnConfirmarNovoNomeEx) {
        btnConfirmarNovoNomeEx.onclick = async () => {
            const novoNome = inputNomeExConflito ? inputNomeExConflito.value.trim() : '';
            if (!novoNome) {
                mostrarToast("Digite um nome para o exercício.", "warning");
                return;
            }
            modalRenomearEx.modal('hide');
            if (exIdPendenteRenomear) {
                await executarImportacaoExercicio(exIdPendenteRenomear, novoNome);
                exIdPendenteRenomear = null;
            }
        };
    }

    function renderizarMinhasListas(minhasListas) {
        if (!containerListas) return;
        containerListas.innerHTML = '';

        if (minhasListas.length === 0) {
            containerListas.innerHTML = '<p class="text-muted p-3 mb-0 text-center">Você ainda não criou nenhuma lista. Clique em "Criar Lista" ou importe do Banco Universal.</p>';
            return;
        }

        const listasOrdenadas = [...minhasListas].sort((a, b) => {
            const aVinculada = Boolean(idListaAtivaVinculada && String(a._id) === String(idListaAtivaVinculada));
            const bVinculada = Boolean(idListaAtivaVinculada && String(b._id) === String(idListaAtivaVinculada));
            if (aVinculada !== bVinculada) return aVinculada ? -1 : 1;
            return (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base' });
        });
        listasOrdenadas.forEach((lista, idx) => {
            const isVinculada = idListaAtivaVinculada && (String(lista._id) === String(idListaAtivaVinculada));
            const isPub = lista.isPublic !== false;
            const listIdSafe = escapeHtml(lista._id);
            const descLista = typeof lista.description === 'string' ? lista.description.trim() : '';
            const div = document.createElement('div');
            div.className = 'list-group-item list-group-item-action border-0 border-bottom d-flex justify-content-between align-items-center lista-item-compacto';

            div.innerHTML = `
                <div class="d-flex align-items-center mr-2" style="min-width: 0; gap: 10px;">
                    <span class="lista-num-box ${isVinculada ? 'lista-num-box-ativa' : ''}" aria-hidden="true">${idx + 1}</span>
                    <div class="text-truncate" style="min-width: 0;">
                        <div class="custom-control custom-radio d-inline-flex align-items-center">
                            <input type="radio" id="lista_${listIdSafe}" name="listaSelecionada" class="custom-control-input" value="${listIdSafe}" ${isVinculada ? 'checked' : ''}>
                            <label class="custom-control-label font-weight-bold d-inline-flex align-items-center flex-wrap" for="lista_${listIdSafe}">
                                <span style="font-size: 1.02rem;">${escapeHtml(lista.title)}</span>
                                <span class="badge badge-light border text-muted ml-2">${lista.exercises ? lista.exercises.length : 0} exercícios</span>
                                ${isVinculada ? '<span class="badge badge-success ml-2 font-weight-bold">Ativa</span>' : ''}
                            </label>
                        </div>
                        ${descLista ? `<div class="small text-muted text-truncate pl-4 mt-1" style="font-size: 0.78rem;" title="${escapeHtml(descLista)}">${escapeHtml(descLista)}</div>` : ''}
                    </div>
                </div>
                <div class="text-nowrap d-flex align-items-center">
                    ${isPub
                    ? '<span class="badge badge-light border text-secondary mr-2 font-weight-bold px-2 py-1">Pública</span>'
                    : '<span class="badge badge-privada mr-2 font-weight-bold px-2 py-1">Privada</span>'}
                    <button type="button" class="btn btn-outline-info btn-action-compact mr-1 btn-ver-minha-lista shadow-sm" data-listid="${listIdSafe}" title="Ver exercícios da lista">
                        <i class="fas fa-eye"></i>
                    </button>
                    <button type="button" class="btn btn-outline-success btn-action-compact mr-1 btn-testar-minha-lista shadow-sm" data-listid="${listIdSafe}" title="Testar lista no Modo Aluno">
                        <i class="fas fa-play"></i>
                    </button>
                    <button type="button" class="btn btn-outline-primary btn-action-compact mr-1 btn-editar-minha-lista shadow-sm" data-listid="${listIdSafe}" title="Editar ou adicionar exercícios nesta lista">
                        <i class="fas fa-pencil-alt"></i>
                    </button>
                    <button type="button" class="btn btn-outline-danger btn-action-compact btn-excluir-minha-lista shadow-sm" data-listid="${listIdSafe}" title="Excluir esta lista">
                        <i class="fas fa-trash-alt"></i>
                    </button>
                </div>
            `;

            containerListas.appendChild(div);
        });

        containerListas.querySelectorAll('.btn-ver-minha-lista').forEach(btn => {
            btn.onclick = () => abrirModalVerListaComunidade(btn.dataset.listid, false);
        });
        containerListas.querySelectorAll('.btn-testar-minha-lista').forEach(btn => {
            btn.onclick = () => abrirVisualizadorAluno(`listId=${btn.dataset.listid}`);
        });
        containerListas.querySelectorAll('.btn-editar-minha-lista').forEach(btn => {
            btn.onclick = () => iniciarModoEditarListaNaTela(btn.dataset.listid);
        });
        containerListas.querySelectorAll('.btn-excluir-minha-lista').forEach(btn => {
            btn.onclick = () => excluirLista(btn.dataset.listid);
        });
    }

    async function executarImportacaoLista(listId, customTitle = null, exerciseTitles = null) {
        try {
            const res = await fetch(comLtik('/judge/professor/lista/importar'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ listId, customTitle, exerciseTitles })
            });
            const data = await res.json();

            if (data.requiresConflictResolution) {
                listaIdConflitoAtual = listId;

                if (data.listConflict) {
                    boxConflitoNomeLista.style.display = 'block';
                    inputConflitoNomeLista.value = `${data.currentListTitle} - Cópia`;
                } else {
                    boxConflitoNomeLista.style.display = 'none';
                    inputConflitoNomeLista.value = customTitle || data.currentListTitle;
                }

                if (data.conflictingExercises && data.conflictingExercises.length > 0) {
                    boxConflitoExercicios.style.display = 'block';
                    containerConflitosExercicios.innerHTML = '';
                    data.conflictingExercises.forEach(ex => {
                        const div = document.createElement('div');
                        div.className = 'card p-2 bg-light border';
                        div.innerHTML = `
                            <span class="small text-secondary mb-1">Exercício: <strong>${escapeHtml(ex.title)}</strong></span>
                            <input type="text" class="form-control form-control-sm font-weight-bold input-conflito-ex" data-exid="${escapeHtml(ex.id)}" value="${escapeHtml(ex.title)} - Cópia">
                        `;
                        containerConflitosExercicios.appendChild(div);
                    });
                } else {
                    boxConflitoExercicios.style.display = 'none';
                    containerConflitosExercicios.innerHTML = '';
                }

                modalConflitosImportacao.modal('show');
                return;
            }

            if (res.ok && data.success) {
                mostrarToast("Lista e exercícios importados com sucesso!", "success");
                await carregarEstadoInicial();
            } else {
                mostrarToast(data.error || "Erro ao importar lista.", "danger");
            }
        } catch (err) {
            mostrarToast("Erro de conexão ao importar lista.", "danger");
        }
    }

    if (btnSalvarConflitosImportacao) {
        btnSalvarConflitosImportacao.onclick = async () => {
            const novoTituloLista = inputConflitoNomeLista ? inputConflitoNomeLista.value.trim() : '';
            if (boxConflitoNomeLista.style.display !== 'none' && !novoTituloLista) {
                mostrarToast("Informe um título para a lista.", "warning");
                return;
            }

            const renames = {};
            const inputsEx = containerConflitosExercicios.querySelectorAll('.input-conflito-ex');
            for (const inp of inputsEx) {
                const val = inp.value.trim();
                if (!val) {
                    mostrarToast("Preencha o novo nome de todos os exercícios.", "warning");
                    return;
                }
                renames[inp.dataset.exid] = val;
            }

            modalConflitosImportacao.modal('hide');
            if (listaIdConflitoAtual) {
                await executarImportacaoLista(listaIdConflitoAtual, novoTituloLista, renames);
                listaIdConflitoAtual = null;
            }
        };
    }

    function renderizarBancoListas(listasComunidade) {
        const listasOrdenadas = [...listasComunidade].sort((a, b) =>
            (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base' })
        );
        window.listasComunidadeCache = listasOrdenadas;
        if (!containerBancoUniversal) return;
        containerBancoUniversal.innerHTML = '';

        if (listasOrdenadas.length === 0) {
            containerBancoUniversal.innerHTML = '<p class="text-muted p-3 mb-0 text-center">Nenhuma lista compartilhada por outros professores ainda.</p>';
            return;
        }

        listasOrdenadas.forEach((lista, idx) => {
            const isOficial = lista.authorId === 'codecheck_oficial';
            const listIdSafe = escapeHtml(lista._id);
            const descLista = typeof lista.description === 'string' ? lista.description.trim() : '';
            const div = document.createElement('div');
            div.className = `list-group-item list-group-item-action border-0 border-bottom d-flex justify-content-between align-items-center py-3 ${isOficial ? 'bg-white' : ''}`;
            div.innerHTML = `
                <div class="d-flex align-items-center mr-2" style="min-width: 0; gap: 10px;">
                    <span class="lista-num-box" aria-hidden="true">${idx + 1}</span>
                    <div class="text-truncate" style="min-width: 0;">
                        <div class="text-truncate">
                            <strong class="text-dark" style="font-size: 1.02rem;">${escapeHtml(lista.title)}</strong>
                            <span class="badge badge-light border text-muted ml-2">${lista.exercises ? lista.exercises.length : 0} exercícios</span>
                            ${isOficial
                    ? '<span class="badge badge-primary font-weight-bold ml-2 shadow-sm"><i class="fas fa-certificate text-warning mr-1"></i>CodeCheck-RUN</span>'
                    : `<small class="text-muted ml-3"><i class="fas fa-user-edit mr-1"></i>${escapeHtml(lista.authorName || 'Professor')}</small>`
                }
                        </div>
                        ${descLista ? `<div class="small text-muted text-truncate mt-1" style="font-size: 0.8rem;" title="${escapeHtml(descLista)}">${escapeHtml(descLista)}</div>` : ''}
                    </div>
                </div>
                <div class="text-nowrap d-flex align-items-center">
                    <button type="button" class="btn btn-outline-info btn-action-compact mr-1 btn-ver-lista shadow-sm" data-listid="${listIdSafe}" title="Ver exercícios da lista">
                        <i class="fas fa-eye"></i>
                    </button>
                    <button type="button" class="btn btn-outline-success btn-action-compact mr-1 btn-testar-lista-comunidade shadow-sm" data-listid="${listIdSafe}" title="Testar lista no Modo Aluno">
                        <i class="fas fa-play"></i>
                    </button>
                    <button type="button" class="btn btn-outline-orange btn-action-compact btn-importar-lista shadow-sm" data-listid="${listIdSafe}" title="Importar para Minhas Listas">
                        <i class="fas fa-file-import"></i>
                    </button>
                </div>
            `;
            containerBancoUniversal.appendChild(div);
        });

        containerBancoUniversal.querySelectorAll('.btn-ver-lista').forEach(btn => {
            btn.onclick = () => abrirModalVerListaComunidade(btn.dataset.listid, true);
        });

        containerBancoUniversal.querySelectorAll('.btn-testar-lista-comunidade').forEach(btn => {
            btn.onclick = () => abrirVisualizadorAluno(`listId=${btn.dataset.listid}`);
        });

        containerBancoUniversal.querySelectorAll('.btn-importar-lista').forEach(btn => {
            btn.onclick = async () => {
                const listId = btn.dataset.listid;
                btn.disabled = true;
                btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
                await executarImportacaoLista(listId, null, null);
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-file-import"></i>';
            };
        });
    }

    async function abrirModalVerListaComunidade(listId, showImportButton = true) {
        if (!listId) return;
        const seq = ++reqInspecaoListaSeq;
        const listaResumo = (window.listasComunidadeCache || []).find(l => String(l._id) === String(listId))
            || (window.minhasListasCache || []).find(l => String(l._id) === String(listId))
            || null;

        const tituloModalEl = $('modalVerListaTitulo');
        const autorModalEl = $('modalVerListaAutor');
        const qtdModalEl = $('modalVerListaQtd');
        const descModalEl = $('modalVerListaDescricao');
        const containerConteudo = $('modalVerListaConteudo');

        if (tituloModalEl) {
            tituloModalEl.innerHTML = `<i class="fas fa-list-alt text-primary mr-2"></i> ${escapeHtml(listaResumo ? listaResumo.title : 'Carregando...')}`;
        }
        if (autorModalEl) {
            autorModalEl.innerText = listaResumo ? (listaResumo.authorName || 'Professor') : '...';
        }
        if (qtdModalEl) {
            const qtdPreview = listaResumo && Array.isArray(listaResumo.exercises) ? listaResumo.exercises.length : 0;
            qtdModalEl.innerText = `${qtdPreview} exercícios`;
        }
        if (descModalEl) {
            const descResumo = listaResumo && typeof listaResumo.description === 'string' ? listaResumo.description.trim() : '';
            if (descResumo) {
                descModalEl.textContent = descResumo;
                descModalEl.style.display = 'block';
            } else {
                descModalEl.textContent = '';
                descModalEl.style.display = 'none';
            }
        }
        if (containerConteudo) {
            containerConteudo.innerHTML = '<div class="text-center text-muted py-4"><i class="fas fa-spinner fa-spin mr-2"></i>Carregando exercícios da lista...</div>';
        }

        const btnTestarModal = $('modalBtnTestarListaAberta');
        if (btnTestarModal) {
            btnTestarModal.onclick = () => {
                window.jQuery('#modalVerExerciciosLista').modal('hide');
                abrirVisualizadorAluno(`listId=${listId}`);
            };
        }

        const btnImportarModal = $('modalBtnImportarListaAberta');
        if (btnImportarModal) {
            btnImportarModal.style.display = showImportButton ? 'inline-block' : 'none';
            btnImportarModal.onclick = showImportButton ? () => {
                window.jQuery('#modalVerExerciciosLista').modal('hide');
                const btnOriginal = containerBancoUniversal.querySelector(`.btn-importar-lista[data-listid="${listId}"]`);
                if (btnOriginal) btnOriginal.click();
            } : null;
        }

        window.jQuery('#modalVerExerciciosLista').modal('show');

        try {
            const res = await fetch(comLtik(`/judge/professor/lista/${encodeURIComponent(listId)}/detalhes`));
            let data = {};
            try {
                data = await res.json();
            } catch (_) {
                data = {};
            }
            if (seq !== reqInspecaoListaSeq) return;

            if (!res.ok || !data.success || !data.lista) {
                if (containerConteudo) {
                    containerConteudo.innerHTML = `<p class="text-danger text-center py-3">${escapeHtml(data.error || 'Erro ao carregar exercícios da lista.')}</p>`;
                }
                return;
            }

            const lista = data.lista;
            if (tituloModalEl) {
                tituloModalEl.innerHTML = `<i class="fas fa-list-alt text-primary mr-2"></i> ${escapeHtml(lista.title)}`;
            }
            if (autorModalEl) {
                autorModalEl.innerText = lista.authorName || 'Professor';
            }
            if (qtdModalEl) {
                qtdModalEl.innerText = `${lista.exercises ? lista.exercises.length : 0} exercícios`;
            }
            if (descModalEl) {
                const descFinal = typeof lista.description === 'string' ? lista.description.trim() : '';
                if (descFinal) {
                    descModalEl.textContent = descFinal;
                    descModalEl.style.display = 'block';
                } else {
                    descModalEl.textContent = '';
                    descModalEl.style.display = 'none';
                }
            }

            if (!containerConteudo) return;
            containerConteudo.innerHTML = '';

            if (!lista.exercises || lista.exercises.length === 0) {
                containerConteudo.innerHTML = '<p class="text-muted text-center py-3">Esta lista não possui exercícios cadastrados.</p>';
            } else {
                lista.exercises.forEach((ex, idx) => {
                    const exIdSafe = escapeHtml(ex._id);
                    const modoEx = normalizarModoExercicio(ex.exerciseMode);
                    const card = document.createElement('div');
                    card.className = 'card mb-2 border shadow-sm';
                    card.innerHTML = `
                        <div class="card-header bg-white py-2 font-weight-bold text-dark d-flex justify-content-between align-items-center flex-wrap" style="gap: 6px;">
                            <span><strong>#${idx + 1}</strong> - ${escapeHtml(ex.title)}</span>
                            <div class="d-flex align-items-center flex-wrap" style="gap: 4px;">
                                <span class="badge badge-light border">${escapeHtml(obterLabelModoExercicio(modoEx))}</span>
                                <span class="badge badge-light border">${escapeHtml(ex.timeLimit || 5000)} ms</span>
                                <button type="button" class="btn btn-xs btn-outline-info font-weight-bold btn-ver-ex-modal shadow-sm" data-exid="${exIdSafe}" title="Ver detalhes e exemplo de entrada/saída">
                                    <i class="fas fa-eye mr-1"></i> Ver detalhes
                                </button>
                                <button type="button" class="btn btn-xs btn-outline-success font-weight-bold btn-testar-ex-modal shadow-sm" data-exid="${exIdSafe}" title="Testar este exercício">
                                    <i class="fas fa-play mr-1"></i> Testar
                                </button>
                            </div>
                        </div>
                        <div class="card-body p-2 bg-light">
                            <p class="mb-0 text-secondary small" style="white-space: pre-line;">${escapeHtml(ex.description || 'Sem enunciado cadastrado.')}</p>
                        </div>
                    `;
                    containerConteudo.appendChild(card);
                });

                containerConteudo.querySelectorAll('.btn-ver-ex-modal').forEach(btn => {
                    btn.onclick = () => exibirDetalhesExercicioModal(btn.dataset.exid, showImportButton, '#modalVerExerciciosLista');
                });

                containerConteudo.querySelectorAll('.btn-testar-ex-modal').forEach(btn => {
                    btn.onclick = () => {
                        window.jQuery('#modalVerExerciciosLista').modal('hide');
                        abrirVisualizadorAluno(`exerciseId=${btn.dataset.exid}`);
                    };
                });
            }
        } catch (err) {
            if (seq !== reqInspecaoListaSeq) return;
            if (containerConteudo) {
                containerConteudo.innerHTML = '<p class="text-danger text-center py-3">Erro de conexão ao carregar exercícios da lista.</p>';
            }
        }
    }

    async function excluirLista(listId) {
        const confirmou = await confirmarAcao({
            titulo: 'Excluir Lista',
            mensagem: 'Deseja realmente excluir esta lista de atividades? Os exercícios vinculados serão preservados.',
            textoConfirmar: 'Excluir Lista',
            corConfirmar: 'btn-danger',
            icone: 'fa-trash-alt text-danger'
        });

        if (!confirmou) return;

        try {
            const res = await fetch(comLtik(`/judge/lista/${listId}`), {
                method: 'DELETE'
            });
            let data = {};
            try {
                data = await res.json();
            } catch (_) {
                data = { error: await res.text() };
            }
            if (res.ok && data.success) {
                mostrarToast("Lista excluída com sucesso!", "success");
                await carregarEstadoInicial(false);
            } else {
                mostrarToast(data.error || "Erro ao excluir lista.", "danger");
            }
        } catch (e) {
            mostrarToast("Erro de conexão ao excluir lista.", "danger");
        }
    }

    async function abrirModalEditarExercicio(exerciseId, btnTrigger = null) {
        if (!exerciseId) return;
        if (!(await verificarConcorrenciaBackgroundAntesDeAbrirModal())) return;
        const iconeOriginal = btnTrigger ? btnTrigger.innerHTML : null;
        if (btnTrigger) {
            btnTrigger.disabled = true;
            btnTrigger.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        }

        let ex = null;
        try {
            const res = await fetch(comLtik(`/judge/professor/exercicios/${encodeURIComponent(exerciseId)}?mode=edit`));
            let data = {};
            try {
                data = await res.json();
            } catch (_) {
                data = {};
            }
            if (!res.ok || !data.success || !data.exercicio) {
                mostrarToast(data.error || 'Não foi possível carregar o exercício para edição.', 'danger');
                return;
            }
            ex = data.exercicio;
        } catch (err) {
            mostrarToast('Erro de conexão ao carregar exercício do banco de dados.', 'danger');
            return;
        } finally {
            if (btnTrigger) {
                btnTrigger.disabled = false;
                btnTrigger.innerHTML = iconeOriginal || '<i class="fas fa-pencil-alt"></i>';
            }
        }

        limparModalNovoExercicio();

        $('modalExercicioTituloCabecalho').textContent = 'Editar Exercício';
        $('modal-exercicio-id').value = ex._id;
        $('modal-titulo').value = ex.title || '';
        if (inputModalPasta) {
            inputModalPasta.value = normalizarNomePastaCliente(ex.folder);
            atualizarDropdownPastasModal();
            validarVisualPastaModal();
        }
        $('modal-desc').value = ex.description || '';
        $('modal-exercicio-privado').checked = (ex.isPublic === false);
        const chkQualityWarnEl = $('modal-enable-quality-warnings');
        if (chkQualityWarnEl) {
            chkQualityWarnEl.checked = (ex.enableQualityWarnings !== false);
        }
        recolherExplicacoesRegras($('modalNovoExercicio'));

        if (ex.timeLimit && Number(ex.timeLimit) !== 5000) {
            $('chk-definir-tempo-limite').checked = true;
            $('box-campo-tempo-limite').style.display = 'block';
            $('modal-tempo-limite').value = ex.timeLimit;
        } else {
            $('chk-definir-tempo-limite').checked = false;
            $('box-campo-tempo-limite').style.display = 'none';
            $('modal-tempo-limite').value = '5000';
        }

        const modoEx = normalizarModoExercicio(ex.exerciseMode);
        const inputTemplate = $('modal-template-code');
        const inputFuncTemplate = $('modal-function-template');
        const inputFuncSig = $('modal-function-signature');
        const inputFloatPrec = $('modal-float-precision');

        if (modoEx === 'function') {
            definirValorTemplateMain('');
            const tplFunc = (ex.templateCode && String(ex.templateCode).trim())
                ? ex.templateCode
                : (ex.functionSignature
                    ? `***${ex.functionSignature.trim()} {\n    int resultado = 0;\n    // Espaco livre para o aluno programar\n    \n***    return resultado;\n***}`
                    : '');
            definirValorTemplateFuncao(tplFunc);
        } else {
            definirValorTemplateMain(ex.templateCode || '');
            definirValorTemplateFuncao('');
        }
        if (inputFuncSig) inputFuncSig.value = ex.functionSignature || '';
        if (inputFloatPrec) inputFloatPrec.value = (typeof ex.floatPrecision === 'number') ? ex.floatPrecision : 2;

        alternarModoExercicioModal(modoEx);

        const containerTestes = $('modal-container-testes');
        containerTestes.innerHTML = '';
        if (ex.tests && ex.tests.length > 0) {
            const hasAnyVisible = ex.tests.some(t => t.isVisible === true);
            ex.tests.forEach((t, i) => {
                const isVisivel = hasAnyVisible ? (t.isVisible === true) : (i === 0);
                const div = criarItemTesteHTML(i + 1, t.input || '', t.output || '', isVisivel);
                containerTestes.appendChild(div);
            });
        } else {
            const div = criarItemTesteHTML(1, '', '', true);
            containerTestes.appendChild(div);
        }
        atualizarContadorTestesVisiveis();
        atualizarTodosItensTesteModo();

        window.jQuery('#modalNovoExercicio').modal('show');
    }

    async function solicitarExclusaoExercicio(exerciseId) {
        await garantirMinhasListasCarregadas(false);
        const ex = (window.todosMeusExerciciosCache || []).find(e => String(e._id) === String(exerciseId));
        const tituloEx = ex ? ex.title : 'este exercício';

        const listasComExercicio = (window.minhasListasCache || []).filter(l =>
            Array.isArray(l.exercises) && l.exercises.some(item => String(item._id || item) === String(exerciseId))
        );
        const estaNaAtiva = idListaAtivaVinculada && listasComExercicio.some(l => String(l._id) === String(idListaAtivaVinculada));

        let mensagemConfirmacao = `Deseja realmente excluir o exercício "${tituloEx}"?\n\n⚠️ Atenção: Ele será apagado permanentemente do seu banco e também será removido de qualquer lista ou atividade vinculada sua.`;
        if (listasComExercicio.length > 0) {
            const nomesListas = listasComExercicio.map(l => `"${l.title}"`).join(', ');
            mensagemConfirmacao = `⚠️ ATENÇÃO: O exercício "${tituloEx}" está presente em ${listasComExercicio.length} lista(s) sua(s) (${nomesListas})${estaNaAtiva ? ' — incluindo a atividade ativa vinculada no momento!' : '.'}\n\nSe você confirmar, ele será apagado permanentemente e removido de todas as suas listas e de qualquer atividade vinculada sua.\n\nDeseja realmente excluir mesmo assim?`;
        }

        const confirmou = await confirmarAcao({
            titulo: 'Excluir Exercício Permanentemente',
            mensagem: mensagemConfirmacao,
            textoConfirmar: 'Sim, Excluir de Tudo',
            corConfirmar: 'btn-danger',
            icone: 'fa-exclamation-triangle text-danger'
        });

        if (!confirmou) return;

        try {
            const res = await fetch(comLtik(`/judge/exercicio/${exerciseId}?removeFromAllLists=true`), {
                method: 'DELETE'
            });
            let data = {};
            try {
                data = await res.json();
            } catch (_) {
                data = { error: await res.text() };
            }
            if (res.ok && data.success) {
                mostrarToast("Exercício excluído com sucesso!", "success");
                await carregarEstadoInicial(false);
                if (Array.isArray(data.affectedListIds) && idListaAtivaVinculada && data.affectedListIds.includes(String(idListaAtivaVinculada))) {
                    const recalibrar = await confirmarAcao({
                        titulo: 'Recalibrar Pesos das Questões',
                        mensagem: 'O exercício removido fazia parte da lista ativa e as notas foram recalculadas automaticamente.\n\nDeseja revisar e recalibrar os pesos das questões restantes agora?',
                        textoConfirmar: 'Sim, Recalibrar Pesos',
                        textoCancelar: 'Agora Não',
                        corConfirmar: 'btn-info',
                        icone: 'fa-balance-scale text-info'
                    });
                    if (recalibrar) {
                        await abrirModalPesosListaAtiva({ forcarRecarga: true });
                    }
                }
            } else {
                mostrarToast(data.error || "Erro ao excluir exercício.", "danger");
            }
        } catch (e) {
            mostrarToast("Erro de conexão ao excluir exercício.", "danger");
        }
    }

    if (btnPreview) {
        btnPreview.onclick = () => {
            if (!idListaAtivaVinculada) {
                mostrarToast("Nenhuma atividade vinculada no momento.", "warning");
                return;
            }
            abrirVisualizadorAluno(`listId=${idListaAtivaVinculada}`);
        };
    }

    if (btnVoltarConfig) {
        btnVoltarConfig.onclick = () => {
            previewEhListaVinculada = false;
            atualizarMuralRegrasPreview(false);
            atualizarBadgeTempIaPreview(null);
            if (areaPreview) areaPreview.style.display = 'none';
            if (setupProfessor) setupProfessor.style.display = 'block';
        };
    }

    if (containerExercicios) {
        containerExercicios.addEventListener('change', (e) => {
            if (e.target.classList.contains('chk-exercicio')) {
                atualizarContador();
            }
        });
    }

    if (btnSalvarNovaLista) {
        btnSalvarNovaLista.onclick = async () => {
            const title = nomeNovaLista?.value.trim();
            const selecionados = [...exerciciosSelecionadosNovaLista];
            const isPrivate = $('chk-lista-privada')?.checked || false;
            const editandoId = listaEmEdicaoId;

            if (!title) {
                mostrarToast("Informe um nome para a lista.", "warning");
                return;
            }
            if (selecionados.length === 0) {
                mostrarToast("Selecione pelo menos um exercício para compor a lista.", "warning");
                return;
            }
            btnSalvarNovaLista.disabled = true;
            btnSalvarNovaLista.innerText = "Salvando Lista...";
            const pesosPayload = {};
            selecionados.forEach(exId => {
                const v = Number(pesosListaEdicao[exId]);
                pesosPayload[exId] = (Number.isFinite(v) && v > 0) ? v : 1;
            });
            try {
                const url = editandoId ? `/judge/lista/${encodeURIComponent(editandoId)}` : '/judge/lista';
                const method = editandoId ? 'PUT' : 'POST';
                const res = await fetch(comLtik(url), {
                    method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ title, exercises: selecionados, exerciseWeights: pesosPayload, isPrivate })
                });
                let data = {};
                try {
                    data = await res.json();
                } catch (_) {
                    data = { error: await res.text() };
                }
                if (res.ok && data.success) {
                    const eraListaAtiva = Boolean(editandoId && idListaAtivaVinculada && String(editandoId) === String(idListaAtivaVinculada));
                    mostrarToast(editandoId ? "Lista atualizada com sucesso!" : "Lista criada com sucesso!", "success");
                    sairModoEdicaoLista();
                    await carregarEstadoInicial(false);
                    irParaMeusArquivos('listas');
                    if ((eraListaAtiva || data.activeListAffected) && data.exerciciosAlterados) {
                        const recalibrar = await confirmarAcao({
                            titulo: 'Recalibrar Pesos das Questões',
                            mensagem: 'Os exercícios da lista ativa foram alterados e as notas foram recalculadas automaticamente.\n\nDeseja revisar e recalibrar os pesos das questões agora?',
                            textoConfirmar: 'Sim, Recalibrar Pesos',
                            textoCancelar: 'Agora Não',
                            corConfirmar: 'btn-info',
                            icone: 'fa-balance-scale text-info'
                        });
                        if (recalibrar) {
                            await abrirModalPesosListaAtiva({ forcarRecarga: true });
                        }
                    }
                } else {
                    mostrarToast(data.error || "Não autorizado", "danger");
                }
            } catch (err) {
                mostrarToast("Erro de conexão ao salvar lista.", "danger");
            } finally {
                btnSalvarNovaLista.disabled = false;
                btnSalvarNovaLista.innerText = listaEmEdicaoId ? "Salvar Alterações" : "Salvar Nova Lista";
            }
        };
    }

    function configurarBuscaComFiltro(inputEl, containerEl, seletorItens, mensagemVazia, onFiltroConcluido) {
        if (!inputEl || !containerEl) return;

        inputEl.addEventListener('input', () => {
            const termo = normalizarTextoBusca(inputEl.value);
            const itens = containerEl.querySelectorAll(seletorItens);
            let visiveis = 0;

            itens.forEach(item => {
                const texto = normalizarTextoBusca(item.textContent);
                const bateu = !termo || texto.includes(termo);
                item.style.setProperty('display', bateu ? 'flex' : 'none', 'important');
                if (bateu) visiveis++;
            });

            let avisoVazio = containerEl.querySelector('.aviso-busca-sem-resultado');
            if (visiveis === 0 && itens.length > 0) {
                if (!avisoVazio) {
                    avisoVazio = document.createElement('div');
                    avisoVazio.className = 'aviso-busca-sem-resultado text-center text-muted p-4 small w-100';
                    avisoVazio.innerHTML = `<i class="fas fa-search mr-2"></i>${mensagemVazia || 'Nenhum resultado encontrado para a pesquisa.'}`;
                    containerEl.appendChild(avisoVazio);
                }
            } else if (avisoVazio) {
                avisoVazio.remove();
            }

            if (typeof onFiltroConcluido === 'function') {
                onFiltroConcluido(visiveis, itens.length, termo);
            }
        });
    }

    // 1. Busca em "Minhas Listas"
    configurarBuscaComFiltro(
        inputBuscaLista,
        containerListas,
        '.list-group-item:not(.aviso-busca-sem-resultado)',
        'Nenhuma lista encontrada para esta pesquisa.'
    );

    // 2. Busca global em todas as pastas de "Meus Exercícios"
    if (inputBuscaExercicio) {
        inputBuscaExercicio.addEventListener('input', () => {
            renderizarMeusExercicios(window.todosMeusExerciciosCache || []);
        });
    }

    // 3. Busca no "Banco de Listas da Comunidade"
    configurarBuscaComFiltro(
        inputBuscaBancoUniversal,
        containerBancoUniversal,
        '.list-group-item:not(.aviso-busca-sem-resultado)',
        'Nenhuma lista da comunidade encontrada para esta pesquisa.'
    );

    // 4. Busca no "Banco de Exercícios da Comunidade"
    configurarBuscaComFiltro(
        inputBuscaBancoEx,
        containerBancoEx,
        '.list-group-item:not(.aviso-busca-sem-resultado)',
        'Nenhum exercício da comunidade encontrado para esta pesquisa.'
    );

    // =========================================================================
    // 5. Modal de Exercício, Casos de Teste e Execução em Segundo Plano
    // =========================================================================
    function atualizarContadorTestesVisiveis() {
        const checkboxes = document.querySelectorAll('#modal-container-testes .chk-teste-visivel');
        const checkedCount = Array.from(checkboxes).filter(chk => chk.checked).length;
        const numSpan = $('num-testes-visiveis');
        const badge = $('badge-contador-testes-visiveis');
        if (numSpan) numSpan.innerText = checkedCount;

        if (badge) {
            if (checkedCount === 0) {
                badge.className = 'badge badge-danger p-2 font-weight-bold';
            } else if (checkedCount > 3) {
                badge.className = 'badge badge-warning p-2 font-weight-bold';
            } else {
                badge.className = 'badge badge-info p-2 font-weight-bold';
            }
        }
        return checkedCount;
    }

    function renumerarTestes() {
        document.querySelectorAll('#modal-container-testes .teste-item').forEach((item, idx) => {
            const badge = item.querySelector('.badge-secondary');
            if (badge) badge.innerText = `Caso de Teste #${idx + 1}`;
        });
    }

    function obterModoExercicioModalAtual() {
        const el = $('modal-exercise-mode');
        return normalizarModoExercicio(el ? el.value : 'main_default');
    }

    function obterAssinaturaExtraidaModoFuncao() {
        const txtFunc = $('modal-function-template');
        const sigInput = $('modal-function-signature');
        const fonte = (txtFunc && txtFunc.value.trim()) ? txtFunc.value : (sigInput ? sigInput.value : '');
        const parsed = parsearAssinaturaFuncao(fonte);
        if (sigInput) {
            sigInput.value = parsed ? parsed.cleanSignature : '';
        }
        return parsed;
    }

    function atualizarVisibilidadeFloatPrecision() {
        const boxFloat = $('box-float-precision');
        const labelIdentificada = $('label-funcao-identificada');
        const parsed = obterAssinaturaExtraidaModoFuncao();

        if (labelIdentificada) {
            if (parsed && parsed.isVoid) {
                labelIdentificada.className = 'text-warning font-weight-bold';
                labelIdentificada.innerHTML = `<i class="fas fa-exclamation-circle mr-1"></i> Funções do tipo void devem ser configuradas no Modo Main Personalizada. Declare um tipo de retorno (ex: int, float, double, char).`;
            } else if (parsed && parsed.params && parsed.params.length > 0) {
                labelIdentificada.className = 'text-muted font-weight-bold';
                labelIdentificada.innerHTML = `<i class="fas fa-check-circle text-success mr-1"></i> Cabeçalho identificado: <strong>${escapeHtml(parsed.cleanSignature)}</strong>`;
            } else if (parsed && parsed.valido) {
                labelIdentificada.className = 'text-warning font-weight-bold';
                labelIdentificada.innerHTML = `<i class="fas fa-exclamation-circle mr-1"></i> Declare pelo menos um parâmetro entre os parênteses da função (ex: int somar(int a, int b)).`;
            } else {
                labelIdentificada.className = 'text-danger font-weight-bold';
                labelIdentificada.innerHTML = `<i class="fas fa-exclamation-triangle mr-1"></i> Cabeçalho da função não identificado no código acima.`;
            }
        }

        if (!boxFloat) return;
        const isFloatOrDouble = parsed && (parsed.returnType === 'float' || parsed.returnType === 'double');
        boxFloat.style.display = isFloatOrDouble ? 'block' : 'none';
    }

    function sincronizarInputsVariaveisNoItemTeste(item) {
        if (!item) return;
        const modo = obterModoExercicioModalAtual();
        const boxPadrao = item.querySelector('.box-entrada-padrao');
        const boxVars = item.querySelector('.box-entrada-variaveis');
        const textareaInput = item.querySelector('.input-val');
        const textareaOutput = item.querySelector('.output-val');
        const labelSaida = item.querySelector('.label-saida-teste');

        if (!textareaInput) return;

        if (modo === 'function') {
            const parsed = obterAssinaturaExtraidaModoFuncao();

            if (labelSaida) {
                labelSaida.innerText = 'Valor de Retorno Esperado (return):';
            }
            if (textareaOutput) {
                textareaOutput.placeholder = 'Digite o valor de retorno esperado (return)...';
            }

            if (parsed && parsed.params.length > 0 && boxVars && boxPadrao) {
                // Antes de reconstruir, se já houver inputs de variáveis preenchidos, garante que textareaInput esteja atualizado
                const currentVarInputs = boxVars.querySelectorAll('.input-param-var');
                if (currentVarInputs.length > 0) {
                    textareaInput.value = Array.from(currentVarInputs).map(inp => inp.value).join('\n');
                }

                let linhasAtuais = String(textareaInput.value || '').split(/\r?\n/);
                if (linhasAtuais.length === 1 && parsed.params.length > 1 && linhasAtuais[0].trim().includes(' ')) {
                    linhasAtuais = linhasAtuais[0].trim().split(/\s+/);
                }
                boxPadrao.style.display = 'none';
                boxVars.style.display = 'block';

                const colClass = parsed.params.length === 1 ? 'col-12' : (parsed.params.length === 2 ? 'col-sm-6' : 'col-sm-6 col-md-4');
                boxVars.innerHTML = `
                    <div class="form-row">
                        ${parsed.params.map((p, idx) => {
                    const val = linhasAtuais[idx] !== undefined ? linhasAtuais[idx] : '';
                    let labelTipo = `Variável <strong>${escapeHtml(p.name)}</strong> (${escapeHtml(p.type)}):`;

                    if (p.kind === 'vector') {
                        labelTipo = `Vetor <strong>${escapeHtml(p.name)}</strong> (${escapeHtml(p.type)}[]):`;
                    } else if (p.kind === 'matrix') {
                        const dim = p.matrixKind === 'fixed' ? `[][${p.cols}]` : '**';
                        labelTipo = `Matriz <strong>${escapeHtml(p.name)}</strong> (${escapeHtml(p.type)}${dim}):`;
                    } else if (p.kind === 'string') {
                        labelTipo = `Texto <strong>${escapeHtml(p.name)}</strong> (char[]):`;
                    }

                    return `
                                <div class="${colClass} mb-2">
                                    <label class="small font-weight-bold text-muted mb-1 d-block">
                                        ${labelTipo}
                                    </label>
                                    <input type="text" class="form-control form-control-sm input-param-var font-monospace"
                                        data-param-index="${idx}"
                                        value="${escapeHtml(val)}"
                                        placeholder="Valor de ${escapeHtml(p.name)}">
                                </div>
                            `;
                }).join('')}
                    </div>
                `;

                const novosInputs = boxVars.querySelectorAll('.input-param-var');
                const atualizarTextareaConcatenado = () => {
                    textareaInput.value = Array.from(novosInputs).map(inp => inp.value).join('\n');
                };
                novosInputs.forEach(inp => {
                    inp.addEventListener('input', atualizarTextareaConcatenado);
                });
                atualizarTextareaConcatenado();
            } else if (boxPadrao && boxVars) {
                const currentVarInputs = boxVars.querySelectorAll('.input-param-var');
                if (currentVarInputs.length > 0) {
                    textareaInput.value = Array.from(currentVarInputs).map(inp => inp.value).join('\n');
                }
                boxPadrao.style.display = 'none';
                boxVars.style.display = 'block';
                boxVars.innerHTML = `
                    <label class="small font-weight-bold text-muted mb-1 d-block">Entrada:</label>
                    <div class="p-2 px-3 border rounded bg-white text-muted small d-flex align-items-center" style="min-height: 68px;">
                        <i class="fas fa-info-circle mr-2 text-secondary"></i>
                        <span>Defina os parâmetros válidos no cabeçalho da função acima para liberar os campos por variável.</span>
                    </div>
                `;
            }
        } else {
            if (boxVars && boxVars.style.display !== 'none') {
                const currentVarInputs = boxVars.querySelectorAll('.input-param-var');
                if (currentVarInputs.length > 0) {
                    textareaInput.value = Array.from(currentVarInputs).map(inp => inp.value).join('\n');
                }
                boxVars.style.display = 'none';
                boxVars.innerHTML = '';
            }
            if (boxPadrao) {
                boxPadrao.style.display = 'block';
                const labelEntrada = boxPadrao.querySelector('.label-entrada-teste');
                if (labelEntrada) labelEntrada.innerText = 'Entrada:';
            }
            if (labelSaida) {
                labelSaida.innerText = 'Saída Esperada:';
            }
            if (textareaOutput) {
                textareaOutput.placeholder = 'Digite a saída esperada...';
            }
        }
    }

    function atualizarTodosItensTesteModo() {
        const alertDica = $('alert-dica-casos-teste');
        const alertDicaVetores = $('alert-dica-vetores-matrizes');
        const modo = obterModoExercicioModalAtual();
        const parsed = (modo === 'function') ? obterAssinaturaExtraidaModoFuncao() : null;

        if (alertDica) {
            if (modo === 'function') {
                alertDica.innerHTML = `<i class="fas fa-info-circle mr-1"></i> A separação de valores é feita por quebra de linha. Marque os testes que serão visíveis como exemplos para o aluno (mínimo 1, máximo 3).`;
            } else {
                alertDica.innerHTML = `<i class="fas fa-info-circle mr-1"></i> A separação de valores é feita por quebra de linha. As entradas dos casos de teste aceitam comentários iniciados por <strong>//</strong> para orientar o aluno. Marque os testes que serão visíveis como exemplos para o aluno (mínimo 1, máximo 3).`;
            }
        }

        if (alertDicaVetores) {
            if (modo === 'function' && parsed && parsed.temArrays) {
                alertDicaVetores.style.display = 'block';
            } else {
                alertDicaVetores.style.display = 'none';
            }
        }

        document.querySelectorAll('#modal-container-testes .teste-item').forEach(item => {
            sincronizarInputsVariaveisNoItemTeste(item);
        });
    }

    function alternarModoExercicioModal(modo) {
        const modoNorm = normalizarModoExercicio(modo);
        const inputMode = $('modal-exercise-mode');
        if (inputMode) inputMode.value = modoNorm;

        document.querySelectorAll('.mode-selector-btn').forEach(btn => {
            if (btn.dataset.mode === modoNorm) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });

        const boxMainDefault = $('box-info-modo-main-default');
        const boxMainCustom = $('box-config-modo-main-custom');
        const boxFunction = $('box-config-modo-function');

        if (boxMainDefault) boxMainDefault.style.display = (modoNorm === 'main_default') ? 'block' : 'none';
        if (boxMainCustom) boxMainCustom.style.display = (modoNorm === 'main_custom') ? 'block' : 'none';
        if (boxFunction) boxFunction.style.display = (modoNorm === 'function') ? 'block' : 'none';

        if (modoNorm === 'main_custom') {
            const txtTemplate = $('modal-template-code');
            if (txtTemplate && !txtTemplate.value.trim()) {
                definirValorTemplateMain(TEMPLATE_PADRAO_MAIN_CUSTOM);
            } else if (editorTemplateMainCM) {
                setTimeout(() => editorTemplateMainCM.refresh(), 20);
            }
        } else if (modoNorm === 'function') {
            const txtFuncTemplate = $('modal-function-template');
            if (txtFuncTemplate && !txtFuncTemplate.value.trim()) {
                definirValorTemplateFuncao(TEMPLATE_PADRAO_MODO_FUNCAO);
            } else if (editorTemplateFuncCM) {
                setTimeout(() => editorTemplateFuncCM.refresh(), 20);
            }
            atualizarVisibilidadeFloatPrecision();
        }

        atualizarTodosItensTesteModo();
    }

    document.querySelectorAll('.mode-selector-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            alternarModoExercicioModal(btn.dataset.mode);
        });
    });

    if (btnCopiarModeloTemplateEl) {
        btnCopiarModeloTemplateEl.addEventListener('click', () => {
            const txtTemplate = $('modal-template-code');
            const conteudo = (txtTemplate && txtTemplate.value.trim()) ? txtTemplate.value : TEMPLATE_PADRAO_MAIN_CUSTOM;
            copiarParaAreaTransferencia(conteudo, "Modelo de código copiado para a área de transferência!");
        });
    }

    if (btnRestaurarModeloTemplateEl) {
        btnRestaurarModeloTemplateEl.addEventListener('click', () => {
            definirValorTemplateMain(TEMPLATE_PADRAO_MAIN_CUSTOM);
            if (editorTemplateMainCM) editorTemplateMainCM.focus();
            mostrarToast("Modelo padrão restaurado!", "info", 2000);
        });
    }

    if (btnCopiarModeloFuncaoEl) {
        btnCopiarModeloFuncaoEl.addEventListener('click', () => {
            const txtFunc = $('modal-function-template');
            const conteudo = (txtFunc && txtFunc.value.trim()) ? txtFunc.value : TEMPLATE_PADRAO_MODO_FUNCAO;
            copiarParaAreaTransferencia(conteudo, "Modelo da função copiado para a área de transferência!");
        });
    }

    if (btnRestaurarModeloFuncaoEl) {
        btnRestaurarModeloFuncaoEl.addEventListener('click', () => {
            definirValorTemplateFuncao(TEMPLATE_PADRAO_MODO_FUNCAO);
            atualizarVisibilidadeFloatPrecision();
            atualizarTodosItensTesteModo();
            if (editorTemplateFuncCM) editorTemplateFuncCM.focus();
            mostrarToast("Modelo da função restaurado!", "info", 2000);
        });
    }

    if (inputFunctionTemplateEl) {
        inputFunctionTemplateEl.addEventListener('input', () => {
            atualizarVisibilidadeFloatPrecision();
            atualizarTodosItensTesteModo();
        });
    }

    function criarItemTesteHTML(idx, inputVal = '', outputVal = '', isVisible = false, isAiGenerated = false) {
        const div = document.createElement('div');
        div.className = 'teste-item border rounded p-3 mb-2 bg-light position-relative';
        const uniqueId = 'chk-visivel-' + Date.now() + '-' + Math.floor(Math.random() * 100000);
        const badgeIaHTML = '';
        div.innerHTML = `
            <button type="button" class="close position-absolute btn-remover-teste" 
                    style="top: 4px; right: 10px; z-index: 10; width: 26px; height: 26px; line-height: 26px; text-align: center; outline: none; cursor: pointer;" 
                    title="Remover teste" 
                    aria-label="Fechar">
                <span aria-hidden="true">&times;</span>
            </button>
            <div class="d-flex justify-content-between align-items-center mb-2 pr-4">
                <div class="d-flex align-items-center flex-wrap" style="gap: 6px;">
                    <span class="badge badge-secondary font-weight-bold">Caso de Teste #${idx}</span>
                    ${badgeIaHTML}
                </div>
                <div class="custom-control custom-checkbox mr-3">
                    <input type="checkbox" class="custom-control-input chk-teste-visivel" id="${uniqueId}" ${isVisible ? 'checked' : ''}>
                    <label class="custom-control-label small font-weight-bold text-primary cursor-pointer" for="${uniqueId}">
                        <i class="fas fa-eye mr-1"></i> Exemplo visível para o aluno
                    </label>
                </div>
            </div>
            <div class="row">
                <div class="col-md-6 mb-2 mb-md-0">
                    <div class="box-entrada-padrao">
                        <label class="small font-weight-bold text-muted mb-1 label-entrada-teste">Entrada:</label>
                        <textarea class="form-control form-control-sm input-val font-monospace" rows="3" placeholder="Digite cada valor ou linha separada por Enter...">${escapeHtml(inputVal)}</textarea>
                    </div>
                    <div class="box-entrada-variaveis" style="display: none;"></div>
                </div>
                <div class="col-md-6">
                    <label class="small font-weight-bold text-muted mb-1 label-saida-teste">Saída Esperada:</label>
                    <textarea class="form-control form-control-sm output-val font-monospace" rows="3" placeholder="Digite a saída esperada...">${escapeHtml(outputVal)}</textarea>
                </div>
            </div>
        `;
        sincronizarInputsVariaveisNoItemTeste(div);
        return div;
    }

    if (modalContainerTestes) {
        modalContainerTestes.addEventListener('change', (e) => {
            if (e.target && e.target.classList.contains('chk-teste-visivel')) {
                if (e.target.checked) {
                    const totalVisiveis = document.querySelectorAll('#modal-container-testes .chk-teste-visivel:checked').length;
                    if (totalVisiveis > 3) {
                        e.target.checked = false;
                        mostrarToast("Você pode selecionar no máximo 3 casos de teste visíveis como exemplo.", "warning");
                    }
                }
                atualizarContadorTestesVisiveis();
            }
        });

        modalContainerTestes.addEventListener('click', (e) => {
            const btnRemover = e.target.closest('.btn-remover-teste, .close');
            if (btnRemover) {
                const item = btnRemover.closest('.teste-item');
                if (item) {
                    item.remove();
                    renumerarTestes();
                    atualizarContadorTestesVisiveis();
                }
            }
        });
    }

    if (modalBtnMaisTeste) {
        modalBtnMaisTeste.onclick = () => {
            const currentItems = modalContainerTestes.querySelectorAll('.teste-item');
            const count = currentItems.length + 1;
            const currentVisiveis = modalContainerTestes.querySelectorAll('.chk-teste-visivel:checked').length;
            const deveSerVisivel = (currentVisiveis === 0);
            const div = criarItemTesteHTML(count, '', '', deveSerVisivel);
            modalContainerTestes.appendChild(div);
            atualizarContadorTestesVisiveis();
            div.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        };
    }

    if (btnLimparTodosTestes) {
        btnLimparTodosTestes.onclick = async () => {
            const confirmou = await confirmarAcao({
                titulo: 'Apagar Casos de Teste?',
                mensagem: 'Deseja realmente apagar todos os casos de teste deste exercício?\n\nTodos os valores de entrada e saída esperada serão removidos.',
                textoConfirmar: 'Sim, Apagar Tudo',
                corConfirmar: 'btn-danger',
                icone: 'fa-trash-alt text-danger'
            });

            if (!confirmou) return;

            if (modalContainerTestes) {
                modalContainerTestes.innerHTML = '';
                const div = criarItemTesteHTML(1, '', '', true);
                modalContainerTestes.appendChild(div);
                atualizarContadorTestesVisiveis();
                renumerarTestes();
            }
            mostrarToast("Casos de teste apagados!", "info", 2000);
        };
    }

    function atualizarBannerBackground() {
        if (!bannerGeracaoBackground || !textoBannerGeracaoBackground) return;
        if (!backgroundJobState) {
            bannerGeracaoBackground.style.display = 'none';
            return;
        }
        const tit = backgroundJobState.title || 'Exercício';
        const gerados = backgroundJobState.geradosNestaExecucao || 0;
        const alvo = backgroundJobState.totalAlvo || 0;
        textoBannerGeracaoBackground.textContent = `Gerando casos em segundo plano: "${tit}" (${gerados}/${alvo})...`;
        bannerGeracaoBackground.style.display = 'flex';
    }

    function interromperGeracaoBackgroundSemSalvar() {
        if (!backgroundJobState) return;
        const ctl = backgroundJobState.controller;
        backgroundJobState = null;
        atualizarBannerBackground();
        if (ctl) {
            try {
                ctl.abort('CANCELLED');
            } catch { }
        }
        cancelarGeracaoTestesIA(true);
        mostrarToast("Geração em segundo plano interrompida. Os dados pendentes foram descartados.", "info");
    }

    if (btnCancelarGeracaoBackground) {
        btnCancelarGeracaoBackground.onclick = () => {
            interromperGeracaoBackgroundSemSalvar();
        };
    }

    async function verificarConcorrenciaBackgroundAntesDeAbrirModal() {
        if (!backgroundJobState) return true;
        const confirmou = await confirmarAcao({
            titulo: 'Geração em Segundo Plano Ativa',
            mensagem: `Já existe um exercício ("${backgroundJobState.title}") gerando casos de teste em segundo plano. Deseja interromper esse processo?`,
            textoConfirmar: 'Sim, Interromper',
            corConfirmar: 'btn-warning text-dark',
            icone: 'fa-exclamation-triangle text-warning'
        });
        if (!confirmou) return false;
        interromperGeracaoBackgroundSemSalvar();
        return true;
    }

    function formularioExercicioTemAlteracoes() {
        if (gerandoTestesIaEmAndamento && !execucaoAtualEmBackground) return true;
        const titulo = $('modal-titulo')?.value.trim() || '';
        const desc = $('modal-desc')?.value.trim() || '';
        if (titulo || desc) return true;

        const modoAtual = obterModoExercicioModalAtual();
        if (modoAtual === 'main_custom' && ($('modal-template-code')?.value || '').trim()) {
            return true;
        }
        if (modoAtual === 'function' && ($('modal-function-template')?.value || '').trim()) {
            return true;
        }

        const itens = document.querySelectorAll('#modal-container-testes .teste-item');
        for (const item of itens) {
            const inp = item.querySelector('.input-val')?.value.trim() || '';
            const out = item.querySelector('.output-val')?.value.trim() || '';
            if (inp || out) return true;
        }
        return false;
    }

    function coletarEValidarFormularioExercicio({ exigirTestes = true } = {}) {
        const editId = $('modal-exercicio-id')?.value || '';
        const title = $('modal-titulo')?.value.trim() || '';
        const folder = normalizarNomePastaCliente(inputModalPasta?.value);
        const description = $('modal-desc')?.value.trim() || '';
        const isPrivate = $('modal-exercicio-privado')?.checked || false;
        const chkQualityWarnEl = $('modal-enable-quality-warnings');
        const enableQualityWarnings = chkQualityWarnEl ? chkQualityWarnEl.checked : true;
        const chkDefinirTempoEl = $('chk-definir-tempo-limite');
        const exerciseMode = obterModoExercicioModalAtual();

        let timeLimit = 5000;
        if (chkDefinirTempoEl && chkDefinirTempoEl.checked) {
            const val = parseInt($('modal-tempo-limite')?.value, 10);
            if (isNaN(val) || val < 100) {
                mostrarToast("Informe um tempo limite válido (mínimo de 100 ms).", "warning");
                return null;
            }
            if (val > maxExecutionTimeLimitMs) {
                mostrarToast(formatarTextoTempoMaximo(maxExecutionTimeLimitMs), "danger");
                return null;
            }
            timeLimit = val;
        }

        if (!title || !description) {
            mostrarToast("Preencha o título e a descrição do exercício.", "warning");
            return null;
        }

        let templateCode = null;
        let functionSignature = null;
        let floatPrecision = 2;

        if (exerciseMode === 'main_custom') {
            const rawTemplate = $('modal-template-code')?.value || '';
            if (!rawTemplate.trim()) {
                mostrarToast("Preencha o código-base (template) para o modo Main Personalizada.", "warning");
                $('modal-template-code')?.focus();
                return null;
            }
            const linhasTemplate = rawTemplate.replace(/\r\n/g, '\n').split('\n');
            const linhasComHash = linhasTemplate.filter(l => /^\s*###/.test(l));
            const temPrintOficial = linhasComHash.some(l => /\bprintf\s*\(/.test(l));
            if (!temPrintOficial) {
                mostrarToast("No modo Main Personalizada, é obrigatório incluir pelo menos uma linha iniciada com ### contendo printf.", "warning");
                $('modal-template-code')?.focus();
                return null;
            }
            const hashSemPrintf = linhasComHash.find(l => !/\bprintf\s*\(/.test(l));
            if (hashSemPrintf) {
                mostrarToast(`O marcador ### é exclusivo para comandos printf de avaliação. A linha "${hashSemPrintf.trim()}" não possui printf. Use *** para travar outras linhas.`, "warning");
                $('modal-template-code')?.focus();
                return null;
            }
            templateCode = rawTemplate;
        } else if (exerciseMode === 'function') {
            const rawFuncTpl = $('modal-function-template')?.value || '';
            const parsedSig = obterAssinaturaExtraidaModoFuncao();
            if (!parsedSig || !parsedSig.valido) {
                if (parsedSig && parsedSig.isVoid) {
                    mostrarToast("No Modo Função, a função deve possuir um tipo de retorno (ex: int, float, double, char). Para funções void, utilize o Modo Main Personalizada.", "warning");
                } else {
                    mostrarToast("Não foi possível identificar o cabeçalho da função no código-base (ex: int somar(int a, int b)).", "warning");
                }
                $('modal-function-template')?.focus();
                return null;
            }
            if (parsedSig.params.length === 0) {
                mostrarToast("No Modo Função, declare pelo menos um parâmetro entre os parênteses da função (ex: int calcular(int n)).", "warning");
                $('modal-function-template')?.focus();
                return null;
            }
            if (rawFuncTpl.trim() && /^\s*###/m.test(rawFuncTpl)) {
                mostrarToast("No Modo Função, o marcador ### não é utilizado. Use *** para travar o cabeçalho da função avaliada.", "warning");
                $('modal-function-template')?.focus();
                return null;
            }
            if (rawFuncTpl.trim() && !parsedSig.isLocked) {
                mostrarToast("No Modo Função, é obrigatório travar com *** a linha do cabeçalho da função principal avaliada (ex: ***int somar(int a, int b) {).", "warning");
                $('modal-function-template')?.focus();
                return null;
            }
            templateCode = rawFuncTpl.trim()
                ? rawFuncTpl
                : `***${parsedSig.cleanSignature} {\n    int resultado = 0;\n    // Espaco livre para o aluno programar\n    \n***    return resultado;\n***}`;
            functionSignature = parsedSig.cleanSignature;
            const precVal = parseInt($('modal-float-precision')?.value, 10);
            if (!isNaN(precVal) && precVal >= 0 && precVal <= 10) {
                floatPrecision = precVal;
            }
        }

        const tests = [];
        let countVisiveis = 0;
        document.querySelectorAll('#modal-container-testes .teste-item').forEach(item => {
            let input = item.querySelector('.input-val')?.value || '';
            if (exerciseMode === 'function') {
                const paramInputs = item.querySelectorAll('.input-param-var');
                if (paramInputs.length > 0) {
                    input = Array.from(paramInputs).map(inp => inp.value.trim()).join('\n');
                    const txtIn = item.querySelector('.input-val');
                    if (txtIn) txtIn.value = input;
                }
            }
            const output = item.querySelector('.output-val')?.value || '';
            const isVisible = item.querySelector('.chk-teste-visivel')?.checked || false;
            if (isVisible) countVisiveis++;
            tests.push({ input, output, isVisible });
        });

        if (exigirTestes) {
            if (tests.length === 0) {
                mostrarToast("Adicione pelo menos um caso de teste para o exercício.", "warning");
                return null;
            }
            if (countVisiveis === 0) {
                mostrarToast("Pelo menos 1 caso de teste deve ser marcado como visível para o aluno.", "warning");
                return null;
            }
            if (countVisiveis > 3) {
                mostrarToast("No máximo 3 casos de teste podem ser marcados como visíveis.", "warning");
                return null;
            }
        }

        return {
            editId,
            title,
            folder,
            description,
            isPrivate,
            enableQualityWarnings,
            timeLimit,
            exerciseMode,
            templateCode,
            functionSignature,
            floatPrecision,
            tests
        };
    }

    function reabrirModalComEstadoBackground(snapshot) {
        if (!snapshot) return;
        limparModalNovoExercicio();

        $('modalExercicioTituloCabecalho').textContent = snapshot.editId
            ? 'Editar Exercício'
            : 'Cadastrar Novo Exercício';
        $('modal-exercicio-id').value = snapshot.editId || '';
        $('modal-titulo').value = snapshot.title || '';
        if (inputModalPasta) {
            inputModalPasta.value = normalizarNomePastaCliente(snapshot.folder);
            atualizarDropdownPastasModal();
            validarVisualPastaModal();
        }
        $('modal-desc').value = snapshot.description || '';
        $('modal-exercicio-privado').checked = !!snapshot.isPrivate;
        const chkQualityWarnEl = $('modal-enable-quality-warnings');
        if (chkQualityWarnEl) {
            chkQualityWarnEl.checked = (snapshot.enableQualityWarnings !== false);
        }
        recolherExplicacoesRegras($('modalNovoExercicio'));

        if (snapshot.timeLimit && Number(snapshot.timeLimit) !== 5000) {
            $('chk-definir-tempo-limite').checked = true;
            $('box-campo-tempo-limite').style.display = 'block';
            $('modal-tempo-limite').value = snapshot.timeLimit;
        } else {
            $('chk-definir-tempo-limite').checked = false;
            $('box-campo-tempo-limite').style.display = 'none';
            $('modal-tempo-limite').value = '5000';
        }

        const modoEx = normalizarModoExercicio(snapshot.exerciseMode);
        if (modoEx === 'function') {
            definirValorTemplateMain('');
            definirValorTemplateFuncao(snapshot.templateCode || '');
        } else {
            definirValorTemplateMain(snapshot.templateCode || '');
            definirValorTemplateFuncao('');
        }
        const inputFuncSig = $('modal-function-signature');
        const inputFloatPrec = $('modal-float-precision');
        if (inputFuncSig) inputFuncSig.value = snapshot.functionSignature || '';
        if (inputFloatPrec) inputFloatPrec.value = (typeof snapshot.floatPrecision === 'number') ? snapshot.floatPrecision : 2;
        alternarModoExercicioModal(modoEx);

        const containerTestes = $('modal-container-testes');
        containerTestes.innerHTML = '';
        if (Array.isArray(snapshot.tests) && snapshot.tests.length > 0) {
            const hasAnyVisible = snapshot.tests.some(t => t.isVisible === true);
            snapshot.tests.forEach((t, i) => {
                const isVisivel = hasAnyVisible ? (t.isVisible === true) : (i === 0);
                containerTestes.appendChild(criarItemTesteHTML(i + 1, t.input || '', t.output || '', isVisivel));
            });
        } else {
            containerTestes.appendChild(criarItemTesteHTML(1, '', '', true));
        }
        atualizarContadorTestesVisiveis();
        atualizarTodosItensTesteModo();
        window.jQuery('#modalNovoExercicio').modal('show');
    }

    async function salvarExercicioEmSegundoPlano(estadoBg) {
        if (!estadoBg || isSavingBackground) return;
        isSavingBackground = true;
        try {
            const testesFinais = (Array.isArray(estadoBg.tests) ? estadoBg.tests : []).map(t => ({
                input: String(t.input ?? ''),
                output: String(t.output ?? ''),
                isVisible: !!t.isVisible
            }));
            if (testesFinais.length === 0) {
                throw new Error('Nenhum caso de teste foi gerado para salvar.');
            }
            let visCount = 0;
            testesFinais.forEach((t, idx) => {
                if (t.isVisible) {
                    visCount++;
                    if (visCount > 3) t.isVisible = false;
                }
                if (idx === testesFinais.length - 1 && visCount === 0) {
                    testesFinais[0].isVisible = true;
                }
            });

            const url = estadoBg.editId ? `/judge/exercicio/${estadoBg.editId}` : '/judge/exercicio';
            const method = estadoBg.editId ? 'PUT' : 'POST';

            const res = await fetch(comLtik(url), {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: estadoBg.title,
                    folder: estadoBg.folder,
                    description: estadoBg.description,
                    tests: testesFinais,
                    isPrivate: estadoBg.isPrivate,
                    enableQualityWarnings: estadoBg.enableQualityWarnings !== false,
                    timeLimit: estadoBg.timeLimit,
                    exerciseMode: estadoBg.exerciseMode,
                    templateCode: estadoBg.templateCode,
                    functionSignature: estadoBg.functionSignature,
                    floatPrecision: estadoBg.floatPrecision
                })
            });
            let data = {};
            try {
                data = await res.json();
            } catch (_) {
                data = { error: await res.text() };
            }
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Erro ao salvar exercício gerado em segundo plano.');
            }

            backgroundJobState = null;
            atualizarBannerBackground();
            await carregarEstadoInicial(false);
            mostrarToast(`Exercício "${data.exercicio?.title || estadoBg.title}" salvo com sucesso (${testesFinais.length} casos de teste).`, "success");
        } catch (err) {
            const snapshotFalha = { ...estadoBg };
            backgroundJobState = null;
            atualizarBannerBackground();
            reabrirModalComEstadoBackground(snapshotFalha);
            mostrarToast(err?.message || "Erro ao salvar exercício em segundo plano. Revise os dados no formulário.", "danger");
        } finally {
            isSavingBackground = false;
        }
    }

    if (modalBtnSalvarAoTerminar) {
        modalBtnSalvarAoTerminar.onclick = () => {
            if (!gerandoTestesIaEmAndamento || execucaoAtualEmBackground) return;
            const dadosForm = coletarEValidarFormularioExercicio({ exigirTestes: false });
            if (!dadosForm) return;

            backgroundJobState = {
                ...dadosForm,
                tests: (dadosForm.tests || []).filter(t => t.input.trim() !== '' || t.output.trim() !== ''),
                totalAlvo: totalAlvoExecucaoAtual,
                geradosNestaExecucao: geradosExecucaoAtual,
                autoSaveOnFinish: true,
                controller: controllerGeracaoTestesIA
            };
            execucaoAtualEmBackground = true;
            minimizandoParaBackground = true;
            atualizarBannerBackground();
            window.jQuery('#modalNovoExercicio').modal('hide');
            mostrarToast(`Geração de "${dadosForm.title}" movida para segundo plano. O exercício será salvo automaticamente ao concluir.`, "info");
        };
    }

    if (modalBtnCancelarEx) {
        modalBtnCancelarEx.onclick = async () => {
            if (formularioExercicioTemAlteracoes()) {
                const confirmou = await confirmarAcao({
                    titulo: 'Descartar Alterações',
                    mensagem: 'Deseja cancelar e descartar as alterações preenchidas neste formulário?',
                    textoConfirmar: 'Descartar',
                    corConfirmar: 'btn-secondary',
                    icone: 'fa-exclamation-triangle text-warning'
                });
                if (!confirmou) return;
            }
            if (gerandoTestesIaEmAndamento && !execucaoAtualEmBackground) {
                avisoCancelamentoTestesExibido = true;
                cancelarGeracaoTestesIA(true);
            }
            window.jQuery('#modalNovoExercicio').modal('hide');
            limparModalNovoExercicio();
        };
    }

    if (modalBtnSalvarEx) {
        modalBtnSalvarEx.onclick = async () => {
            const dadosForm = coletarEValidarFormularioExercicio({ exigirTestes: true });
            if (!dadosForm) return;
            const { editId, title, folder, description, tests, isPrivate, enableQualityWarnings, timeLimit, exerciseMode, templateCode, functionSignature, floatPrecision } = dadosForm;

            modalBtnSalvarEx.disabled = true;
            modalBtnSalvarEx.innerText = "Salvando...";

            const url = editId ? `/judge/exercicio/${editId}` : `/judge/exercicio`;
            const method = editId ? 'PUT' : 'POST';

            try {
                const res = await fetch(comLtik(url), {
                    method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        title,
                        folder,
                        description,
                        tests,
                        isPrivate,
                        enableQualityWarnings,
                        timeLimit,
                        exerciseMode,
                        templateCode,
                        functionSignature,
                        floatPrecision
                    })
                });
                let data = {};
                try {
                    data = await res.json();
                } catch (_) {
                    data = { error: await res.text() };
                }

                if (res.ok && data.success) {
                    window.jQuery('#modalNovoExercicio').modal('hide');
                    limparModalNovoExercicio();
                    await carregarEstadoInicial(false);

                    if (!editId && data.exercicio && data.exercicio._id) {
                        const labelTitulo = $('modalSucessoTituloExercicio');
                        if (labelTitulo) labelTitulo.innerText = `"${data.exercicio.title}" salvo com sucesso!`;

                        const btnModalTestar = $('btnModalSucessoTestarEx');
                        if (btnModalTestar) {
                            btnModalTestar.onclick = () => {
                                window.jQuery('#modalSucessoExercicio').modal('hide');
                                abrirVisualizadorAluno(`exerciseId=${data.exercicio._id}`);
                            };
                        }
                        window.jQuery('#modalSucessoExercicio').modal('show');
                    } else {
                        mostrarToast("Exercício atualizado com sucesso!", "success");
                    }
                } else {
                    mostrarToast(data.error || "Não autorizado", "danger");
                }
            } catch (err) {
                mostrarToast("Erro de conexão ao salvar exercício.", "danger");
            } finally {
                modalBtnSalvarEx.disabled = false;
                modalBtnSalvarEx.innerText = "Salvar Exercício";
            }
        };
    }

    window.jQuery('#modalNovoExercicio').on('shown.bs.modal', () => {
        if (editorTemplateMainCM) editorTemplateMainCM.refresh();
        if (editorTemplateFuncCM) editorTemplateFuncCM.refresh();
    });

    window.jQuery('#modalNovoExercicio').on('hidden.bs.modal', () => {
        if (minimizandoParaBackground) {
            minimizandoParaBackground = false;
            limparModalNovoExercicio();
            return;
        }
        if (gerandoTestesIaEmAndamento && !execucaoAtualEmBackground) {
            avisoCancelamentoTestesExibido = true;
            cancelarGeracaoTestesIA(true);
            restaurarBotaoGerarTestesIA();
        }
        limparModalNovoExercicio();
    });

    function limparModalNovoExercicio() {
        const inputId = $('modal-exercicio-id');
        const inputTitulo = $('modal-titulo');
        const inputDesc = $('modal-desc');
        const inputTempo = $('modal-tempo-limite');
        const containerTestes = $('modal-container-testes');
        const chkPrivado = $('modal-exercicio-privado');
        const chkDefinirTempoEl = $('chk-definir-tempo-limite');
        const boxCampoTempoEl = $('box-campo-tempo-limite');
        const inputTemplate = $('modal-template-code');
        const inputFuncTemplate = $('modal-function-template');
        const inputFuncSig = $('modal-function-signature');
        const inputFloatPrec = $('modal-float-precision');

        if (inputId) inputId.value = '';
        if (inputTitulo) inputTitulo.value = '';
        if (inputModalPasta) {
            inputModalPasta.value = '';
            inputModalPasta.classList.remove('pasta-input-encontrada');
        }
        if (indicadorPastaExistente) indicadorPastaExistente.style.display = 'none';
        if (inputDesc) inputDesc.value = '';
        if (inputTempo) inputTempo.value = '5000';
        if (chkPrivado) chkPrivado.checked = false;
        const chkQualityWarnEl = $('modal-enable-quality-warnings');
        if (chkQualityWarnEl) chkQualityWarnEl.checked = true;
        recolherExplicacoesRegras($('modalNovoExercicio'));
        if (chkDefinirTempoEl) chkDefinirTempoEl.checked = false;
        if (boxCampoTempoEl) boxCampoTempoEl.style.display = 'none';
        definirValorTemplateMain('');
        definirValorTemplateFuncao('');
        if (inputFuncSig) inputFuncSig.value = '';
        if (inputFloatPrec) inputFloatPrec.value = '2';

        alternarModoExercicioModal('main_default');

        if (boxImportarTestesIA) boxImportarTestesIA.style.display = 'none';
        if (txtImportarTestesJSON) txtImportarTestesJSON.value = '';
        if (inputQtdTestesIA) {
            inputQtdTestesIA.value = '50';
            inputQtdTestesIA.disabled = false;
        }
        restaurarBotaoGerarTestesIA();

        if (containerTestes) {
            containerTestes.innerHTML = '';
            const div = criarItemTesteHTML(1, '', '', true);
            containerTestes.appendChild(div);
            atualizarContadorTestesVisiveis();
        }
    }

    // =========================================================================
    // 6. Geração e Importação de Testes e Listas com IA
    // =========================================================================
    function obterQuantidadeCasosTesteConfigurada() {
        const qtd = parseInt(inputQtdTestesIA?.value, 10);
        if (isNaN(qtd) || qtd < 1 || qtd > 500) {
            mostrarToast("Informe uma quantidade válida de casos de teste (entre 1 e 500).", "warning");
            inputQtdTestesIA?.focus();
            return null;
        }
        return qtd;
    }

    function gerarPromptTestesIA() {
        const titulo = $('modal-titulo')?.value.trim();
        const desc = $('modal-desc')?.value.trim();
        const modoAtual = obterModoExercicioModalAtual();

        if (!titulo) {
            mostrarToast("O Título do exercício é obrigatório para copiar o prompt.", "warning");
            $('modal-titulo')?.focus();
            return null;
        }

        if (!desc) {
            mostrarToast("A Descrição da atividade é obrigatória para copiar o prompt.", "warning");
            $('modal-desc')?.focus();
            return null;
        }

        const qtdSolicitada = obterQuantidadeCasosTesteConfigurada();
        if (!qtdSolicitada) return null;

        let contextoModoPrompt = '';
        if (modoAtual === 'main_custom') {
            const tpl = $('modal-template-code')?.value || '';
            if (!tpl.trim()) {
                mostrarToast("Preencha o Código-Base (Template) antes de copiar o prompt no modo Main Personalizada.", "warning");
                $('modal-template-code')?.focus();
                return null;
            }
            contextoModoPrompt = `
Modo do Exercício: MAIN PERSONALIZADA (Template com *** e ###)
Código-Base do Professor:
\`\`\`c
${tpl}
\`\`\`
Regras específicas deste modo:
- As linhas iniciadas por "***" são travadas (somente leitura) para o aluno.
- As linhas iniciadas por "###" são os PRINTS OFICIAIS DE CORREÇÃO (também travadas).
- O juiz avaliará EXCLUSIVAMENTE a saída gerada pelas linhas "###" (qualquer outro printf de debug do aluno será ignorado).
- Portanto, o campo "saida" de cada caso de teste deve corresponder EXATAMENTE à saída formatada pelos printf marcados com "###" no template acima.
- Comentários com "//" podem ser usados nas entradas dos casos de teste para identificar o que cada entrada representa para o aluno, pois o sistema os remove antes do scanf.`;
        } else if (modoAtual === 'function') {
            const tplFunc = $('modal-function-template')?.value || '';
            const parsed = obterAssinaturaExtraidaModoFuncao();
            if (!parsed || !parsed.valido) {
                if (parsed && parsed.isVoid) {
                    mostrarToast("No Modo Função, a função deve possuir um tipo de retorno. Para funções void, utilize o Modo Main Personalizada.", "warning");
                } else {
                    mostrarToast("Defina o cabeçalho da função com pelo menos um parâmetro no código-base antes de copiar o prompt.", "warning");
                }
                $('modal-function-template')?.focus();
                return null;
            }
            if (parsed.params.length === 0) {
                mostrarToast("Defina o cabeçalho da função com pelo menos um parâmetro no código-base antes de copiar o prompt.", "warning");
                $('modal-function-template')?.focus();
                return null;
            }
            const prec = parseInt($('modal-float-precision')?.value, 10);
            const precFinal = (!isNaN(prec) && prec >= 0 && prec <= 10) ? prec : 2;
            const listaParams = parsed.params.map((p, i) => {
                let desc = `${i + 1}ª linha da entrada: parâmetro "${p.name}" (tipo ${p.type})`;
                if (p.kind === 'vector') desc += ` -> VETOR: formate obrigatoriamente entre chaves, ex: {1, 4, 4}`;
                if (p.kind === 'matrix') desc += ` -> MATRIZ: formate obrigatoriamente com chaves duplas, ex: {{1, 2}, {3, 4}}`;
                if (p.kind === 'string') desc += ` -> STRING: formate com aspas ou texto simples, ex: "exemplo"`;
                return desc;
            }).join('\n');

            const regraFloat = (parsed.returnType === 'float' || parsed.returnType === 'double')
                ? `\n- Como o retorno da função é "${parsed.returnType}", formate o valor no campo "saida" com exatamente ${precFinal} casas decimais (padrão %.${precFinal}f).`
                : '';

            const regraRetorno = '\n- O campo "saida" de cada caso de teste deve conter EXCLUSIVAMENTE o valor de retorno esperado (return) da função.';

            contextoModoPrompt = `
Modo do Exercício: MODO FUNÇÃO (Escopo Fechado / Return)
Cabeçalho da Função Identificado: ${parsed.cleanSignature}
Código-Base da Função:
\`\`\`c
${tplFunc || parsed.cleanSignature}
\`\`\`
Ordem dos parâmetros na "entrada" (separados por quebra de linha \\n):
${listaParams}
Regras específicas deste modo:
- O aluno implementa apenas o corpo da função e retorna o resultado com "return".
- O campo "entrada" de cada caso de teste deve conter os valores dos parâmetros (${parsed.params.map(p => p.name).join(', ')}) separados por quebra de linha (\\n), exatamente nessa ordem.
- Regra de formatação de parâmetros na entrada:
  * Parâmetros do tipo vetor DEVEM ser formatados obrigatoriamente entre chaves: ex: {1, 4, 4} ou {10, 20, 30}.
  * Parâmetros do tipo matriz DEVEM ser formatados com chaves duplas: ex: {{1, 2, 3}, {4, 5, 6}}.
  * Parâmetros escalares simples (int, float) devem ser apenas o valor direto: ex: 10 ou 3.14.${regraRetorno}${regraFloat}`;
        } else {
            contextoModoPrompt = `
Modo do Exercício: MAIN PADRÃO (Livre / Tradicional)
- O aluno programa o int main() completo, lendo da entrada padrão (stdin) e imprimindo na saída padrão (stdout).
- Comentários com "//" podem ser usados nas entradas dos casos de teste para identificar o que cada entrada representa para o aluno, pois o sistema os remove antes do scanf.`;
        }

        // Puxa todos os casos de teste já preenchidos pelo professor para servirem de base no prompt
        const testesBase = [];
        document.querySelectorAll('#modal-container-testes .teste-item').forEach((item) => {
            if (modoAtual === 'function') {
                const paramInputs = item.querySelectorAll('.input-param-var');
                if (paramInputs.length > 0) {
                    const txtIn = item.querySelector('.input-val');
                    if (txtIn) txtIn.value = Array.from(paramInputs).map(inp => inp.value.trim()).join('\n');
                }
            }
            const inp = item.querySelector('.input-val')?.value || '';
            const out = item.querySelector('.output-val')?.value || '';
            if (inp.trim() !== '' || out.trim() !== '') {
                testesBase.push({
                    entrada: inp,
                    saida: out
                });
            }
        });

        let secaoTestesBase = '';
        let instrucaoTestesBase = '';
        if (testesBase.length > 0) {
            secaoTestesBase = `\nCasos de Teste Base (adicionados pelo professor como exemplo de entrada e saída):\n${JSON.stringify(testesBase, null, 2)}\n`;
            instrucaoTestesBase = `\n5. Utilize os Casos de Teste Base fornecidos acima como referência obrigatória para o padrão de formatação de entrada e saída esperada, mantendo-os como os primeiros casos do array JSON.`;
        }

        const texto = `Você é um assistente especialista em criação de casos de teste para programação competitiva e juízes online (CodeCheck).
Gere exatamente ${qtdSolicitada} ${qtdSolicitada === 1 ? 'caso de teste rigoroso' : 'casos de teste rigorosos'} (cobrindo entradas normais, casos extremos/edge cases, limites e valores inesperados) exclusivamente para o seguinte exercício de programação em linguagem C:

Título do Exercício:
${titulo}

Descrição da Atividade:
${desc}
${contextoModoPrompt}
${secaoTestesBase}
IMPORTANTE:
1. ARREDONDAMENTO E PRECISÃO DECIMAL: Em exercícios que envolvam cálculos com números decimais, EVITE entradas que gerem resultados no limiar dúbio de arredondamento (como valores terminados em .xx5, .99, dízimas periódicas ou aproximações em que imprecisões de ponto flutuante na linguagem C possam divergir por centésimos do gabarito, ex.: 99.99 vs 100.00). Escolha entradas cujos cálculos produzam valores matematicamente limpos e determinísticos, garantindo que o código compilado em C gere exatamente a mesma saída cadastrada.
2. Retorne APENAS um array JSON no formato abaixo, sem nenhum texto explicativo antes ou depois:
[
  {
    "entrada": "...",
    "saida": "..."
  }
]
3. A separação de múltiplos valores de entrada ou linhas deve ser feita por quebra de linha (\\n).
4. Não adicione textos nem explicações fora do array JSON.${instrucaoTestesBase}`;

        return {
            texto,
            qtdTestesBase: testesBase.length,
            qtdSolicitada
        };
    }

    function gerarPromptListaIA() {
        const nomeLista = inputImportarListaIATitulo?.value.trim();
        const assuntoLista = inputImportarListaIAAssunto?.value.trim();
        const qtdBruta = parseInt(inputImportarListaIAQtd?.value, 10);

        if (!nomeLista) {
            mostrarToast("Informe o Título / Nome da Lista antes de copiar o prompt.", "warning");
            inputImportarListaIATitulo?.focus();
            return null;
        }

        if (isNaN(qtdBruta) || qtdBruta < 1 || qtdBruta > 20) {
            mostrarToast("Informe uma quantidade válida de exercícios (entre 1 e 20) antes de copiar o prompt.", "warning");
            inputImportarListaIAQtd?.focus();
            return null;
        }

        if (!assuntoLista) {
            mostrarToast("Informe o Assunto / Conteúdo da Lista antes de copiar o prompt.", "warning");
            inputImportarListaIAAssunto?.focus();
            return null;
        }

        const qtdExercicios = qtdBruta;

        return `Você é um professor universitário e criador de questões de programação em linguagem C para juiz online (CodeCheck).
Crie uma lista de exercícios de programação para a disciplina seguindo rigorosamente as especificações abaixo.

Instruções da Lista:
- Título da Lista: ${nomeLista}
- Assunto / Conteúdo e Diretrizes Pedagógicas: ${assuntoLista}
- Quantidade de Exercícios: exatamente ${qtdExercicios} ${qtdExercicios === 1 ? 'exercício' : 'exercícios'}.
- Quantidade de Testes por Exercício: exatamente 20 casos de teste por exercício.
- Dificuldade: Progressiva e compatível com o assunto solicitado.

Para CADA exercício, forneça:
1. Título claro e objetivo do exercício.
2. Descrição detalhada da atividade (contextualizando o problema e especificando claramente o formato exato de leitura na entrada padrão stdin e de impressão na saída padrão stdout, sem exigir mensagens de prompt como "Digite um numero:").
3. Casos de teste rigorosos (cobrindo entradas normais, casos extremos e limites), respeitando a quantidade definida nas instruções acima.

REGRAS DE PRECISÃO E FORMATAÇÃO DOS TESTES:
- As entradas ("entrada") devem conter os valores que serão lidos pelo scanf/fgets (separados por \n). Comentários com "//" podem ser usados nas entradas dos casos de teste para identificar o que cada entrada representa para o aluno, pois o sistema os remove antes do scanf.
- Em exercícios que envolvam cálculos com números decimais, EVITE entradas que gerem resultados no limiar dúbio de arredondamento (como valores terminados em .xx5, .99, dízimas periódicas ou aproximações em que imprecisões de ponto flutuante na linguagem C possam divergir por centésimos do gabarito, ex.: 99.99 vs 100.00). Escolha entradas cujos cálculos produzam valores matematicamente limpos e determinísticos, garantindo que um programa padrão em C compilado com GCC gere exatamente a mesma saída cadastrada no teste.

IMPORTANTE:
Retorne APENAS um JSON válido no formato abaixo, sem nenhum texto adicional antes ou depois:
{
  "titulo": "${nomeLista}",
  "exercicios": [
    {
      "titulo": "Título do Exercício 1",
      "descricao": "Descrição detalhada da atividade...",
      "testes": [
        { "entrada": "valor1\\nvalor2", "saida": "resultado_esperado" },
        { "entrada": "valor3\\nvalor4", "saida": "resultado_esperado" }
      ]
    }
  ]
}`;
    }

    function aplicarImportacaoTestes(jsonStr) {
        if (!jsonStr || !jsonStr.trim()) {
            mostrarToast("Cole o resultado do prompt antes de preencher os testes.", "warning");
            return;
        }

        let parsed;
        try {
            parsed = extrairJSONLeniente(jsonStr);
        } catch (e) {
            mostrarToast("Erro ao interpretar o formato dos testes. Verifique a estrutura e tente novamente.", "danger");
            return;
        }

        const rawList = Array.isArray(parsed) ? parsed : (parsed.testes || parsed.tests || []);
        if (!Array.isArray(rawList) || rawList.length === 0) {
            mostrarToast("Nenhum caso de teste encontrado no texto fornecido.", "warning");
            return;
        }

        const testesValidos = [];
        rawList.forEach((t) => {
            if (!t || typeof t !== 'object') return;
            const temPropriedade = ('output' in t) || ('saida' in t) || ('input' in t) || ('entrada' in t);
            if (!temPropriedade) return;

            const out = (t.output !== undefined && t.output !== null) ? String(t.output) :
                ((t.saida !== undefined && t.saida !== null) ? String(t.saida) : '');
            const inp = (t.input !== undefined && t.input !== null) ? String(t.input) :
                ((t.entrada !== undefined && t.entrada !== null) ? String(t.entrada) : '');

            testesValidos.push({ input: inp, output: out });
        });

        if (testesValidos.length === 0) {
            mostrarToast("Nenhum caso de teste encontrado no texto fornecido.", "warning");
            return;
        }

        if (modalContainerTestes) {
            modalContainerTestes.innerHTML = '';
            testesValidos.forEach((t, idx) => {
                // Regra mandatória: 1º teste é visível (true) e os subsequentes são falsos (false)
                const isVisivel = (idx === 0);
                const div = criarItemTesteHTML(idx + 1, t.input, t.output, isVisivel);
                modalContainerTestes.appendChild(div);
            });
            atualizarContadorTestesVisiveis();
            renumerarTestes();
        }

        if (boxImportarTestesIA) boxImportarTestesIA.style.display = 'none';
        if (txtImportarTestesJSON) txtImportarTestesJSON.value = '';

        mostrarToast(`${testesValidos.length} casos de teste preenchidos com sucesso!`, "success");
    }

    async function confirmarImportarListaIA() {
        const jsonStr = txtImportarListaJSON?.value.trim();
        if (!jsonStr) {
            mostrarToast("Cole a resposta do prompt antes de criar a lista.", "warning");
            return;
        }

        let parsed;
        try {
            parsed = extrairJSONLeniente(jsonStr);
        } catch (e) {
            mostrarToast("Erro ao interpretar a estrutura da lista. Verifique e tente novamente.", "danger");
            return;
        }

        let titulo = inputImportarListaIATitulo?.value.trim();
        let exercicios = [];

        if (Array.isArray(parsed)) {
            exercicios = parsed;
        } else if (typeof parsed === 'object' && parsed !== null) {
            const tituloDoJSON = (parsed.titulo || parsed.title || '').trim();
            if (!titulo && tituloDoJSON && !tituloDoJSON.toLowerCase().startsWith('digite aqui')) {
                titulo = tituloDoJSON;
                if (inputImportarListaIATitulo) inputImportarListaIATitulo.value = titulo;
            }
            exercicios = parsed.exercicios || parsed.exercises || [];
        }

        if (!titulo) {
            mostrarToast("Informe o nome da lista antes de continuar.", "warning");
            if (inputImportarListaIATitulo) inputImportarListaIATitulo.focus();
            return;
        }

        if (!Array.isArray(exercicios) || exercicios.length === 0) {
            mostrarToast("Nenhum exercício encontrado na resposta colada.", "warning");
            return;
        }

        if (btnConfirmarImportarListaIA) {
            btnConfirmarImportarListaIA.disabled = true;
            btnConfirmarImportarListaIA.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i> Criando Lista e Exercícios...';
        }

        try {
            const payload = {
                title: titulo,
                exercises: exercicios,
                isPrivate: false // Pública por padrão, conforme solicitado
            };

            const res = await fetch(comLtik('/judge/lista-ia'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            let data = {};
            try {
                data = await res.json();
            } catch (_) {
                data = { error: await res.text() };
            }

            if (res.ok && data.success) {
                if (window.jQuery) window.jQuery('#modalImportarListaIA').modal('hide');
                if (txtImportarListaJSON) txtImportarListaJSON.value = '';
                if (inputImportarListaIATitulo) inputImportarListaIATitulo.value = '';
                if (inputImportarListaIAAssunto) inputImportarListaIAAssunto.value = '';
                if (inputImportarListaIAQtd) inputImportarListaIAQtd.value = '5';

                mostrarToast(`Lista "${data.lista.title}" criada com sucesso com ${data.totalExercicios} exercícios!`, "success");

                await carregarEstadoInicial();

                if (data.lista && data.lista._id) {
                    const radioNova = document.querySelector(`input[name="listaSelecionada"][value="${data.lista._id}"]`);
                    if (radioNova) {
                        radioNova.checked = true;
                        radioNova.dispatchEvent(new Event('change', { bubbles: true }));
                        radioNova.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                }

                irParaMeusArquivos('listas');
            } else {
                mostrarToast(data.error || "Erro ao criar lista com prompt.", "danger");
            }
        } catch (err) {
            console.error("Erro na requisição lista-ia:", err);
            mostrarToast("Erro de conexão ao criar lista.", "danger");
        } finally {
            if (btnConfirmarImportarListaIA) {
                btnConfirmarImportarListaIA.disabled = false;
                btnConfirmarImportarListaIA.innerHTML = 'Criar Lista';
            }
        }
    }

    if (btnToggleImportarTestesIA && boxImportarTestesIA) {
        btnToggleImportarTestesIA.onclick = () => {
            const estaVisivel = boxImportarTestesIA.style.display !== 'none';
            boxImportarTestesIA.style.display = estaVisivel ? 'none' : 'block';
            if (!estaVisivel) {
                const titulo = $('modal-titulo')?.value.trim();
                const desc = $('modal-desc')?.value.trim();
                if (!titulo || !desc) {
                    mostrarToast("Dica: Preencha o Título e a Descrição (obrigatórios) e, para saídas mais precisas, insira alguns casos de teste abaixo para servir de base.", "info", 5000);
                }
                if (txtImportarTestesJSON) {
                    txtImportarTestesJSON.focus();
                }
            }
        };
    }

    if (btnFecharImportarTestesIA && boxImportarTestesIA) {
        btnFecharImportarTestesIA.onclick = () => {
            boxImportarTestesIA.style.display = 'none';
        };
    }

    if (btnCopiarPromptTestesIA) {
        btnCopiarPromptTestesIA.onclick = () => {
            const resultadoPrompt = gerarPromptTestesIA();
            if (resultadoPrompt) {
                const msg = resultadoPrompt.qtdTestesBase > 0
                    ? `Prompt para ${resultadoPrompt.qtdSolicitada} casos de teste copiado com ${resultadoPrompt.qtdTestesBase} ${resultadoPrompt.qtdTestesBase === 1 ? 'caso base' : 'casos base'}!`
                    : `Prompt para ${resultadoPrompt.qtdSolicitada} casos de teste copiado com o título e a descrição!`;
                copiarParaAreaTransferencia(resultadoPrompt.texto, msg);
            }
        };
    }

    if (btnAplicarImportacaoTestes) {
        btnAplicarImportacaoTestes.onclick = () => {
            aplicarImportacaoTestes(txtImportarTestesJSON?.value);
        };
    }

    function restaurarBotaoGerarTestesIA() {
        if (btnCancelarGerarTestesIA) {
            btnCancelarGerarTestesIA.style.display = 'none';
            btnCancelarGerarTestesIA.disabled = false;
        }
        if (modalBtnSalvarAoTerminar) {
            modalBtnSalvarAoTerminar.style.display = 'none';
            modalBtnSalvarAoTerminar.disabled = false;
        }
        if (btnGerarTestesIA) {
            btnGerarTestesIA.style.display = 'inline-block';
            btnGerarTestesIA.disabled = false;
            btnGerarTestesIA.textContent = 'Gerar Casos de Teste com IA';
        }
        if (inputQtdTestesIA) {
            inputQtdTestesIA.disabled = false;
        }
    }

    function cancelarGeracaoTestesIA(notificarServidor = true) {
        if (controllerGeracaoTestesIA) {
            try {
                controllerGeracaoTestesIA.abort('CANCELLED');
            } catch { }
        }
        const jobParaCancelar = jobGerarTestesIaAtivo;
        jobGerarTestesIaAtivo = null;

        if (notificarServidor && jobParaCancelar) {
            fetch(comLtik(`/api/ai-job/cancelar/${encodeURIComponent(jobParaCancelar)}`), {
                method: 'POST'
            }).catch(() => { });
        }
    }

    if (btnCancelarGerarTestesIA) {
        btnCancelarGerarTestesIA.onclick = () => {
            btnCancelarGerarTestesIA.disabled = true;
            avisoCancelamentoTestesExibido = true;
            cancelarGeracaoTestesIA(true);
            mostrarToast("Geração de casos de teste cancelada. Os casos já gerados foram mantidos.", "info");
        };
    }

    async function executarRequisicaoLoteIA(payloadLote, signal, atualizarRotuloFila) {
        const res = await fetch(comLtik('/judge/professor/gerar-testes-ia'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payloadLote),
            signal
        });

        let data = {};
        try {
            data = await res.json();
        } catch (_) {
            data = { error: await res.text().catch(() => '') };
        }

        if (data.quota) {
            aplicarBadgeStatusIA(data.quota);
        }

        if (!res.ok || !data.success) {
            throw new Error(data.error || "Não foi possível gerar casos de teste com IA.");
        }

        if (Array.isArray(data.testes)) {
            return data.testes;
        }

        if (!data.jobId) {
            throw new Error("Resposta inesperada da fila de IA.");
        }

        const jobAtual = data.jobId;
        jobGerarTestesIaAtivo = jobAtual;
        if (typeof atualizarRotuloFila === 'function') {
            atualizarRotuloFila(data.status, data.position);
        }

        const inicioLoteMs = Date.now();
        const MAX_ESPERA_LOTE_MS = 310000;
        let errosRedeSeguidos = 0;

        while (!signal.aborted) {
            await aguardarComAbort(1200, signal);

            if (Date.now() - inicioLoteMs > MAX_ESPERA_LOTE_MS) {
                throw new Error("Tempo limite excedido aguardando a IA local (Ollama).");
            }

            let stRes;
            let stData = {};
            try {
                const statusController = new AbortController();
                const statusTimeout = setTimeout(() => statusController.abort(), 15000);
                const onOuterAbort = () => statusController.abort();
                signal.addEventListener('abort', onOuterAbort, { once: true });
                try {
                    stRes = await fetch(comLtik(`/api/ai-job/status/${encodeURIComponent(jobAtual)}`), {
                        signal: statusController.signal
                    });
                    stData = await stRes.json();
                } finally {
                    clearTimeout(statusTimeout);
                    signal.removeEventListener('abort', onOuterAbort);
                }
                errosRedeSeguidos = 0;
            } catch (netErr) {
                if (signal.aborted) {
                    const cancelErr = new Error('Operação cancelada.');
                    cancelErr.cancelled = true;
                    throw cancelErr;
                }
                errosRedeSeguidos++;
                if (errosRedeSeguidos >= 5) {
                    throw new Error("Falha de conexão ao consultar o progresso da IA.");
                }
                continue;
            }

            if (stData.quota) {
                aplicarBadgeStatusIA(stData.quota);
            }

            if (stRes.ok && stData.status === 'completed') {
                jobGerarTestesIaAtivo = null;
                return Array.isArray(stData.testes)
                    ? stData.testes
                    : (Array.isArray(stData.result?.testes) ? stData.result.testes : []);
            }

            if (!stRes.ok || stData.status === 'failed' || stData.status === 'cancelled' || stData.status === 'not_found') {
                jobGerarTestesIaAtivo = null;
                if (stData.status === 'cancelled') {
                    const cancelErr = new Error('Operação cancelada.');
                    cancelErr.cancelled = true;
                    throw cancelErr;
                }
                throw new Error(stData.error || "Não foi possível concluir o lote de casos de teste com IA.");
            }

            if (typeof atualizarRotuloFila === 'function') {
                atualizarRotuloFila(stData.status, stData.position);
            }
        }

        const cancelErr = new Error('Operação cancelada.');
        cancelErr.cancelled = true;
        throw cancelErr;
    }

    function adicionarCasosGeradosNaTabela(novosCasos) {
        if (!modalContainerTestes || !Array.isArray(novosCasos) || novosCasos.length === 0) return;

        const itensAgora = Array.from(modalContainerTestes.querySelectorAll('.teste-item'));
        if (itensAgora.length === 1) {
            const unicoItem = itensAgora[0];
            const inpVal = unicoItem.querySelector('.input-val')?.value?.trim() || '';
            const outVal = unicoItem.querySelector('.output-val')?.value?.trim() || '';
            const paramsVazios = Array.from(unicoItem.querySelectorAll('.input-param-var')).every(el => !el.value.trim());
            if (!inpVal && !outVal && paramsVazios) {
                unicoItem.remove();
            }
        }

        let temVisivel = modalContainerTestes.querySelectorAll('.chk-teste-visivel:checked').length > 0;
        novosCasos.forEach((t) => {
            const atualCount = modalContainerTestes.querySelectorAll('.teste-item').length + 1;
            const deveSerVisivel = !temVisivel;
            if (deveSerVisivel) temVisivel = true;
            const div = criarItemTesteHTML(atualCount, t.input || '', t.output || '', deveSerVisivel, true);
            modalContainerTestes.appendChild(div);
        });

        renumerarTestes();
        atualizarContadorTestesVisiveis();
    }

    if (btnGerarTestesIA) {
        btnGerarTestesIA.onclick = async () => {
            if (gerandoTestesIaEmAndamento) return;

            const titulo = $('modal-titulo')?.value.trim() || '';
            const desc = $('modal-desc')?.value.trim() || '';
            const modoAtual = obterModoExercicioModalAtual();

            if (!titulo) {
                mostrarToast("Informe o Título do exercício antes de gerar casos de teste com IA.", "warning");
                $('modal-titulo')?.focus();
                return;
            }
            if (!desc) {
                mostrarToast("Informe a Descrição do exercício antes de gerar casos de teste com IA.", "warning");
                $('modal-desc')?.focus();
                return;
            }

            const totalAlvo = obterQuantidadeCasosTesteConfigurada();
            if (!totalAlvo) return;

            let templateCode = '';
            let assinatura = '';
            const floatPrecision = parseInt($('modal-float-precision')?.value, 10);

            if (modoAtual === 'main_custom') {
                templateCode = $('modal-template-code')?.value || '';
                if (!templateCode.trim()) {
                    mostrarToast("Preencha o Código-Base (Template) antes de gerar testes no modo Main Personalizada.", "warning");
                    $('modal-template-code')?.focus();
                    return;
                }
            } else if (modoAtual === 'function') {
                templateCode = $('modal-function-template')?.value || '';
                const parsed = obterAssinaturaExtraidaModoFuncao();
                if (!parsed || !parsed.valido || !parsed.params || parsed.params.length === 0) {
                    mostrarToast("Defina uma assinatura de função válida com pelo menos um parâmetro antes de gerar testes.", "warning");
                    $('modal-function-template')?.focus();
                    return;
                }
                assinatura = parsed.cleanSignature;
            }

            const casosAcumulados = [];
            const inputsVistos = new Set();
            const normalizarChaveInput = (v) => String(v ?? '').replace(/\r\n/g, '\n').trim();

            const itensAtuais = Array.from(document.querySelectorAll('#modal-container-testes .teste-item'));
            itensAtuais.forEach((item) => {
                if (modoAtual === 'function') {
                    const paramInputs = item.querySelectorAll('.input-param-var');
                    if (paramInputs.length > 0) {
                        const txtIn = item.querySelector('.input-val');
                        if (txtIn) txtIn.value = Array.from(paramInputs).map(inp => inp.value.trim()).join('\n');
                    }
                }
                const inp = item.querySelector('.input-val')?.value || '';
                const out = item.querySelector('.output-val')?.value || '';
                if (inp.trim() !== '' || out.trim() !== '') {
                    casosAcumulados.push({ input: inp, output: out });
                    const chave = normalizarChaveInput(inp);
                    if (chave) inputsVistos.add(chave);
                }
            });

            gerandoTestesIaEmAndamento = true;
            execucaoAtualEmBackground = false;
            totalAlvoExecucaoAtual = totalAlvo;
            geradosExecucaoAtual = 0;
            avisoCancelamentoTestesExibido = false;
            controllerGeracaoTestesIA = new AbortController();
            const signal = controllerGeracaoTestesIA.signal;
            let geradosNestaExecucao = 0;

            btnGerarTestesIA.style.display = 'inline-block';
            btnGerarTestesIA.disabled = true;
            btnGerarTestesIA.textContent = `Gerando casos... (0/${totalAlvo})`;
            if (btnCancelarGerarTestesIA) {
                btnCancelarGerarTestesIA.style.display = 'inline-block';
                btnCancelarGerarTestesIA.disabled = false;
            }
            if (modalBtnSalvarAoTerminar) {
                modalBtnSalvarAoTerminar.style.display = 'inline-block';
                modalBtnSalvarAoTerminar.disabled = false;
            }
            if (inputQtdTestesIA) {
                inputQtdTestesIA.disabled = true;
            }

            try {
                let lotesVaziosSeguidos = 0;
                let errosSeguidosLote = 0;

                while (geradosNestaExecucao < totalAlvo && !signal.aborted) {
                    const restantes = totalAlvo - geradosNestaExecucao;
                    const batchSize = Math.min(5, restantes);

                    if (!execucaoAtualEmBackground) {
                        btnGerarTestesIA.textContent = `Gerando casos... (${geradosNestaExecucao}/${totalAlvo})`;
                    }

                    const primeirosDois = casosAcumulados.slice(0, 2).map(c => ({ input: c.input, output: c.output }));
                    const restantesRecentes = casosAcumulados.slice(2).slice(-198).map(c => ({ input: c.input, output: '' }));
                    const casosParaEnvio = [...primeirosDois, ...restantesRecentes];

                    let testesBrutos;
                    try {
                        testesBrutos = await executarRequisicaoLoteIA(
                            {
                                titulo,
                                descricao: desc,
                                exerciseMode: modoAtual,
                                templateCode,
                                assinatura,
                                quantidade: batchSize,
                                loteIndex: loteTestesIaAtual,
                                casosExistentes: casosParaEnvio,
                                floatPrecision: !isNaN(floatPrecision) ? floatPrecision : 2
                            },
                            signal,
                            (status, pos) => {
                                if (!btnGerarTestesIA || signal.aborted || execucaoAtualEmBackground) return;
                                if (status === 'queued' && typeof pos === 'number' && pos >= 1) {
                                    btnGerarTestesIA.textContent = `Gerando casos... (${geradosNestaExecucao}/${totalAlvo}) - Fila: ${pos}`;
                                } else {
                                    btnGerarTestesIA.textContent = `Gerando casos... (${geradosNestaExecucao}/${totalAlvo})`;
                                }
                            }
                        );
                        errosSeguidosLote = 0;
                    } catch (errLote) {
                        const ehCancelado = Boolean(signal.aborted || errLote?.cancelled || errLote?.name === 'AbortError');
                        const ehOffline = /offline|indisponível|conectar/i.test(String(errLote?.message || ''));
                        if (ehCancelado || ehOffline || errosSeguidosLote >= 1) {
                            throw errLote;
                        }
                        errosSeguidosLote++;
                        loteTestesIaAtual++;
                        continue;
                    }

                    loteTestesIaAtual++;

                    const novosUnicos = [];
                    for (const t of (Array.isArray(testesBrutos) ? testesBrutos : [])) {
                        if (!t || typeof t !== 'object') continue;
                        const inp = String(t.input ?? t.entrada ?? '');
                        const out = String(t.output ?? t.saida ?? '');
                        const chave = normalizarChaveInput(inp);
                        if (chave && inputsVistos.has(chave)) continue;
                        if (chave) inputsVistos.add(chave);
                        novosUnicos.push({ input: inp, output: out });
                        if (novosUnicos.length >= restantes) break;
                    }

                    if (novosUnicos.length === 0) {
                        lotesVaziosSeguidos++;
                        if (lotesVaziosSeguidos >= 2) {
                            mostrarToast(`A IA não encontrou novos casos inéditos. ${geradosNestaExecucao}/${totalAlvo} casos mantidos.`, "warning");
                            break;
                        }
                        continue;
                    }

                    lotesVaziosSeguidos = 0;
                    casosAcumulados.push(...novosUnicos);
                    geradosNestaExecucao += novosUnicos.length;
                    geradosExecucaoAtual = geradosNestaExecucao;

                    if (execucaoAtualEmBackground && backgroundJobState) {
                        const jaTemVisivel = backgroundJobState.tests.some(t => t.isVisible === true);
                        novosUnicos.forEach((t, idxNovos) => {
                            backgroundJobState.tests.push({
                                input: t.input,
                                output: t.output,
                                isVisible: !jaTemVisivel && idxNovos === 0
                            });
                        });
                        backgroundJobState.geradosNestaExecucao = geradosNestaExecucao;
                        atualizarBannerBackground();
                    } else {
                        adicionarCasosGeradosNaTabela(novosUnicos);
                        btnGerarTestesIA.textContent = `Gerando casos... (${geradosNestaExecucao}/${totalAlvo})`;
                    }
                }

                if (!signal.aborted && execucaoAtualEmBackground && backgroundJobState && backgroundJobState.autoSaveOnFinish) {
                    const snapshotFinalBg = backgroundJobState;
                    await salvarExercicioEmSegundoPlano(snapshotFinalBg);
                } else if (!signal.aborted && geradosNestaExecucao >= totalAlvo) {
                    mostrarToast(`${geradosNestaExecucao} de ${totalAlvo} casos de teste gerados pela IA e adicionados para revisão.`, "success");
                } else if (!signal.aborted && geradosNestaExecucao > 0) {
                    mostrarToast(`${geradosNestaExecucao} de ${totalAlvo} casos de teste gerados e adicionados para revisão.`, "info");
                }
            } catch (err) {
                const foiCancelado = Boolean(signal.aborted || err?.cancelled || err?.name === 'AbortError');
                if (foiCancelado) {
                    if (execucaoAtualEmBackground && backgroundJobState) {
                        backgroundJobState = null;
                        atualizarBannerBackground();
                    } else if (!avisoCancelamentoTestesExibido) {
                        mostrarToast(`Geração cancelada (${geradosNestaExecucao}/${totalAlvo} casos mantidos).`, "info");
                    }
                } else {
                    const msgBase = err?.message || "Erro ao gerar casos de teste com IA.";
                    const msgFinal = geradosNestaExecucao > 0
                        ? `Erro após gerar ${geradosNestaExecucao}/${totalAlvo} casos (mantidos): ${msgBase}`
                        : msgBase;
                    if (execucaoAtualEmBackground && backgroundJobState) {
                        const snapshotErroBg = { ...backgroundJobState };
                        backgroundJobState = null;
                        atualizarBannerBackground();
                        reabrirModalComEstadoBackground(snapshotErroBg);
                    }
                    mostrarToast(msgFinal, "danger");
                }
            } finally {
                gerandoTestesIaEmAndamento = false;
                execucaoAtualEmBackground = false;
                totalAlvoExecucaoAtual = 0;
                geradosExecucaoAtual = 0;
                controllerGeracaoTestesIA = null;
                jobGerarTestesIaAtivo = null;
                restaurarBotaoGerarTestesIA();
                atualizarStatusCotaIA();
            }
        };
    }

    if (btnAbrirModalImportarListaIA) {
        btnAbrirModalImportarListaIA.onclick = () => {
            if (window.jQuery) window.jQuery('#modalImportarListaIA').modal('show');
        };
    }

    if (btnCopiarPromptListaIA) {
        btnCopiarPromptListaIA.onclick = () => {
            const promptGerado = gerarPromptListaIA();
            if (promptGerado) {
                copiarParaAreaTransferencia(promptGerado, "Prompt personalizado da lista copiado com sucesso!");
            }
        };
    }

    if (btnGerarListaDiretaIA) {
        btnGerarListaDiretaIA.onclick = async () => {
            const nomeLista = inputImportarListaIATitulo?.value.trim() || '';
            const assuntoLista = inputImportarListaIAAssunto?.value.trim() || '';
            const qtdBruta = parseInt(inputImportarListaIAQtd?.value, 10);

            if (!nomeLista) {
                mostrarToast("Informe o Título / Nome da Lista antes de gerar com IA.", "warning");
                inputImportarListaIATitulo?.focus();
                return;
            }
            if (isNaN(qtdBruta) || qtdBruta < 1 || qtdBruta > 20) {
                mostrarToast("Informe uma quantidade válida de exercícios (entre 1 e 20).", "warning");
                inputImportarListaIAQtd?.focus();
                return;
            }
            if (!assuntoLista) {
                mostrarToast("Informe o Assunto / Conteúdo da Lista antes de gerar com IA.", "warning");
                inputImportarListaIAAssunto?.focus();
                return;
            }

            const htmlOriginal = btnGerarListaDiretaIA.innerHTML;
            btnGerarListaDiretaIA.disabled = true;
            btnGerarListaDiretaIA.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Gerando lista...';
            if (btnConfirmarImportarListaIA) btnConfirmarImportarListaIA.disabled = true;

            try {
                const res = await fetchComTimeout(comLtik('/judge/professor/gerar-lista-ia'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        titulo: nomeLista,
                        assunto: assuntoLista,
                        quantidade: qtdBruta
                    })
                }, AI_FETCH_TIMEOUT_MS);

                let data = {};
                try {
                    data = await res.json();
                } catch (_) {
                    data = { error: await res.text() };
                }

                if (data.quota) {
                    aplicarBadgeStatusIA(data.quota);
                }

                if (!res.ok || !data.success || !data.listaGerada) {
                    mostrarToast(data.error || "Não foi possível gerar a lista com IA.", "danger");
                    return;
                }

                if (txtImportarListaJSON) {
                    txtImportarListaJSON.value = JSON.stringify(data.listaGerada, null, 2);
                }
                if (badgeListaGeradaIA) {
                    badgeListaGeradaIA.style.display = 'inline-block';
                }

                const totalEx = Array.isArray(data.listaGerada.exercicios) ? data.listaGerada.exercicios.length : 0;
                mostrarToast(`Lista gerada com ${totalEx} exercício(s)! Revise abaixo e clique em "Criar Lista" para salvar.`, "success");
            } catch (err) {
                const msg = err && err.name === 'AbortError'
                    ? "Tempo limite de 3 minutos excedido aguardando a IA local (Ollama)."
                    : "Erro de conexão ao gerar lista com IA.";
                mostrarToast(msg, "danger");
                atualizarStatusCotaIA();
            } finally {
                btnGerarListaDiretaIA.disabled = false;
                btnGerarListaDiretaIA.innerHTML = htmlOriginal;
                if (btnConfirmarImportarListaIA) btnConfirmarImportarListaIA.disabled = false;
            }
        };
    }

    if (btnConfirmarImportarListaIA) {
        btnConfirmarImportarListaIA.onclick = confirmarImportarListaIA;
    }

    if (txtImportarListaJSON) {
        txtImportarListaJSON.addEventListener('input', () => {
            if (inputImportarListaIATitulo && !inputImportarListaIATitulo.value.trim()) {
                try {
                    const p = extrairJSONLeniente(txtImportarListaJSON.value);
                    const t = (p && (p.titulo || p.title)) ? (p.titulo || p.title).trim() : '';
                    if (t && !t.toLowerCase().startsWith('digite aqui')) {
                        inputImportarListaIATitulo.value = t;
                    }
                } catch (e) { }
            }
        });
    }

    if (window.jQuery) {
        window.jQuery('#modalImportarListaIA').on('hidden.bs.modal', () => {
            if (txtImportarListaJSON) txtImportarListaJSON.value = '';
            if (inputImportarListaIATitulo) inputImportarListaIATitulo.value = '';
            if (inputImportarListaIAAssunto) inputImportarListaIAAssunto.value = '';
            if (inputImportarListaIAQtd) inputImportarListaIAQtd.value = '5';
            if (badgeListaGeradaIA) badgeListaGeradaIA.style.display = 'none';
        });
    }

    // =========================================================================
    // 7. Painel da Turma, Ranking, Dossiê do Aluno, Diff e Inicialização
    // =========================================================================
    function renderizarTaxaAcertoAnimada(taxaAlvo) {
        const alvo = Math.max(0, Math.min(100, Math.round(Number(taxaAlvo) || 0)));
        const circle = circleTaxaAcerto || $('circle-taxa-acerto');
        const gauge = gaugeTaxaAcerto || $('gauge-taxa-acerto');
        if (!circle) return;

        // Determina a cor com base na faixa:
        // < 40%: Vermelho (#dc3545)
        // 40% a 69%: Laranja (#fd7e14)
        // >= 70%: Verde (#28a745)
        function obterCorTaxa(pct) {
            if (pct >= 70) return '#28a745';
            if (pct >= 40) return '#fd7e14';
            return '#dc3545';
        }

        const corFinal = obterCorTaxa(alvo);

        if (!gauge) {
            circle.style.color = corFinal;
            circle.innerText = `${alvo}%`;
            return;
        }

        if (animTaxaAcertoFrame) {
            cancelAnimationFrame(animTaxaAcertoFrame);
            animTaxaAcertoFrame = null;
        }

        const textoAtual = (circle.innerText || '').replace(/[^0-9]/g, '');
        const valorInicial = textoAtual ? parseInt(textoAtual, 10) : 0;
        const duracaoMs = 750;
        const inicio = performance.now();

        function animar(agora) {
            const decorrido = agora - inicio;
            const progresso = Math.min(1, decorrido / duracaoMs);
            const ease = 1 - Math.pow(1 - progresso, 3); // out-cubic
            const valorAtual = Math.round(valorInicial + (alvo - valorInicial) * ease);
            const corAtual = obterCorTaxa(valorAtual);

            gauge.style.background = `conic-gradient(${corAtual} 0% ${valorAtual}%, #e9ecef ${valorAtual}% 100%)`;
            circle.style.color = corAtual;
            circle.innerText = `${valorAtual}%`;

            if (progresso < 1) {
                animTaxaAcertoFrame = requestAnimationFrame(animar);
            } else {
                gauge.style.background = `conic-gradient(${corFinal} 0% ${alvo}%, #e9ecef ${alvo}% 100%)`;
                circle.style.color = corFinal;
                circle.innerText = `${alvo}%`;
                animTaxaAcertoFrame = null;
            }
        }

        animTaxaAcertoFrame = requestAnimationFrame(animar);
    }

    function formatarNotaListaProf(val) {
        if (val === null || val === undefined || val === '') return '-';
        const n = Number(val);
        if (!Number.isFinite(n)) return '-';
        return String(Math.round((n + Number.EPSILON) * 100) / 100);
    }

    function obterBadgeStatusMoodleHtml(status, lastSyncedAt, lastSyncError) {
        if (status === 'synced') {
            let dataTxt = '';
            if (lastSyncedAt) {
                const d = new Date(lastSyncedAt);
                if (!isNaN(d.getTime())) {
                    dataTxt = d.toLocaleDateString([], { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                }
            }
            return `
                <span class="badge badge-success px-2 py-1 font-weight-bold" title="${dataTxt ? `Enviada em ${dataTxt}` : 'Sincronizada com o Moodle'}">
                    🟢 Enviada
                </span>
                ${dataTxt ? `<div class="text-muted mt-1" style="font-size: 0.70rem;">${escapeHtml(dataTxt)}</div>` : ''}
            `;
        }
        if (status === 'pending') {
            const errTitle = lastSyncError ? `Último aviso: ${lastSyncError}` : 'Nota corrigida ou alterada aguardando envio ao Moodle';
            return `
                <span class="badge badge-warning text-dark px-2 py-1 font-weight-bold" title="${escapeHtml(errTitle)}">
                    🟡 Envio pendente
                </span>
                ${lastSyncError ? `<div class="text-danger mt-1 text-truncate mx-auto" style="font-size: 0.70rem; max-width: 140px;" title="${escapeHtml(lastSyncError)}"><i class="fas fa-info-circle mr-1"></i>${escapeHtml(lastSyncError)}</div>` : ''}
            `;
        }
        return '<span class="badge badge-light border text-muted px-2 py-1 font-weight-bold">⚪ Sem nota</span>';
    }

    function atualizarContadoresLoteMoodle() {
        const alunosElegiveis = dadosTurmaCarregados.filter(a => typeof a.consolidatedGrade === 'number');
        const selecionadosValidos = alunosElegiveis.filter(a => alunosSelecionadosMoodle.has(String(a.userId)));
        const pendentesCount = dadosTurmaCarregados.filter(a =>
            typeof a.consolidatedGrade === 'number' && a.moodleSyncStatus === 'pending'
        ).length;

        if (countSelecionadasMoodle) countSelecionadasMoodle.textContent = String(selecionadosValidos.length);
        if (btnSubmeterSelecionadasMoodle) btnSubmeterSelecionadasMoodle.disabled = selecionadosValidos.length === 0;

        if (countPendentesMoodle) countPendentesMoodle.textContent = String(pendentesCount);
        if (btnSubmeterPendentesMoodle) btnSubmeterPendentesMoodle.disabled = pendentesCount === 0;

        if (chkSelecionarTodosAlunos) {
            chkSelecionarTodosAlunos.disabled = alunosElegiveis.length === 0;
            chkSelecionarTodosAlunos.checked = alunosElegiveis.length > 0 && selecionadosValidos.length === alunosElegiveis.length;
            chkSelecionarTodosAlunos.indeterminate = selecionadosValidos.length > 0 && selecionadosValidos.length < alunosElegiveis.length;
        }
    }

    async function sincronizarNotasMoodle({ studentIds = null, syncAll = false, triggerBtn = null } = {}) {
        if (!idListaAtivaVinculada) {
            mostrarToast('Nenhuma lista vinculada à atividade.', 'warning');
            return;
        }
        const activityId = obterActivityIdAtual();
        if (!activityId) return;

        let mensagemConfirmacao = 'Deseja realmente submeter as notas ao Moodle?';
        if (syncAll === true) {
            const qtdPendentes = dadosTurmaCarregados.filter(
                a => typeof a.consolidatedGrade === 'number' && a.moodleSyncStatus !== 'synced'
            ).length;
            if (qtdPendentes === 0) {
                mostrarToast('Não há notas pendentes para enviar ao Moodle.', 'warning');
                return;
            }
            mensagemConfirmacao = `Deseja realmente submeter todas as ${qtdPendentes} nota(s) pendente(s) ao Moodle?`;
        } else if (Array.isArray(studentIds) && studentIds.length === 1) {
            const targetId = String(studentIds[0]);
            const aluno = dadosTurmaCarregados.find(a => String(a.userId) === targetId);
            const nomeAluno = aluno?.userName || 'este aluno';
            const notaTxt = typeof aluno?.consolidatedGrade === 'number'
                ? formatarNotaListaProf(aluno.consolidatedGrade)
                : '-';
            const verbo = aluno?.moodleSyncStatus === 'synced' ? 'reenviar' : 'submeter';
            mensagemConfirmacao = `Deseja realmente ${verbo} a nota de ${nomeAluno} (${notaTxt}/10) ao Moodle?`;
        } else if (Array.isArray(studentIds) && studentIds.length > 1) {
            mensagemConfirmacao = `Deseja realmente submeter as notas dos ${studentIds.length} alunos selecionados ao Moodle?`;
        }

        const confirmou = await confirmarAcao({
            titulo: 'Confirmar Submissão ao Moodle',
            mensagem: mensagemConfirmacao,
            textoConfirmar: 'Sim, Submeter',
            corConfirmar: 'btn-success',
            icone: 'fa-paper-plane text-success'
        });
        if (!confirmou) return;

        const htmlOriginal = triggerBtn ? triggerBtn.innerHTML : '';
        if (triggerBtn) {
            triggerBtn.disabled = true;
            triggerBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Enviando...';
        }

        try {
            const res = await fetch(comLtik(`/professor/lists/${encodeURIComponent(idListaAtivaVinculada)}/grades/sync`), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    activityId,
                    studentIds: Array.isArray(studentIds) ? studentIds : undefined,
                    syncAll: syncAll === true
                })
            });
            const data = await res.json();
            if (res.ok && data.success) {
                const { syncedCount = 0, skippedCount = 0, failedCount = 0 } = data;
                if (syncedCount > 0 && failedCount === 0 && skippedCount === 0) {
                    mostrarToast(`${syncedCount} nota(s) sincronizada(s) com o Moodle com sucesso!`, 'success');
                } else if (syncedCount > 0) {
                    mostrarToast(`Sincronizadas: ${syncedCount}. Ignoradas sem LTI: ${skippedCount}. Falhas: ${failedCount}.`, 'warning');
                } else if (skippedCount > 0 && failedCount === 0) {
                    const primeiroMotivo = data.results?.find(r => r.reason)?.reason || 'Sem vínculo LTI 1.3 AGS ativo.';
                    mostrarToast(`Nenhuma nota enviada ao Moodle (${primeiroMotivo}).`, 'warning');
                } else {
                    const erroMotivo = data.results?.find(r => r.reason)?.reason || 'Falha na comunicação com o Moodle.';
                    mostrarToast(`Não foi possível sincronizar: ${erroMotivo}`, 'danger');
                }
                alunosSelecionadosMoodle.clear();
                await carregarMetricasTurma();
            } else {
                mostrarToast(data.error || 'Erro ao sincronizar notas com o Moodle.', 'danger');
            }
        } catch (err) {
            mostrarToast('Erro de conexão ao enviar notas ao Moodle.', 'danger');
        } finally {
            if (triggerBtn) {
                triggerBtn.disabled = false;
                triggerBtn.innerHTML = htmlOriginal;
            }
            atualizarContadoresLoteMoodle();
        }
    }

    if (chkSelecionarTodosAlunos) {
        chkSelecionarTodosAlunos.addEventListener('change', () => {
            const marcar = chkSelecionarTodosAlunos.checked;
            alunosSelecionadosMoodle.clear();
            if (marcar) {
                dadosTurmaCarregados.forEach(a => {
                    if (typeof a.consolidatedGrade === 'number') {
                        alunosSelecionadosMoodle.add(String(a.userId));
                    }
                });
            }
            if (tbodyAlunosProgresso) {
                tbodyAlunosProgresso.querySelectorAll('.chk-aluno-moodle:not(:disabled)').forEach(chk => {
                    chk.checked = marcar;
                });
            }
            atualizarContadoresLoteMoodle();
        });
    }

    const thSelecionarTodosAlunos = $('th-selecionar-todos-alunos');
    if (thSelecionarTodosAlunos && chkSelecionarTodosAlunos) {
        thSelecionarTodosAlunos.addEventListener('click', (e) => {
            if (chkSelecionarTodosAlunos.disabled) {
                mostrarToast('Nenhum aluno possui nota salva ainda. Atribua notas em "Ver Submissões" para selecionar e enviar ao Moodle.', 'info');
                return;
            }
            if (e.target !== chkSelecionarTodosAlunos) {
                chkSelecionarTodosAlunos.checked = !chkSelecionarTodosAlunos.checked;
                chkSelecionarTodosAlunos.dispatchEvent(new Event('change'));
            }
        });
    }

    if (tbodyAlunosProgresso) {
        tbodyAlunosProgresso.addEventListener('change', (e) => {
            const chk = e.target;
            if (!chk || !chk.matches || !chk.matches('.chk-aluno-moodle')) return;
            const uid = String(chk.dataset.userid);
            if (chk.checked) alunosSelecionadosMoodle.add(uid);
            else alunosSelecionadosMoodle.delete(uid);
            atualizarContadoresLoteMoodle();
        });

        tbodyAlunosProgresso.addEventListener('click', (e) => {
            const tdChk = e.target.closest('.td-chk-moodle');
            if (!tdChk) return;
            const chk = tdChk.querySelector('.chk-aluno-moodle');
            if (!chk) return;
            if (chk.disabled) {
                mostrarToast('Atribua ao menos uma nota em "Ver Submissões" antes de selecionar este aluno para envio ao Moodle.', 'info');
                return;
            }
            if (e.target !== chk) {
                chk.checked = !chk.checked;
                chk.dispatchEvent(new Event('change', { bubbles: true }));
            }
        });
    }

    if (btnSubmeterSelecionadasMoodle) {
        btnSubmeterSelecionadasMoodle.onclick = () => {
            const ids = Array.from(alunosSelecionadosMoodle);
            if (ids.length === 0) return;
            sincronizarNotasMoodle({ studentIds: ids, syncAll: false, triggerBtn: btnSubmeterSelecionadasMoodle });
        };
    }

    if (btnSubmeterPendentesMoodle) {
        btnSubmeterPendentesMoodle.onclick = () => {
            sincronizarNotasMoodle({ syncAll: true, triggerBtn: btnSubmeterPendentesMoodle });
        };
    }

    function atualizarResumoPesosModal() {
        const inputs = Array.from(document.querySelectorAll('#container-pesos-lista-ativa .input-peso-lista-ativa'));
        let soma = 0;
        const valores = inputs.map(inp => {
            const v = parseFloat(inp.value);
            const valido = Number.isFinite(v) && v > 0 ? Math.min(100, v) : 0;
            soma += valido;
            return valido;
        });

        const valorSomaEl = $('valor-soma-pesos-modal');
        if (valorSomaEl) {
            valorSomaEl.textContent = formatarNotaListaProf(soma);
        }
        const statusSomaEl = $('status-soma-pesos-modal');
        if (statusSomaEl) {
            const status = formatarStatusSoma10(soma);
            statusSomaEl.className = `badge ${status.classe} ml-1`;
            statusSomaEl.textContent = status.texto;
        }

        inputs.forEach((inp, idx) => {
            const badge = inp.closest('.d-flex')?.querySelector('.peso-percentual-ex');
            if (!badge) return;
            const w = valores[idx];
            if (soma > 0 && w > 0) {
                const pct = Math.round((w / soma) * 100);
                const pts = formatarNotaListaProf((w / soma) * 10);
                badge.textContent = `${pct}%`;
                badge.title = `Equivale a ${pts} pts na nota final (de 10)`;
            } else {
                badge.textContent = '0%';
                badge.title = '';
            }
        });
    }

    async function abrirModalPesosListaAtiva({ forcarRecarga = false } = {}) {
        if (!idListaAtivaVinculada) {
            mostrarToast('Vincule uma lista primeiro.', 'warning');
            return;
        }
        if (forcarRecarga || !metricasGlobaisExercicios || metricasGlobaisExercicios.length === 0) {
            await carregarMetricasTurma();
        }
        const modalEl = $('modalPesosListaAtiva');
        if (modalEl) recolherExplicacoesRegras(modalEl);
        const container = $('container-pesos-lista-ativa');
        if (!container) return;
        container.innerHTML = '';

        if (!metricasGlobaisExercicios || metricasGlobaisExercicios.length === 0) {
            container.innerHTML = '<div class="text-center text-muted small py-3">Nenhum exercício encontrado na lista ativa.</div>';
        } else {
            const idsModal = metricasGlobaisExercicios.map(e => String(e.exerciseId));
            const rawPesosMap = {};
            metricasGlobaisExercicios.forEach(ex => {
                const exId = String(ex.exerciseId);
                const val = Number.isFinite(Number(pesosListaAtiva[exId])) ? Number(pesosListaAtiva[exId]) : Number(ex.weight);
                if (Number.isFinite(val) && val > 0) rawPesosMap[exId] = val;
            });
            const pesosEscala10 = normalizarPesosParaEscala10(idsModal, rawPesosMap);

            metricasGlobaisExercicios.forEach((ex, idx) => {
                const exId = String(ex.exerciseId);
                const peso = Number.isFinite(Number(pesosEscala10[exId])) ? Number(pesosEscala10[exId]) : 1;
                const row = document.createElement('div');
                row.className = 'd-flex justify-content-between align-items-center bg-white border rounded px-3 py-2 mb-2';
                row.innerHTML = `
                    <div class="text-truncate mr-3">
                        <span class="badge badge-primary mr-2">${idx + 1}</span>
                        <strong class="small text-dark">${escapeHtml(ex.title || `Exercício ${idx + 1}`)}</strong>
                    </div>
                    <div class="d-flex align-items-center flex-shrink-0" style="gap: 6px;">
                        <label class="small text-muted mb-0 font-weight-bold">Valor:</label>
                        <input type="number" class="form-control form-control-sm input-valor-questao input-peso-lista-ativa"
                            data-exid="${escapeHtml(exId)}" min="0.1" max="100" step="0.5" value="${peso}"
                            onwheel="this.blur()">
                        <span class="small text-muted font-weight-bold">pts</span>
                        <span class="badge badge-light border text-info font-weight-bold peso-percentual-ex"
                            style="min-width: 54px; height: 30px; display: inline-flex; align-items: center; justify-content: center;">-</span>
                    </div>
                `;
                container.appendChild(row);
            });

            container.querySelectorAll('.input-peso-lista-ativa').forEach(inp => {
                inp.addEventListener('input', atualizarResumoPesosModal);
            });
        }

        atualizarResumoPesosModal();
        window.jQuery('#modalPesosListaAtiva').modal('show');
    }

    if (btnConfigurarPesosLista) {
        btnConfigurarPesosLista.onclick = () => abrirModalPesosListaAtiva({ forcarRecarga: false });
    }

    const btnIgualarPesosModalLista = $('btnIgualarPesosModalLista');
    if (btnIgualarPesosModalLista) {
        btnIgualarPesosModalLista.onclick = () => {
            const inputs = Array.from(document.querySelectorAll('#container-pesos-lista-ativa .input-peso-lista-ativa'));
            const dist = calcularDistribuicaoIgual10(inputs.length);
            inputs.forEach((inp, idx) => {
                inp.value = String(dist[idx] ?? 1);
            });
            atualizarResumoPesosModal();
        };
    }

    const btnSalvarPesosListaAtiva = $('btnSalvarPesosListaAtiva');
    if (btnSalvarPesosListaAtiva) {
        btnSalvarPesosListaAtiva.onclick = async () => {
            if (!idListaAtivaVinculada) return;
            const activityId = obterActivityIdAtual();
            const novosPesos = {};
            document.querySelectorAll('#container-pesos-lista-ativa .input-peso-lista-ativa').forEach(inp => {
                const v = parseFloat(inp.value);
                novosPesos[inp.dataset.exid] = (Number.isFinite(v) && v > 0) ? Math.min(100, Math.round(v * 100) / 100) : 1;
            });

            btnSalvarPesosListaAtiva.disabled = true;
            const txtOrig = btnSalvarPesosListaAtiva.innerHTML;
            btnSalvarPesosListaAtiva.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Salvando...';
            try {
                const res = await fetch(comLtik(`/professor/lists/${encodeURIComponent(idListaAtivaVinculada)}/weights`), {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ activityId, exerciseWeights: novosPesos, useGradingSystem: true })
                });
                const data = await res.json();
                if (res.ok && data.success) {
                    pesosListaAtiva = data.exerciseWeights || novosPesos;
                    if (window.atividadeAtivaConfig) {
                        window.atividadeAtivaConfig.useGradingSystem = true;
                    }
                    window.jQuery('#modalPesosListaAtiva').modal('hide');
                    mostrarToast('Valores das questões atualizados e médias recalculadas!', 'success');
                    await carregarMetricasTurma();
                } else {
                    mostrarToast(data.error || 'Erro ao salvar pesos.', 'danger');
                }
            } catch {
                mostrarToast('Erro de conexão ao salvar pesos.', 'danger');
            } finally {
                btnSalvarPesosListaAtiva.disabled = false;
                btnSalvarPesosListaAtiva.innerHTML = txtOrig;
            }
        };
    }

    async function carregarMetricasTurma() {
        const activityIdMeta = document.querySelector('meta[name="activity-id"]');
        const activityId = activityIdMeta ? activityIdMeta.content.trim() : '';
        if (!activityId) return;

        if (tbodyAlunosProgresso) {
            tbodyAlunosProgresso.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4"><i class="fas fa-spinner fa-spin mr-2"></i>Carregando dados da turma...</td></tr>';
        }

        try {
            const res = await fetch(comLtik(`/judge/professor/turma-metricas?activityId=${encodeURIComponent(activityId)}`));
            const data = await res.json();

            if (!data.success) {
                renderizarTaxaAcertoAnimada(0);
                if (tbodyAlunosProgresso) tbodyAlunosProgresso.innerHTML = `<tr><td colspan="7" class="text-center text-warning py-3">${escapeHtml(data.message || 'Erro ao carregar dados.')}</td></tr>`;
                atualizarContadoresLoteMoodle();
                return;
            }

            if (data.listId) idListaAtivaVinculada = data.listId;
            pesosListaAtiva = data.exerciseWeights || {};
            ltiAgsDisponivelAtiv = Boolean(data.ltiAgsAvailable);

            dadosTurmaCarregados = data.ranking || [];
            metricasGlobaisExercicios = data.metricasExercicios || [];
            rankingPorExercicioCarregado = data.rankingPorExercicio || {};
            totalExerciciosAtividade = data.totalExercicios || metricasGlobaisExercicios.length || 0;

            const idsAtuaisSet = new Set(dadosTurmaCarregados.filter(a => typeof a.consolidatedGrade === 'number').map(a => String(a.userId)));
            Array.from(alunosSelecionadosMoodle).forEach(uid => {
                if (!idsAtuaisSet.has(uid)) alunosSelecionadosMoodle.delete(uid);
            });

            renderizarTaxaAcertoAnimada(typeof data.taxaGeralAcertos === 'number' ? data.taxaGeralAcertos : 0);

            if (tbodyAlunosProgresso) {
                tbodyAlunosProgresso.innerHTML = '';
                if (dadosTurmaCarregados.length === 0) {
                    tbodyAlunosProgresso.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">Nenhum aluno realizou submissões nesta atividade ainda.</td></tr>';
                } else {
                    const alunosOrdemAlfabetica = [...dadosTurmaCarregados].sort((a, b) =>
                        (a.userName || '').localeCompare(b.userName || '', undefined, { sensitivity: 'base' })
                    );

                    alunosOrdemAlfabetica.forEach((aluno) => {
                        const tr = document.createElement('tr');
                        const uid = String(aluno.userId);
                        const todosCorretos = aluno.totalResolvidos === totalExerciciosAtividade && totalExerciciosAtividade > 0;
                        const badgeCor = todosCorretos ? 'badge-success' : (aluno.totalResolvidos > 0 ? 'badge-primary' : 'badge-secondary');
                        const gradedCount = typeof aluno.gradedCount === 'number' ? aluno.gradedCount : 0;
                        const badgeCorrigidos = gradedCount > 0 ? 'badge-success' : 'badge-secondary';
                        const temNota = typeof aluno.consolidatedGrade === 'number';
                        const marcado = temNota && alunosSelecionadosMoodle.has(uid);
                        const notaTxt = temNota ? formatarNotaListaProf(aluno.consolidatedGrade) : '-';
                        const notaCor = temNota
                            ? (aluno.consolidatedGrade >= 6 ? 'text-success' : 'text-danger')
                            : 'text-muted';
                        const statusHtml = obterBadgeStatusMoodleHtml(
                            aluno.moodleSyncStatus,
                            aluno.lastSyncedAt,
                            aluno.lastSyncError
                        );
                        const btnSyncTexto = aluno.moodleSyncStatus === 'synced' ? 'Reenviar' : 'Submeter Nota';
                        const btnSyncClasse = aluno.moodleSyncStatus === 'synced' ? 'btn-outline-secondary' : 'btn-outline-success';

                        tr.innerHTML = `
                            <td class="text-center align-middle td-chk-moodle">
                                <input type="checkbox" class="chk-aluno-moodle chk-moodle-select" data-userid="${escapeHtml(uid)}"
                                    ${marcado ? 'checked' : ''} ${temNota ? '' : 'disabled'}
                                    title="${temNota ? 'Selecionar aluno para envio em lote' : 'Atribua ao menos uma nota para selecionar'}">
                            </td>
                            <td class="align-middle">
                                <strong>${escapeHtml(aluno.userName)}</strong>
                            </td>
                            <td class="text-center align-middle">
                                <span class="badge ${badgeCor} badge-turma-status">
                                    ${aluno.totalResolvidos} / ${totalExerciciosAtividade} CORRETOS
                                </span>
                            </td>
                            <td class="text-center align-middle">
                                <span class="badge ${badgeCorrigidos} badge-turma-status">
                                    ${gradedCount} / ${totalExerciciosAtividade} CORRIGIDOS
                                </span>
                            </td>
                            <td class="text-center align-middle">
                                <span class="font-weight-bold ${notaCor}" style="font-size: 1.05rem;">${notaTxt}</span>
                                ${temNota ? '<div class="text-muted" style="font-size: 0.68rem;">de 10</div>' : ''}
                            </td>
                            <td class="text-center align-middle">${statusHtml}</td>
                            <td class="text-right pr-3 align-middle text-nowrap">
                                <div class="d-inline-flex align-items-center" style="gap: 6px;">
                                    <button type="button" class="btn btn-xs btn-outline-primary btn-abrir-dossie py-1 px-2 font-weight-bold" data-userid="${escapeHtml(uid)}" title="Inspecionar e corrigir submissões do aluno">
                                        <i class="fas fa-eye mr-1"></i> Ver Submissões
                                    </button>
                                    ${temNota ? `
                                        <button type="button" class="btn btn-xs ${btnSyncClasse} btn-sync-aluno-moodle py-1 px-2 font-weight-bold" data-userid="${escapeHtml(uid)}" title="Enviar nota consolidada para o Moodle">
                                            <i class="fas fa-paper-plane mr-1"></i> ${btnSyncTexto}
                                        </button>
                                    ` : ''}
                                </div>
                            </td>
                        `;
                        tbodyAlunosProgresso.appendChild(tr);
                    });

                    tbodyAlunosProgresso.querySelectorAll('.btn-abrir-dossie').forEach(btn => {
                        btn.onclick = () => abrirDossieAluno(btn.dataset.userid);
                    });

                    tbodyAlunosProgresso.querySelectorAll('.btn-sync-aluno-moodle').forEach(btn => {
                        btn.onclick = () => sincronizarNotasMoodle({
                            studentIds: [btn.dataset.userid],
                            syncAll: false,
                            triggerBtn: btn
                        });
                    });
                }
            }

            atualizarContadoresLoteMoodle();

            if (tbodyRanking) {
                tbodyRanking.innerHTML = '';
                if (dadosTurmaCarregados.length === 0) {
                    tbodyRanking.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-3">Nenhum acerto registrado.</td></tr>';
                } else {
                    dadosTurmaCarregados.forEach((aluno, idx) => {
                        const tr = document.createElement('tr');
                        tr.innerHTML = `
                            <td class="font-weight-bold">${idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : idx + 1))}</td>
                            <td><strong>${escapeHtml(aluno.userName)}</strong></td>
                            <td class="text-center font-weight-bold text-primary">${aluno.totalResolvidos}</td>
                            <td class="text-right text-muted">${aluno.totalResolvidos > 0 ? formatarTempo(aluno.tempoTotalMs) : '-'}</td>
                        `;
                        tbodyRanking.appendChild(tr);
                    });
                }
            }

            if (selectProfExRanking) {
                selectProfExRanking.innerHTML = '';
                metricasGlobaisExercicios.forEach((m, idx) => {
                    const opt = document.createElement('option');
                    opt.value = m.exerciseId;
                    opt.innerText = `Exercício ${idx + 1}: ${m.title}`;
                    selectProfExRanking.appendChild(opt);
                });

                selectProfExRanking.onchange = renderizarRankingPorExercicio;
                renderizarRankingPorExercicio();
            }

        } catch (e) {
            console.error("Erro ao carregar dados da turma:", e);
        }
    }

    function renderizarRankingPorExercicio() {
        if (!selectProfExRanking || !tbodyProfRankingEx) return;
        const exId = selectProfExRanking.value;
        const dadosEx = rankingPorExercicioCarregado[exId];

        tbodyProfRankingEx.innerHTML = '';

        if (!dadosEx || !dadosEx.ranking || dadosEx.ranking.length === 0) {
            if (cardProfLiderEx) cardProfLiderEx.style.display = 'none';
            tbodyProfRankingEx.innerHTML = '<tr><td colspan="3" class="text-center text-muted py-3">Nenhum aluno acertou este exercício ainda.</td></tr>';
            return;
        }

        if (dadosEx.lider && cardProfLiderEx && profLiderNome && profLiderTempo) {
            cardProfLiderEx.style.display = 'flex';
            profLiderNome.innerText = dadosEx.lider.userName;
            profLiderTempo.innerText = formatarTempo(dadosEx.lider.executionTime);
        } else if (cardProfLiderEx) {
            cardProfLiderEx.style.display = 'none';
        }

        dadosEx.ranking.forEach((aluno, idx) => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="font-weight-bold">${idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : idx + 1))}</td>
                <td><strong>${escapeHtml(aluno.userName)}</strong></td>
                <td class="text-right font-weight-bold text-secondary">${formatarTempo(aluno.executionTime)}</td>
            `;
            tbodyProfRankingEx.appendChild(tr);
        });
    }

    if (btnAtualizarTurma) {
        btnAtualizarTurma.onclick = carregarMetricasTurma;
    }

    function abrirDossieAluno(userId) {
        alunoSelecionado = dadosTurmaCarregados.find(a => a.userId === userId);
        if (!alunoSelecionado) return;
        comentariosRascunhoModal = {};

        $('modalAlunoTitulo').innerHTML = `
            <i class="fas fa-user-graduate mr-2 text-primary"></i> Submissões de: <strong>${escapeHtml(alunoSelecionado.userName)}</strong>
        `;

        listaExerciciosModal = metricasGlobaisExercicios || [];
        indiceExercicioModal = 0;

        montarNavegacaoModal();
        carregarExercicioNoModal(0);

        const btnRecompilar = $('btnRecompilarCodigoAluno');
        if (btnRecompilar) {
            btnRecompilar.onclick = async () => {
                if (!submissaoAtivaParaCompilar) return;

                const code = editorInspecaoCM ? editorInspecaoCM.getValue() : $('modalInspecionarEditor').value;
                const divResultado = $('modalInspecionarResultado');
                const activityIdMeta = document.querySelector('meta[name="activity-id"]');
                const activityId = activityIdMeta ? activityIdMeta.content.trim() : '';

                divResultado.innerHTML = '<div class="alert alert-info py-1 small"><i class="fas fa-spinner fa-spin mr-1"></i> Compilando e executando testes...</div>';
                btnRecompilar.disabled = true;

                const compileTimeoutMs = 30000;
                let timeLimitMs = 5000;
                if (submissaoAtivaParaCompilar && submissaoAtivaParaCompilar.exerciseId) {
                    const exEncontrado = listaExercicios?.find(e => String(e._id) === String(submissaoAtivaParaCompilar.exerciseId));
                    if (exEncontrado && exEncontrado.timeLimit && Number(exEncontrado.timeLimit) > 0) {
                        timeLimitMs = Number(exEncontrado.timeLimit);
                    }
                }
                const folgaSegurancaMs = 15000;
                const timeoutRequisicaoMs = Math.max(compileTimeoutMs + timeLimitMs + folgaSegurancaMs, 60000);

                const controllerRecompilar = new AbortController();
                const timerAbortRecompilar = setTimeout(() => controllerRecompilar.abort(), timeoutRequisicaoMs);

                try {
                    const res = await fetch(comLtik('/judge/submit'), {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        signal: controllerRecompilar.signal,
                        body: JSON.stringify({
                            code,
                            activityId,
                            exerciseId: submissaoAtivaParaCompilar.exerciseId,
                            userId: 'professor_test'
                        })
                    });
                    const data = await res.json();
                    renderizarFeedbackModalProfessor(data);
                } catch (e) {
                    const msgErro = e && e.name === 'AbortError'
                        ? 'O processamento da submissão demorou mais que o esperado para responder. Tente novamente.'
                        : 'Erro de conexão com o servidor.';
                    divResultado.innerHTML = `<div class="alert alert-danger py-1 small">${msgErro}</div>`;
                } finally {
                    clearTimeout(timerAbortRecompilar);
                    btnRecompilar.disabled = false;
                }
            };
        }

        window.jQuery('#modalHistoricoAluno').modal('show');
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
                html: `
                    <div class="d-flex align-items-stretch">
                        <div class="io-gutter-placeholder"></div>
                        <div class="flex-grow-1" style="min-width: 0;">
                            <pre class="p-2 border rounded text-dark pre-io mb-0 font-monospace">(vazio)</pre>
                        </div>
                    </div>
                `,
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

    function renderizarFeedbackModalProfessor(data) {
        const divResultado = $('modalInspecionarResultado');
        limparDestaqueLinhasInspecao();
        if (!divResultado) return;
        if (!data || !data.status) {
            divResultado.innerHTML = '';
            return;
        }

        let dicaProfTexto = data.didacticHint || '';
        const estaTruncadoProf = (data.got && String(data.got).includes('256 KiB')) ||
            (data.details && String(data.details).includes('256 KiB'));
        if (estaTruncadoProf && !dicaProfTexto.includes('256 KiB')) {
            const avisoTruncado = 'Saída truncada em 256 KiB: O programa imprimiu dados em excesso e atingiu o limite de exibição — verifique possíveis loops infinitos com comandos de impressão (printf).';
            dicaProfTexto = dicaProfTexto ? `${avisoTruncado}\n\n${dicaProfTexto}` : avisoTruncado;
        }

        let cardDica = '';
        if (dicaProfTexto) {
            cardDica = `
                <div class="alert alert-warning py-2 px-3 mb-2 small shadow-sm border border-warning font-weight-bold">
                    <i class="fas fa-lightbulb text-warning mr-1"></i> <strong>Dica Didática:</strong> ${escapeHtml(dicaProfTexto)}
                </div>
            `;
        }

        let tempoFormatado = formatarTempo(data.executionTime);

        const ehAceitoRessalvas = data.status === 'Accepted with Warnings';
        const pct = typeof data.percentage === 'number' ? data.percentage : ((data.status === 'Accepted' || ehAceitoRessalvas) ? 100 : 0);
        const passed = typeof data.passedCount === 'number' ? data.passedCount : ((data.status === 'Accepted' || ehAceitoRessalvas) ? data.totalCount : 0);
        const total = typeof data.totalCount === 'number' ? data.totalCount : 0;

        let badgeTestes = '';
        if (total > 0) {
            let badgeClass = data.status === 'Accepted' ? 'badge-success' : ((ehAceitoRessalvas || passed > 0) ? 'badge-warning text-dark' : 'badge-danger');
            badgeTestes = `<span class="badge ${badgeClass} px-2 py-1 font-weight-bold ml-1">${pct}% (${passed}/${total} testes)</span>`;
        }

        if (data.status === 'Accepted') {
            divResultado.innerHTML = `
                <div class="alert alert-success py-2 px-3 mb-0 shadow-sm border">
                    <div class="d-flex justify-content-between align-items-center flex-wrap" style="gap: 8px;">
                        <div>
                            <i class="fas fa-check-circle text-success mr-2"></i>
                            <strong class="text-success">Solução Aceita</strong>
                            <span class="text-muted small ml-2"></span>
                        </div>
                        <div class="d-flex align-items-center flex-wrap" style="gap: 6px;">
                            <span class="badge badge-light border text-dark font-weight-bold px-2 py-1 shadow-sm">
                                <i class="fas fa-stopwatch text-warning mr-1"></i> ${tempoFormatado}
                            </span>
                            ${badgeTestes}
                        </div>
                    </div>
                </div>
            `;
        } else if (ehAceitoRessalvas) {
            const listaAvisosProf = Array.isArray(data.qualityWarnings) ? data.qualityWarnings : [];
            const linhasAvisosProf = listaAvisosProf
                .map(w => w && typeof w.line === 'number' ? w.line : null)
                .filter(n => Number.isInteger(n) && n >= 1);
            if (linhasAvisosProf.length > 0) {
                destacarLinhasAvisoInspecao(linhasAvisosProf);
            }
            const dicasOcultasAluno = !!data.hintsHiddenForStudent;
            const itensAvisosProfHtml = listaAvisosProf.length > 0
                ? listaAvisosProf.map(w => {
                    const linhaBadge = w.line ? `Linha ${w.line}` : 'Geral';
                    const dicaHtml = w.didacticHint
                        ? `<div class="small text-dark mt-1" style="line-height: 1.45;">
                               ${escapeHtml(w.didacticHint)}
                               ${dicasOcultasAluno ? '<span class="badge badge-secondary ml-1" title="A configuração de dicas automáticas estava desativada para o aluno nesta atividade">Oculta para o aluno</span>' : ''}
                           </div>`
                        : '';
                    const rawHtml = w.rawMessage
                        ? `<div class="text-muted mt-1" style="font-size: 0.76rem; font-family: Consolas, 'Courier New', monospace;">${escapeHtml(w.rawMessage)}</div>`
                        : '';
                    return `
                        <div class="item-aviso-inspecao mt-2">
                            <div class="d-flex align-items-center flex-wrap" style="gap: 6px;">
                                <span class="badge badge-warning text-dark font-weight-bold">${linhaBadge}</span>
                                <span class="badge badge-light border text-secondary font-weight-bold">${escapeHtml(w.rule || 'aviso')}</span>
                            </div>
                            ${dicaHtml}
                            ${rawHtml}
                        </div>
                    `;
                }).join('')
                : (dicaProfTexto ? `<div class="item-aviso-inspecao mt-2 small text-dark">${escapeHtml(dicaProfTexto)}</div>` : '');
            const badgeOcultoAluno = dicasOcultasAluno
                ? '<span class="badge badge-secondary px-2 py-1" title="Dicas automáticas desativadas para o aluno nesta submissão"><i class="fas fa-eye-slash mr-1"></i>Dicas ocultas p/ aluno</span>'
                : '';
            divResultado.innerHTML = `
                <div class="alert card-inspecao-pendencias py-2 px-3 mb-0 shadow-sm border">
                    <div class="d-flex justify-content-between align-items-center flex-wrap" style="gap: 8px;">
                        <div class="d-flex align-items-center">
                            <i class="fas fa-exclamation-triangle mr-2" style="font-size: 1.3rem; color: #f59e0b;"></i>
                            <div>
                                <strong style="color: #92400e;">Testes Validados com Pendências</strong>
                                <div class="small" style="color: #92400e;">Todos os testes passaram, mas a submissão ainda não foi aceita devido aos avisos abaixo.</div>
                            </div>
                        </div>
                        <div class="d-flex align-items-center flex-wrap" style="gap: 6px;">
                            ${badgeOcultoAluno}
                            <span class="badge badge-light border text-dark font-weight-bold px-2 py-1 shadow-sm">
                                <i class="fas fa-stopwatch mr-1" style="color: #f59e0b;"></i> ${tempoFormatado}
                            </span>
                            ${badgeTestes}
                        </div>
                    </div>
                    ${itensAvisosProfHtml ? `<div class="mt-2">${itensAvisosProfHtml}</div>` : ''}
                </div>
            `;
        } else if (data.status === 'Compilation Error') {
            divResultado.innerHTML = `
                <div class="alert alert-warning py-2 px-3 mb-0 shadow-sm border">
                    <div class="d-flex justify-content-between align-items-center mb-1">
                        <div>
                            <i class="fas fa-exclamation-triangle text-warning mr-2"></i>
                            <strong class="text-dark">Erro de Compilação</strong>
                        </div>
                        <span class="badge badge-danger font-weight-bold">0% de acerto</span>
                    </div>
                    ${cardDica}
                    <pre class="bg-dark text-white p-2 mt-2 rounded small pre-io mb-0" style="max-height: 180px; overflow-y: auto;">${escapeHtml(data.details || 'Falha ao compilar o código.')}</pre>
                </div>
            `;
        } else if (data.status === 'Wrong Answer') {
            const saidaDiff = renderizarDiffVisualSaida(data.got || '', data.expected || '');
            const legendaHtml = `
                <div class="diff-legend mb-2 p-1 px-2 rounded border bg-light small d-flex flex-wrap align-items-center shadow-sm" style="gap: 12px; font-size: 0.76rem; border-color: #dee2e6;">
                    <span><span class="mr-1">🟢</span><strong>Correto</strong></span>
                    <span class="text-muted">|</span>
                    <span><span class="mr-1">🟠</span><strong>Erro de formatação</strong></span>
                    <span class="text-muted">|</span>
                    <span><span class="mr-1">🔴</span><strong>Incorreto</strong></span>
                </div>
            `;
            divResultado.innerHTML = `
                <div class="alert alert-danger py-2 px-3 mb-0 shadow-sm border">
                    <div class="d-flex justify-content-between align-items-center mb-1">
                        <div>
                            <i class="fas fa-times-circle text-danger mr-2"></i>
                            <strong>Resposta Incorreta (Wrong Answer)</strong>
                        </div>
                        <div>${badgeTestes}</div>
                    </div>
                    ${cardDica}
                    ${legendaHtml}
                    <div class="small mt-2">
                        <div class="mb-1 text-dark"><strong>Entrada do Teste:</strong></div>
                        <pre class="p-2 border rounded bg-white text-dark pre-io mb-2" style="max-height: 110px; overflow-y: auto;">${escapeHtml(data.input || '(sem entrada)')}</pre>
                        <div class="mb-1 text-dark"><strong>Saída do Aluno:</strong></div>
                        ${saidaDiff.placarHtml}
                        <div class="mb-2">${saidaDiff.html}</div>
                        <div class="mb-1 text-dark"><strong>Saída Esperada:</strong></div>
                        <pre class="p-2 border rounded bg-white text-success pre-io mb-0" style="max-height: 110px; overflow-y: auto;">${escapeHtml(data.expected || '')}</pre>
                    </div>
                </div>
            `;
        } else if (data.status === 'Time Limit') {
            divResultado.innerHTML = `
                <div class="alert alert-danger py-2 px-3 mb-0 shadow-sm border">
                    <div class="d-flex justify-content-between align-items-center">
                        <div>
                            <i class="fas fa-clock text-danger mr-2"></i>
                            <strong>Tempo Limite Excedido (Time Limit)</strong>
                        </div>
                        <div>${badgeTestes}</div>
                    </div>
                    ${cardDica}
                </div>
            `;
        } else {
            const temCasoTeste = data.input !== undefined || data.expected !== undefined;
            divResultado.innerHTML = `
                <div class="alert alert-danger py-2 px-3 mb-0 shadow-sm border">
                    <div class="d-flex justify-content-between align-items-center mb-1">
                        <div>
                            <i class="fas fa-exclamation-circle text-danger mr-2"></i>
                            <strong>${escapeHtml(data.status)}</strong>
                        </div>
                        <div>${badgeTestes}</div>
                    </div>
                    ${cardDica}
                    ${temCasoTeste ? `
                    <div class="small mt-2">
                        <div class="mb-1 text-dark"><strong>Entrada do Teste:</strong></div>
                        <pre class="p-2 border rounded bg-white text-dark pre-io mb-1" style="max-height: 110px; overflow-y: auto;">${escapeHtml(data.input || '(sem entrada)')}</pre>
                        <div class="mb-1 text-dark"><strong>Saída do Aluno:</strong></div>
                        <pre class="p-2 border rounded bg-white text-danger pre-io mb-1" style="max-height: 110px; overflow-y: auto;">${escapeHtml(data.got || '(vazio)')}</pre>
                        <div class="mb-1 text-dark"><strong>Saída Esperada:</strong></div>
                        <pre class="p-2 border rounded bg-white text-success pre-io mb-0" style="max-height: 110px; overflow-y: auto;">${escapeHtml(data.expected || '')}</pre>
                    </div>
                    ` : (data.details ? `<pre class="bg-dark text-white p-2 mt-2 rounded small pre-io mb-0" style="max-height: 180px; overflow-y: auto;">${escapeHtml(data.details)}</pre>` : '')}
                </div>
            `;
        }
    }

    async function carregarCodigoESubmissaoModal(codePath, exId, exTitle, subId) {
        const labelArquivo = $('labelInspecaoArquivo');
        const divResultado = $('modalInspecionarResultado');
        const btnCompilar = $('btnRecompilarCodigoAluno');
        const btnCopiar = $('btnCopiarCodigoAluno');

        if (labelArquivo) {
            labelArquivo.innerHTML = `<i class="fas fa-code mr-1"></i> Inspecionando: <strong>${escapeHtml(exTitle)}</strong>`;
        }
        if (editorInspecaoCM) {
            editorInspecaoCM.setValue("// Carregando código e log do MinIO...");
        } else {
            $('modalInspecionarEditor').value = "// Carregando código e log do MinIO...";
        }
        if (divResultado) {
            divResultado.innerHTML = '<div class="alert alert-light py-2 small border text-muted shadow-sm"><i class="fas fa-spinner fa-spin mr-1"></i> Carregando log da execução...</div>';
        }
        submissaoAtivaParaCompilar = { exerciseId: exId, codePath, submissionId: subId };

        try {
            const res = await fetch(comLtik('/judge/professor/submissao-codigo'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ codePath, submissionId: subId })
            });
            const d = await res.json();
            if (res.ok && d.success) {
                if (editorInspecaoCM) {
                    editorInspecaoCM.setValue(d.code || '// Sem código gravado.');
                    editorInspecaoCM.refresh();
                } else {
                    $('modalInspecionarEditor').value = d.code || '// Sem código gravado.';
                }
                if (btnCompilar) btnCompilar.disabled = false;
                if (btnCopiar) btnCopiar.disabled = false;

                renderizarFeedbackModalProfessor(d.resultado);
            } else {
                const msgErro = d.error ? `// ${d.error}` : "// Sem código gravado.";
                if (editorInspecaoCM) {
                    editorInspecaoCM.setValue(msgErro);
                } else {
                    $('modalInspecionarEditor').value = msgErro;
                }
                if (btnCompilar) btnCompilar.disabled = true;
                if (btnCopiar) btnCopiar.disabled = true;
                if (divResultado) {
                    divResultado.innerHTML = `<div class="alert alert-warning py-1 small">${escapeHtml(d.error || 'Arquivo não localizado no MinIO.')}</div>`;
                }
            }
        } catch (err) {
            if (editorInspecaoCM) {
                editorInspecaoCM.setValue("// Erro de conexão ao buscar arquivo no MinIO.");
            } else {
                $('modalInspecionarEditor').value = "// Erro de conexão ao buscar arquivo no MinIO.";
            }
            if (btnCompilar) btnCompilar.disabled = true;
            if (btnCopiar) btnCopiar.disabled = true;
            if (divResultado) {
                divResultado.innerHTML = '<div class="alert alert-danger py-1 small">Erro de conexão ao buscar arquivo.</div>';
            }
        }
    }

    function montarNavegacaoModal() {
        const container = $('modalContainerNavExercicios');
        if (!container) return;
        container.innerHTML = '';

        listaExerciciosModal.forEach((ex, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';

            const acertos = alunoSelecionado?.submissoesAcertos
                ? alunoSelecionado.submissoesAcertos.filter(s => String(s.exerciseId) === String(ex.exerciseId))
                : [];
            const erros = alunoSelecionado?.submissoesErros
                ? alunoSelecionado.submissoesErros.filter(s => String(s.exerciseId) === String(ex.exerciseId))
                : [];

            const isResolvido = acertos.length > 0;
            const temPendencias = !isResolvido && erros.some(s => s.status === 'Accepted with Warnings');
            const isTentou = erros.length > 0;
            const isAtivo = (idx === indiceExercicioModal);

            let statusTitle = "Nem tentou";
            let bgStyle = "";

            if (isResolvido) {
                statusTitle = "Resolvido";
                if (isAtivo) {
                    btn.className = "btn btn-sm font-weight-bold text-white px-3";
                    bgStyle = "background-color: #218838; border: 2px solid #00539b; box-shadow: 0 0 0 3px rgba(0, 83, 155, 0.45); transform: scale(1.08); z-index: 2;";
                } else {
                    btn.className = "btn btn-sm font-weight-bold text-white shadow-sm px-3";
                    bgStyle = "background-color: #28a745; border: 1px solid #218838;";
                }
            } else if (temPendencias) {
                statusTitle = "Testes Validados com Pendências";
                if (isAtivo) {
                    btn.className = "btn btn-sm font-weight-bold text-white px-3";
                    bgStyle = "background-color: #d97706; border: 2px solid #00539b; box-shadow: 0 0 0 3px rgba(0, 83, 155, 0.45); transform: scale(1.08); z-index: 2;";
                } else {
                    btn.className = "btn btn-sm font-weight-bold text-white shadow-sm px-3";
                    bgStyle = "background-color: #f59e0b; border: 1px solid #d97706;";
                }
            } else if (isTentou) {
                statusTitle = "Tentativa Incorreta";
                if (isAtivo) {
                    btn.className = "btn btn-sm font-weight-bold text-white px-3";
                    bgStyle = "background-color: #c82333; border: 2px solid #00539b; box-shadow: 0 0 0 3px rgba(0, 83, 155, 0.45); transform: scale(1.08); z-index: 2;";
                } else {
                    btn.className = "btn btn-sm font-weight-bold text-white shadow-sm px-3";
                    bgStyle = "background-color: #dc3545; border: 1px solid #c82333;";
                }
            } else {
                statusTitle = "Não respondido (nem tentou)";
                if (isAtivo) {
                    btn.className = "btn btn-sm font-weight-bold px-3";
                    bgStyle = "background-color: #ced4da; color: #212529; border: 2px solid #00539b; box-shadow: 0 0 0 3px rgba(0, 83, 155, 0.45); transform: scale(1.08); z-index: 2;";
                } else {
                    btn.className = "btn btn-sm px-3";
                    bgStyle = "background-color: #e9ecef; color: #6c757d; border: 1px solid #ced4da;";
                }
            }

            btn.style.cssText = `position: relative; min-width: 38px; border-radius: 6px; transition: all 0.15s ease-in-out; ${bgStyle}`;
            const exIdNav = String(ex.exerciseId);
            const notaSalvaEx = alunoSelecionado?.exerciseGradesMap?.[exIdNav]?.grade;
            const temNotaEx = typeof notaSalvaEx === 'number';
            btn.innerHTML = temNotaEx ? `${idx + 1}<span class="nav-ex-corrigido-check" aria-hidden="true"><i class="fas fa-check"></i></span>` : String(idx + 1);
            btn.title = `Exercício ${idx + 1}: ${ex.title || ''} (${statusTitle})${temNotaEx ? ` • Nota: ${formatarNotaListaProf(notaSalvaEx)}/10` : ''}`;

            btn.onclick = () => carregarExercicioNoModal(idx);
            container.appendChild(btn);
        });

        const btnAnt = $('modalBtnExAnterior');
        const btnProx = $('modalBtnExProximo');
        if (btnAnt) {
            btnAnt.disabled = (indiceExercicioModal === 0);
            btnAnt.onclick = () => carregarExercicioNoModal(indiceExercicioModal - 1);
        }
        if (btnProx) {
            btnProx.disabled = (indiceExercicioModal === listaExerciciosModal.length - 1);
            btnProx.onclick = () => carregarExercicioNoModal(indiceExercicioModal + 1);
        }
    }

    let comentariosRascunhoModal = {};

    function obterComentarioAtivoExercicio(exId) {
        const key = String(exId || '');
        if (Object.prototype.hasOwnProperty.call(comentariosRascunhoModal, key)) {
            return String(comentariosRascunhoModal[key] || '');
        }
        return String(alunoSelecionado?.exerciseGradesMap?.[key]?.feedback || '');
    }

    function atualizarBotaoComentarioNoModal(exId) {
        const btn = $('btnAbrirComentarioNota');
        if (!btn) return;
        const temComentario = obterComentarioAtivoExercicio(exId).trim().length > 0;
        if (temComentario) {
            btn.className = 'btn btn-sm btn-outline-info font-weight-bold px-2';
            btn.innerHTML = '<i class="fas fa-comment-dots mr-1"></i> Ver Comentário';
            btn.title = 'Ver ou editar comentário salvo para o aluno';
        } else {
            btn.className = 'btn btn-sm btn-outline-secondary font-weight-bold px-2';
            btn.innerHTML = '<i class="fas fa-comment-medical mr-1"></i> Comentário';
            btn.title = 'Adicionar comentário de revisão para o aluno';
        }
    }

    function atualizarContadorCharsComentario() {
        const textarea = $('textarea-comentario-dossie');
        const contador = $('contador-chars-comentario-dossie');
        if (contador && textarea) {
            contador.textContent = `${textarea.value.length} / 2000`;
        }
    }

    function abrirPainelComentarioDossie() {
        const exAtual = listaExerciciosModal[indiceExercicioModal];
        const painel = $('painel-comentario-dossie');
        const tituloEl = $('comentario-dossie-ex-titulo');
        const textarea = $('textarea-comentario-dossie');
        if (!exAtual || !painel || !textarea) return;

        const exId = String(exAtual.exerciseId);
        if (tituloEl) {
            tituloEl.textContent = `Exercício ${indiceExercicioModal + 1}: ${exAtual.title || '-'}`;
        }
        textarea.value = obterComentarioAtivoExercicio(exId);
        atualizarContadorCharsComentario();
        painel.classList.add('aberto');
        painel.setAttribute('aria-hidden', 'false');
        setTimeout(() => textarea.focus(), 120);
    }

    function fecharPainelComentarioDossie() {
        const painel = $('painel-comentario-dossie');
        if (!painel) return;
        painel.classList.remove('aberto');
        painel.setAttribute('aria-hidden', 'true');
    }

    function atualizarPainelCorrecaoNoModal(exAtual) {
        if (!exAtual || !alunoSelecionado) return;
        const exId = String(exAtual.exerciseId);
        const idsLista = (metricasGlobaisExercicios && metricasGlobaisExercicios.length > 0)
            ? metricasGlobaisExercicios.map(e => String(e.exerciseId))
            : listaExerciciosModal.map(e => String(e.exerciseId));
        let somaPesos = 0;
        idsLista.forEach(id => {
            const w = Number.isFinite(Number(pesosListaAtiva[id])) ? Number(pesosListaAtiva[id]) : 1;
            if (w > 0) somaPesos += w;
        });
        const pesoBruto = Number.isFinite(Number(pesosListaAtiva[exId])) ? Number(pesosListaAtiva[exId]) : (Number(exAtual.weight) || 1);
        const valorNaLista10 = somaPesos > 0 ? (pesoBruto / somaPesos) * 10 : 10;
        const gradeEntry = alunoSelecionado.exerciseGradesMap ? alunoSelecionado.exerciseGradesMap[exId] : null;

        const badgePeso = $('badge-peso-ex-correcao');
        const badgeNotaCons = $('badge-nota-consolidada-modal');
        const inputNota = $('input-nota-exercicio-prof');

        if (badgePeso) {
            badgePeso.textContent = `Vale: ${formatarNotaListaProf(valorNaLista10)} pts`;
            badgePeso.title = `Equivale a ${formatarNotaListaProf(valorNaLista10)} de 10 pts na nota final da lista (correção individual de 0 a 10)`;
        }
        if (badgeNotaCons) {
            const notaConsTxt = typeof alunoSelecionado.consolidatedGrade === 'number'
                ? `${formatarNotaListaProf(alunoSelecionado.consolidatedGrade)}/10`
                : '-';
            const gCount = typeof alunoSelecionado.gradedCount === 'number' ? alunoSelecionado.gradedCount : 0;
            const tCount = totalExerciciosAtividade || listaExerciciosModal.length || 0;
            badgeNotaCons.textContent = `Nota da Lista: ${notaConsTxt} • ${gCount}/${tCount} corrigidos`;
        }
        if (inputNota) {
            inputNota.value = (gradeEntry && typeof gradeEntry.grade === 'number') ? String(gradeEntry.grade) : '';
        }
        fecharPainelComentarioDossie();
        atualizarBotaoComentarioNoModal(exId);
    }

    function atualizarBadgesAvaliacaoTabelaModal(exAtual) {
        const tbody = $('tbody-modal-submissoes');
        if (!tbody || !exAtual || !alunoSelecionado) return;
        const exId = String(exAtual.exerciseId);
        const gradeEntry = alunoSelecionado.exerciseGradesMap ? alunoSelecionado.exerciseGradesMap[exId] : null;
        const pinnedId = gradeEntry?.gradedSubmissionId ? String(gradeEntry.gradedSubmissionId) : null;
        const gradedAtMs = gradeEntry?.gradedAt ? new Date(gradeEntry.gradedAt).getTime() : NaN;

        tbody.querySelectorAll('tr[data-subid]').forEach(tr => {
            const slot = tr.querySelector('.slot-badge-avaliacao-sub');
            if (!slot) return;
            const subId = String(tr.dataset.subid || '');
            const subCreatedMs = tr.dataset.createdat ? new Date(tr.dataset.createdat).getTime() : NaN;

            if (pinnedId && subId === pinnedId) {
                slot.innerHTML = '<span class="badge badge-info ml-1" title="Submissão vinculada à nota atual">Avaliada</span>';
            } else if (
                pinnedId &&
                Number.isFinite(gradedAtMs) &&
                Number.isFinite(subCreatedMs) &&
                subCreatedMs > gradedAtMs
            ) {
                slot.innerHTML = '<span class="badge badge-warning text-dark ml-1" title="Enviada após a última avaliação">Novo envio</span>';
            } else {
                slot.innerHTML = '';
            }
        });
    }

    async function salvarNotaExercicioNoModal(syncNow = false, opcoes = {}) {
        const exAtual = listaExerciciosModal[indiceExercicioModal];
        if (!exAtual || !alunoSelecionado || !idListaAtivaVinculada) {
            mostrarToast('Dados da lista ou aluno indisponíveis.', 'warning');
            return false;
        }
        const activityId = obterActivityIdAtual();
        if (!activityId) return false;

        const inputNota = $('input-nota-exercicio-prof');
        const btnSalvar = $('btnSalvarNotaExercicio');
        const btnEnviar = $('btnSalvarEEnviarMoodle');

        const rawNota = inputNota ? inputNota.value.trim().replace(',', '.') : '';
        const notaNum = rawNota === '' ? NaN : Number(rawNota);
        if (!Number.isFinite(notaNum) || notaNum < 0 || notaNum > 10) {
            mostrarToast('Informe uma nota válida entre 0.0 e 10.0.', 'warning');
            if (inputNota) inputNota.focus();
            return false;
        }

        if (syncNow) {
            const confirmou = await confirmarAcao({
                titulo: 'Submeter Nota ao Moodle',
                mensagem: `Deseja realmente salvar a nota ${formatarNotaListaProf(notaNum)}/10 neste exercício e submeter a nota consolidada de ${alunoSelecionado.userName} ao Moodle?`,
                textoConfirmar: 'Sim, Submeter',
                corConfirmar: 'btn-success',
                icone: 'fa-paper-plane text-success'
            });
            if (!confirmou) return false;
        }

        const exId = String(exAtual.exerciseId);
        const comentarioFinal = obterComentarioAtivoExercicio(exId).trim();

        if (btnSalvar) btnSalvar.disabled = true;
        if (btnEnviar) btnEnviar.disabled = true;

        try {
            const res = await fetch(comLtik(`/professor/lists/${encodeURIComponent(idListaAtivaVinculada)}/grades/exercise`), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    activityId,
                    studentId: alunoSelecionado.userId,
                    studentName: alunoSelecionado.userName,
                    exerciseId: exAtual.exerciseId,
                    grade: notaNum,
                    feedback: comentarioFinal,
                    submissionId: submissaoAtivaParaCompilar?.submissionId || null,
                    syncNow
                })
            });
            const data = await res.json();
            if (res.ok && data.success && data.studentGrade) {
                const sg = data.studentGrade;
                delete comentariosRascunhoModal[exId];
                alunoSelecionado.consolidatedGrade = sg.consolidatedGrade;
                alunoSelecionado.gradedCount = sg.gradedCount;
                alunoSelecionado.moodleSyncStatus = sg.moodleSyncStatus;
                alunoSelecionado.lastSyncedAt = sg.lastSyncedAt;
                alunoSelecionado.lastSyncError = sg.lastSyncError;
                alunoSelecionado.exerciseGradesMap = {};
                (sg.exerciseGrades || []).forEach(g => {
                    alunoSelecionado.exerciseGradesMap[String(g.exerciseId)] = {
                        grade: g.grade,
                        feedback: g.feedback || '',
                        gradedSubmissionId: g.gradedSubmissionId || null,
                        gradedCodePath: g.gradedCodePath || null,
                        gradedAt: g.gradedAt || null
                    };
                });

                atualizarPainelCorrecaoNoModal(exAtual);
                atualizarBadgesAvaliacaoTabelaModal(exAtual);
                montarNavegacaoModal();

                if (syncNow) {
                    if (data.syncResult && data.syncResult.ok) {
                        mostrarToast(`Nota salva e enviada ao Moodle (${formatarNotaListaProf(sg.consolidatedGrade)}/10)!`, 'success');
                    } else {
                        mostrarToast(`Nota salva! Envio ao Moodle pendente: ${data.syncResult?.reason || 'sem vínculo LTI ativo.'}`, 'warning');
                    }
                } else {
                    const msgSucesso = opcoes.mensagemToastPersonalizada || `Nota salva (${formatarNotaListaProf(notaNum)}/10)`;
                    mostrarToast(msgSucesso, 'success');
                }

                carregarMetricasTurma().catch(() => { });
                return true;
            } else {
                mostrarToast(data.error || 'Erro ao salvar nota do exercício.', 'danger');
                return false;
            }
        } catch {
            mostrarToast('Erro de conexão ao salvar nota.', 'danger');
            return false;
        } finally {
            if (btnSalvar) btnSalvar.disabled = false;
            if (btnEnviar) btnEnviar.disabled = false;
        }
    }

    const btnAbrirComentarioNotaEl = $('btnAbrirComentarioNota');
    if (btnAbrirComentarioNotaEl) {
        btnAbrirComentarioNotaEl.onclick = abrirPainelComentarioDossie;
    }
    const btnFecharComentarioDossieEl = $('btnFecharComentarioDossie');
    if (btnFecharComentarioDossieEl) {
        btnFecharComentarioDossieEl.onclick = fecharPainelComentarioDossie;
    }
    const btnFecharComentarioDossieXEl = $('btnFecharComentarioDossieX');
    if (btnFecharComentarioDossieXEl) {
        btnFecharComentarioDossieXEl.onclick = fecharPainelComentarioDossie;
    }
    const textareaComentarioDossieEl = $('textarea-comentario-dossie');
    if (textareaComentarioDossieEl) {
        textareaComentarioDossieEl.addEventListener('input', atualizarContadorCharsComentario);
    }
    const btnSalvarComentarioDossieEl = $('btnSalvarComentarioDossie');
    if (btnSalvarComentarioDossieEl) {
        btnSalvarComentarioDossieEl.onclick = async () => {
            const exAtual = listaExerciciosModal[indiceExercicioModal];
            const textarea = $('textarea-comentario-dossie');
            const inputNota = $('input-nota-exercicio-prof');
            if (!exAtual || !textarea) return;

            const exId = String(exAtual.exerciseId);
            const texto = textarea.value.trim();
            comentariosRascunhoModal[exId] = texto;

            const notaSalva = alunoSelecionado?.exerciseGradesMap?.[exId]?.grade;
            const rawAtual = inputNota ? inputNota.value.trim().replace(',', '.') : '';
            let notaValida = rawAtual !== '' ? Number(rawAtual) : (typeof notaSalva === 'number' ? notaSalva : NaN);

            if (Number.isFinite(notaValida) && notaValida >= 0 && notaValida <= 10) {
                if (inputNota && rawAtual === '') {
                    inputNota.value = String(notaValida);
                }
                await salvarNotaExercicioNoModal(false, {
                    mensagemToastPersonalizada: texto ? 'Comentário salvo com sucesso!' : 'Comentário removido e nota atualizada!'
                });
            } else {
                fecharPainelComentarioDossie();
                atualizarBotaoComentarioNoModal(exId);
                mostrarToast('Comentário guardado! Informe a nota (0–10) e clique em Salvar para publicar ao aluno.', 'info');
            }
        };
    }

    const btnSalvarNotaExercicioEl = $('btnSalvarNotaExercicio');
    if (btnSalvarNotaExercicioEl) {
        btnSalvarNotaExercicioEl.onclick = () => salvarNotaExercicioNoModal(false);
    }
    const btnSalvarEEnviarMoodleEl = $('btnSalvarEEnviarMoodle');
    if (btnSalvarEEnviarMoodleEl) {
        btnSalvarEEnviarMoodleEl.onclick = () => salvarNotaExercicioNoModal(true);
    }

    function carregarExercicioNoModal(index) {
        if (index < 0 || index >= listaExerciciosModal.length) return;
        indiceExercicioModal = index;

        const exAtual = listaExerciciosModal[indiceExercicioModal];
        montarNavegacaoModal();
        atualizarPainelCorrecaoNoModal(exAtual);

        const tituloEl = $('modalTituloExercicioAtivo');
        const badgeStatus = $('modalBadgeStatusExercicio');
        if (tituloEl) tituloEl.innerText = `Exercício ${index + 1}: ${exAtual.title}`;

        const acertosEx = alunoSelecionado.submissoesAcertos ? alunoSelecionado.submissoesAcertos.filter(s => String(s.exerciseId) === String(exAtual.exerciseId)) : [];
        const errosEx = alunoSelecionado.submissoesErros ? alunoSelecionado.submissoesErros.filter(s => String(s.exerciseId) === String(exAtual.exerciseId)) : [];

        if (badgeStatus) {
            if (acertosEx.length > 0) {
                badgeStatus.className = 'badge badge-success p-1';
                badgeStatus.innerText = 'Resolvido';
            } else if (errosEx.some(s => s.status === 'Accepted with Warnings')) {
                badgeStatus.className = 'badge badge-warning text-dark p-1';
                badgeStatus.innerText = 'Testes c/ Pendências';
            } else if (errosEx.length > 0) {
                badgeStatus.className = 'badge badge-danger p-1';
                badgeStatus.innerText = 'Não Resolvido';
            } else {
                badgeStatus.className = 'badge badge-secondary p-1';
                badgeStatus.innerText = 'Sem Envios';
            }
        }


        const boxPlacarAcertos = $('box-placar-acertos');
        const boxPlacarErros = $('box-placar-erros');
        const boxPlacarTaxa = $('box-placar-taxa');
        if (boxPlacarAcertos) boxPlacarAcertos.innerText = acertosEx.length;
        if (boxPlacarErros) boxPlacarErros.innerText = errosEx.length;

        const totalTentativasEx = acertosEx.length + errosEx.length;
        if (boxPlacarTaxa) {
            if (totalTentativasEx > 0) {
                const taxa = Math.round((acertosEx.length / totalTentativasEx) * 100);
                boxPlacarTaxa.innerText = `${taxa}%`;
                boxPlacarTaxa.className = `font-weight-bold ${taxa >= 70 ? 'text-success' : taxa >= 50 ? 'text-warning' : 'text-danger'}`;
            } else {
                boxPlacarTaxa.innerText = '-';
                boxPlacarTaxa.className = 'font-weight-bold text-muted';
            }
        }

        const labelArquivo = $('labelInspecaoArquivo');
        const divResultado = $('modalInspecionarResultado');
        const btnCompilar = $('btnRecompilarCodigoAluno');

        limparDestaqueLinhasInspecao();
        if (editorInspecaoCM) {
            editorInspecaoCM.setValue('// Selecione um envio à esquerda para carregar o código...');
        } else {
            $('modalInspecionarEditor').value = '// Selecione um envio à esquerda para carregar o código...';
        }

        divResultado.innerHTML = '';
        btnCompilar.disabled = true;
        if (btnCopiarCodigoAluno) btnCopiarCodigoAluno.disabled = true;
        submissaoAtivaParaCompilar = null;

        let idMelhorSubmissao = null;
        if (acertosEx.length > 0) {
            acertosEx.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
            const menorTempo = Math.min(...acertosEx.map(s => s.executionTime));
            const candidatasMelhor = acertosEx.filter(s => s.executionTime === menorTempo);
            idMelhorSubmissao = candidatasMelhor[0]?._id;
        }

        let todasSubmissoesEx = [];
        if (alunoSelecionado.submissoes && alunoSelecionado.submissoes.length > 0) {
            todasSubmissoesEx = alunoSelecionado.submissoes.filter(s => String(s.exerciseId) === String(exAtual.exerciseId));
        } else {
            todasSubmissoesEx = [...acertosEx, ...errosEx];
        }
        todasSubmissoesEx.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        const enviosEx = todasSubmissoesEx.slice(0, maxSubmissionHistory);

        const tbodySubmissoes = $('tbody-modal-submissoes');
        if (tbodySubmissoes) {
            tbodySubmissoes.innerHTML = '';
            if (enviosEx.length === 0) {
                tbodySubmissoes.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-5"><i class="fas fa-inbox fa-2x mb-2 d-block text-secondary"></i>Nenhum envio registrado para este exercício.</td></tr>';
            } else {
                enviosEx.forEach((sub) => {
                    const tr = document.createElement('tr');
                    const isMelhor = sub.isAccepted && String(sub._id) === String(idMelhorSubmissao);
                    const d = new Date(sub.createdAt);
                    const dataFormat = d.toLocaleDateString([], { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

                    const ehAvisoQualidade = sub.status === 'Accepted with Warnings';
                    const statusBadge = sub.isAccepted
                        ? `<span class="badge badge-success font-weight-bold"><i class="fas fa-check-circle mr-1"></i>Accepted</span>`
                        : (ehAvisoQualidade
                            ? `<span class="badge badge-warning text-dark font-weight-bold" title="Testes Validados com Pendências (não aceito ainda)"><i class="fas fa-exclamation-triangle mr-1"></i>Testes c/ Pendências</span>`
                            : `<span class="badge badge-danger font-weight-bold"><i class="fas fa-times-circle mr-1"></i>${escapeHtml(sub.status || 'Erro')}</span>`);

                    const tempoFormat = (sub.isAccepted || ehAvisoQualidade)
                        ? `<span class="d-inline-flex align-items-center justify-content-center">${isMelhor ? '<i class="fas fa-star text-warning mr-1" title="Melhor Tempo do Aluno"></i>' : ''}<strong>${formatarTempo(sub.executionTime)}</strong></span>`
                        : `<span class="text-muted">-</span>`;

                    tr.dataset.subid = String(sub._id || '');
                    tr.dataset.createdat = sub.createdAt ? new Date(sub.createdAt).toISOString() : '';

                    tr.innerHTML = `
                        <td class="text-left align-middle">${statusBadge}<span class="slot-badge-avaliacao-sub"></span></td>
                        <td class="text-center align-middle">${tempoFormat}</td>
                        <td class="text-center align-middle text-muted small">${dataFormat}</td>
                        <td class="text-center align-middle">
                            <button type="button" class="btn btn-xs ${sub.isAccepted ? 'btn-outline-primary' : (ehAvisoQualidade ? 'btn-inspecionar-aviso' : 'btn-outline-danger')} py-1 px-2 btn-carregar-codigo font-weight-bold text-nowrap" 
                                    data-codepath="${escapeHtml(sub.codePath)}" data-ex="${escapeHtml(sub.exerciseId)}" data-title="${escapeHtml(exAtual.title)}" data-subid="${escapeHtml(sub._id)}">
                                <i class="fas fa-eye mr-1"></i> Inspecionar
                            </button>
                        </td>
                    `;
                    tbodySubmissoes.appendChild(tr);
                });
                atualizarBadgesAvaliacaoTabelaModal(exAtual);
            }
        }

        window.jQuery('#modalHistoricoAluno').find('.btn-carregar-codigo').off('click').on('click', function () {
            const codePath = this.dataset.codepath;
            const exId = this.dataset.ex;
            const exTitle = this.dataset.title;
            const subId = this.dataset.subid;

            window.jQuery('#modalHistoricoAluno tr').removeClass('table-active');
            window.jQuery(this).closest('tr').addClass('table-active');

            carregarCodigoESubmissaoModal(codePath, exId, exTitle, subId);
        });

        const primeiroBotao = window.jQuery('#modalHistoricoAluno #tbody-modal-submissoes .btn-carregar-codigo').first();
        if (primeiroBotao.length > 0) {
            primeiroBotao.closest('tr').addClass('table-active');
            const codePath = primeiroBotao.data('codepath');
            const exId = primeiroBotao.data('ex');
            const exTitle = primeiroBotao.data('title');
            const subId = primeiroBotao.data('subid');
            carregarCodigoESubmissaoModal(codePath, exId, exTitle, subId);
        } else {
            if (labelArquivo) {
                labelArquivo.innerHTML = `<i class="fas fa-code mr-1"></i> Exercício: <strong>${escapeHtml(exAtual.title)}</strong> (Nenhum envio)`;
            }
            if (editorInspecaoCM) {
                editorInspecaoCM.setValue('// Este aluno ainda não enviou código para este exercício.');
            } else {
                $('modalInspecionarEditor').value = '// Este aluno ainda não enviou código para este exercício.';
            }
            divResultado.innerHTML = '';
            btnCompilar.disabled = true;
            if (btnCopiarCodigoAluno) btnCopiarCodigoAluno.disabled = true;
            submissaoAtivaParaCompilar = null;
        }
    }

    if (btnDesvincularAtividade) {
        btnDesvincularAtividade.onclick = async () => {
            const activityIdMeta = document.querySelector('meta[name="activity-id"]');
            const activityId = activityIdMeta ? activityIdMeta.content.trim() : '';

            const confirmou = await confirmarAcao({
                titulo: 'Remover Submissão da Lista',
                mensagem: 'Deseja realmente desvincular esta lista desta atividade? Os alunos não terão mais acesso à atividade atual.',
                textoConfirmar: 'Remover Submissão',
                corConfirmar: 'btn-danger',
                icone: 'fa-unlink text-danger'
            });

            if (!confirmou) return;

            btnDesvincularAtividade.disabled = true;
            btnDesvincularAtividade.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Removendo...';

            try {
                const res = await fetch(comLtik('/judge/atividade/desvincular'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ activityId })
                });
                const data = await res.json();

                if (res.ok && data.success) {
                    mostrarToast("Submissão da lista removida com sucesso!", "success");
                    if (tabGerenciarLink) {
                        tabGerenciarLink.classList.add('disabled');
                        tabGerenciarLink.setAttribute('title', 'Vincule uma lista primeiro para liberar esta aba');
                    }
                    if (window.jQuery && tabArquivosLink) {
                        irParaMeusArquivos('listas');
                    }
                    await carregarEstadoInicial(false);
                } else {
                    mostrarToast(data.error || "Erro ao remover submissão da lista.", "danger");
                }
            } catch (err) {
                mostrarToast("Erro de conexão ao desvincular atividade.", "danger");
            } finally {
                btnDesvincularAtividade.disabled = false;
                btnDesvincularAtividade.innerHTML = '<i class="fas fa-unlink mr-1"></i> Remover Submissão';
            }
        };
    }

    if (window.jQuery) {
        const abasLazyIds = new Set([
            'tab-arquivos-link',
            'subtab-minhas-listas-link',
            'subtab-meus-exercicios-link',
            'pill-minhas-listas',
            'pill-banco-universal',
            'pill-meus-ex',
            'pill-comunidade-ex'
        ]);
        window.jQuery('a[data-toggle="tab"], a[data-toggle="pill"]').on('shown.bs.tab', function (e) {
            const targetId = e && e.target ? e.target.id : '';
            if (targetId === 'tab-gerenciar-link' && idListaAtivaVinculada) {
                carregarMetricasTurma();
            } else if (abasLazyIds.has(targetId)) {
                sincronizarAbaArquivosVisivel(false);
            }
        });
    }

    atualizarContadorTestesVisiveis();
    carregarEstadoInicial(true);
    atualizarStatusCotaIA();
    setInterval(atualizarStatusCotaIA, 15000);
});
