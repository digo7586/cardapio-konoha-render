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

// Busca por telefone (2026-12-08): quando não há pedido salvo no
// aparelho, o cliente busca os pedidos recentes pelo telefone. O
// pedido escolhido fica em PEDIDO_BUSCADO para o poll de 3s
// continuar atualizando o acompanhamento, como no pedido salvo.
// PEDIDOS_BUSCA guarda a última busca (mais recente primeiro) para
// trocar de pedido sem buscar de novo.
var PEDIDO_BUSCADO = null; // { idpedido, telefone }
var PEDIDOS_BUSCA = [];
var TELEFONE_BUSCA = ''; // telefone (só dígitos) da última busca

// Histórico "Meus pedidos" (2026-12-08): a lista de hoje é a
// união do histórico local (`meus_pedidos`, no aparelho) com o
// resultado da busca por telefone — sem repetir o mesmo id, no
// máx. 10, mais recente primeiro. PEDIDOS_HISTORICO guarda as
// entradas do histórico já enriquecidas com os dados do
// servidor (número, total, status, tipo); PEDIDOS_HOJE é a
// lista única que a página renderiza, no formulário e ao lado
// do acompanhamento. LISTA_HOJE_ASSINATURA evita reescrever o
// HTML da lista no poll de 3s quando nada mudou.
var PEDIDOS_HOJE = [];
var PEDIDOS_HISTORICO = [];
var LISTA_HOJE_ASSINATURA = '';
// O pedido salvo é de outro dia, ou o cliente voltou para a
// busca: o poll de 3s não reabre o pedido salvo sozinho.
var NAO_ABRIR_PEDIDO_SALVO = false;

var MODAL_DETALHES = new bootstrap.Modal(document.getElementById('modalDetalhes'));

pedido.event = {

    init: () => {

        pedido.method.obterUltimoPedido();
        setInterval(() => {
            pedido.method.obterUltimoPedido();
        }, 3000);

        pedido.method.obterItensCarrinho();
        pedido.method.inicializarBuscaPorTelefone();
        // Histórico "Meus pedidos": poda os pedidos de outros dias
        // e busca os dados dos pedidos de hoje no servidor.
        pedido.method.carregarHistoricoHoje();

    }

}

