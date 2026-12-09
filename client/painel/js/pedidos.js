var pedido = {};

// Pedido carregado no modal de detalhes (2026-12-08, impressão):
// guarda os dados já buscados para montar o comprovante sem
// buscar o pedido de novo. Preenchido por carregarModalDetalhes
// e limpo a cada abertura do modal (abrirModalDetalhes).
pedido.pedidoAtual = null;

var MODAL_DETALHES = new bootstrap.Modal(document.getElementById('modalDetalhes'));

// Escapa texto vindo do pedido antes de montar o HTML do
// comprovante (nome, endereço e observações são dados do cliente).
function escaparHtml(valor) {
    return String(valor == null ? '' : valor)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}


pedido.event = {

    init: () => {

        app.method.validaToken();
        app.method.carregarDadosEmpresa();

        // inicia a primeira Tab
        pedido.method.openTab('pendentes', 1);

        setInterval(() => {
            pedido.method.atualizarLista()
        }, 10000); // atualiza a cada 10 segundos

    }

}

pedido.method = {

    // método para carregar as tabs
    openTab: (tab, n) => {

        Array.from(document.querySelectorAll(".tab-content")).forEach(e => e.classList.remove('active'));

        var abaAtiva = document.querySelector("#tab-" + tab);
        abaAtiva.classList.add('active');
        // Aba ativa sempre visível na fileira com rolagem
        // horizontal (block: 'nearest' não move a página
        // na vertical).
        if (abaAtiva.scrollIntoView) {
            abaAtiva.scrollIntoView({ inline: 'nearest', block: 'nearest' });
        }
        document.querySelector("#lista-pedidos").innerHTML = '';

        app.method.loading(true);

        app.method.get('/pedido/painel/' + n,
            (response) => {

                app.method.loading(false);

                if (response.status == "error") {
                    console.log(response.message)
                    return;
                }

                console.log(response.data);

                // carrega a lista de pedidos na tela
                pedido.method.carregarPedidos(response.data);

                // carrega os totais nas tabs
                pedido.method.carregarTotais(response.totais);

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

        
    },

    // carrega a lista de pedidos na tela
    carregarPedidos: (lista) => {

        function toMoneyBR(value) {
            if (value === null || value === undefined || value === '') return null;
            const num = Number(String(value).replace(',', '.'));
            return Number.isFinite(num) ? num.toFixed(2).replace('.', ',') : null;
        }

        if (lista.length > 0) {
            

            // percorre os pedidos e adiciona na tela
            lista.forEach((e, i) => {

                const totalFmt = toMoneyBR(e.total) || '0,00';
                const trocoFmt = toMoneyBR(e.troco);

                let btnAcoes = ``;
                let titleBtn = '';
                // Classe e ícone do botão de status (Aurora, fase 2): a cor
                // acompanha texto e ícone — o estado nunca depende só da cor.
                let statusClasse = '';
                let statusIcone = '';
                let acoesPai = `<div class="dropdown-menu" aria-labelledby="menuAcoes">\${acoes}</div>`
                let acoes = '';
                let acoesFinal = '';
                let tipoentregaicon = '';
                let tipoentrega = '';
                let formapagamentoicon = '';
                let formapagamento = '';
                let formapagamentodesc = '';
                let datahora = '';

                // valida as opções de ações
                if (e.idpedidostatus == 1) {
                    titleBtn = 'Pendente';
                    statusClasse = 'status-pendente';
                    statusIcone = 'circle-dot';
                    acoes = `
                        <a class="dropdown-item" href="#!" onclick="pedido.method.moverPara(2, '${e.idpedido}')">Mover para <b>Aceito</b> <i data-lucide="thumbs-up"></i></a>
                        <a class="dropdown-item" href="#!" onclick="pedido.method.moverPara(3, '${e.idpedido}')">Mover para <b>Em preparo</b> <i data-lucide="clock"></i></a>
                        <a class="dropdown-item" href="#!" onclick="pedido.method.moverPara(4, '${e.idpedido}')">Mover para <b>Em entrega</b> <i data-lucide="motorbike"></i></a>
                        <a class="dropdown-item" href="#!" onclick="pedido.method.moverPara(5, '${e.idpedido}')">Mover para <b>Concluído</b> <i data-lucide="circle-check"></i></a>
                        <a class="dropdown-item" href="#!" onclick="pedido.method.moverPara(6, '${e.idpedido}')">Recusar Pedido <i data-lucide="circle-x"></i></a>`
                }
                else if (e.idpedidostatus == 2) {
                    titleBtn = 'Aceito';
                    statusClasse = 'status-aceito';
                    statusIcone = 'thumbs-up';
                    acoes = `
                        <a class="dropdown-item" href="#!" onclick="pedido.method.moverPara(3, '${e.idpedido}')">Mover para <b>Em preparo</b> <i data-lucide="clock"></i></a>
                        <a class="dropdown-item" href="#!" onclick="pedido.method.moverPara(4, '${e.idpedido}')">Mover para <b>Em entrega</b> <i data-lucide="motorbike"></i></a>
                        <a class="dropdown-item" href="#!" onclick="pedido.method.moverPara(5, '${e.idpedido}')">Mover para <b>Concluído</b> <i data-lucide="circle-check"></i></a>
                        <a class="dropdown-item" href="#!" onclick="pedido.method.moverPara(6, '${e.idpedido}')">Recusar Pedido <i data-lucide="circle-x"></i></a>
                    `
                }
                else if (e.idpedidostatus == 3) {
                    titleBtn = 'Em preparo';
                    statusClasse = 'status-preparo';
                    statusIcone = 'clock';
                    acoes = `
                        <a class="dropdown-item" href="#!" onclick="pedido.method.moverPara(4, '${e.idpedido}')">Mover para <b>Em entrega</b> <i data-lucide="motorbike"></i></a>
                        <a class="dropdown-item" href="#!" onclick="pedido.method.moverPara(5, '${e.idpedido}')">Mover para <b>Concluído</b> <i data-lucide="circle-check"></i></a>
                        <a class="dropdown-item" href="#!" onclick="pedido.method.moverPara(6, '${e.idpedido}')">Recusar Pedido <i data-lucide="circle-x"></i></a>
                    `
                }
                else if (e.idpedidostatus == 4) {
                    titleBtn = 'Em entrega';
                    statusClasse = 'status-entrega';
                    statusIcone = 'motorbike';
                    acoes = `
                        <a class="dropdown-item" href="#!" onclick="pedido.method.moverPara(5, '${e.idpedido}')">Mover para <b>Concluído</b> <i data-lucide="circle-check"></i></a>
                        <a class="dropdown-item" href="#!" onclick="pedido.method.moverPara(6, '${e.idpedido}')">Recusar Pedido <i data-lucide="circle-x"></i></a>
                    `
                }

                // se for diferente de concluido ou recusado, adiciona as ações
                if (e.idpedidostatus != 5 && e.idpedidostatus != 6) {
                    acoesFinal = acoesPai.replace(/\${acoes}/g, acoes);
                    btnAcoes = `
                        <button class="btn btn-white btn-sm dropdown-toggle status-btn ${statusClasse}" type="button" id="menuAcoes" data-bs-toggle="dropdown" aria-expanded="false">
                            <i data-lucide="${statusIcone}"></i> ${titleBtn}
                        </button>
                    `;
                }
                else {
                    // concluído (5) ou cancelado (6): selo não-interativo com
                    // o mesmo visual do botão de status (Aurora), sem dropdown
                    if (e.idpedidostatus == 5) {
                        btnAcoes = `
                            <span class="btn btn-white btn-sm status-btn status-concluido">
                                <i data-lucide="circle-check"></i> Concluído
                            </span>
                        `;
                    }
                    else {
                        btnAcoes = `
                            <span class="btn btn-white btn-sm status-btn status-cancelado">
                                <i data-lucide="circle-x"></i> Cancelado
                            </span>
                        `;
                    }
                }

                // valida o tipo de entrega
                if (e.idtipoentrega == 1) {
                    tipoentregaicon = 'motorbike';
                    tipoentrega = 'Delivery'
                }
                else {
                    tipoentregaicon = 'package';
                    tipoentrega = 'Retirada'
                }

                // valida a forma de pagamento
                if (e.idformapagamento == 1) {
                    formapagamentoicon = 'receipt';
                    formapagamento = 'Pix';
                    formapagamentodesc = 'Pagamento na entrega do pedido.'
                }
                else if (e.idformapagamento == 2) {
                    formapagamentoicon = 'coins';
                    formapagamento = 'Dinheiro';
                    formapagamentodesc = trocoFmt
                        ? `Troco para: R$ ${trocoFmt} reais`
                        : 'Pagamento na entrega do pedido.';

                }
                else if (e.idformapagamento == 3) {
                    formapagamentoicon = 'credit-card';
                    formapagamento = 'Cartão de Crédito';
                    formapagamentodesc = e.idtipoentrega == 1 ? 'Levar maquininha de cartão.' : 'Pagamento na retirada do pedido.'
                }
                else if (e.idformapagamento == 4) {
                    formapagamentoicon = 'credit-card';
                    formapagamento = 'Cartão de Débito';
                    formapagamentodesc = e.idtipoentrega == 1 ? 'Levar maquininha de cartão.' : 'Pagamento na retirada do pedido.'
                }

                // formata a data e hora de recebimento
// let datacadastro = e.datacadastro.split('T');
// let dataFormatada = datacadastro[0].split('-')[2] + '/' + datacadastro[0].split('-')[1];
// let horarioFormatado = datacadastro[1].split(':')[0] + ':' + datacadastro[1].split(':')[1];


let dataFormatada = '-';
let horarioFormatado = '--:--';
try {
    if (e && e.datacadastro) {
        let dt = new Date(e.datacadastro);
        // Ajusta para o fuso Brasil se vier UTC
        dt.setHours(dt.getHours() - 0);
        dataFormatada = dt.toLocaleDateString('pt-BR');
        horarioFormatado = dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false });
    }
} catch (ex) {
    dataFormatada = '-';
    horarioFormatado = '--:--';
}

datahora = `${dataFormatada} às ${horarioFormatado}`;
                datahora = `${dataFormatada} às ${horarioFormatado}`;

                // Código de retirada (2026-12-08): linha pequena no
                // cartão, só em retirada com código. Cabe sem apertar
                // o layout 2 por 2 do celular: é uma linha curta
                // abaixo do número do pedido, no cabeçalho do cartão.
                let codigoRetirada = (e.idtipoentrega == 2 && e.codigo_retirada)
                    ? `<p class="codigo-retirada-card mb-0"><i data-lucide="key"></i> Código: <b>${e.codigo_retirada}</b></p>`
                    : '';

                let temp = pedido.template.card.replace(/\${idpedido}/g, e.idpedido)
                    .replace(/\${codigoRetirada}/g, codigoRetirada)
                    .replace(/\${btnAcoes}/g, btnAcoes)
                    .replace(/\${acoes}/g, acoesFinal)
                    .replace(/\${nome}/g, e.nomecliente)
                    .replace(/\${tipoentregaicon}/g, tipoentregaicon)
                    .replace(/\${tipoentrega}/g, tipoentrega)
                    .replace(/\${formapagamentoicon}/g, formapagamentoicon)
                    .replace(/\${formapagamento}/g, formapagamento)
                    .replace(/\${formapagamentodesc}/g, formapagamentodesc)
                    .replace(/\${datahora}/g, datahora)
                    .replace(/\${total}/g, totalFmt)


                // adiciona o pedido na tela
                document.querySelector("#lista-pedidos").innerHTML += temp;
            })

        }
        else {
            // nenhum pedido encontrado
        }

        // Icones Lucide injetados pelo JS acima.
        if (window.lucide) lucide.createIcons();

    },

    // carrega os totais nas tabs
    carregarTotais: (data) => {

        // O usuário está vendo os pedidos: a referência de "vistos"
        // vira a contagem atual de pendentes e a bolinha do
        // cabeçalho some (indicador de pedido novo, 2026-12-08).
        // Roda a cada carga da lista (troca de aba e refresh de 10s),
        // então a referência acompanha os pedidos atendidos aqui.
        app.method.marcarPedidosVistos(data ? data.pendente : 0);

        // primeiro oculta todos os totais
        document.querySelector("#badge-total-pendentes").classList.add('hidden');
        document.querySelector("#badge-total-aceito").classList.add('hidden');
        document.querySelector("#badge-total-preparo").classList.add('hidden');
        document.querySelector("#badge-total-entrega").classList.add('hidden');
        document.querySelector("#badge-total-cancelado").classList.add('hidden');

        if (data.pendente > 0) {
            document.querySelector("#badge-total-pendentes").classList.remove('hidden');
            document.querySelector("#badge-total-pendentes").innerText = data.pendente;
        }

        if (data.aceito > 0) {
            document.querySelector("#badge-total-aceito").classList.remove('hidden');
            document.querySelector("#badge-total-aceito").innerText = data.aceito;
        }

        if (data.preparo > 0) {
            document.querySelector("#badge-total-preparo").classList.remove('hidden');
            document.querySelector("#badge-total-preparo").innerText = data.preparo;
        }

        if (data.entrega > 0) {
            document.querySelector("#badge-total-entrega").classList.remove('hidden');
            document.querySelector("#badge-total-entrega").innerText = data.entrega;
        }

        if (data.cancelado > 0) {
            document.querySelector("#badge-total-cancelado").classList.remove('hidden');
            document.querySelector("#badge-total-cancelado").innerText = data.cancelado;
        }

    },

    // abre a modal de detalhes do pedido
    abrirModalDetalhes: (idpedido) => {

        MODAL_DETALHES.show();

        // Limpa o pedido anterior: o botão Imprimir do modal só
        // vale depois que ESTE pedido carregar (imprimirPedido
        // avisa se ainda estiver carregando).
        pedido.pedidoAtual = null;

        app.method.loading(true);

        app.method.get('/pedido/' + idpedido,
            (response) => {

                console.log(response)
                app.method.loading(false);

                if (response.status == "error") {
                    console.log(response.message)
                    return;
                }

                pedido.method.carregarModalDetalhes(response.data, idpedido, response.cart)

            },
            (error) => {
                console.log('error', error)
                app.method.loading(false);
            }, true
        )

    },

    // carrega os dados da modal de detalhes
    carregarModalDetalhes: (data, idpedido, cart) => {


        // Antes:
// let datacadastro = data.datacadastro.split('T');
// let dataFormatada = datacadastro[0].split('-')[2] + '/' + datacadastro[0].split('-')[1];
// let horarioFormatado = datacadastro[1].split(':')[0] + ':' + datacadastro[1].split(':')[1];

// Substituído para pegar o timeZone correto
let dataFormatada = '-';
let horarioFormatado = '--:--';
try {
    if (data && data.datacadastro) {
        let dt = new Date(data.datacadastro);
        dt.setHours(dt.getHours() -0);
        dataFormatada = dt.toLocaleDateString('pt-BR');
        horarioFormatado = dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false });
    }
} catch (ex) {
    dataFormatada = '-';
    horarioFormatado = '--:--';
}

