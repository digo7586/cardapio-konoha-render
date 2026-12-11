document.addEventListener("DOMContentLoaded", function(event) {
    app.event.init(true);
    cardapio.event.init();
});

var cardapio = {};

// FIX 2026-12-07: /produto é buscado em paralelo com /categoria. Os
// produtos só são renderizados depois que os cabeçalhos das categorias
// existem no DOM, então a resposta fica guardada aqui até lá.
var PRODUTOS_PENDENTES = null;
var CATEGORIAS_PRONTAS = false;

cardapio.event = {

    init: () => {

        // mostra o loader já no início (antes, ele só aparecia quando o
        // /produto começava, depois do /categoria — e a tela ficava com
        // os textos de lista vazia piscando no meio tempo)
        app.method.loading(true);

        cardapio.method.obterDadosEmpresa();
        cardapio.method.obterCategorias();
        cardapio.method.obterProdutos();
        cardapio.method.obterItensCarrinho();

    }

}

cardapio.method = {

    // obtem os dados da empresa
    obterDadosEmpresa: () => {

        app.method.get('/empresa',
            (response) => {

                if (response.status == "error") {
                    console.log(response.message)
                    return;
                }

                if (response.data && response.data.length > 0) {
  document.querySelector("#lblNomeEmpresa").innerText = response.data[0].nome;
} else {
  document.querySelector("#lblNomeEmpresa").innerText = "Dados não encontrados";
}

                // Cor da loja (2026-12-10): aplica o acento do cardápio
                // do cliente assim que os dados chegam, sem esperar o
                // fetch do marca.js. Sem cor, nada muda.
                if (typeof marca !== 'undefined' && marca.aplicarCorLoja) {
                    marca.aplicarCorLoja(response.data[0].cor);
                }

                // Hero da loja (2026-12-11): logo redondo + foto de capa.
                // Com logotipo: o círculo mostra o logotipo e a capa usa
                // a mesma imagem desfocada (classe hero-capa-logo no CSS)
                // como fundo ambiente da marca. Sem logotipo: o círculo
                // mostra a inicial do nome na cor da loja e a capa fica
                // com a foto padrão definida no brand.css — o elemento
                // NÃO é mais removido do DOM.
                var logoEl = document.querySelector("#imgLogoEmpresa");
                var capaEl = document.querySelector("#capaLoja");
                var capaFundoEl = document.querySelector("#capaLojaFundo");

                if (response.data[0].logotipo != null) {
                    var urlLogotipo = `/public/images/empresa/${response.data[0].logotipo}`;
                    if (logoEl) {
                        logoEl.style.backgroundImage = `url('${urlLogotipo}')`;
                        logoEl.classList.add('hero-logo-com-imagem');
                    }
                    if (capaFundoEl) {
                        capaFundoEl.style.backgroundImage = `url('${urlLogotipo}')`;
                    }
                    if (capaEl) {
                        capaEl.classList.add('hero-capa-logo');
                    }
                }
                else if (logoEl) {
                    var inicialEl = document.querySelector("#lblInicialLoja");
                    var nomeLoja = (response.data[0].nome || '').trim();
                    if (inicialEl && nomeLoja) {
                        inicialEl.textContent = nomeLoja.charAt(0).toUpperCase();
                    }
                }

            },
            (error) => {
                console.log('error', error)
            }, true
        )

    },

    // obtem a lista de categorias
    obterCategorias: () => {

        app.method.get('/categoria',
            (response) => {

                if (response.status == "error" || !Array.isArray(response.data)) {
                    console.log(response.message)
                    cardapio.method.exibirErroCardapio();
                    return;
                }

                cardapio.method.carregarCategorias(response.data)

            },
            (error) => {
                console.log('error', error)
                cardapio.method.exibirErroCardapio();
            }, true
        )

    },

    // mostra a mensagem de erro quando o cardápio não carrega
    // (ex.: banco fora do ar) — em vez de deixar a página vazia
    exibirErroCardapio: () => {

        app.method.loading(false);

        // limpa e esconde as listas (senão o CSS :empty mostra os
        // textos "Cardápio indisponível" / "Nenhum produto disponível"
        // junto com a mensagem de erro)
        const listaCategorias = document.querySelector("#listaCategorias");
        if (listaCategorias) {
            listaCategorias.innerHTML = '';
            const secao = listaCategorias.closest('section');
            if (secao) secao.classList.add('hidden');
        }

        const listaItens = document.querySelector("#listaItensCardapio");
        if (listaItens) {
            listaItens.innerHTML = '';
            listaItens.classList.add('hidden');
        }

        const msg = document.querySelector("#msg-erro-cardapio");
        if (msg) msg.classList.remove('hidden');

    },

    // carrega as categorias na tela
    carregarCategorias: (list) => {

        if (list.length == 0) {
            // sem categorias não há onde renderizar os produtos
            app.method.loading(false);
            return;
        }

        if (list.length > 0) {

            // limpa o menu das categorias
            document.querySelector("#listaCategorias").innerHTML = '';

            // limpa o cardápio
            document.querySelector("#listaItensCardapio").innerHTML = '';

            list.forEach((e, i) => {

                let active = '';

                // primeiro item, adiciona o active
                if (i == 0) {
                    active = 'active'
                }

                let temp = cardapio.templates.categoria.replace(/\${idcategoria}/g, e.idcategoria)
                    .replace(/\${nome}/g, e.nome)
                    .replace(/\${icone}/g, e.icone)
                    .replace(/\${active}/g, active)

                // adiciona a categoria ao menu
                document.querySelector("#listaCategorias").innerHTML += temp

                let tempHeaderCategoria = cardapio.templates.headerCategoria.replace(/\${idcategoria}/g, e.idcategoria)
                    .replace(/\${nome}/g, e.nome);

                // adiciona a categoria no cardápio
                document.querySelector("#listaItensCardapio").innerHTML += tempHeaderCategoria;

                // No último item, os produtos já podem ser renderizados
                // (a busca de /produto roda em paralelo desde o init)
                if (list.length == (i + 1)) {
                    CATEGORIAS_PRONTAS = true;

                    // se os produtos já chegaram, renderiza agora
                    if (PRODUTOS_PENDENTES) {
                        const pendentes = PRODUTOS_PENDENTES;
                        PRODUTOS_PENDENTES = null;
                        cardapio.method.carregarProdutos(pendentes);
                        app.method.loading(false);
                    }

                    // inicia a validação do scroll para setar a categoria ativa
                    document.addEventListener("scroll", (event) => {
                        cardapio.method.validarCategoriaScroll();
                    });

                }

            });

        }

    },

    // clique na categoria
    selecionarCategoria: (id) => {

        Array.from(document.querySelectorAll(".item-categoria")).forEach(e => e.classList.remove('active'))
        document.querySelector("#categoria-" + id).classList.add('active');

        // método para scrolar a página até o elemento
        window.scrollTo({
            top: document.querySelector("#categoria-header-" + id).offsetTop,
            behavior: "smooth",
        });

    },

    // obtem a lista de produtos (roda em paralelo com /categoria desde o
    // init; a renderização espera os cabeçalhos das categorias existirem)
    obterProdutos: () => {

        app.method.get('/produto',
            (response) => {

                if (response.status == "error" || !Array.isArray(response.data)) {
                    console.log(response.message)
                    cardapio.method.exibirErroCardapio();
                    return;
                }

                // categorias ainda não renderizadas: guarda e renderiza
                // quando os cabeçalhos existirem
                if (!CATEGORIAS_PRONTAS) {
                    PRODUTOS_PENDENTES = response.data;
                    return;
                }

                cardapio.method.carregarProdutos(response.data)
                app.method.loading(false);

            },
            (error) => {
                console.log('error', error)
                cardapio.method.exibirErroCardapio();
            }, true
        )

    },

    // carrega os produtos na tela
    carregarProdutos: (list) => {
    if (list.length > 0) {
        list.forEach((e, i) => {
            let _imagem = e.imagem;
            if (e.imagem == null) {
                _imagem = 'default.jpg';
            }
            const precoNum = Number(e.valor);
            const precoFmt = Number.isFinite(precoNum) ? precoNum.toFixed(2).replace('.', ',') : '0,00';

            // Limita descrição (corta no fim da palavra, não no meio)
            let descCorta = (e.descricao || "");
            if (typeof e.descricao === "string" && e.descricao.length > 59) {
                let corte = e.descricao.slice(0, 59);
                const ultimoEspaco = corte.lastIndexOf(' ');
                if (ultimoEspaco > 20) corte = corte.slice(0, ultimoEspaco);
                descCorta = corte + "...";
            }

            let temp = cardapio.templates.produto.replace(/\${idproduto}/g, e.idproduto)
                .replace(/\${imagem}/g, _imagem)
                .replace(/\${nome}/g, e.nome || '')
                .replace(/\${descricao}/g, descCorta)
                .replace(/\${valor}/g, precoFmt);

            let categoriaHeader = document.querySelector("#categoria-header-" + e.idcategoria);
            if (categoriaHeader) {
                categoriaHeader.innerHTML += temp;
            }
        });
    }
},


    // método para abrir os detalhes do produto
    // (MARCO 3: sob /<slug>/, o detalhe abre dentro da mesma loja para as
    // chamadas de /produto/:id e /opcional/... levarem o ?loja= da loja
    // certa; na raiz, continua /item.html como hoje.)
    abrirProduto: (id) => {
        window.location.href = app.method.urlPaginaLoja('item.html') + '?p=' + id;
    },

    // valida o scroll para ativar a categoria
    validarCategoriaScroll: () => {

        var categorias = document.querySelector("#listaItensCardapio").getElementsByClassName('container-group');

        for (let index = 0; index < categorias.length; index++) {

            // pega o id da categoria atual
            let element = categorias[index].getAttribute('id');

            let docViewTop = window.scrollY; // valor do scroll da página atualmente
            let elemTop = document.querySelector("#" + element).offsetTop; // posição do header da categoria
            let topo = (elemTop - (docViewTop + 100)) * -1; // Faz a conta para validar se está no topo. o 100 é o valor do Menu do top para compensar ele (se não, ficaria por baixo)
            let id = element.split('categoria-header-')[1]; // pega o id (numero)

            // se for > 100, quer dizer que está no topo. Ativa a categoria
            if (topo > 0) {
                Array.from(document.querySelectorAll(".item-categoria")).forEach(e => e.classList.remove('active'))
                document.querySelector("#categoria-" + id).classList.add('active');
            }

        }



    },

    // valida quantos itens tem no carrinho e exibe o icone
    obterItensCarrinho: () => {

        // primeiro, pega o carrinho que já existe no local
        let carrinho = app.method.obterValorSessao('cart');

        if (carrinho != undefined) {

            let cart = JSON.parse(carrinho);

            // carrinho de outra loja não conta no selo desta loja
            if (app.method.carrinhoEhDaLojaAtual(cart) && cart.itens.length > 0) {
                document.querySelector("#icone-carrinho-vazio").classList.add('hidden');
                document.querySelector("#total-carrinho").classList.remove('hidden');
                document.querySelector("#total-carrinho").innerText = cart.itens.length;    
            }
            else {
                document.querySelector("#icone-carrinho-vazio").classList.remove('hidden');
                document.querySelector("#total-carrinho").classList.add('hidden');
                document.querySelector("#total-carrinho").innerText = 0;
            }

        }
        else {
            document.querySelector("#icone-carrinho-vazio").classList.remove('hidden');
            document.querySelector("#total-carrinho").classList.add('hidden');
            document.querySelector("#total-carrinho").innerText = 0;
        }

    }

}