pedido.method = {

    // obtem último pedido
    obterUltimoPedido: () => {

        // Pedido escolhido na lista "Meus pedidos" (busca por
        // telefone ou histórico local): o poll de 3s acompanha
        // ele, não o pedido salvo — o cliente pode ter tocado
        // num pedido mais antigo da lista de hoje.
        if (PEDIDO_BUSCADO) {
            pedido.method.carregarPedidoBuscado(PEDIDO_BUSCADO.idpedido, PEDIDO_BUSCADO.telefone);
            return;
        }

        // primeiro, pega o carrinho que já existe no local
        let pedidoLocal = app.method.obterValorSessao('order');

        if (pedidoLocal != undefined && !NAO_ABRIR_PEDIDO_SALVO) {

            let order = JSON.parse(pedidoLocal);

            ORDER = order;

            console.log('order', order);

            // Regra do mesmo dia (2026-12-08): se o pedido salvo
            // está no histórico com data de outro dia, ele não
            // abre direto amanhã — mostra o formulário de busca.
            // Sem entrada no histórico (pedido de antes da
            // feature), a data do servidor decide no callback.
            let entradaHistorico = app.method.lerHistoricoPedidos()
                .find((e) => Number(e.idpedido) === Number(order.order));
            if (entradaHistorico && !pedido.method.ehHoje(entradaHistorico.data)) {
                NAO_ABRIR_PEDIDO_SALVO = true;
                pedido.method.mostrarFormularioBusca();
                return;
            }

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

                    // Regra do mesmo dia: o pedido salvo é de outro
                    // dia (a data veio do servidor) — não abre
                    // direto; mostra o formulário de busca. O poll
                    // não tenta de novo (NAO_ABRIR_PEDIDO_SALVO).
                    if (!pedido.method.ehHoje(response.data.datacadastro)) {
                        NAO_ABRIR_PEDIDO_SALVO = true;
                        pedido.method.mostrarFormularioBusca();
                        return;
                    }

                    pedido.method.mesclarPedidoServidor(response.data, order.order);
                    pedido.method.exibirAcompanhamento(response);

                },
                (error) => {
                    console.log('error', error)
                    PEDIDO_PRIMEIRA_CARGA = false;
                    app.method.loading(false);
                }, true
            )

        }
        else {
            pedido.method.mostrarFormularioBusca();
        }


    },

    // mostra o formulário de busca (sem pedido aberto): esconde o
    // acompanhamento e a lista lateral e renderiza a lista única
    // de hoje no formulário.
    mostrarFormularioBusca: () => {

        ORDER = null;
        document.querySelector('#containerNenhumPedido').classList.remove('hidden');
        document.querySelector('#containerAcompanhamento').classList.add('hidden');
        document.querySelector('#containerOutrosPedidos').classList.add('hidden');
        pedido.method.mesclarListaHoje();
        pedido.method.renderizarListaHoje();

    },

    // "é de hoje?" — compara ano/mês/dia LOCAIS do aparelho, não
    // milissegundos: à meia-noite o dia vira e o pedido de ontem
    // deixa de ser "de hoje". Vale para a data ISO do histórico
    // local e para o `datacadastro` do servidor ("YYYY-MM-DD
    // HH:mm:ss", horário de São Paulo, mesmo fuso do aparelho).
    ehHoje: (valor) => {
        let d = new Date(valor);
        if (isNaN(d.getTime())) return false;
        let hoje = new Date();
        return d.getFullYear() === hoje.getFullYear()
            && d.getMonth() === hoje.getMonth()
            && d.getDate() === hoje.getDate();
    },

    // descarta do histórico local tudo que não for de hoje e
    // grava a lista podada de volta (máx. 10). Roda no
    // carregamento da página, dentro de carregarHistoricoHoje.
    podarHistoricoLocal: () => {
        let historico = app.method.lerHistoricoPedidos()
            .filter((e) => e && e.idpedido != null && pedido.method.ehHoje(e.data));
        app.method.gravarHistoricoPedidos(historico);
        // gravarHistoricoPedidos já limita a 10, mas a lista lida pode
        // ter mais de 10 se foi gravada por outro caminho: devolver
        // podada também, para carregarHistoricoHoje não buscar
        // detalhes de pedidos que nem cabem na lista.
        return historico.slice(0, 10);
    },

    // busca no servidor os dados dos pedidos do histórico local de
    // hoje (número, total, status, tipo) para exibir na lista
    // "Meus pedidos". O telefone guardado junto com cada entrada é
    // o usado na consulta — sem telefone, a entrada só aparece
    // depois que o cliente buscar por telefone. O pedido salvo
    // não é buscado aqui: o fluxo principal já o carrega.
    carregarHistoricoHoje: () => {

        let historico = pedido.method.podarHistoricoLocal();
        if (historico.length === 0) return;

        let pedidoLocal = app.method.obterValorSessao('order');
        let idSalvo = null;
        if (pedidoLocal) {
            try { idSalvo = Number(JSON.parse(pedidoLocal).order); } catch (e) {}
        }

        historico.forEach((entrada) => {
            if (Number(entrada.idpedido) === idSalvo) return;
            if (PEDIDOS_BUSCA.some((p) => Number(p.idpedido) === Number(entrada.idpedido))) return;
            let telefone = (entrada.telefone || '').replace(/\D/g, '');
            if (!telefone) return;

            app.method.get('/pedido/' + entrada.idpedido + '?telefone=' + encodeURIComponent(telefone),
                (response) => {
                    if (response.status == "error") return;
                    pedido.method.mesclarPedidoServidor(response.data, entrada.idpedido);
                },
                (error) => {
                    console.log('error', error);
                }, true
            );
        });

    },

    // normaliza uma linha da busca por telefone para o formato da
    // lista única de hoje.
    normalizarPedidoBusca: (p) => {
        return {
            idpedido: Number(p.idpedido),
            datacadastro: p.datacadastro,
            total: Number(p.total || 0),
            idtipoentrega: p.idtipoentrega,
            idpedidostatus: p.idpedidostatus,
            pedidostatus: p.pedidostatus || '',
            telefone: (p.telefonecliente || '').replace(/\D/g, '')
        };
    },

    // normaliza a resposta de GET /pedido/:id para o formato da
    // lista única de hoje. O `data` não traz o id — vem do pedido
    // consultado.
    normalizarPedidoServidor: (data, idpedido) => {
        return {
            idpedido: Number(idpedido),
            datacadastro: data.datacadastro,
            total: Number(data.total || 0),
            idtipoentrega: data.idtipoentrega,
            idpedidostatus: data.idpedidostatus,
            pedidostatus: data.pedidostatus || '',
            telefone: (data.telefonecliente || '').replace(/\D/g, '')
        };
    },

    // acrescenta (ou atualiza) um pedido na parte do histórico da
    // lista de hoje, a partir dos dados do servidor, e re-renderiza
    // a lista. Só entra se for de hoje.
    mesclarPedidoServidor: (data, idpedido) => {
        if (!pedido.method.ehHoje(data.datacadastro)) return;
        let normalizado = pedido.method.normalizarPedidoServidor(data, idpedido);
        let i = PEDIDOS_HISTORICO.findIndex((e) => Number(e.idpedido) === Number(idpedido));
        if (i >= 0) PEDIDOS_HISTORICO[i] = normalizado;
        else PEDIDOS_HISTORICO.push(normalizado);
        pedido.method.mesclarListaHoje();
        pedido.method.renderizarListaHoje();
    },

    // monta a lista única de hoje: união do resultado da busca por
    // telefone com o histórico local enriquecido, sem repetir o
    // mesmo id, mais recente primeiro, no máx. 10. Os dois lados
    // são filtrados por hoje — um pedido de ontem some da lista
    // mesmo que a busca o devolva.
    mesclarListaHoje: () => {
        let mapa = new Map();
        PEDIDOS_BUSCA
            .filter((p) => pedido.method.ehHoje(p.datacadastro))
            .forEach((p) => {
                let n = pedido.method.normalizarPedidoBusca(p);
                mapa.set(n.idpedido, n);
            });
        PEDIDOS_HISTORICO
            .filter((p) => pedido.method.ehHoje(p.datacadastro))
            .forEach((n) => {
                if (!mapa.has(n.idpedido)) mapa.set(n.idpedido, n);
            });
        let lista = [...mapa.values()];
        lista.sort((a, b) => {
            let diff = new Date(b.datacadastro) - new Date(a.datacadastro);
            return diff !== 0 ? diff : b.idpedido - a.idpedido;
        });
        PEDIDOS_HOJE = lista.slice(0, 10);
    },

    // renderiza a lista única de hoje nos dois lugares onde ela
    // pode aparecer — no formulário (#listaPedidosBusca) e ao lado
    // do acompanhamento (#listaOutrosPedidos). Só um deles está
    // visível por vez (a lateral só aparece com o acompanhamento
    // aberto), então a lista nunca aparece duplicada na tela. O
    // pedido aberto fica marcado. Não reescreve o HTML quando
    // nada mudou — o poll de 3s chama isto toda vez.
    renderizarListaHoje: () => {

        let aberto = PEDIDO_BUSCADO ? Number(PEDIDO_BUSCADO.idpedido)
            : (ORDER && ORDER.order != null ? Number(ORDER.order) : null);

        let assinatura = PEDIDOS_HOJE.map((p) => p.idpedido + ':' + p.idpedidostatus + ':' + p.total).join('|')
            + '#aberto=' + aberto;
        if (assinatura === LISTA_HOJE_ASSINATURA) return;
        LISTA_HOJE_ASSINATURA = assinatura;

        let titulo = document.querySelector('#tituloListaBusca');
        let listaForm = document.querySelector('#listaPedidosBusca');
        if (listaForm) {
            listaForm.innerHTML = '';
            PEDIDOS_HOJE.forEach((p) => {
                listaForm.innerHTML += pedido.method.montarItemBusca(p, false);
            });
        }
        if (titulo) titulo.classList.toggle('hidden', PEDIDOS_HOJE.length === 0);

        let secao = document.querySelector('#containerOutrosPedidos');
        let lista = document.querySelector('#listaOutrosPedidos');
        let acompanhamentoVisivel = document.querySelector('#containerAcompanhamento')
            && !document.querySelector('#containerAcompanhamento').classList.contains('hidden');
        if (secao && lista) {
            if (PEDIDOS_HOJE.length === 0 || !acompanhamentoVisivel) {
                secao.classList.add('hidden');
            } else {
                lista.innerHTML = '';
                PEDIDOS_HOJE.forEach((p) => {
                    let ativo = aberto !== null && Number(p.idpedido) === aberto;
                    lista.innerHTML += pedido.method.montarItemBusca(p, ativo);
                });
                secao.classList.remove('hidden');
            }
        }

    },

    // "08/12 às 19:32" a partir de "2026-12-08 19:32:00" ou ISO.
    // Mesmo formato do card principal do pedido.
    formatarDataPedido: (valor) => {
        let d = new Date(valor);
        if (isNaN(d.getTime())) return '';
        return d.getDate().toString().padStart(2, '0') + '/' + (d.getMonth() + 1).toString().padStart(2, '0')
            + ' às ' + d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
    },

    // renderiza o acompanhamento (card principal, código de retirada,
    // etapas e modal) a partir da resposta de GET /pedido/:id. Usado
    // tanto pelo pedido salvo no aparelho quanto pelo pedido achado
    // pela busca por telefone — nos dois casos ORDER já está montado.
    exibirAcompanhamento: (response) => {

        // primeiro, carrega o card principal do pedido
        document.querySelector("#containerAcompanhamento").innerHTML = '';

        let temp = pedido.template.dadospedido.replace(/\${data}/g, pedido.method.formatarDataPedido(response.data.datacadastro))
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

    // liga o formulário de busca por telefone: botão, Enter e
    // máscara (XX) XXXXX-XXXX enquanto digita.
    inicializarBuscaPorTelefone: () => {

        let btn = document.querySelector('#btnBuscarPedido');
        if (btn) btn.addEventListener('click', () => pedido.method.buscarPedidosPorTelefone());

        let input = document.querySelector('#inputTelefoneBusca');
        if (input) {
            input.addEventListener('input', () => pedido.method.formatarTelefoneBusca());
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    pedido.method.buscarPedidosPorTelefone();
                }
            });
        }

        let btnOutro = document.querySelector('#btnBuscarOutroTelefone');
        if (btnOutro) btnOutro.addEventListener('click', () => pedido.method.voltarParaBusca());

    },

    // máscara do telefone enquanto digita: (19) 99999-9999
    // (ou (19) 9999-9999 com 10 dígitos).
    formatarTelefoneBusca: () => {

        let input = document.querySelector('#inputTelefoneBusca');
        if (!input) return;

        let d = input.value.replace(/\D/g, '').slice(0, 11);
        if (d.length === 0) {
            input.value = '';
            return;
        }

        let corte = d.length > 10 ? 7 : 6;
        let out = '(' + d.substring(0, 2);
        if (d.length >= 3) out += ') ' + d.substring(2, corte);
        if (d.length > corte) out += '-' + d.substring(corte);
        input.value = out;

    },

    // busca os pedidos recentes pelo telefone digitado. Abre o mais
    // recente direto; os demais ficam na lista para trocar.
    // Telefone sem pedido mostra mensagem amigável, sem erro.
    buscarPedidosPorTelefone: () => {

        let input = document.querySelector('#inputTelefoneBusca');
        let msg = document.querySelector('#msgBuscaPedido');
        let telefone = (input ? input.value : '').replace(/\D/g, '');

        if (telefone.length < 10) {
            if (msg) {
                msg.textContent = 'Digite o telefone completo com DDD, ex.: (19) 99999-9999.';
                msg.classList.remove('hidden');
            }
            return;
        }

        if (msg) msg.classList.add('hidden');
        app.method.loading(true);

        app.method.get('/pedido/telefone/' + telefone,
            (response) => {

                app.method.loading(false);

                if (response.status == "error") {
                    console.log(response.message);
                    if (msg) {
                        msg.textContent = 'Não encontramos pedidos com esse telefone nesta loja. Confira o número e tente novamente.';
                        msg.classList.remove('hidden');
                    }
                    return;
                }

                let pedidos = response.data || [];
                TELEFONE_BUSCA = telefone;

                // Regra do mesmo dia: a busca só mostra os pedidos
                // de hoje — os de ontem são descartados antes de
                // exibir. Se só houver pedidos de ontem, é como se
                // não existisse pedido: mensagem amigável.
                pedidos = pedidos.filter((p) => pedido.method.ehHoje(p.datacadastro));

                if (pedidos.length === 0) {
                    PEDIDOS_BUSCA = [];
                    pedido.method.mesclarListaHoje();
                    pedido.method.renderizarListaHoje();
                    if (msg) {
                        msg.textContent = 'Não encontramos pedidos com esse telefone nesta loja. Confira o número e tente novamente.';
                        msg.classList.remove('hidden');
                    }
                    return;
                }

                PEDIDOS_BUSCA = pedidos;
                pedido.method.mesclarListaHoje();
                pedido.method.renderizarListaHoje();
                // abre o mais recente direto
                pedido.method.abrirPedidoBuscado(pedidos[0], telefone);

            },
            (error) => {
                console.log('error', error);
                app.method.loading(false);
                if (msg) {
                    msg.textContent = 'Não foi possível buscar agora. Confira a conexão e tente novamente.';
                    msg.classList.remove('hidden');
                }
            }, true
        )

    },

    // uma linha da lista única de hoje (número, data/hora, tipo,
    // status e total). O clique abre o pedido pelo id em
    // PEDIDOS_HOJE. Pendente mostra "Aguardando confirmação". A
    // classe `ativo` marca o pedido aberto na lista ao lado do
    // acompanhamento.
    montarItemBusca: (p, ativo) => {

        let status = Number(p.idpedidostatus) === 1 ? 'Aguardando confirmação' : (p.pedidostatus || '');

        return pedido.template.itemBusca
            .replace(/\${idpedido}/g, p.idpedido)
            .replace(/\${ativo}/g, ativo ? 'ativo' : '')
            .replace(/\${data}/g, pedido.method.formatarDataPedido(p.datacadastro))
            .replace(/\${tipo}/g, p.idtipoentrega == 1 ? 'Entrega' : 'Retirada')
            .replace(/\${status}/g, status)
            .replace(/\${total}/g, `R$ ${Number(p.total).toFixed(2).replace('.', ',')}`);

    },

    // abre um pedido da lista única de hoje pelo id: resolve o
    // telefone da entrada (histórico local ou busca) e reaproveita
    // o caminho do pedido buscado — mesmo GET /pedido/:id, mesmo
    // acompanhamento, mesmo modal, com código de retirada.
    abrirPedidoHoje: (idpedido) => {

        let p = PEDIDOS_HOJE.find((e) => Number(e.idpedido) === Number(idpedido));
        if (!p) return;

        let telefone = (p.telefone || '').replace(/\D/g, '') || TELEFONE_BUSCA;
        if (!telefone) {
            let pedidoLocal = app.method.obterValorSessao('order');
            if (pedidoLocal) {
                try { telefone = (JSON.parse(pedidoLocal).telefonecliente || '').replace(/\D/g, ''); } catch (e) {}
            }
        }
        if (!telefone) return;

        pedido.method.abrirPedidoBuscado({ idpedido: p.idpedido }, telefone);

    },

    // abre o acompanhamento de um pedido achado pela busca (ou
    // tocado na lista "Meus pedidos").
    abrirPedidoBuscado: (p, telefone) => {

        PEDIDO_BUSCADO = { idpedido: p.idpedido, telefone: telefone };
        PEDIDO_PRIMEIRA_CARGA = true;
        NAO_ABRIR_PEDIDO_SALVO = false;

        document.querySelector('#containerNenhumPedido').classList.add('hidden');
        document.querySelector('#containerAcompanhamento').classList.remove('hidden');
        pedido.method.renderizarListaHoje();
        pedido.method.obterUltimoPedido();

    },

    // carrega o acompanhamento de um pedido achado pela busca: o
    // mesmo GET /pedido/:id?telefone= do pedido salvo. O id é
    // numérico (curto), então o servidor devolve `data` + `cart`
    // (itens) — a partir daí monta o ORDER que o modal espera.
    carregarPedidoBuscado: (idpedido, telefone) => {

        if (PEDIDO_PRIMEIRA_CARGA) app.method.loading(true);

        app.method.get('/pedido/' + idpedido + '?telefone=' + encodeURIComponent(telefone),
            (response) => {

                PEDIDO_PRIMEIRA_CARGA = false;
                app.method.loading(false);

                if (response.status == "error") {
                    console.log(response.message)
                    return;
                }

                ORDER = pedido.method.montarOrderBuscado(response.data, response.cart, idpedido);
                pedido.method.mesclarPedidoServidor(response.data, idpedido);
                pedido.method.exibirAcompanhamento(response);

            },
            (error) => {
                console.log('error', error)
                PEDIDO_PRIMEIRA_CARGA = false;
                app.method.loading(false);
            }, true
        )

    },

    // Monta o ORDER que o modal "Ver Pedido" (carregarModalDetalhes)
    // espera, a partir da resposta do servidor — o pedido buscado
    // não tem ORDER no aparelho. Os itens vêm no `cart` (linhas
    // planas do obterItensPedido) e são agrupados por idpedidoitem,
    // no mesmo padrão do painel (painel/js/pedidos.js). Nome,
    // telefone, forma de pagamento, troco e taxa vêm do `data`.
    montarOrderBuscado: (data, cart, idpedido) => {

        let itens = [];

        if (Array.isArray(cart)) {
            let grupos = cart.reduce((acc, item) => {
                (acc[item.idpedidoitem] = acc[item.idpedidoitem] || []).push(item);
                return acc;
            }, {});

            for (let key in grupos) {
                let obj = grupos[key];
                let item = {
                    guid: 'item-' + obj[0].idpedidoitem,
                    nome: obj[0].nome,
                    observacao: obj[0].observacao || '',
                    quantidade: obj[0].quantidade,
                    valor: obj[0].valor,
                    opcionais: []
                };
                obj.forEach((e) => {
                    if (e.idopcionalitem != null) {
                        item.opcionais.push({
                            idopcionalitem: e.idopcionalitem,
                            nomeopcional: e.nomeopcional,
                            valoropcional: e.valoropcional
                        });
                    }
                });
                itens.push(item);
            }
        }

        return {
            order: idpedido,
            nomecliente: data.nomecliente,
            telefonecliente: data.telefonecliente,
            idformapagamento: data.idformapagamento,
            troco: data.troco,
            taxaentrega: Number(data.taxaentrega || 0),
            cart: itens
        };

    },

    // volta ao formulário de busca (mantém o telefone digitado e a
    // lista de hoje). O poll não reabre o pedido salvo sozinho: o
    // cliente voltou para a busca de propósito. Ele reabre o pedido
    // salvo tocando nele na lista "Meus pedidos".
    voltarParaBusca: () => {

        PEDIDO_BUSCADO = null;
        ORDER = null;
        NAO_ABRIR_PEDIDO_SALVO = true;

        document.querySelector('#containerAcompanhamento').classList.add('hidden');
        document.querySelector('#containerOutrosPedidos').classList.add('hidden');
        document.querySelector('#containerNenhumPedido').classList.remove('hidden');
        pedido.method.mesclarListaHoje();
        pedido.method.renderizarListaHoje();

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

        // carrega o carrinho (pedido buscado sem `cart` na resposta
        // renderiza só os dados do cliente/pagamento, sem quebrar)
        (ORDER.cart || []).forEach((e, i) => {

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

        // Sem itens (pedido buscado cuja resposta não trouxe `cart`):
        // o total vem do servidor, já com a taxa. Com itens, soma
        // os itens + taxa, como no pedido salvo.
        if (!ORDER.cart || ORDER.cart.length === 0) {

            total = Number(data.total || 0);

        } else {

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

    // Linha da lista única de hoje ("Meus pedidos", 2026-12-08):
    // número, data/hora, tipo (Entrega/Retirada), status e total.
    // O clique abre o pedido pelo id em PEDIDOS_HOJE. A classe
    // `ativo` marca o pedido aberto na lista ao lado do
    // acompanhamento.
    itemBusca: `
        <button type="button" class="card card-busca-pedido \${ativo}" onclick="pedido.method.abrirPedidoHoje(\${idpedido})">
            <div class="infos">
                <p class="name mb-1"><b>Pedido Nº \${idpedido} · \${data}</b></p>
                <span class="text mb-0">\${tipo} · \${status} · \${total}</span>
            </div>
            <div class="detalhes-produto-acoes">
                <i class="fas fa-chevron-right"></i>
            </div>
        </button>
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