document.querySelector("#lblDataHora").innerText = `Recebido em ${dataFormatada} às ${horarioFormatado}`;
        document.querySelector("#lblDataHora").innerText = `Recebido em ${dataFormatada} às ${horarioFormatado}`;

        document.querySelector("#lblNomeCliente").innerText = data.nomecliente;
        document.querySelector("#lblTelefoneCliente").innerText = data.telefonecliente;

        // Código de retirada (2026-12-08): em destaque no modal, só
        // em retirada e só quando o servidor devolveu o código
        // (pedidos antigos sem código não mostram nada). O modal é
        // reutilizado entre pedidos, então o bloco é escondido de
        // novo a cada abertura sem código.
        var codigoRetirada = (data.idtipoentrega == 2 && data.codigo_retirada) ? String(data.codigo_retirada) : '';
        var containerCodigo = document.querySelector("#container-codigo-retirada");
        if (codigoRetirada) {
            document.querySelector("#lblCodigoRetirada").innerText = codigoRetirada;
            containerCodigo.classList.remove('hidden');
        } else {
            containerCodigo.classList.add('hidden');
        }

        document.querySelector("#lblTipoEntrega").innerHTML = data.idtipoentrega == 1 ? `<i data-lucide="motorbike"></i> Entrega` : '<i data-lucide="package"></i> Retirada'

        document.querySelector("#lblFormaPagamentoTitulo").innerText = data.formapagamento;
        document.querySelector("#lblFormaPagamentoDescricao").innerText = 'Pagamento na entrega do pedido';

        if (data.idformapagamento == 1) {
            document.querySelector("#lblFormaPagamentoIcon").innerHTML = '<i data-lucide="receipt"></i>';
        }
        else if (data.idformapagamento == 2) {
            document.querySelector("#lblFormaPagamentoIcon").innerHTML = '<i data-lucide="coins"></i>';
            document.querySelector("#lblFormaPagamentoDescricao").innerText = Number(data.troco) > 0
                ? `Troco para: ${Number(data.troco).toFixed(2).replace('.', ',')} reais`
                : 'Pagamento na entrega do pedido';
        }
        else {
            document.querySelector("#lblFormaPagamentoIcon").innerHTML = '<i data-lucide="credit-card"></i>';
            document.querySelector("#lblFormaPagamentoDescricao").innerText = data.idtipoentrega == 1 ? 'Levar maquininha de cartão.' : 'Pagamento na retirada do pedido.';
        }

        if (data.idtipoentrega == 1) {
            // delivery
            document.querySelector("#container-endereco").classList.remove('hidden');
            document.querySelector("#lblEndereco").innerText = `${data.endereco}, ${data.numero}, ${data.bairro}${data.complemento.length > 0 ? ` (${data.complemento})` : ''}`;
            document.querySelector("#lblCep").innerText = `${data.cidade}-${data.estado} / CEP:${data.cep}`;
        }
        else {
            // retirada
            document.querySelector("#container-endereco").classList.add('hidden');
        }

        // carrega o botão final
        if (data.idpedidostatus != 5 && data.idpedidostatus != 6) {
            // só exibe o botão se o status for diferente de conlcuido e recusado

            if (data.idpedidostatus == 1) {
                document.querySelector("#container-action-footer").innerHTML = `<button onclick="pedido.method.moverPara(2, '${idpedido}')" type="button" class="btn btn-yellow btn-sm">Aceitar Pedido</button>`;
            }
            if (data.idpedidostatus == 2) {
                document.querySelector("#container-action-footer").innerHTML = `<button onclick="pedido.method.moverPara(3, '${idpedido}')" type="button" class="btn btn-yellow btn-sm">Preparar Pedido</button>`;
            }
            if (data.idpedidostatus == 3) {
                document.querySelector("#container-action-footer").innerHTML = `<button onclick="pedido.method.moverPara(4, '${idpedido}')" type="button" class="btn btn-yellow btn-sm">Entregar Pedido</button>`;
            }
            if (data.idpedidostatus == 4) {
                document.querySelector("#container-action-footer").innerHTML = `<button onclick="pedido.method.moverPara(5, '${idpedido}')" type="button" class="btn btn-yellow btn-sm">Concluir Pedido</button>`;
            }
            

        }
       else if (data.idpedidostatus == 6) {
                document.querySelector("#container-action-footer").innerHTML = `<button onclick="pedido.method.moverPara(1, '${idpedido}')" type="button" class="btn btn-yellow btn-sm">Recuperar Pedido</button>`;
             }
        else {
            document.querySelector("#container-action-footer").innerHTML = '';
        }


        document.querySelector("#itensPedido").innerHTML = '';

        // organiza o carrinho em grupo (mesmo agrupamento usado
        // pelo comprovante de impressão — ver agruparItensPedido)
        var order = pedido.method.agruparItensPedido(cart);

        console.log('order', order)

        // carrega o carrinho
        order.forEach((e, i) => {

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
            if (e.observacao != null && e.observacao.length > 0) {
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

        // valida se tem taxa 
        if (data.taxaentrega > 0) {
            let temptaxa = pedido.template.taxaentrega.replace(/\${total}/g, `+ R$ ${Number(data.taxaentrega).toFixed(2).replace('.', ',')}`)
            document.querySelector("#itensPedido").innerHTML += temptaxa;
        }

        let temptotal = pedido.template.total.replace(/\${total}/g, `R$ ${Number(data.total).toFixed(2).replace('.', ',')}`)

        document.querySelector("#itensPedido").innerHTML += temptotal;

        // Guarda os dados já carregados para a impressão do
        // comprovante (imprimirPedido usa isto, sem buscar de novo).
        pedido.pedidoAtual = { data: data, idpedido: idpedido, order: order };

        // Icones Lucide injetados pelo JS acima.
        if (window.lucide) lucide.createIcons();

    },

    // agrupa as linhas do carrinho por item (1 linha por item, com
    // seus opcionais) — era o bloco inline de carregarModalDetalhes,
    // extraído para reutilizar na impressão: o cartão busca o pedido
    // e agrupa igual, sem duplicar a lógica.
    agruparItensPedido: (cart) => {

        var itens_pedido = (cart || []).reduce(function (results, item) {
            (results[item.idpedidoitem] = results[item.idpedidoitem] || []).push(item);
            return results;
        }, {});

        var order = [];

        for (var key in itens_pedido) {

            var obj = itens_pedido[key];

            // cria o objeto principal do item
            var _item = {
                idpedidoitem: obj[0].idpedidoitem,
                nome: obj[0].nome,
                observacao: obj[0].observacao,
                quantidade: obj[0].quantidade,
                valor: obj[0].valor,
                opcionais: []
            }

            obj.forEach((e, i) => {

                // monta a lista de opcionais
                if (e.idopcionalitem != null) {

                    var _opc = {
                        idopcionalitem: e.idopcionalitem,
                        nomeopcional: e.nomeopcional,
                        valoropcional: e.valoropcional,
                    }

                    // adiciona o opcional na lista
                    _item.opcionais.push(_opc);

                }

            })

            // adiciona o item no objeto de order
            order.push(_item);

        }

        return order;

    },

    // monta o comprovante de impressão a partir dos dados do pedido
    // já carregados (modal ou busca do cartão) e o coloca no
    // #comprovante-impressao. O @media print (brand.css, seção 23)
    // esconde o resto do painel e mostra só ele.
    montarComprovante: (data, idpedido, order) => {

        function toMoneyBR(value) {
            if (value === null || value === undefined || value === '') return '0,00';
            const num = Number(String(value).replace(',', '.'));
            return Number.isFinite(num) ? num.toFixed(2).replace('.', ',') : '0,00';
        }

        // Nome da loja: vem da sessão (mesma fonte do topo do
        // painel, app.method.carregarDadosEmpresa).
        var nomeLoja = '';
        try { nomeLoja = (app.method.obterValorSessao('Nome') || '').trim(); } catch (e) {}
        if (!nomeLoja) {
            var elNome = document.querySelector('.nome-empresa');
            nomeLoja = elNome ? (elNome.innerText || '').trim() : '';
        }
        if (!nomeLoja) nomeLoja = 'Cardápio Online';

        var dataFormatada = '-';
        var horarioFormatado = '--:--';
        try {
            if (data && data.datacadastro) {
                var dt = new Date(data.datacadastro);
                dt.setHours(dt.getHours() - 0);
                dataFormatada = dt.toLocaleDateString('pt-BR');
                horarioFormatado = dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false });
            }
        } catch (ex) {}

        var ehEntrega = Number(data.idtipoentrega) == 1;
        var codigoRetirada = (!ehEntrega && data.codigo_retirada) ? String(data.codigo_retirada) : '';

        // endereço completo (só entrega)
        var enderecoHtml = '';
        if (ehEntrega) {
            var complemento = String(data.complemento || '').trim();
            enderecoHtml = `
                <p class="comp-endereco">${escaparHtml(data.endereco)}, ${escaparHtml(data.numero)}, ${escaparHtml(data.bairro)}${complemento ? ` (${escaparHtml(complemento)})` : ''}</p>
                <p class="comp-endereco">${escaparHtml(data.cidade)}-${escaparHtml(data.estado)} / CEP: ${escaparHtml(data.cep)}</p>`;
        }

        // forma de pagamento + descrição (mesma regra do modal;
        // em retirada o pagamento é "na retirada do pedido")
        var pagamentoNome = data.formapagamento || '';
        if (!pagamentoNome) {
            pagamentoNome = { 1: 'Pix', 2: 'Dinheiro', 3: 'Cartão de Crédito', 4: 'Cartão de Débito' }[Number(data.idformapagamento)] || '';
        }
        var pagamentoDesc = '';
        if (Number(data.idformapagamento) == 2) {
            pagamentoDesc = Number(data.troco) > 0
                ? `Troco para: R$ ${toMoneyBR(data.troco)} reais`
                : (ehEntrega ? 'Pagamento na entrega do pedido.' : 'Pagamento na retirada do pedido.');
        }
        else if (Number(data.idformapagamento) == 3 || Number(data.idformapagamento) == 4) {
            pagamentoDesc = ehEntrega ? 'Levar maquininha de cartão.' : 'Pagamento na retirada do pedido.';
        }
        else {
            pagamentoDesc = ehEntrega ? 'Pagamento na entrega do pedido.' : 'Pagamento na retirada do pedido.';
        }

        // itens (com opcionais e observação, como no modal)
        var itensHtml = '';
        (order || []).forEach((e) => {
            itensHtml += `
                <div class="comp-item">
                    <span class="comp-item-nome">${Number(e.quantidade)}x ${escaparHtml(e.nome)}</span>
                    <span class="comp-item-preco">R$ ${toMoneyBR(Number(e.quantidade) * Number(e.valor))}</span>
                </div>`;
            (e.opcionais || []).forEach((opc) => {
                itensHtml += `
                    <div class="comp-item comp-item-opcional">
                        <span class="comp-item-nome">${Number(e.quantidade)}x ${escaparHtml(opc.nomeopcional)}</span>
                        <span class="comp-item-preco">+ R$ ${toMoneyBR(Number(opc.valoropcional) * Number(e.quantidade))}</span>
                    </div>`;
            });
            if (e.observacao) {
                itensHtml += `<p class="comp-item-obs">- ${escaparHtml(e.observacao)}</p>`;
            }
        });

        // taxa de entrega (só entrega e só quando maior que zero)
        var taxaHtml = '';
        if (ehEntrega && Number(data.taxaentrega) > 0) {
            taxaHtml = `
                <div class="comp-linha">
                    <span>Taxa de entrega</span>
                    <span>+ R$ ${toMoneyBR(data.taxaentrega)}</span>
                </div>`;
        }

        // código de retirada em destaque (só retirada com código;
        // pedidos antigos sem código não mostram nada)
        var codigoHtml = codigoRetirada ? `
            <div class="comp-codigo">
                <p class="comp-codigo-rotulo">Código de retirada</p>
                <p class="comp-codigo-numero">${escaparHtml(codigoRetirada)}</p>
                <p class="comp-codigo-dica">Confira este código com o cliente antes de entregar o pedido.</p>
            </div>` : '';

        var html = `
            <div class="comprovante">
                <p class="comp-loja">${escaparHtml(nomeLoja)}</p>
                <p class="comp-sub">Comprovante de pedido</p>
                <div class="comp-separador"></div>
                <div class="comp-linha"><span>Pedido</span><b>#${escaparHtml(idpedido)}</b></div>
                <div class="comp-linha"><span>Data/hora</span><span>${dataFormatada} às ${horarioFormatado}</span></div>
                <div class="comp-linha"><span>Cliente</span><span>${escaparHtml(data.nomecliente)}</span></div>
                <div class="comp-linha"><span>Telefone</span><span>${escaparHtml(data.telefonecliente)}</span></div>
                <div class="comp-separador"></div>
                <p class="comp-tipo">${ehEntrega ? 'Entrega' : 'Retirada'}</p>
                ${codigoHtml}
                ${enderecoHtml}
                <div class="comp-separador"></div>
                ${itensHtml}
                ${taxaHtml}
                <div class="comp-linha comp-total"><span>Total</span><b>R$ ${toMoneyBR(data.total)}</b></div>
                <div class="comp-separador"></div>
                <div class="comp-linha"><span>Pagamento</span><span>${escaparHtml(pagamentoNome)}</span></div>
                ${pagamentoDesc ? `<p class="comp-pag-desc">${escaparHtml(pagamentoDesc)}</p>` : ''}
            </div>`;

        document.querySelector('#comprovante-impressao').innerHTML = html;

    },

    // imprime o comprovante do pedido aberto no modal, usando os
    // dados já carregados (sem buscar o pedido de novo). Abre o
    // diálogo de impressão do navegador (window.print).
    imprimirPedido: () => {

        if (!pedido.pedidoAtual || !pedido.pedidoAtual.data) {
            app.method.mensagem('Aguarde o pedido carregar para imprimir.');
            return;
        }

        pedido.method.montarComprovante(pedido.pedidoAtual.data, pedido.pedidoAtual.idpedido, pedido.pedidoAtual.order);
        window.print();

    },

    // imprime o comprovante direto do cartão da lista. O cartão
    // não tem os itens nem o endereço, então busca o pedido no
    // endpoint que o modal já usa (GET /pedido/:id) — nenhum
    // endpoint novo — e imprime com os mesmos dados.
    imprimirPedidoCard: (idpedido) => {

        app.method.loading(true);

        app.method.get('/pedido/' + idpedido,
            (response) => {

                app.method.loading(false);

                if (response.status == 'error') {
                    console.log(response.message);
                    app.method.mensagem(response.message || 'Não foi possível carregar o pedido para imprimir.');
                    return;
                }

                var order = pedido.method.agruparItensPedido(response.cart || []);
                pedido.method.montarComprovante(response.data, idpedido, order);
                window.print();

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error);
                app.method.mensagem('Não foi possível carregar o pedido para imprimir.');
            }, true
        );

    },

    // mode o pedido para outra tab
    moverPara: (target, idpedido) => {

        // se for recusar, abre a modal de confirmação
        if (parseInt(target) == 6) {
            
           
        }

        var dados = {
            tab: target,
            idpedido: idpedido
        }

        app.method.loading(true);

        app.method.post('/pedido/mover', JSON.stringify(dados),
            (response) => {
                console.log(response)

                app.method.loading(false);

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                app.method.mensagem(response.message, 'green');

                pedido.method.atualizarLista();

                // fecha a modal de detalhes se estiver aberta
                MODAL_DETALHES.hide();

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // método chamado para atualizar a lista de acordo com a tab selecionada
    atualizarLista: () => {

        // valida qual é o target, pra carregar os itens da tab atual (volta 1)
        let tabAtiva = document.querySelector(".tab-content.active").id;

        if (tabAtiva == 'tab-pendentes') {
            pedido.method.openTab('pendentes', 1);
        }
        else if (tabAtiva == 'tab-aceito') {
            pedido.method.openTab('aceito', 2);
        }
        else if (tabAtiva == 'tab-preparo') {
            pedido.method.openTab('preparo', 3);
        }
        else if (tabAtiva == 'tab-entrega') {
            pedido.method.openTab('entrega', 4);
        }
        else if (tabAtiva == 'tab-concluido') {
            pedido.method.openTab('concluido', 5);
        }
        else if (tabAtiva == 'tab-cancelado') {
            pedido.method.openTab('cancelado', 6);
        }

    }

}

pedido.template = {

    card: `
        <div class="col-3 mb-4">
            <div class="card card-pedido">
                <div class="card-pedido-header">
                    <div class="dropdown">
                        \${btnAcoes}
                        \${acoes}
                    </div>
                    <p class="numero-pedido mt-2">#\${idpedido}</p>
                    \${codigoRetirada}
                </div>
                <div class="card-content" onclick="pedido.method.abrirModalDetalhes('\${idpedido}')">
                    <div class="card-pedido-body mt-3">
                        <p class="info-pedido">
                            <i data-lucide="user"></i>
                            \${nome}
                        </p>
                        <p class="info-pedido">
                            <i data-lucide="\${tipoentregaicon}"></i>
                            \${tipoentrega}
                        </p>
                        <p class="info-pedido">
                            <i data-lucide="\${formapagamentoicon}"></i>
                            \${formapagamento}
                            <span>\${formapagamentodesc}</span>
                        </p>
                    </div>
                    <div class="separate"></div>
                    
                    <div class="card-pedido-footer">
                        <p class="horario-pedido">\${datahora}</p>
                        <p class="total-pedido"><b>R$ \${total}</b></p>
                    </div>
                </div>
                <button type="button" class="btn-imprimir-card" onclick="pedido.method.imprimirPedidoCard('\${idpedido}')">
                    <i data-lucide="printer"></i> Imprimir
                </button>
                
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
                    <p class="name mb-0"><i data-lucide="motorbike"></i>&nbsp; <b>Taxa de entrega</b></p>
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
    `

                    }