cardapio.templates = {

    // Pílulas de categoria (2026-12-11): sem mb-3/me-3 do Bootstrap —
    // o espaçamento entre as pílulas é o gap do .container-menu no
    // brand.css (seção 17). Clique e estado ativo não mudam.
    categoria: `
        <a href="#!" id="categoria-\${idcategoria}" class="item-categoria animated fadeIn btn btn-white btn-sm \${active}" onclick="cardapio.method.selecionarCategoria('\${idcategoria}')">
            <i class="\${icone}"></i>&nbsp; \${nome}
        </a>
    `,

    headerCategoria: `
        <div class="container-group mb-5 animated fadeIn" id="categoria-header-\${idcategoria}">
            <p class="title-categoria"><b>\${nome}</b></p>
        </div>
    `,

    produto: `
        <div class="card mb-2 item-cardapio animated fadeInUp" onclick="cardapio.method.abrirProduto('\${idproduto}')">
            <div class="d-flex">
                <div class="container-img-produto" style="background-image: url('/public/images/\${imagem}'); background-size: cover;"></div>
                <div class="infos-produto">
                    <p class="name"><b>\${nome}</b></p>
                    <p class="description"><b>\${descricao}</b></p>
                    <p class="price"><b>R$ \${valor}</b></p>
                </div>
            </div>
        </div>
    `

}