document.addEventListener("DOMContentLoaded", function (event) {
    app.event.init(false);
    pedido.event.init();
});

var pedido = {};

var ORDER = null;

// FIX 2026-12-07: o loader só aparece na primeira carga do pedido.
// Antes, obterUltimoPedido() chamava loading(true) a cada poll de 3s,
// então a tela de loading cobria a página de acompanhamento sem parar.
var PEDIDO_PRIMEIRA_CARGA = true;

var MODAL_DETALHES = new bootstrap.Modal(document.getElementById('modalDetalhes'));

pedido.event = {

    init: () => {

        pedido.method.obterUltimoPedido();
        setInterval(() => {
            pedido.method.obterUltimoPedido();
        }, 3000);

        pedido.method.obterItensCarrinho();

    }

}

pedido.method = {

    // obtem último pedido
    obterUltimoPedido: () => {

        // primeiro, pega o carrinho que já existe no local
        let pedidoLocal = app.method.obterValorSessao('order');

        if (pedidoLocal != undefined) {

            let order = JSON.parse(pedidoLocal);

            ORDER = order;

            console.log('order', order);

            document.querySelector('#containerNenhumPedido').classList.add('hidden');
            document.querySelector('#containerAcompanhamento').classList.remove('hidden');

            // Para acompanhar o pedido é preciso informar o telefone usado
            // no pedido — o servidor só devolve o pedido se o telefone
            // conferir. Normalmente ele já está salvo junto com o pedido;
            // se não estiver, pede ao cliente antes de consultar.
            let telefone = order.telefonecliente;
            if (!telefone) {
                telefone = prompt('Informe o telefone usado no pedido para acompanhar:');
                if (!telefone) {
                    app.method.loading(false);
                    return;
                }
                order.telefonecliente = telefone;
                app.method.gravarValorSessao(JSON.stringify(order), 'order');
            }

            if (PEDIDO_PRIMEIRA_CARGA) app.method.loading(true);

            app.method.get('/pedido/' + order.order + '?telefone=' + encodeURIComponent(telefone),
                (response) => {

                    console.log(response)
                    PEDIDO_PRIMEIRA_CARGA = false;
                    app.method.loading(false);

                    if (response.status == "error") {
                        console.log(response.message)
                        return;
                    }

                    // primeiro, carrega o card principal do pedido
                    document.querySelector("#containerAcompanhamento").innerHTML = '';

                    let datacadastro = new Date(response.data.datacadastro); // Ideal: deve vir com "-03:00" no fim!
                    
// use dataFormatada no card e nos detalhes
                    let dataFormatada = datacadastro.getDate().toString().padStart(2, '0') + '/' + (datacadastro.getMonth() + 1).toString().padStart(2, '0');
                    let horarioFormatado = datacadastro.getHours().toString().padStart(2, '0') + ':' + datacadastro.getMinutes().toString().padStart(2, '0');


                    console.log('dataFormatada', dataFormatada);
                    console.log('horarioFormatado', horarioFormatado);

                    let temp = pedido.template.dadospedido.replace(/\${data}/g, `${dataFormatada} às ${horarioFormatado}`)
                        .replace(/\${valor}/g, `R$ ${Number(response.data.total).toFixed(2).replace('.', ',')}`);


                    document.querySelector("#containerAcompanhamento").innerHTML += temp;

                    // Código de retirada (2026-12-08): cartão em destaque
                    // com o código de 4 dígitos, só em retirada e só
                    // quando o servidor devolveu o código. Pedidos de
                    // entrega e pedidos antigos sem código não mostram
                    // nada. Pedido cancelado também não mostra (o código
                    // perde o sentido). A tela de acompanhamento é a
                    // tela de confirmação (o carrinho redireciona para
                    // /pedido.html após fazer o pedido), então este
                    // cartão cobre os dois casos.
                    if (response.data.idtipoentrega == 2 && response.data.codigo_retirada && response.data.idpedidostatus != 6) {
                        document.querySelector("#containerAcompanhamento").innerHTML += pedido.template.codigoRetirada.replace(/\${codigo}/g, response.data.codigo_retirada);
                    }

                    pedido.method.carregarEtapas(response.data);

                    pedido.method.carregarModalDetalhes(response.data)

                },
                (error) => {
                    console.log('error', error)
                    PEDIDO_PRIMEIRA_CARGA = false;
                    app.method.loading(false);
                }, true
            )

        }
        else {
            ORDER = null;
            document.querySelector('#containerNenhumPedido').classList.remove('hidden');
            document.querySelector('#containerAcompanhamento').classList.add('hidden');
        }


    },

    // carrega as etapas do pedido
    carregarEtapas: (data) => {


        // Pedido recusado
        if (data.idpedidostatus == 6) {
            let temp = pedido.template.cancelado;
            document.querySelector("#containerAcompanhamento").innerHTML += temp;
            return;
        }


        let pedidoEnviado = pedido.template.etapa.replace(/\${icone}/g, '<i class="fas fa-clock"></i>')
            .replace(/\${titulo}/g, 'Pedido enviado!')

        let preparando = pedido.template.etapa.replace(/\${icone}/g, '<i class="fas fa-utensils"></i>')
            .replace(/\${titulo}/g, 'Preparando')

        let indo = pedido.template.etapa.replace(/\${icone}/g, data.idtipoentrega == 1 ? '<i class="fas fa-motorcycle"></i>' : '<i class="fas fa-box"></i>')
            .replace(/\${titulo}/g, data.idtipoentrega == 1 ? 'Indo até você' : 'Pedido pronto!')


        // pendente
        if (data.idpedidostatus == 1) {

            pedidoEnviado = pedidoEnviado.replace(/\${status}/g, 'active')
                .replace(/\${status-icon}/g, '')
                .replace(/\${descricao}/g, 'Aguardando a confirmação da loja')

            preparando = preparando.replace(/\${status}/g, 'pending')
                .replace(/\${status-icon}/g, 'status')
                .replace(/\${descricao}/g, '')

            indo = indo.replace(/\${status}/g, 'pending')
                .replace(/\${status-icon}/g, 'status')
                .replace(/\${descricao}/g, '')

        }

        // em preparo
        if (data.idpedidostatus == 2 || data.idpedidostatus == 3) {

            pedidoEnviado = pedidoEnviado.replace(/\${status}/g, '')
                .replace(/\${status-icon}/g, 'status')
                .replace(/\${descricao}/g, '')

            preparando = preparando.replace(/\${status}/g, 'active')
                .replace(/\${status-icon}/g, '')
                .replace(/\${descricao}/g, 'Seu pedido está sendo preparado')

            indo = indo.replace(/\${status}/g, 'pending')
                .replace(/\${status-icon}/g, 'status')
                .replace(/\${descricao}/g, '')

        }

        // entrega
        if (data.idpedidostatus == 4) {

            pedidoEnviado = pedidoEnviado.replace(/\${status}/g, '')
                .replace(/\${status-icon}/g, 'status')
                .replace(/\${descricao}/g, '')

            preparando = preparando.replace(/\${status}/g, '')
                .replace(/\${status-icon}/g, 'status')
                .replace(/\${descricao}/g, '')

            indo = indo.replace(/\${status}/g, 'active')
                .replace(/\${status-icon}/g, '')
                .replace(/\${descricao}/g, data.idtipoentrega == 1 ? 'Saiu para entrega' : 'Seu pedido já pode ser retirado')

        }

        // concluido
        if (data.idpedidostatus == 5) {

            pedidoEnviado = pedidoEnviado.replace(/\${status}/g, '')
                .replace(/\${status-icon}/g, 'status')
                .replace(/\${descricao}/g, '')

            preparando = preparando.replace(/\${status}/g, '')
                .replace(/\${status-icon}/g, 'status')
                .replace(/\${descricao}/g, '')

            // QA Aurora 2026-12-08: a etapa ativa ganha `status-concluido`
            // para o brand.css pintar a última etapa de verde (antes ela
            // ficava em brasa, cor de "Em entrega"). A classe usa as
            // variáveis --status-* que já existem no brand.css.
            // Correção 2026-12-08: o subtítulo depende do tipo do pedido —
            // retirada não é "entregue", é "retirado".
            indo = indo.replace(/\${status}/g, 'active status-concluido')
                .replace(/\${status-icon}/g, '')
                .replace(/\${descricao}/g, data.idtipoentrega == 1 ? 'Seu pedido foi entregue' : 'Seu pedido foi retirado')

        }

        document.querySelector("#containerAcompanhamento").innerHTML += pedidoEnviado;
        document.querySelector("#containerAcompanhamento").innerHTML += preparando;
        document.querySelector("#containerAcompanhamento").innerHTML += indo;

    },

    // valida quantos itens tem no carrinho e exibe o icone
    obterItensCarrinho: () => {

        // primeiro, pega o carrinho que já existe no local
        let carrinho = app.method.obterValorSessao('cart');

        if (carrinho != undefined) {

            let cart = JSON.parse(carrinho);

            if (cart.itens.length > 0) {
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

    },

    // abre a modal para exibir o carrinho
    abrirModalDetalhesPedido: () => {
        MODAL_DETALHES.show();
    },

    fecharModalDetalhesPedido: () => {
        MODAL_DETALHES.hide();
    },

    // carrega os dados da modal de detalhes
    carregarModalDetalhes: (data) => {

        document.querySelector("#itensPedido").innerHTML = '';

        document.querySelector("#lblNomeCliente").innerText = ORDER.nomecliente;
        document.querySelector("#lblTelefoneCliente").innerText = ORDER.telefonecliente;

        document.querySelector("#lblFormaPagamentoTitulo").innerText = data.formapagamento;
        // Correção 2026-12-08: na retirada o pagamento acontece na retirada,
        // não "na entrega do pedido".
        let descricaoPagamento = data.idtipoentrega == 1 ? 'Pagamento na entrega do pedido' : 'Pagamento na retirada do pedido';
        document.querySelector("#lblFormaPagamentoDescricao").innerText = descricaoPagamento;

        if (ORDER.idformapagamento == 1) {
            document.querySelector("#lblFormaPagamentoIcon").innerHTML = '<i class="fas fa-receipt"></i>';
        }
        else if (ORDER.idformapagamento == 2) {
            document.querySelector("#lblFormaPagamentoIcon").innerHTML = '<i class="fas fa-coins"></i>';
            document.querySelector("#lblFormaPagamentoDescricao").innerText = ORDER.troco > 0 ? `Troco para: ${ORDER.troco} reais` : descricaoPagamento;
        }
        else {
            document.querySelector("#lblFormaPagamentoIcon").innerHTML = '<i class="fas fa-credit-card"></i>';
        }

        // carrega o carrinho
        ORDER.cart.forEach((e, i) => {

            let itens = '';

            if (e.opcionais.length > 0) {
                // monta a lista de opcionais
                for (let index = 0; index < e.opcionais.length; index++) {
                    let element = e.opcionais[index];

                    itens += pedido.template.opcional.replace(/\${nome}/g, `${e.quantidade}x ${element.nomeopcional}`)
                        .replace(/\${preco}/g, `+ R$ ${(Number(element.valoropcional) * Number(e.quantidade)).toFixed(2).replace('.', ',')}`)


                    }
            }

            let obs = '';

            // valida se existe observação
            if (e.observacao.length > 0) {
                obs = pedido.template.obs.replace(/\${observacao}/g, e.observacao);
            }

            let temp = pedido.template.produto.replace(/\${guid}/g, e.guid)
                .replace(/\${nome}/g, `${e.quantidade}x ${e.nome}`)
                .replace(/\${preco}/g, `R$ ${(Number(e.quantidade) * Number(e.valor)).toFixed(2).replace('.', ',')}`)

                .replace(/\${obs}/g, obs)
                .replace(/\${opcionais}/g, itens)

            // adiciona a categoria ao menu
            document.querySelector("#itensPedido").innerHTML += temp;

        });


        // total carrinho
        let total = 0;

        // preenche os produtos na tela
        ORDER.cart.forEach((e, i) => {

            let subTotal = 0;

            if (e.opcionais.length > 0) {
                // monta a lista de opcionais
                for (let index = 0; index < e.opcionais.length; index++) {
                    let element = e.opcionais[index];

                    subTotal += Number(element.valoropcional) * Number(e.quantidade);
                }
            }

            subTotal += Number(e.quantidade) * Number(e.valor);
            total += subTotal;

        });

        /* console.log("typeof total:", typeof total, "typeof taxa:", typeof ORDER.taxaentrega);
console.log("total antes:", total, "taxa:", ORDER.taxaentrega); */


        // valida se tem taxa 
        if (ORDER.taxaentrega > 0) {
            total = Number(total) + Number(ORDER.taxaentrega);

           let temptaxa = pedido.template.taxaentrega.replace(
    /\${total}/g,
    `+ R$ ${Number(ORDER.taxaentrega).toFixed(2).replace('.', ',')}`

);

            document.querySelector("#itensPedido").innerHTML += temptaxa;
        }

       let temptotal = pedido.template.total.replace(/\${total}/g, `R$ ${Number(total).toFixed(2).replace('.', ',')}`)

        document.querySelector("#itensPedido").innerHTML += temptotal;

    },

    // envia a msg para o whatsapp
    mensagemWhatsApp: () => {

        var texto = 'Olá! gostaria de saber sobre meu pedido: Nº ' + ORDER.order;

        // WhatsApp da loja resolvida (marca.js): o número vem da coluna
        // whatsapp da empresa. Sem marca.js, usa o número atual da Konoha.
        var abrir = () => {
            var url;
            if (window.marca && typeof marca.urlWhatsApp === 'function') {
                url = marca.urlWhatsApp(texto);
            } else {
                url = `https://wa.me/5519996042597?text=${encodeURI(texto)}`;
            }
            window.location.href = url;
        };

        // Se a marca ainda não carregou os dados da loja, espera a
        // resposta antes de abrir — o clique pode aguardar a chamada
        // leve de /empresa (e, se ela falhar, abre com o fallback).
        if (window.marca && typeof marca.garantirDadosLoja === 'function') {
            marca.garantirDadosLoja().then(abrir, abrir);
        } else {
            abrir();
        }

    },

}

pedido.template = {

    dadospedido: `
        <div class="card card-status-pedido mb-4">
            <div class="detalhes-produto">
                <div class="infos-produto">
                    <p class="name-total mb-0"><b>\${data}</b></p>
                    <p class="price-total mb-0"><b>\${valor}</b></p>
                </div>
            </div>
            <div class="detalhes-produto-acoes" onclick="pedido.method.mensagemWhatsApp()">
                <i class="fab fa-whatsapp"></i>
                <p class="mb-0 mt-1">Mensagem</p>
            </div>
            <div class="detalhes-produto-acoes" onclick="pedido.method.abrirModalDetalhesPedido()">
                <i class="far fa-file-alt"></i>
                <p class="mb-0 mt-1">Ver Pedido</p>
            </div>
        </div>
    `,

    etapa: `
        <div class="card card-status-pedido mt-2 \${status}">
            <div class="img-icon-details \${status-icon}">
                \${icone}
            </div>
            <div class="infos">
                <p class="name mb-1"><b>\${titulo}</b></p>
                \${descricao}
            </div>
        </div>
    `,

    cancelado: `
        <div class="card card-status-pedido cancelado mt-2">
            <div class="img-icon-details">
                <i class="fas fa-times"></i>
            </div>
            <div class="infos">
                <p class="name mb-1"><b>Pedido cancelado!</b></p>
                <span class="text mb-0">O restaurante cancelou seu pedido. Desculpe o transtorno.</span>
            </div>
        </div>
    `,

    produto: `
        <div class="card-item mb-2">
            <div class="container-detalhes">
                <div class="detalhes-produto">
                    <div class="infos-produto">
                        <p class="name"><b>\${nome}</b></p>
                        <p class="price"><b>\${preco}</b></p>
                    </div>
                    \${opcionais}
                    \${obs}
                </div>
            </div>
        </div>
    `,

    opcional: `
        <div class="infos-produto">
            <p class="name-opcional mb-0">\${nome}</p>
            <p class="price-opcional mb-0">\${preco}</p>
        </div>
    `,

    obs: `
        <div class="infos-produto">
            <p class="obs-opcional mb-0">- \${observacao}</p>
        </div>
    `,

    taxaentrega: `
        <div class="card-item mb-2">
            <div class="detalhes-produto">
                <div class="infos-produto">
                    <p class="name mb-0"><i class="fas fa-motorcycle"></i>&nbsp; <b>Taxa de entrega</b></p>
                    <p class="price mb-0"><b>\${total}</b></p>
                </div>
            </div>
        </div>
    `,

    total: `
        <div class="card-item mb-2">
            <div class="detalhes-produto">
                <div class="infos-produto">
                    <p class="name-total mb-0"><b>Total</b></p>
                    <p class="price-total mb-0"><b>\${total}</b></p>
                </div>
            </div>
        </div>
    `,

    // Código de retirada (2026-12-08): cartão em destaque com o
    // código de 4 dígitos, logo abaixo do cartão principal do
    // pedido. Mesma estrutura dos cartões de etapa
    // (.card-status-pedido + .img-icon-details + .infos).
    codigoRetirada: `
        <div class="card card-status-pedido card-codigo-retirada mt-2">
            <div class="img-icon-details">
                <i class="fas fa-key"></i>
            </div>
            <div class="infos">
                <p class="name mb-1"><b>Código de retirada</b></p>
                <p class="codigo-retirada-numero mb-1">\${codigo}</p>
                <span class="text mb-0">Informe este código na retirada</span>
            </div>
        </div>
    `


}
