var app = {};

// ---------------------------------------------------------------------------
// Roteamento por loja — MARCO 3
// Primeiros segmentos da URL que NUNCA são slug de loja (pastas do cliente,
// do painel e prefixos das rotas da API).
// ---------------------------------------------------------------------------
var SEGMENTOS_RESERVADOS_LOJA = {
    painel: 1, public: 1, css: 1, js: 1, img: 1, fonts: 1,
    api: 1, categoria: 1, produto: 1, empresa: 1, pedido: 1,
    entrega: 1, formapagamento: 1, opcional: 1, lojas: 1,
    login: 1, recuperacao: 1, faturamento: 1, horario: 1,
    taxaentrega: 1, taxaentregatipo: 1, imagem: 1, image: 1,
    admin: 1, check: 1, 'recuperar-senha': 1, 'redefinir-senha': 1,
    privacidade: 1, termos: 1
};

var SLUG_LOJA_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

app.event = {

    /* validar se empresa esta aberta */
    init: (home = false) => {

        app.method.ajustarLinksLoja();
        app.method.validarEmpresaAberta(home);

    }

}

app.method = {

    // centraliza as chamadas de get
    get: (url, callbackSuccess, callbackError, login = false) => {

        try {
            if (app.method.validaToken(login)) {

                let xhr = new XMLHttpRequest();
                xhr.open('GET', app.method.urlComLoja(url));
                xhr.setRequestHeader("Content-Type", 'application/json;charset=utf-8');
                xhr.setRequestHeader("Authorization", app.method.obterValorSessao('token'));

                xhr.onreadystatechange = function () {

                    if (this.readyState == 4) {

                        if (this.status == 200) {
                            return callbackSuccess(JSON.parse(xhr.responseText))
                        }
                        else {

                            // se o retorno for não autorizado, redireciona o usuário para o login
                            if (xhr.status == 401) app.method.logout();

                            return callbackError(xhr.responseText);
                        }

                    }

                }

                xhr.send();

            }
        }
        catch (ex) {
            return callbackError(ex);
        }

    },

    // centraliza as chamadas de post
    post: (url, dados, callbackSuccess, callbackError, login = false) => {

        try {
            if (app.method.validaToken(login)) {

                let xhr = new XMLHttpRequest();
                xhr.open('POST', app.method.urlComLoja(url));
                xhr.setRequestHeader("Content-Type", 'application/json;charset=utf-8');
                xhr.setRequestHeader("Authorization", app.method.obterValorSessao('token'));

                xhr.onreadystatechange = function () {

                    if (this.readyState == 4) {

                        if (this.status == 200) {
                            return callbackSuccess(JSON.parse(xhr.responseText))
                        }
                        else {

                            // se o retorno for não autorizado, redireciona o usuário para o login
                            if (xhr.status == 401) app.method.logout();

                            return callbackError(xhr.responseText);
                        }

                    }

                }

                xhr.send(dados);

            }
        }
        catch (ex) {
            return callbackError(ex);
        }

    },

    // centraliza as chamadas de delete (sem corpo)
    delete: (url, callbackSuccess, callbackError, login = false) => {

        try {
            if (app.method.validaToken(login)) {

                let xhr = new XMLHttpRequest();
                xhr.open('DELETE', app.method.urlComLoja(url));
                xhr.setRequestHeader("Content-Type", 'application/json;charset=utf-8');
                xhr.setRequestHeader("Authorization", app.method.obterValorSessao('token'));

                xhr.onreadystatechange = function () {

                    if (this.readyState == 4) {

                        if (this.status == 200) {
                            return callbackSuccess(JSON.parse(xhr.responseText))
                        }
                        else {

                            // se o retorno for não autorizado, redireciona o usuário para o login
                            if (xhr.status == 401) app.method.logout();

                            return callbackError(xhr.responseText);
                        }

                    }

                }

                xhr.send();

            }
        }
        catch (ex) {
            return callbackError(ex);
        }

    },

    // centraliza as chamadas de post
    upload: (url, dados, callbackSuccess, callbackError, login = false) => {

        try {
            if (app.method.validaToken(login)) {

                // document.querySelector.ajax({
                //     url: url,
                //     method: 'POST',
                //     processData: false,
                //     contentType: false,
                //     data: dados,
                //     mimeType: 'multipart/form-data',
                //     async: true,
                //     crossDomain: true,
                //     beforeSend: (request) => { request.setRequestHeader("authorization", app.method.obterValorSessao('token')); },
                //     success: (response) => callbackSuccess(JSON.parse(response)),
                //     error: (xhr, ajaxOptions, error) => {

                //         // se o retorno for não autorizado, redireciona o usuário para o login
                //         if (xhr.status == 401) app.method.logout();

                //         callbackError(xhr, ajaxOptions, error)
                //     },
                // });

                let xhr = new XMLHttpRequest();
                xhr.open('POST', url, true);
                xhr.setRequestHeader("Mime-Type", 'multipart/form-data');
                xhr.setRequestHeader("Authorization", app.method.obterValorSessao('token'));

                xhr.onreadystatechange = function () {

                    if (this.readyState == 4) {

                        if (this.status == 200) {
                            return callbackSuccess(JSON.parse(xhr.responseText))
                        }
                        else {

                            // se o retorno for não autorizado, redireciona o usuário para o login
                            if (xhr.status == 401) app.method.logout();

                            return callbackError(xhr.responseText);
                        }

                    }

                }

                xhr.send(dados);

            }
        }
        catch (ex) {
            return callbackError(ex);
        }

    },

    // slug da loja da página atual (MARCO 3 — roteamento por loja).
    // Fontes, nesta ordem:
    //   1. primeiro segmento da URL, quando a página está sob /<slug>/...
    //      (o slug é guardado na sessão para a navegação seguinte);
    //   2. slug guardado na sessão — para páginas na raiz alcançadas de
    //      dentro de uma loja (ex.: pedido.html após finalizar o pedido,
    //      que o carrinho abre como '/pedido.html');
    //   3. sem slug = Konoha (comportamento atual, nada muda).
    // A raiz (/) e /index.html são a Konoha: limpam o slug guardado, para
    // uma visita anterior a outra loja não contaminar a loja padrão.
    obterLojaSlug: () => {
        try {
            var caminho = window.location.pathname;
            var partes = caminho.split('/').filter(function (p) { return p.length > 0; });
            var primeiro = (partes[0] || '').toLowerCase();

            if (caminho === '/' || (partes.length === 1 && primeiro === 'index.html')) {
                try { sessionStorage.removeItem('lojaSlug'); } catch (e) {}
                return null;
            }

            if (SLUG_LOJA_VALIDO.test(primeiro) && !SEGMENTOS_RESERVADOS_LOJA[primeiro]) {
                try { sessionStorage.setItem('lojaSlug', primeiro); } catch (e) {}
                return primeiro;
            }

            var salvo = null;
            try { salvo = sessionStorage.getItem('lojaSlug'); } catch (e) {}
            if (salvo && SLUG_LOJA_VALIDO.test(salvo)) return salvo;
        } catch (e) {}
        return null;
    },

    // acrescenta ?loja=<slug> a uma chamada pública quando se está numa
    // loja (o servidor resolve a loja via resolverLojaPublica antes do
    // controller). Na raiz (Konoha) não acrescenta nada. Não marca
    // chamadas do painel (o token já identifica a loja) nem URLs que já
    // trazem o parâmetro.
    urlComLoja: (url) => {
        try {
            if (typeof url !== 'string' || url.charAt(0) !== '/') return url;
            if (url.indexOf('loja=') !== -1) return url;
            if (window.location.pathname.indexOf('/painel/') === 0) return url;
            var slug = app.method.obterLojaSlug();
            if (!slug) return url;
            return url + (url.indexOf('?') !== -1 ? '&' : '?') + 'loja=' + encodeURIComponent(slug);
        } catch (e) {
            return url;
        }
    },

    // URL de uma página do cliente DENTRO da loja atual. Sob /<slug>/ (ou
    // numa página da raiz alcançada de dentro da loja, com o slug salvo
    // na sessão), a navegação continua na mesma loja; na raiz da Konoha,
    // mantém os caminhos absolutos de sempre (/index.html etc.).
    // Sem isto, redirects como '/index.html' jogavam o cliente de
    // qualquer loja para a Konoha e limpavam o contexto da loja.
    urlPaginaLoja: (pagina) => {
        var slug = app.method.obterLojaSlug();
        return slug ? '/' + slug + '/' + pagina : '/' + pagina;
    },

    // Reescreve os links relativos das páginas do cliente (menu
    // inferior, botão voltar etc.) para dentro da loja atual. Sob
    // /<slug>/ eles já resolvem certo e a reescrita é equivalente;
    // numa página da raiz alcançada de dentro de uma loja (slug salvo
    // na sessão), impede que o link caia na Konoha. Na raiz da Konoha
    // e no painel, nada muda.
    ajustarLinksLoja: () => {
        try {
            if (window.location.pathname.indexOf('/painel/') === 0) return;
            var slug = app.method.obterLojaSlug();
            if (!slug) return;
            document.querySelectorAll('a[href]').forEach(function (a) {
                var href = a.getAttribute('href') || '';
                var m = href.match(/^(?:\.\/)?(index|carrinho|pedido|item|sobre)\.html([?#].*)?$/);
                if (m) a.setAttribute('href', '/' + slug + '/' + m[1] + '.html' + (m[2] || ''));
            });
        } catch (e) {}
    },

    // Chave da loja atual para o carrinho: o slug, ou 'konoha' na raiz.
    obterChaveLojaAtual: () => {
        return app.method.obterLojaSlug() || 'konoha';
    },

    // O carrinho pertence à loja atual? Carrinhos antigos (sem o campo
    // `loja`, gravados antes desta correção) são tratados como da loja
    // atual — não há como saber a origem deles.
    carrinhoEhDaLojaAtual: (cart) => {
        if (!cart || !cart.loja) return true;
        return cart.loja === app.method.obterChaveLojaAtual();
    },

    // Carrinho com itens de OUTRA loja: limpa e avisa, em vez de deixar
    // o checkout quebrar no servidor (produto de outra loja é recusado).
    // Retorna true se limpou.
    limparCarrinhoSeOutraLoja: (avisar = true) => {
        try {
            var bruto = app.method.obterValorSessao('cart');
            if (bruto == undefined) return false;
            var cart = JSON.parse(bruto);
            if (!cart || !Array.isArray(cart.itens) || cart.itens.length === 0) return false;
            if (app.method.carrinhoEhDaLojaAtual(cart)) return false;
            localStorage.removeItem('cart');
            if (avisar) {
                app.method.mensagem('Seu carrinho era de outra loja e foi limpo. Adicione os itens desta loja para continuar.');
            }
            return true;
        } catch (e) {
            return false;
        }
    },

    // método para validar se o token existe. É chamado em todas as requisições internas
    validaToken: (login = false) => {

        var tokenAtual = app.method.obterValorSessao('token');

        if ((tokenAtual == undefined || tokenAtual == null || tokenAtual == "" || tokenAtual == 'null') && !login) {
            window.location.href = '/painel/login.html';
            return false;
        }

        return true;
    },

    // grava o token no localstorage
    gravarValorSessao: (valor, local) => {
        localStorage[local] = valor;
    },

    // retorna o token atual
    obterValorSessao: (local) => {

        // Valores Sessão -> [token] [nomeUsuario]
        return localStorage[local];

    },

    // Histórico "Meus pedidos" (2026-12-08): lista no localStorage
    // com os pedidos feitos neste aparelho — { idpedido, data (ISO
    // da hora local do aparelho no momento do pedido), telefone
    // (só dígitos), loja (slug/chave da loja do pedido) e
    // codigo_retirada (o código devolvido pelo POST /pedido, só
    // retirada) } — no máx. 10, mais recentes primeiro. Salvo
    // sempre, sem descartar por data (desde 2026-12-08): a
    // página de acompanhamento lista os pedidos antigos junto
    // com os de hoje. A loja gravada desde 2026-12-11 impede que
    // pedido de uma loja apareça na lista de outra no mesmo
    // aparelho; entradas antigas sem `loja` continuam aceitas e
    // só aparecem se o servidor confirmar o pedido NESTA loja.
    lerHistoricoPedidos: () => {
        try {
            let lista = JSON.parse(app.method.obterValorSessao('meus_pedidos') || '[]');
            return Array.isArray(lista) ? lista : [];
        } catch (e) {
            return [];
        }
    },

    gravarHistoricoPedidos: (lista) => {
        app.method.gravarValorSessao(JSON.stringify((lista || []).slice(0, 10)), 'meus_pedidos');
    },

    // O registro (histórico/pedido salvo) pertence à loja atual?
    // Sem `loja` gravada (formato antigo) não dá para saber: aceita
    // como legado e deixa o servidor confirmar pela loja da URL.
    registroEhDaLojaAtual: (registro) => {
        if (!registro || !registro.loja) return true;
        return String(registro.loja).toLowerCase() === app.method.obterChaveLojaAtual();
    },

    // acrescenta um pedido ao histórico, sem duplicar o id.
    registrarPedidoHistorico: (idpedido, telefone, loja, codigoRetirada) => {
        try {
            let historico = app.method.lerHistoricoPedidos();
            historico.unshift({
                idpedido: idpedido,
                data: new Date().toISOString(),
                telefone: (telefone || '').replace(/\D/g, ''),
                loja: loja || app.method.obterChaveLojaAtual(),
                codigo_retirada: codigoRetirada || null
            });
            let vistos = {};
            historico = historico.filter((e) => {
                if (!e || e.idpedido == null) return false;
                let id = Number(e.idpedido);
                if (vistos[id]) return false;
                vistos[id] = true;
                return true;
            });
            app.method.gravarHistoricoPedidos(historico);
        } catch (e) {
            console.log('meus_pedidos', e);
        }
    },

    // remove uma sessao 
    removerSessao: (local) => {
        localStorage.removeItem(local);
    },

    // método que limpa toda o localStorage e redireciona para o login
    logout: () => {
        localStorage.clear();
        window.location.href = '/painel/login.html';
    },

    // menu lateral no celular/tablet: abre e fecha a gaveta
    alternarMenuMobile: () => {
        var menu = document.querySelector('.menu-left');
        var fundo = document.querySelector('.menu-backdrop');
        if (menu) menu.classList.toggle('aberto');
        if (fundo) fundo.classList.toggle('ativo');
        document.body.classList.toggle('menu-aberto');
    },

    // fecha a gaveta do menu (fundo escuro)
    fecharMenuMobile: () => {
        var menu = document.querySelector('.menu-left');
        var fundo = document.querySelector('.menu-backdrop');
        if (menu) menu.classList.remove('aberto');
        if (fundo) fundo.classList.remove('ativo');
        document.body.classList.remove('menu-aberto');
    },

    // menu suspenso do perfil no topo: abre/fecha
    alternarMenuPerfil: (event) => {
        if (event) event.stopPropagation();
        var menu = document.querySelector('.topo-menu-perfil');
        var botao = document.querySelector('.topo-avatar');
        if (!menu) return;
        var aberto = menu.classList.toggle('aberto');
        if (botao) botao.setAttribute('aria-expanded', aberto ? 'true' : 'false');
    },

    // fecha o menu suspenso do perfil
    fecharMenuPerfil: () => {
        var menu = document.querySelector('.topo-menu-perfil');
        var botao = document.querySelector('.topo-avatar');
        if (menu) menu.classList.remove('aberto');
        if (botao) botao.setAttribute('aria-expanded', 'false');
    },

    // Fade nas fileiras de abas do painel (correção 3 de 3, 2026-12-08).
    // As fileiras .menus-pedido / .menus-config escondem a barra de
    // rolagem; sem nenhum sinal, a aba cortada na borda parecia um erro.
    // O CSS (brand.css, seção 20) desenha o fade com máscara; aqui só
    // ligamos as classes .fade-esquerda / .fade-direita conforme a
    // rolagem — e só quando a fileira TEM overflow (scrollWidth maior
    // que clientWidth). Sem overflow, nenhuma classe e nenhum fade.
    // Chamado na carga, no scroll de cada fileira e no resize (ver o
    // bloco no fim deste arquivo).
    atualizarFadeAbas: () => {
        try {
            var fileiras = document.querySelectorAll('.menus-pedido, .menus-config');
            for (var i = 0; i < fileiras.length; i++) {
                var f = fileiras[i];
                var temOverflow = f.scrollWidth > f.clientWidth + 1;
                var noInicio = f.scrollLeft <= 1;
                var noFim = f.scrollLeft + f.clientWidth >= f.scrollWidth - 1;
                f.classList.toggle('fade-direita', temOverflow && !noFim);
                f.classList.toggle('fade-esquerda', temOverflow && !noInicio);
            }
        } catch (e) {}
    },

    // ------------------------------------------------------------------
    // Indicador de pedido novo (2026-12-08)
    //
    // O usuário pediu um sinal visível em QUALQUER página do painel
    // quando chega um pedido novo, sem precisar estar na aba Pedidos:
    // uma bolinha com contador no cabeçalho (ao lado do hambúrguer)
    // + um selo no item "Pedidos" da gaveta + um toast ao chegar.
    //
    // O que conta como "novo": pedidos pendentes que chegaram desde
    // a última vez que ele abriu a aba Pedidos. A referência vive no
    // localStorage (chave konoha_pendentes_vistos) e é atualizada
    // pela aba Pedidos (pedidos.js, carregarTotais). A verificação
    // usa GET /pedido/painel/1 (mesmo endpoint do resumo da home e
    // da lista de pedidos) e NUNCA recarrega a página nem redesenha
    // listas — só atualiza bolinha/selo e dispara o toast.
    //
    // Tudo aqui é injeção via JS: nenhum HTML do painel foi editado.
    // Se o ponto de ancoragem não existir na página, falha
    // silenciosamente (try/catch em cada método).
    // ------------------------------------------------------------------

    // Estado do monitor (só em memória; a referência de vistos é o
    // único dado persistido, no localStorage).
    monitorPedidoNovo: {
        intervaloId: null,   // id do setInterval de 30s (null = parado)
        novosAnterior: null, // contagem de novos da verificação anterior
        emAndamento: false,  // evita duas verificações sobrepostas
        audioContexto: null, // AudioContext do som (criado no 1º gesto)
        audioDesbloqueado: false, // true após o 1º gesto do usuário
        listenerAudioRegistrado: false // evita registrar o gesto 2x
    },

    // Indica se esta página é do painel logado: existe o botão do
    // menu mobile (só as páginas do painel logado o têm — login,
    // esqueci-senha e redefinir-senha não têm, e o cardápio do
    // cliente também não) e há token válido na sessão. O polling de
    // pedidos novos só roda aqui.
    painelLogado: () => {
        try {
            if (!document.querySelector('.btn-menu-mobile')) return false;
            var token = app.method.obterValorSessao('token');
            return !(token == undefined || token == null || token == "" || token == 'null');
        } catch (e) {
            return false;
        }
    },

    // Indica se a página atual é a aba Pedidos. Lá a própria lista
    // já mostra o pedido (atualiza a cada 10s) e o pedidos.js cuida
    // da referência de vistos — o monitor não roda nessa página.
    estaNaAbaPedidos: () => {
        try {
            return window.location.pathname.toLowerCase().indexOf('/painel/pedidos.html') !== -1;
        } catch (e) {
            return false;
        }
    },

    // Lê a referência de pendentes vistos (número) ou null na
    // primeira vez (sem referência salva).
    lerPedidosVistos: () => {
        try {
            var v = localStorage.getItem('konoha_pendentes_vistos');
            if (v === null || v === undefined || v === '') return null;
            var n = parseInt(v, 10);
            return (Number.isFinite(n) && n >= 0) ? n : null;
        } catch (e) {
            return null;
        }
    },

    // Grava a referência de pendentes vistos.
    gravarPedidosVistos: (quantidade) => {
        try {
            localStorage.setItem('konoha_pendentes_vistos', String(Math.max(0, Number(quantidade) || 0)));
        } catch (e) {}
    },

    // Chamado pela aba Pedidos (pedidos.js, carregarTotais): o
    // usuário está vendo os pendentes, então a referência vira a
    // contagem atual e a bolinha some na hora.
    marcarPedidosVistos: (pendentes) => {
        try {
            app.method.gravarPedidosVistos(pendentes);
            app.method.atualizarIndicadorPedidoNovo(0);
        } catch (e) {}
    },

    // Cria (se ainda não existir) e atualiza a bolinha do cabeçalho
    // e o selo da gaveta com a contagem de pedidos novos. Com 0,
    // remove os dois. Acima de 99 mostra "99+".
    atualizarIndicadorPedidoNovo: (novos) => {
        try {
            novos = Math.max(0, Number(novos) || 0);
            var rotulo = novos > 99 ? '99+' : String(novos);

            // --- bolinha no cabeçalho, logo depois do hambúrguer ---
            // <a> para ./pedidos.html. O botão some no computador
            // (painel.css: display none a partir de 992px), mas a
            // bolinha fica: ela é irmã do botão, não filha dele.
            var botaoMenu = document.querySelector('.btn-menu-mobile');
            var bolinha = document.querySelector('#alerta-pedido-novo');
            if (novos > 0 && botaoMenu) {
                if (!bolinha) {
                    bolinha = document.createElement('a');
                    bolinha.id = 'alerta-pedido-novo';
                    bolinha.href = './pedidos.html';
                    bolinha.className = 'alerta-pedido-novo';
                    botaoMenu.parentNode.insertBefore(bolinha, botaoMenu.nextSibling);
                }
                bolinha.textContent = rotulo;
                bolinha.setAttribute('aria-label', 'Ver ' + novos + (novos === 1 ? ' pedido novo' : ' pedidos novos'));
            } else if (bolinha) {
                bolinha.remove();
            }

            // --- selo no item "Pedidos" da gaveta ---
            var itemPedidos = document.querySelector('.menu-item[href$="pedidos.html"]');
            var selo = document.querySelector('#selo-pedido-novo');
            if (novos > 0 && itemPedidos) {
                if (!selo) {
                    selo = document.createElement('span');
                    selo.id = 'selo-pedido-novo';
                    selo.className = 'selo-pedido-novo';
                    itemPedidos.appendChild(selo);
                }
                selo.textContent = rotulo;
            } else if (selo) {
                selo.remove();
            }
        } catch (e) {}
    },

    // ------------------------------------------------------------------
    // Som de alerta de pedido novo (2026-12-08) — Web Audio API, sem
    // arquivo de áudio. Toca 3 bipes curtos (880 Hz, seno, ~0,15 s
    // cada) no mesmo instante em que o toast de pedido novo dispara
    // (verificarPedidosNovos, quando `subiu` é true).
    //
    // Regras:
    // - Navegadores bloqueiam áudio antes de interação do usuário:
    //   o AudioContext só é criado/liberado no primeiro gesto
    //   (pointerdown/keydown, once) e o som só toca depois disso.
    // - Nunca toca na primeira visita (referência sendo
    //   inicializada) nem na inicialização do monitor — só quando
    //   um pedido NOVO é detectado (tocarSomPedidoNovo só é chamado
    //   no ponto do `subiu`).
    // - Não toca com a aba oculta (check de document.hidden no
    //   momento do disparo; o polling já pausa com a aba oculta e
    //   a verificação imediata na volta roda com a aba visível,
    //   então ali pode tocar).
    // - Botão mudo/ligar injetado no topo do painel (antes do
    //   hambúrguer, visível mesmo sem pedidos novos), com estado
    //   persistido em localStorage (konoha_som_pedido_novo:
    //   'on' | 'off', padrão 'on').
    // - Tudo dentro de try/catch: se Web Audio não existir ou
    //   falhar, monitor, bolinha e toast continuam funcionando.
    // ------------------------------------------------------------------

    // Som ligado? Padrão LIGADO; só 'off' explícito desliga.
    somPedidoNovoLigado: () => {
        try {
            return localStorage.getItem('konoha_som_pedido_novo') !== 'off';
        } catch (e) {
            return true;
        }
    },

    // Persiste a preferência de som ('on' | 'off').
    gravarSomPedidoNovo: (ligado) => {
        try {
            localStorage.setItem('konoha_som_pedido_novo', ligado ? 'on' : 'off');
        } catch (e) {}
    },

    // Cria (na primeira vez) e libera o AudioContext. Chamado no
    // primeiro gesto do usuário — sem gesto, o navegador mantém o
    // contexto suspenso e o som não toca.
    desbloquearAudioPedidoNovo: () => {
        try {
            var estado = app.method.monitorPedidoNovo;
            if (estado.audioDesbloqueado) return;
            var AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            if (!estado.audioContexto) estado.audioContexto = new AC();
            var ctx = estado.audioContexto;
            if (ctx.state === 'suspended') {
                var p = ctx.resume();
                if (p && typeof p.catch === 'function') p.catch(function () {});
            }
            estado.audioDesbloqueado = true;
        } catch (e) {}
    },

    // Registra o desbloqueio no primeiro gesto (pointerdown ou
    // keydown, uma única vez). Só no painel logado — chamado por
    // iniciarMonitorPedidoNovo, depois dos gates do monitor.
    registrarDesbloqueioAudio: () => {
        try {
            var estado = app.method.monitorPedidoNovo;
            if (estado.listenerAudioRegistrado) return;
            estado.listenerAudioRegistrado = true;
            var desbloquear = function () { app.method.desbloquearAudioPedidoNovo(); };
            document.addEventListener('pointerdown', desbloquear, { once: true });
            document.addEventListener('keydown', desbloquear, { once: true });
        } catch (e) {}
    },

    // Toca os 3 bipes do alerta. Só chamada no ponto do `subiu`.
    // Condições para tocar: som ligado, aba visível e áudio já
    // desbloqueado por gesto do usuário. Falha silenciosa.
    // Para teste/QA: a cada toque, incrementa o contador
    // window.__konohaSomPedidosTocados e dispara o evento
    // 'konoha-som-pedido-novo' — sem interferir no som real.
    tocarSomPedidoNovo: () => {
        try {
            if (!app.method.somPedidoNovoLigado()) return;
            if (document.hidden) return;
            var estado = app.method.monitorPedidoNovo;
            if (!estado.audioDesbloqueado || !estado.audioContexto) return;
            var ctx = estado.audioContexto;
            if (ctx.state === 'suspended') return;
            var agora = ctx.currentTime;
            for (var i = 0; i < 3; i++) {
                var osc = ctx.createOscillator();
                var ganho = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.value = 880;
                var inicio = agora + i * 0.22;
                ganho.gain.setValueAtTime(0.0001, inicio);
                ganho.gain.exponentialRampToValueAtTime(0.25, inicio + 0.02);
                ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.15);
                osc.connect(ganho);
                ganho.connect(ctx.destination);
                osc.start(inicio);
                osc.stop(inicio + 0.16);
            }
            try {
                window.__konohaSomPedidosTocados = (window.__konohaSomPedidosTocados || 0) + 1;
                window.dispatchEvent(new CustomEvent('konoha-som-pedido-novo'));
            } catch (e2) {}
        } catch (e) {}
    },

    // Botão mudo/ligar do som de pedido novo. Dentro do menu
    // lateral (último item, depois dos links): discreto, só
    // aparece no celular quando o hambúrguer abre o menu; no
    // computador fica no fim da barra lateral. Ícone SVG inline
    // de alto-falante (ligado / mudo) + rótulo — sem emoji.
    // Só no painel logado (mesmo gate do monitor).
    criarBotaoSomPedidoNovo: () => {
        try {
            if (!app.method.painelLogado()) return;
            if (document.querySelector('#botao-som-pedido-novo')) return;
            var menuLeft = document.querySelector('.menu-left');
            if (!menuLeft) return;
            var botao = document.createElement('button');
            botao.type = 'button';
            botao.id = 'botao-som-pedido-novo';
            botao.className = 'botao-som-pedido-novo';
            botao.addEventListener('click', function () {
                app.method.alternarSomPedidoNovo();
            });
            menuLeft.appendChild(botao);
            app.method.atualizarBotaoSomPedidoNovo();
        } catch (e) {}
    },

    // Atualiza ícone, rótulos e estado do botão conforme a
    // preferência salva (ligado = alto-falante com ondas; mudo =
    // alto-falante com X, em cinza).
    atualizarBotaoSomPedidoNovo: () => {
        try {
            var botao = document.querySelector('#botao-som-pedido-novo');
            if (!botao) return;
            var ligado = app.method.somPedidoNovoLigado();
            botao.classList.toggle('mudo', !ligado);
            botao.setAttribute('aria-pressed', ligado ? 'true' : 'false');
            botao.setAttribute('aria-label', ligado
                ? 'Som de pedido novo ligado — clicar para silenciar'
                : 'Som de pedido novo silenciado — clicar para ligar');
            botao.title = ligado ? 'Som de pedido novo: ligado' : 'Som de pedido novo: silenciado';
            var icone = ligado
                ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z" fill="currentColor" stroke="none"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>'
                : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z" fill="currentColor" stroke="none"/><line x1="16" y1="9" x2="22" y2="15"/><line x1="22" y1="9" x2="16" y2="15"/></svg>';
            botao.innerHTML = icone + '<span>Som de pedidos</span>';
        } catch (e) {}
    },

    // Inverte a preferência de som e atualiza o botão na hora.
    alternarSomPedidoNovo: () => {
        try {
            var ligado = !app.method.somPedidoNovoLigado();
            app.method.gravarSomPedidoNovo(ligado);
            app.method.atualizarBotaoSomPedidoNovo();
        } catch (e) {}
    },

    // Uma verificação: busca os totais e atualiza bolinha/selo; se
    // a contagem de novos SUBIU desde a verificação anterior, avisa
    // com o toast padrão (brasa, clicável para Pedidos).
    verificarPedidosNovos: () => {
        var estado = app.method.monitorPedidoNovo;
        if (estado.emAndamento) return;
        if (!app.method.painelLogado()) return;
        estado.emAndamento = true;

        app.method.get('/pedido/painel/1',
            (response) => {
                estado.emAndamento = false;
                try {
                    if (!response || response.status === 'error' || !response.totais) return;
                    var pendentes = Number(response.totais.pendente) || 0;

                    var vistos = app.method.lerPedidosVistos();
                    if (vistos === null) {
                        // Primeira vez: inicializa a referência com a
                        // contagem atual — pedidos antigos não geram
                        // bolinha, só o que chegar depois da ativação.
                        app.method.gravarPedidosVistos(pendentes);
                        estado.novosAnterior = 0;
                        app.method.atualizarIndicadorPedidoNovo(0);
                        return;
                    }

                    if (pendentes < vistos) {
                        // Pendentes caíram (pedido atendido em outro
                        // aparelho): sincroniza a referência para a
                        // bolinha não ficar presa.
                        app.method.gravarPedidosVistos(pendentes);
                        vistos = pendentes;
                    }

                    var novos = Math.max(0, pendentes - vistos);
                    var subiu = estado.novosAnterior !== null && novos > estado.novosAnterior;
                    estado.novosAnterior = novos;
                    app.method.atualizarIndicadorPedidoNovo(novos);

                    if (subiu) {
                        var texto = novos === 1
                            ? 'Novo pedido recebido!'
                            : novos + ' novos pedidos recebidos!';
                        // Som junto com o toast (mesmo instante).
                        app.method.tocarSomPedidoNovo();
                        app.method.mensagem(texto, 'brasa', 6000, function () {
                            window.location.href = './pedidos.html';
                        });
                    }
                } catch (e) {}
            },
            () => { estado.emAndamento = false; }
        );
    },

    // Liga o monitor de pedidos novos: verificação imediata + a
    // cada 30 segundos. Pausa com a aba oculta (visibilitychange)
    // e verifica de novo na volta. Só roda no painel logado e
    // fora da aba Pedidos (ver estaNaAbaPedidos).
    iniciarMonitorPedidoNovo: () => {
        try {
            if (!app.method.painelLogado()) return;
            if (app.method.estaNaAbaPedidos()) return;
            var estado = app.method.monitorPedidoNovo;

            // Botão mudo/ligar + desbloqueio de áudio no 1º gesto:
            // mesmo gate do monitor (painel logado, fora de Pedidos).
            app.method.criarBotaoSomPedidoNovo();
            app.method.registrarDesbloqueioAudio();

            if (estado.intervaloId !== null) return;

            var iniciarIntervalo = function () {
                if (estado.intervaloId !== null) return;
                estado.intervaloId = setInterval(app.method.verificarPedidosNovos, 30000);
            };
            var pararIntervalo = function () {
                if (estado.intervaloId !== null) {
                    clearInterval(estado.intervaloId);
                    estado.intervaloId = null;
                }
            };

            document.addEventListener('visibilitychange', function () {
                if (document.hidden) {
                    pararIntervalo();
                } else {
                    app.method.verificarPedidosNovos();
                    iniciarIntervalo();
                }
            });

            app.method.verificarPedidosNovos();
            iniciarIntervalo();
        } catch (e) {}
    },

    // método genérico para mensagens
    // aoClicar (opcional): função chamada ao clicar no toast — ex.:
    // o aviso de pedido novo leva para a aba Pedidos.
    mensagem: (texto, cor = 'red', tempo = 3500, aoClicar) => {

        let container = document.querySelector('#container-mensagens');

        // Sem o contêiner na página, não há onde exibir (não quebra nada).
        if (!container) return;

        // Travar até 3 mensagens
        if (container.childElementCount === 3) {
            return;
        }

        let id = Math.floor(Date.now() * Math.random()).toString();

        let msg = `<div id="msg-${id}" class="animated fadeInDown toast ${cor}">${texto}</div>`;

        // insertAdjacentHTML (e não innerHTML +=): acrescenta sem
        // recriar os toasts que já estão na tela — com innerHTML +=
        // os listeners de clique dos toasts anteriores se perderiam.
        container.insertAdjacentHTML('beforeend', msg);

        // Toast clicável: cursor de link + ação ao clicar.
        if (typeof aoClicar === 'function') {
            var elToast = document.querySelector(`#msg-${id}`);
            if (elToast) {
                elToast.classList.add('toast-clicavel');
                elToast.addEventListener('click', aoClicar);
            }
        }

        setTimeout(() => {
            document.querySelector(`#msg-${id}`).classList.remove('fadeInDown');
            document.querySelector(`#msg-${id}`).classList.add('fadeOutUp');
            setTimeout(() => {
                document.querySelector(`#msg-${id}`).remove();
            }, 800);
        }, tempo);

    },

    // método que exibe o loader
    loading: (running = false) => {

        if (running) {
            document.querySelector(".loader-full").classList.remove('hidden');
        }
        else {
            document.querySelector(".loader-full").classList.add('hidden');
        }

    },

    // valida se a empresa está aberta
   /*  validarEmpresaAberta: (home = false) => {

        app.method.loading(true);

        app.method.get('/empresa/open',
            (response) => {

                app.method.loading(false);

                // Se estiver na tela principal do cardápio
                if (home) {
                    document.querySelector(".status-open").classList.remove('hidden');
                }

                if (response.status == "error") {

                    // Altera o label de Aberto/Fechado (se estiver na tela principal do cardápio)
                    if (home) {
                        document.querySelector(".status-open").classList.add('closed');
                        document.querySelector("#lblLojaAberta").innerText = 'Fechado';
                    }

                    // Exibe o menu de loja fechada
                    document.querySelector("#menu-bottom").remove();
                    document.querySelector("#menu-bottom-closed").classList.remove('hidden');
                    return;
                }

                // Se estiver na tela principal do cardápio
                if (home) {
                    document.querySelector(".status-open").classList.remove('closed');
                    document.querySelector("#lblLojaAberta").innerText = 'Aberto';
                }

                document.querySelector("#menu-bottom").classList.remove('hidden');
                document.querySelector("#menu-bottom-closed").remove();

            },
            (xhr, ajaxOptions, error) => {
                console.log('xhr', xhr)
                console.log('ajaxOptions', ajaxOptions)
                console.log('error', error)
            }, true
        )

    }, */


    validarEmpresaAberta: (home = false) => {

    // FIX 2026-12-07: esta verificação roda em segundo plano e NÃO segura
    // mais a tela de loading. Ela só atualiza o selo Aberto/Fechado e o
    // menu inferior quando responde. Antes, o loader ficava na tela até o
    // /api/horario responder — e essa chamada vai ao banco, então com o
    // banco acordando a tela de loading durava segundos mesmo com o
    // cardápio já carregado. O loader agora é controlado só pela carga
    // dos dados de cada página (ex.: /categoria + /produto no index).

    // ✅ MUDANÇA 1: Troca /empresa/open por /api/horario
    // ✅ MUDANÇA 2: Remove o parâmetro "true" (não precisa autenticação)
    // ✅ MUDANÇA 3: Usa XMLHttpRequest direto (sem método get que exige token)
    
    try {
        let xhr = new XMLHttpRequest();
        xhr.open('GET', app.method.urlComLoja('/api/horario'));  // ✅ Rota pública nova (+ ?loja= quando sob /<slug>/)
        xhr.setRequestHeader("Content-Type", 'application/json;charset=utf-8');
        // ✅ NÃO adiciona Authorization header!

        xhr.onreadystatechange = function () {
            if (this.readyState == 4) {
                if (this.status == 200) {
                    const response = JSON.parse(xhr.responseText);

                    // Se estiver na tela principal do cardápio
                    if (home) {
                        document.querySelector(".status-open").classList.remove('hidden');
                    }

                    // ✅ MUDANÇA 4: Verifica o campo "aberto" em vez de "status"
                    if (response.status == "error" || !response.aberto) {

                        // Altera o label de Aberto/Fechado
                        if (home) {
                            document.querySelector(".status-open").classList.add('closed');
                            document.querySelector("#lblLojaAberta").innerText = 'Fechado';
                        }

                        // Exibe o menu de loja fechada
                        document.querySelector("#menu-bottom").remove();
                        document.querySelector("#menu-bottom-closed").classList.remove('hidden');
                        return;
                    }

                    // Loja está aberta
                    if (home) {
                        document.querySelector(".status-open").classList.remove('closed');
                        document.querySelector("#lblLojaAberta").innerText = 'Aberto agora';
                    }

                    document.querySelector("#menu-bottom").classList.remove('hidden');
                    document.querySelector("#menu-bottom-closed").remove();

                } else {
                    // Erro na requisição - assume loja fechada
                    if (home) {
                        document.querySelector(".status-open").classList.remove('hidden');
                        document.querySelector(".status-open").classList.add('closed');
                        document.querySelector("#lblLojaAberta").innerText = 'Fechado';
                    }
                    document.querySelector("#menu-bottom").remove();
                    document.querySelector("#menu-bottom-closed").classList.remove('hidden');
                }
            }
        };

        xhr.send();

    } catch (ex) {
        console.error('Erro ao verificar horário:', ex);
    }

},

    // carregar empresa
    carregarDadosEmpresa: () => {
        const get = (k) => app.method.obterValorSessao(k);
        const $ = (sel) => document.querySelector(sel);

        const setText = (sel, txt = '') => { const el = $(sel); if (el) el.innerText = txt; };

        // Nome e e-mail (se os elementos existirem na página atual)
        setText('.nome-empresa', get('Nome') || '');
        setText('.email-empresa', get('Email') || '');

        // Logotipo (menu lateral e topo novo). Se a imagem não existir
        // (404 sem backend, arquivo removido), esconde o <img> em vez de
        // mostrar o ícone de imagem quebrada; o espaço fica reservado
        // pelo CSS (brand.css, seção 19). Em produção a logo existe e
        // aparece normalmente na pastilha branca.
        const logo = get('Logo');
        const logoSrc = logo ? `/public/images/empresa/${logo}` : '/public/images/empresa/default.jpg';
        const setLogo = (sel) => {
            const el = $(sel);
            if (!el || el.tagName !== 'IMG') return;
            el.onerror = () => { el.style.display = 'none'; };
            el.src = logoSrc;
        };
        setLogo('.logo-empresa');
        setLogo('.logo-topo');

        // Troco para (se houver campo/label na tela de pedido)
        // Ex.: <span id="lblTrocoPara"></span> ou <input id="txtTrocoPara">
        const trocoSessao = get('Troco'); // garanta que salvou isso na sessão ao montar o pedido
        const trocoNum = Number(String(trocoSessao ?? '').replace(',', '.'));
        const trocoFmt = Number.isFinite(trocoNum) ? `R$ ${trocoNum.toFixed(2).replace('.', ',')}` : '';

        // Se for label
        setText('#lblTrocoPara', trocoFmt);

        // Se for input (use um dos dois conforme seu HTML)
        const txtTroco = $('#txtTrocoPara');
        if (txtTroco) txtTroco.value = Number.isFinite(trocoNum) ? trocoNum.toFixed(2) : '';
    },


    // cria um id aleatório
    criarGuid: () => {
        return "00000000-0000-0000-0000-000000000000".replace(/[018]/g, c =>
            (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)
        );
    },

}

// Fecha o menu suspenso do perfil ao clicar fora dele ou ao
// pressionar Esc. Registrado uma vez, no carregamento do app.js
// (arquivo compartilhado por todas as páginas do painel).
document.addEventListener('click', function (e) {
    var perfil = document.querySelector('.topo-perfil');
    if (perfil && !perfil.contains(e.target)) app.method.fecharMenuPerfil();
});
document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') app.method.fecharMenuPerfil();
});

