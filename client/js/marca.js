// Marca por nome (Marco 5, multi-loja) + cor da loja (2026-12-10).
// Aplica o nome da loja resolvida ao <title> da página, expõe os dados
// da loja (nome, WhatsApp) para as outras telas e aplica a cor de
// destaque da loja (--cor-loja) ao tema do cardápio do cliente.
// O tema amarelo continua o padrão: sem cor salva (ou cor inválida),
// nada muda. O painel NÃO passa por aqui e continua amarelo.
//
// Fontes do nome, nesta ordem:
//   Cliente: 1) cache em localStorage (marcaLoja:<slug>) só para o
//   título imediato; 2) o nome que cardapio.js / sobre.js já colocam
//   em #lblNomeEmpresa; 3) GET /empresa (público; a rota já resolve a
//   loja pelo slug) SEMPRE, uma vez por página — nome, WhatsApp e cor
//   finais são os do banco, nunca os do cache.
//   Painel: localStorage["Nome"], gravado no login (painel/js/login.js)
//   e ao salvar os dados da empresa. Sem ele, o título padrão fica.
// O <title> do HTML continua como fallback ("Pizzaria Konoha" /
// "Painel - Pizzaria Konoha") e só é trocado quando o nome chega — por
// isso a Konoha continua exatamente como hoje.
var marca = (function () {
    'use strict';

    var NOME_PADRAO = 'Pizzaria Konoha';
    // Número da Konoha já com o 55 (formato wa.me) — fallback quando a
    // loja resolvida não tem WhatsApp ou os dados ainda não carregaram.
    var WHATSAPP_PADRAO = '5519996042597';
    // Amarelo padrão do cardápio: cor igual a esta NÃO é aplicada
    // (os tokens exatos do amarelo no brand.css continuam valendo).
    var COR_PADRAO = '#F6A91B';
    var HEX_COR = /^#[0-9A-Fa-f]{6}$/;
    var CHAVE_CACHE = 'marcaLoja';

    var tituloOriginal = (typeof document !== 'undefined' && document.title) || NOME_PADRAO;
    var dadosLoja = null;       // { nome, whatsapp, slug } em memória
    var promessaDados = null;   // fetch de /empresa em andamento (só um)
    var apiConsultada = false;  // /empresa já foi chamado nesta página?
    var observandoDom = false;

    function ehPainel() {
        return window.location.pathname.indexOf('/painel/') !== -1;
    }

    // Segmentos que nunca são slug de loja (mesma lista do app.js).
    var SEGMENTOS_RESERVADOS = {
        painel: 1, public: 1, css: 1, js: 1, img: 1, fonts: 1,
        api: 1, categoria: 1, produto: 1, empresa: 1, pedido: 1,
        entrega: 1, formapagamento: 1, opcional: 1, lojas: 1,
        login: 1, recuperacao: 1, faturamento: 1, horario: 1,
        taxaentrega: 1, imagem: 1, privacidade: 1, termos: 1
    };
    var SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

    // Slug da loja — MESMA lógica do app.js (obterLojaSlug), para a
    // marca/cor nunca divergirem das chamadas da API:
    //   1. ?loja=<slug> (transição/links diretos);
    //   2. primeiro segmento do caminho (/<slug>/...), salvo na sessão;
    //   3. slug salvo na sessão — página na raiz alcançada de dentro
    //      de uma loja (carrinho/pedido/item) continua naquela loja;
    //   4. raiz (/) e /index.html são a Konoha: limpam o slug salvo.
    function obterSlugDaUrl() {
        try {
            var params = new URLSearchParams(window.location.search);
            var porQuery = params.get('loja');
            if (porQuery) return String(porQuery).trim().toLowerCase();
        } catch (e) { /* sem URLSearchParams: segue para o caminho */ }
        var caminho = window.location.pathname;
        var partes = caminho.split('/').filter(function (p) { return p.length > 0; });
        var primeiro = (partes[0] || '').toLowerCase();
        if (caminho === '/' || (partes.length === 1 && primeiro === 'index.html')) {
            try { sessionStorage.removeItem('lojaSlug'); } catch (e) {}
            return null;
        }
        if (SLUG_VALIDO.test(primeiro) && !SEGMENTOS_RESERVADOS[primeiro]) {
            try { sessionStorage.setItem('lojaSlug', primeiro); } catch (e) {}
            return primeiro;
        }
        try {
            var salvo = sessionStorage.getItem('lojaSlug');
            if (salvo && SLUG_VALIDO.test(salvo)) return salvo;
        } catch (e) {}
        return null;
    }

    function chaveCache(slug) {
        return CHAVE_CACHE + ':' + (slug || 'konoha');
    }

    function lerCache(slug) {
        try {
            var raw = window.localStorage && localStorage.getItem(chaveCache(slug));
            if (!raw) return null;
            var dados = JSON.parse(raw);
            if (dados && dados.nome) return dados;
        } catch (e) { /* cache inválido: ignora */ }
        return null;
    }

    function salvarCache(dados) {
        try {
            if (window.localStorage) {
                localStorage.setItem(chaveCache(dados.slug), JSON.stringify({
                    nome: dados.nome, whatsapp: dados.whatsapp || null, slug: dados.slug, cor: dados.cor || null
                }));
            }
        } catch (e) { /* sem localStorage: segue sem cache */ }
    }

    // Cor de destaque da loja (2026-12-10): define --cor-loja no
    // <html> e marca data-cor-loja, e o brand.css rederiva os tokens
    // de acento da cor. Só aplica hex #RRGGBB válido e diferente do
    // amarelo padrão. Sem cor, cor inválida ou amarelo: REMOVE a
    // personalização (atributo + propriedade), para o cardápio voltar
    // ao amarelo — sem isso, uma cor anterior (ex.: azul vindo do
    // cache) ficava grudada na tela quando a loja voltava ao amarelo.
    // Também exposta para cardapio.js / sobre.js aplicarem sem esperar
    // o fetch daqui.
    function aplicarCorLoja(cor) {
        try {
            var raiz = document.documentElement;
            if (!raiz) return false;
            var c = String(cor || '').trim();
            if (!HEX_COR.test(c) || c.toUpperCase() === COR_PADRAO) {
                raiz.style.removeProperty('--cor-loja');
                raiz.removeAttribute('data-cor-loja');
                return false;
            }
            raiz.style.setProperty('--cor-loja', c.toUpperCase());
            raiz.setAttribute('data-cor-loja', '');
            return true;
        } catch (e) { /* sem document: segue sem cor */ }
        return false;
    }

    // Nome que cardapio.js / sobre.js já colocaram em #lblNomeEmpresa.
    function obterNomeDoDom() {
        var el = document.querySelector('#lblNomeEmpresa');
        if (!el) return null;
        var nome = (el.textContent || '').trim();
        if (!nome || nome === 'Dados não encontrados') return null;
        return nome;
    }

    function aplicarTitulo(nome) {
        if (!nome) return;
        if (tituloOriginal.indexOf(NOME_PADRAO) !== -1) {
            // Preserva o resto do título ("Esqueci a senha - Painel - ...").
            document.title = tituloOriginal.replace(NOME_PADRAO, nome);
        } else if (ehPainel()) {
            document.title = 'Painel - ' + nome;
        } else {
            document.title = nome;
        }
    }

    // GET /empresa (público, sem token — app.method.get redirecionaria
    // para o login sem token, por isso o XHR direto aqui).
    function buscarDadosLoja(slug) {
        return new Promise(function (resolve) {
            var url = '/empresa' + (slug ? '?loja=' + encodeURIComponent(slug) : '');
            var xhr = new XMLHttpRequest();
            xhr.open('GET', url);
            xhr.setRequestHeader('Content-Type', 'application/json;charset=utf-8');
            xhr.onreadystatechange = function () {
                if (this.readyState !== 4) return;
                if (this.status === 200) {
                    try {
                        var resp = JSON.parse(xhr.responseText);
                        if (resp && resp.status === 'success' && resp.data && resp.data.length > 0) {
                            return resolve({
                                nome: resp.data[0].nome,
                                whatsapp: resp.data[0].whatsapp || null,
                                cor: resp.data[0].cor || null,
                                slug: slug || 'konoha'
                            });
                        }
                    } catch (e) { /* JSON inválido: cai no resolve(null) */ }
                }
                resolve(null);
            };
            xhr.onerror = function () { resolve(null); };
            xhr.send();
        });
    }

    // Devolve os dados da loja (nome + WhatsApp + cor), SEMPRE
    // revalidando na API uma vez por página: o cache local só serve de
    // reserva se a API falhar. Antes, com cache presente, a API nunca
    // era consultada nas páginas sem #lblNomeEmpresa (item, carrinho,
    // pedido) — uma cor antiga em cache (ex.: vermelho de um teste)
    // ficava grudada nessas telas para sempre, mesmo com a loja em
    // outra cor no banco.
    function garantirDadosLoja() {
        if (promessaDados) return promessaDados;
        if (apiConsultada) return Promise.resolve(dadosLoja);
        var slug = obterSlugDaUrl();
        apiConsultada = true;
        promessaDados = buscarDadosLoja(slug).then(function (dados) {
            if (dados && dados.nome) {
                dadosLoja = dados;
                salvarCache(dados);
                aplicarTitulo(dados.nome);
                aplicarCorLoja(dados.cor);
            } else if (dadosLoja) {
                // Sem resposta da API: mantém o cache como reserva,
                // incluindo a cor dele (só agora ela é aplicada).
                aplicarCorLoja(dadosLoja.cor);
            } else {
                // Sem cache e sem API: usa o nome que já estiver no DOM
                // (se houver) e deixa o título padrão — a Konoha continua
                // "Pizzaria Konoha".
                var nomeDom = obterNomeDoDom();
                if (nomeDom) {
                    dadosLoja = { nome: nomeDom, whatsapp: null, slug: slug || 'konoha' };
                    aplicarTitulo(nomeDom);
                }
            }
            return dadosLoja;
        });
        return promessaDados;
    }

    // Normaliza o WhatsApp da loja para o formato wa.me: só dígitos, com
    // o 55 na frente. A coluna whatsapp guarda DDD + número (ex.:
    // 19996042597); se já vier com o 55, não duplica.
    function formatarNumeroWhatsApp(numero) {
        var digitos = String(numero || '').replace(/\D/g, '');
        if (!digitos) return WHATSAPP_PADRAO;
        if (digitos.length <= 11) return '55' + digitos; // DDD + número
        return digitos; // já vem com o 55 (12-13 dígitos)
    }

    function obterWhatsApp() {
        return formatarNumeroWhatsApp(dadosLoja && dadosLoja.whatsapp);
    }

    function urlWhatsApp(texto) {
        return 'https://wa.me/' + obterWhatsApp() + '?text=' + encodeURI(texto || '');
    }

    // Observa #lblNomeEmpresa: quando cardapio.js / sobre.js preenchem o
    // nome, o título acompanha — sem nenhuma chamada extra à API.
    function observarNomeDom() {
        if (observandoDom) return;
        var el = document.querySelector('#lblNomeEmpresa');
        if (!el || typeof MutationObserver === 'undefined') return;
        observandoDom = true;
        var observer = new MutationObserver(function () {
            var nome = obterNomeDoDom();
            if (nome) {
                if (!dadosLoja) dadosLoja = { nome: nome, whatsapp: null, slug: obterSlugDaUrl() || 'konoha' };
                aplicarTitulo(nome);
            }
        });
        observer.observe(el, { childList: true, characterData: true, subtree: true });
    }

    function init() {
        // Painel: o nome vem do login (localStorage["Nome"]) — a fonte
        // certa é a sessão, sem chamada extra à API.
        if (ehPainel()) {
            var nomePainel = null;
            try { nomePainel = window.localStorage && localStorage.getItem('Nome'); } catch (e) { /* sem localStorage */ }
            if (nomePainel) {
                aplicarTitulo(nomePainel);
                // O nome no topo do painel ("Konoha") é HTML fixo: sem
                // isto, a loja logada continuaria se vendo como Konoha.
                // Sem o elemento ou sem nome na sessão, deixa como está.
                try {
                    var marcaTopo = document.querySelector('.topo-marca-texto b');
                    if (marcaTopo) marcaTopo.textContent = nomePainel;
                } catch (e) { /* sem document: segue só com o título */ }
            }
            return;
        }

        var slug = obterSlugDaUrl();
        var cache = lerCache(slug);
        if (cache && cache.nome) {
            dadosLoja = cache;
            aplicarTitulo(cache.nome);
            // A cor do cache NÃO é aplicada sem confirmação: ela pode
            // estar velha (loja trocou de cor / cor de teste). Quem
            // aplica é a resposta da API em garantirDadosLoja(); se a
            // API falhar, a cor do cache entra como reserva.
        }
        var nomeDom = obterNomeDoDom();
        if (nomeDom) {
            aplicarTitulo(nomeDom);
            if (!dadosLoja) dadosLoja = { nome: nomeDom, whatsapp: null, slug: slug || 'konoha' };
        }
        observarNomeDom();

        // Sempre revalida nome/WhatsApp/cor na API (uma chamada leve
        // por página): é o que impede cor/nome velhos do cache de
        // prevalecerem sobre o banco em qualquer tela do cliente.
        garantirDadosLoja();
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', init);
        } else {
            init();
        }
    }

    return {
        obterSlugDaUrl: obterSlugDaUrl,
        garantirDadosLoja: garantirDadosLoja,
        obterWhatsApp: obterWhatsApp,
        urlWhatsApp: urlWhatsApp,
        formatarNumeroWhatsApp: formatarNumeroWhatsApp,
        aplicarTitulo: aplicarTitulo,
        aplicarCorLoja: aplicarCorLoja,
        obterNomeLoja: function () { return (dadosLoja && dadosLoja.nome) || null; }
    };

})();
