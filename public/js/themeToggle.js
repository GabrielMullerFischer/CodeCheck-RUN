(function () {
    const STORAGE_KEY = 'codecheck_ui_theme';

    function lerTemaSalvo() {
        try {
            return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
        } catch {
            return 'light';
        }
    }

    function atualizarBotoes(tema) {
        const ehEscuro = tema === 'dark';
        const botoes = document.querySelectorAll('[data-theme-toggle]');
        botoes.forEach((btn) => {
            btn.setAttribute('aria-pressed', ehEscuro ? 'true' : 'false');
            const textoAcao = ehEscuro ? 'Mudar para tema claro' : 'Mudar para tema escuro';
            btn.setAttribute('title', textoAcao);
            btn.setAttribute('aria-label', textoAcao);
            const icone = btn.querySelector('i');
            if (icone) {
                icone.className = ehEscuro ? 'fas fa-sun' : 'fas fa-moon';
            }
        });
    }

    function propagarParaIframe(tema) {
        const iframe = document.getElementById('iframe-aluno');
        if (!iframe) return;
        try {
            const doc = iframe.contentDocument || (iframe.contentWindow && iframe.contentWindow.document);
            if (!doc || !doc.documentElement) return;
            if (tema === 'dark') {
                doc.documentElement.setAttribute('data-theme', 'dark');
            } else {
                doc.documentElement.removeAttribute('data-theme');
            }
            if (iframe.contentWindow && iframe.contentWindow.CodeCheckTheme && typeof iframe.contentWindow.CodeCheckTheme.sincronizarUI === 'function') {
                iframe.contentWindow.CodeCheckTheme.sincronizarUI(tema);
            }
        } catch {
            // Ignora caso o iframe ainda não esteja pronto
        }
    }

    function aplicarTema(tema, { persistir = true, propagar = true } = {}) {
        const temaNorm = tema === 'dark' ? 'dark' : 'light';
        if (temaNorm === 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
        } else {
            document.documentElement.removeAttribute('data-theme');
        }
        atualizarBotoes(temaNorm);

        if (persistir) {
            try {
                localStorage.setItem(STORAGE_KEY, temaNorm);
            } catch { }
        }
        if (propagar) {
            propagarParaIframe(temaNorm);
        }
        return temaNorm;
    }

    function alternarTema() {
        const atual = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        return aplicarTema(atual === 'dark' ? 'light' : 'dark');
    }

    document.addEventListener('click', (e) => {
        const btn = e.target && typeof e.target.closest === 'function'
            ? e.target.closest('[data-theme-toggle]')
            : null;
        if (!btn) return;
        e.preventDefault();
        alternarTema();
    });

    window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY) {
            const novoTema = e.newValue === 'dark' ? 'dark' : 'light';
            aplicarTema(novoTema, { persistir: false, propagar: true });
        }
    });

    function inicializar() {
        const temaInicial = lerTemaSalvo();
        aplicarTema(temaInicial, { persistir: false, propagar: true });

        try {
            if (window.frameElement && window.frameElement.id === 'iframe-aluno') {
                document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
                    btn.style.display = 'none';
                });
            }
        } catch { }

        const iframe = document.getElementById('iframe-aluno');
        if (iframe && iframe.dataset.ccThemeBound !== '1') {
            iframe.dataset.ccThemeBound = '1';
            iframe.addEventListener('load', () => {
                propagarParaIframe(lerTemaSalvo());
            });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', inicializar);
    } else {
        inicializar();
    }

    window.CodeCheckTheme = {
        getTheme: () => (document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'),
        setTheme: (tema) => aplicarTema(tema, { persistir: true, propagar: true }),
        toggle: alternarTema,
        sincronizarUI: (tema) => atualizarBotoes(tema === 'dark' ? 'dark' : 'light')
    };
})();