// Fade das fileiras de abas (correção 3 de 3, 2026-12-08): atualiza na
// carga inicial, no scroll de cada fileira e no resize da janela.
// O app.js é carregado no fim do <body> em todas as páginas do painel,
// então as fileiras já existem aqui; o DOMContentLoaded cobre o caso
// de o script rodar antes, e o load cobre a troca de largura das
// pílulas quando as fontes web terminam de carregar.
(function atualizarFadeAbasInit() {
    var ligar = function () {
        var fileiras = document.querySelectorAll('.menus-pedido, .menus-config');
        for (var i = 0; i < fileiras.length; i++) {
            fileiras[i].addEventListener('scroll', app.method.atualizarFadeAbas, { passive: true });
        }
        app.method.atualizarFadeAbas();
    };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', ligar);
    } else {
        ligar();
    }
    window.addEventListener('load', app.method.atualizarFadeAbas);
    window.addEventListener('resize', app.method.atualizarFadeAbas);
})();

// Monitor de pedidos novos (2026-12-08): o app.js é carregado no
// fim do <body> em todas as páginas do painel, então o botão do
// menu e a gaveta já existem aqui; o DOMContentLoaded cobre o caso
// de o script rodar antes. O próprio iniciarMonitorPedidoNovo só
// liga o polling no painel logado (fora dele não faz nada).
(function iniciarMonitorPedidoNovoInit() {
    var ligar = function () { app.method.iniciarMonitorPedidoNovo(); };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', ligar);
    } else {
        ligar();
    }
})();

// Ícones Lucide (redesign fase 2, 2026-12-09): converte os
// <i data-lucide="..."> estáticos do painel em SVG. O app.js é
// compartilhado com o cardápio do cliente, onde o Lucide não é
// carregado — por isso o guarda window.lucide (sem ele, não faz nada).
// Os ícones injetados depois pelo JS de cada página chamam
// lucide.createIcons() de novo no fim da sua função de renderização.
(function inicializarIconesLucide() {
    var ligar = function () { if (window.lucide) lucide.createIcons(); };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', ligar);
    } else {
        ligar();
    }
})();
