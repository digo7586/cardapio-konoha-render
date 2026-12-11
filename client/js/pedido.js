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
var TELEFONE_BUSCA_LOJA = ''; // loja da última busca (cache não cruza loja)
// Sequência das cargas do acompanhamento: o poll de 3s e o clique
// na lista disparam GETs que podem voltar fora de ordem. Só a
// resposta da carga MAIS RECENTE pode desenhar a tela — sem isto,
// a resposta atrasada de um pedido anterior sobrescrevia o pedido
// aberto (número de um pedido com código/detalhes de outro).
var CARGA_PEDIDO_SEQ = 0;
var PEDIDO_CARREGADO_ID = null; // último pedido exibido com sucesso

// Histórico "Meus pedidos" (2026-12-08, salvo sempre desde
// 2026-12-08): a lista é a união do histórico local
// (`meus_pedidos`, no aparelho) com o resultado da busca por
// telefone — sem repetir o mesmo id, no máx. 10, mais recente
// primeiro. Nada é descartado por data: um pedido de ontem (ou
// de semanas atrás) continua na lista, igual ao iFood.
// PEDIDOS_HISTORICO guarda as entradas do histórico já
// enriquecidas com os dados do servidor (número, total, status,
// tipo); PEDIDOS_LISTA é a lista única que a página renderiza,
// no formulário e ao lado do acompanhamento. LISTA_ASSINATURA
// evita reescrever o HTML da lista no poll de 3s quando nada
// mudou.
var PEDIDOS_LISTA = [];
var PEDIDOS_HISTORICO = [];
var LISTA_ASSINATURA = '';
// O cliente voltou para a busca: o poll de 3s não reabre o
// pedido salvo sozinho.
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
        // Histórico "Meus pedidos": limita o histórico a 10
        // entradas e busca os dados dos pedidos no servidor.
        pedido.method.carregarHistorico();
        // Busca automática por telefone (2026-12-08): a lista
        // "Meus pedidos" já vem com os 3 últimos pedidos, sem o
        // cliente digitar o telefone.
        pedido.method.buscarPedidosAutomaticamente();

    }

}

pedido.method = {

    // obtem último pedido
    obterUltimoPedido: () => {

        // Pedido escolhido na lista "Meus pedidos" (busca por
        // telefone ou histórico local): o poll de 3s acompanha
        // ele, não o pedido salvo — o cliente pode ter tocado
        // num pedido mais antigo da lista.
        if (PEDIDO_BUSCADO) {
            pedido.method.carregarPedidoBuscado(PEDIDO_BUSCADO.idpedido, PEDIDO_BUSCADO.telefone);
            return;
        }

        // primeiro, pega o carrinho que já existe no local
        let pedidoLocal = app.method.obterValorSessao('order');

        if (pedidoLocal != undefined && !NAO_ABRIR_PEDIDO_SALVO) {

            let order = JSON.parse(pedidoLocal);

            // Pedido salvo de OUTRA loja (localStorage é por origem,
            // compartilhado entre as lojas): não abre nesta loja.
            if (!app.method.registroEhDaLojaAtual(order)) {
                pedido.method.mostrarFormularioBusca();
                return;
            }

            ORDER = order;

            console.log('order', order);

            // Salvo sempre (2026-12-08): o pedido salvo abre
            // direto mesmo que seja de outro dia — a lista
            // "Meus pedidos" não descarta por data.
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

            let seq = ++CARGA_PEDIDO_SEQ;
            let idEsperado = Number(order.order);
            app.method.get('/pedido/' + order.order + '?telefone=' + encodeURIComponent(telefone),
                (response) => {

                    if (seq !== CARGA_PEDIDO_SEQ) return; // resposta atrasada
                    console.log(response)
                    PEDIDO_PRIMEIRA_CARGA = false;
                    app.method.loading(false);

                    if (response.status == "error" || !pedido.method.respostaEhDoPedido(response, idEsperado)) {
                        console.log(response.message)
                        // Salvo não confirmado nesta loja (ex.: legado
                        // de outra loja): mostra busca + lista em vez
                        // de acompanhamento vazio/defasado.
                        if (PEDIDO_CARREGADO_ID !== idEsperado) pedido.method.mostrarFormularioBusca();
                        return;
                    }

                    ORDER = order;
                    PEDIDO_CARREGADO_ID = idEsperado;
                    pedido.method.mesclarPedidoServidor(response.data, idEsperado);
                    pedido.method.exibirAcompanhamento(response, idEsperado);

                },
                (error) => {
                    if (seq !== CARGA_PEDIDO_SEQ) return;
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

    // A resposta é mesmo do pedido pedido? O servidor devolve
    // data.idpedido; se vier diferente, é resposta de outra carga
    // e nunca pode desenhar número/código/modal deste pedido.
    respostaEhDoPedido: (response, idpedido) => {
        if (!response || !response.data) return false;
        if (response.data.idpedido == null) return true; // servidor antigo
        return Number(response.data.idpedido) === Number(idpedido);
    },

    // mostra o formulário de busca (sem pedido aberto): esconde o
    // acompanhamento e a lista lateral e renderiza a lista única
    // no formulário.
    mostrarFormularioBusca: () => {

        ORDER = null;
        document.querySelector('#containerNenhumPedido').classList.remove('hidden');
        document.querySelector('#containerAcompanhamento').classList.add('hidden');
        document.querySelector('#containerOutrosPedidos').classList.add('hidden');
        pedido.method.mesclarLista();
        pedido.method.renderizarLista();

    },

    // limita o histórico local às 10 entradas mais recentes e
    // grava a lista limitada de volta. Não descarta por data:
    // salvo sempre (2026-12-08), o pedido de ontem continua na
    // lista. Roda no carregamento da página, dentro de
    // carregarHistorico.
    limitarHistoricoLocal: () => {
        let historico = app.method.lerHistoricoPedidos()
            .filter((e) => e && e.idpedido != null);
        app.method.gravarHistoricoPedidos(historico);
        // gravarHistoricoPedidos já limita a 10, mas a lista lida pode
        // ter mais de 10 se foi gravada por outro caminho: devolver
        // limitada também, para carregarHistorico não buscar
        // detalhes de pedidos que nem cabem na lista.
        return historico.slice(0, 10);
    },

    // busca no servidor os dados dos pedidos do histórico local
    // (número, total, status, tipo) para exibir na lista
    // "Meus pedidos". O telefone guardado junto com cada entrada é
    // o usado na consulta — sem telefone, a entrada só aparece
    // depois que o cliente buscar por telefone. O pedido salvo
    // não é buscado aqui: o fluxo principal já o carrega.
    carregarHistorico: () => {

        let historico = pedido.method.limitarHistoricoLocal();
        if (historico.length === 0) return;

        historico.forEach((entrada) => {
            // Pedido gravado como de outra loja não entra nesta lista.
            if (!app.method.registroEhDaLojaAtual(entrada)) return;
            let telefone = (entrada.telefone || '').replace(/\D/g, '');
            if (!telefone) return;

            // Entrada nova (com loja gravada no checkout): já entra
            // na lista na hora — inclusive o pedido recém-criado no
            // topo — e o GET abaixo só enriquece status/total/código.
            // Legado sem loja só entra depois que o servidor confirmar
            // que o pedido é desta loja (não vaza pedido de outra).
            if (entrada.loja) {
                pedido.method.mesclarPedidoLocal(entrada);
            }

            app.method.get('/pedido/' + entrada.idpedido + '?telefone=' + encodeURIComponent(telefone),
                (response) => {
                    if (response.status == "error" || !pedido.method.respostaEhDoPedido(response, entrada.idpedido)) return;
                    pedido.method.mesclarPedidoServidor(response.data, entrada.idpedido);
                },
                (error) => {
                    console.log('error', error);
                }, true
            );
        });

    },

    // Busca automática por telefone (2026-12-08): ao abrir a
    // página, a lista "Meus pedidos" já vem com os pedidos
    // recentes, sem o cliente digitar o telefone. O telefone vem
    // da entrada mais recente do histórico local que tenha um;
    // se não houver, do `telefonecliente` do pedido salvo. Sem
    // telefone guardado no aparelho, não faz nada — o formulário
    // "Buscar meu pedido" continua como antes. Silenciosa: sem
    // overlay de loading, sem mensagem de erro e sem abrir nenhum
    // pedido. TELEFONE_BUSCA é preenchido antes da chamada para
    // a busca manual não repetir o mesmo telefone depois. O
    // enriquecimento individual de carregarHistorico continua
    // existindo (cobre entradas com telefone diferente deste);
    // a mescla sem duplicar já existe em mesclarLista().
    buscarPedidosAutomaticamente: () => {

        let telefone = '';
        let historico = pedido.method.limitarHistoricoLocal();
        // Primeiro o telefone de pedido DESTA loja; legado sem loja
        // só como reserva (a busca no servidor filtra pela loja).
        for (let i = 0; i < historico.length; i++) {
            if (!historico[i].loja || !app.method.registroEhDaLojaAtual(historico[i])) continue;
            telefone = (historico[i].telefone || '').replace(/\D/g, '');
            if (telefone) break;
        }
        if (!telefone) {
            for (let i = 0; i < historico.length; i++) {
                if (historico[i].loja && !app.method.registroEhDaLojaAtual(historico[i])) continue;
                telefone = (historico[i].telefone || '').replace(/\D/g, '');
                if (telefone) break;
            }
        }
        if (!telefone) {
            let pedidoLocal = app.method.obterValorSessao('order');
            if (pedidoLocal) {
                try {
                    let salvo = JSON.parse(pedidoLocal);
                    if (app.method.registroEhDaLojaAtual(salvo)) {
                        telefone = (salvo.telefonecliente || '').replace(/\D/g, '');
                    }
                } catch (e) {}
            }
        }
        if (!telefone) return;
        if (telefone === TELEFONE_BUSCA && TELEFONE_BUSCA_LOJA === app.method.obterChaveLojaAtual()) return;
        TELEFONE_BUSCA = telefone;
        TELEFONE_BUSCA_LOJA = app.method.obterChaveLojaAtual();

        app.method.get('/pedido/telefone/' + telefone,
            (response) => {
                if (response.status == "error") return;
                PEDIDOS_BUSCA = response.data || [];
                pedido.method.mesclarLista();
                pedido.method.renderizarLista();
            },
            (error) => {
                console.log('error', error);
            }, true
        );

    },

    // normaliza uma linha da busca por telefone para o formato da
    // lista única. O status vira número 1-6 ou null (desconhecido)
    // — ver normalizarStatusPedido.
    normalizarPedidoBusca: (p) => {
        return {
            idpedido: Number(p.idpedido),
            datacadastro: p.datacadastro,
            total: Number(p.total || 0),
            idtipoentrega: p.idtipoentrega,
            idpedidostatus: pedido.method.normalizarStatusPedido(p.idpedidostatus),
            pedidostatus: p.pedidostatus || '',
            telefone: (p.telefonecliente || '').replace(/\D/g, ''),
            loja: app.method.obterChaveLojaAtual(),
            codigo_retirada: p.codigo_retirada || null
        };
    },

    // normaliza a resposta de GET /pedido/:id para o formato da
    // lista única. O `data` não traz o id — vem do pedido
    // consultado. O status vira número 1-6 ou null (desconhecido)
    // — ver normalizarStatusPedido.
    normalizarPedidoServidor: (data, idpedido) => {
        return {
            idpedido: Number(idpedido),
            datacadastro: data.datacadastro,
            total: Number(data.total || 0),
            idtipoentrega: data.idtipoentrega,
            idpedidostatus: pedido.method.normalizarStatusPedido(data.idpedidostatus),
            pedidostatus: data.pedidostatus || '',
            telefone: (data.telefonecliente || '').replace(/\D/g, ''),
            loja: app.method.obterChaveLojaAtual(),
            codigo_retirada: data.codigo_retirada || null
        };
    },

    // Status 1-6 como número; qualquer outra coisa (ausente,
    // nulo, 0, texto inválido, fora da faixa) vira null — status
    // desconhecido, que a lista renderiza neutro (nunca como
    // Pendente) até o status real chegar.
    normalizarStatusPedido: (valor) => {
        let n = Number(valor);
        return (valor == null || !n || n < 1 || n > 6) ? null : n;
    },

    // acrescenta (ou atualiza) um pedido na parte do histórico da
    // lista, a partir dos dados do servidor, e re-renderiza
    // a lista. O GET /pedido/:id é a fonte mais fresca daquele
    // pedido (o poll de 3 s e a abertura pela lista passam por
    // aqui), por isso ele atualiza TAMBÉM a cópia em PEDIDOS_BUSCA
    // quando o pedido está lá: mesclarLista dá precedência à busca
    // por telefone, e sem isto a linha ficava com o status da
    // busca antiga mesmo depois de o pedido mudar de status —
    // foi o caso do Nº 97 (2026-12-08): a busca o trouxe como
    // Pendente, a loja aceitou, a linha do tempo (GET fresco)
    // mostrava "Preparando" e a linha na lista continuava
    // lavanda com relógio. Com a atualização nos dois lugares,
    // a linha acompanha o status real.
    // entrada local ainda não enriquecida (status desconhecido):
    // garante o recém-criado na lista mesmo antes do GET voltar.
    mesclarPedidoLocal: (entrada) => {
        let id = Number(entrada.idpedido);
        if (PEDIDOS_HISTORICO.some((e) => Number(e.idpedido) === id)) return;
        if (PEDIDOS_BUSCA.some((e) => Number(e.idpedido) === id)) return;
        PEDIDOS_HISTORICO.push({
            idpedido: id,
            datacadastro: entrada.data,
            total: 0,
            idtipoentrega: entrada.codigo_retirada ? 2 : null,
            idpedidostatus: null,
            pedidostatus: '',
            telefone: (entrada.telefone || '').replace(/\D/g, ''),
            loja: entrada.loja,
            codigo_retirada: entrada.codigo_retirada || null
        });
        pedido.method.mesclarLista();
        pedido.method.renderizarLista();
    },

    mesclarPedidoServidor: (data, idpedido) => {
        let normalizado = pedido.method.normalizarPedidoServidor(data, idpedido);
        let i = PEDIDOS_HISTORICO.findIndex((e) => Number(e.idpedido) === Number(idpedido));
        if (i >= 0) PEDIDOS_HISTORICO[i] = normalizado;
        else PEDIDOS_HISTORICO.push(normalizado);
        let j = PEDIDOS_BUSCA.findIndex((e) => Number(e.idpedido) === Number(idpedido));
        if (j >= 0) PEDIDOS_BUSCA[j] = normalizado;
        pedido.method.mesclarLista();
        pedido.method.renderizarLista();
    },

    // monta a lista única: união do resultado da busca por
    // telefone com o histórico local enriquecido, sem repetir o
    // mesmo id, mais recente primeiro, no máx. 10. Sem filtro
    // por data: pedidos de outros dias continuam na lista.
    mesclarLista: () => {
        let mapa = new Map();
        PEDIDOS_BUSCA
            .forEach((p) => {
                let n = pedido.method.normalizarPedidoBusca(p);
                mapa.set(n.idpedido, n);
            });
        PEDIDOS_HISTORICO
            .forEach((n) => {
                if (n.loja && !app.method.registroEhDaLojaAtual(n)) return;
                if (!mapa.has(n.idpedido)) mapa.set(n.idpedido, n);
            });
        let lista = [...mapa.values()];
        lista.sort((a, b) => {
            let diff = new Date(b.datacadastro) - new Date(a.datacadastro);
            return diff !== 0 ? diff : b.idpedido - a.idpedido;
        });
        PEDIDOS_LISTA = lista.slice(0, 10);
    },

    // renderiza a lista única nos dois lugares onde ela
    // pode aparecer — no formulário (#listaPedidosBusca) e ao lado
    // do acompanhamento (#listaOutrosPedidos). Só um deles está
    // visível por vez (a lateral só aparece com o acompanhamento
    // aberto), então a lista nunca aparece duplicada na tela.
    // Exibe os 3 mais recentes INCLUINDO o pedido aberto/recém-
    // criado no topo, marcado como ativo (2026-12-11: excluir o
    // aberto fazia o pedido novo "sumir" da lista ao recarregar).
    // Não reescreve o HTML quando nada mudou — o poll de 3s
    // chama isto toda vez.
    renderizarLista: () => {

        let aberto = PEDIDO_BUSCADO ? Number(PEDIDO_BUSCADO.idpedido)
            : (ORDER && ORDER.order != null ? Number(ORDER.order) : null);

        let assinatura = PEDIDOS_LISTA.map((p) => p.idpedido + ':' + p.idpedidostatus + ':' + p.total + ':' + p.datacadastro + ':' + (p.codigo_retirada || '')).join('|')
            + '#aberto=' + aberto + '#loja=' + app.method.obterChaveLojaAtual();
        if (assinatura === LISTA_ASSINATURA) return;
        LISTA_ASSINATURA = assinatura;

        let outros = PEDIDOS_LISTA.slice(0, 3);

        let titulo = document.querySelector('#tituloListaBusca');
        let listaForm = document.querySelector('#listaPedidosBusca');
        if (listaForm) {
            listaForm.innerHTML = '';
            outros.forEach((p) => {
                listaForm.innerHTML += pedido.method.montarItemBusca(p, aberto !== null && Number(p.idpedido) === aberto);
            });
        }
        if (titulo) titulo.classList.toggle('hidden', outros.length === 0);

        let secao = document.querySelector('#containerOutrosPedidos');
        let lista = document.querySelector('#listaOutrosPedidos');
        let acompanhamentoVisivel = document.querySelector('#containerAcompanhamento')
            && !document.querySelector('#containerAcompanhamento').classList.contains('hidden');
        if (secao && lista) {
            if (outros.length === 0 || !acompanhamentoVisivel) {
                secao.classList.add('hidden');
            } else {
                lista.innerHTML = '';
                outros.forEach((p) => {
                    lista.innerHTML += pedido.method.montarItemBusca(p, aberto !== null && Number(p.idpedido) === aberto);
                });
                secao.classList.remove('hidden');
            }
        }

    },

    // "DD/MM" a partir de "2026-12-08 19:32:00" ou ISO. Só para
    // a linha compacta da lista "Meus pedidos" — o cartão
    // principal do acompanhamento continua usando
    // formatarDataPedido ("DD/MM às HH:MM").
    formatarDataCurtaPedido: (valor) => {
        let d = new Date(valor);
        if (isNaN(d.getTime())) return '';
        return d.getDate().toString().padStart(2, '0') + '/' + (d.getMonth() + 1).toString().padStart(2, '0');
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
    // (2026-12-08) O cartão principal mostra o NÚMERO do pedido
    // ("Pedido Nº 105"): antes ele mostrava só data e valor, e o
    // número do pedido aberto não aparecia em lugar nenhum da tela
    // — no teste ao vivo o usuário associou a linha "Pedido Nº 104"
    // da lista (o pedido ANTIGO, concluído) ao pedido de teste
    // (105, código 5516), e a linha verde dele pareceu "travada".
    // Com o número no cartão, o pedido acompanhado é identificável
    // e não se confunde com as linhas da lista.
    exibirAcompanhamento: (response, idpedido) => {

        // primeiro, carrega o card principal do pedido
        document.querySelector("#containerAcompanhamento").innerHTML = '';

        // Número e código vêm da MESMA resposta do servidor (data),
        // nunca de um ORDER global que outra carga pode ter trocado.
        let numero = idpedido != null ? idpedido
            : (response.data.idpedido != null ? response.data.idpedido
            : (ORDER && ORDER.order != null ? ORDER.order : ''));
        let temp = pedido.template.dadospedido.replace(/\${numero}/g, numero ? 'Pedido Nº ' + numero : '')
            .replace(/\${data}/g, pedido.method.formatarDataPedido(response.data.datacadastro))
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

        // Busca automática (2026-12-08) já trouxe os pedidos
        // deste telefone: não busca o mesmo telefone de novo, só
        // reexibe a lista e abre o mais recente direto.
        if (telefone === TELEFONE_BUSCA && TELEFONE_BUSCA_LOJA === app.method.obterChaveLojaAtual() && PEDIDOS_BUSCA.length > 0) {
            if (msg) msg.classList.add('hidden');
            pedido.method.mesclarLista();
            pedido.method.renderizarLista();
            pedido.method.abrirPedidoBuscado(PEDIDOS_BUSCA[0], telefone);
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
                TELEFONE_BUSCA_LOJA = app.method.obterChaveLojaAtual();

                // Salvo sempre (2026-12-08): a busca mostra os 5
                // recentes independente da data — pedidos de
                // outros dias continuam na lista. Só cai na
                // mensagem amigável quando o servidor não devolve
                // nenhum pedido.
                if (pedidos.length === 0) {
                    PEDIDOS_BUSCA = [];
                    pedido.method.mesclarLista();
                    pedido.method.renderizarLista();
                    if (msg) {
                        msg.textContent = 'Não encontramos pedidos com esse telefone nesta loja. Confira o número e tente novamente.';
                        msg.classList.remove('hidden');
                    }
                    return;
                }

                PEDIDOS_BUSCA = pedidos;
                pedido.method.mesclarLista();
                pedido.method.renderizarLista();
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

    // Ícone e cor por status da linha de "Meus pedidos"
    // (2026-12-08): a linha usa a mesma estrutura da linha do
    // tempo (quadradinho com ícone + texto), mas a cor fica SÓ
    // NO ÍCONE (2026-12-08, pedido do usuário — antes a linha
    // inteira era tingida): o quadrado do ícone leva o fundo
    // tingido com o glifo na cor DO STATUS — as MESMAS cores do
    // passo ativo correspondente lá em cima (classes .status-*
    // do brand.css, mesmos tokens do painel), sem depender do
    // tipo do pedido: desde os 4 passos (2026-12-08) a cor do
    // passo ativo é por status, então as variantes `-ret`
    // sumiram. O 2º parâmetro (tipo) fica só por
    // compatibilidade com a chamada em montarItemBusca — a cor
    // não depende mais dele. Ícones: os mesmos da linha do
    // tempo — o Aceito usa o `far fa-thumbs-up` da pílula
    // Aceito do painel. Status desconhecido/ausente NÃO cai
    // mais no visual de Pendente (era o que mostrava a cor
    // errada no pedido Nº 97): fica neutro (quadrado branco,
    // ícone cinza) até o status real chegar — ver
    // normalizarStatusPedido e mesclarPedidoServidor. E a linha
    // do pedido ABERTO aparece na lista marcada como ativa desde
    // 2026-12-11, com a cor do PRÓPRIO status: uma linha verde é
    // sempre a de um pedido concluído, nunca a do pedido novo
    // pendente — CONFIRMADO no
    // teste ao vivo de 2026-12-08 17:11–17:33 (a linha verde era
    // a do Nº 104 antigo, concluído, e ficou verde em TODAS as
    // fases do pedido de teste 105, código 5516 — só "bateu" no
    // fim por coincidência; a linha do tempo e o painel estavam
    // certos em todas as fases). O usuário a associou ao pedido
    // de teste porque o cartão do pedido aberto não mostrava o
    // número — corrigido em exibirAcompanhamento, que agora
    // mostra "Pedido Nº 105" no cartão.
    iconeStatusPedido: (idpedidostatus, idtipoentrega) => {
        switch (Number(idpedidostatus)) {
            case 1: return { classe: 'busca-pendente', icone: '<i class="fas fa-clock"></i>' };
            case 2: return { classe: 'busca-aceito', icone: '<i class="far fa-thumbs-up"></i>' };
            case 3: return { classe: 'busca-preparo', icone: '<i class="fas fa-utensils"></i>' };
            case 4: return { classe: 'busca-entrega', icone: '<i class="fas fa-truck"></i>' };
            case 5: return { classe: 'busca-concluido', icone: '<i class="fas fa-check-circle"></i>' };
            case 6: return { classe: 'busca-cancelado', icone: '<i class="fas fa-times"></i>' };
            default: return { classe: 'busca-desconhecido', icone: '<i class="fas fa-question-circle"></i>' };
        }
    },

    // uma linha fina da lista única (só "Pedido Nº N · DD/MM",
    // 2026-12-08): sem tipo, sem status e sem total. O clique
    // abre o pedido pelo id em PEDIDOS_LISTA. A classe `ativo`
    // marca o pedido aberto/recém-criado, que fica no topo da
    // lista (desde 2026-12-11 ele não some ao recarregar).
    // (2026-12-08) A linha tem a mesma estrutura da linha do
    // tempo — quadradinho com ícone à esquerda e o texto ao
    // lado — com a cor do status SÓ no ícone (classe + ícone
    // vindos de iconeStatusPedido, por status, igual nos dois
    // tipos de pedido; a linha em si é neutra desde 2026-12-08).
    // O texto continua só número e data.
    montarItemBusca: (p, ativo) => {

        let status = pedido.method.iconeStatusPedido(p.idpedidostatus, p.idtipoentrega);

        return pedido.template.itemBusca
            .replace(/\${idpedido}/g, p.idpedido)
            .replace(/\${ativo}/g, ativo ? 'ativo' : '')
            .replace(/\${status}/g, status.classe)
            .replace(/\${icone}/g, status.icone)
            .replace(/\${data}/g, pedido.method.formatarDataCurtaPedido(p.datacadastro));

    },

    // abre um pedido da lista única pelo id: resolve o
    // telefone da entrada (histórico local ou busca) e reaproveita
    // o caminho do pedido buscado — mesmo GET /pedido/:id, mesmo
    // acompanhamento, mesmo modal, com código de retirada.
    abrirPedido: (idpedido) => {

        let p = PEDIDOS_LISTA.find((e) => Number(e.idpedido) === Number(idpedido));
        if (!p) {
            // Linha renderizada antes de uma mescla: resolve pelo
            // histórico local desta loja em vez de ignorar o clique.
            let entrada = app.method.lerHistoricoPedidos()
                .find((e) => Number(e.idpedido) === Number(idpedido) && app.method.registroEhDaLojaAtual(e));
            if (!entrada) return;
            p = { idpedido: entrada.idpedido, telefone: entrada.telefone };
        }

        let telefone = (p.telefone || '').replace(/\D/g, '')
            || (TELEFONE_BUSCA_LOJA === app.method.obterChaveLojaAtual() ? TELEFONE_BUSCA : '');
        if (!telefone) {
            let pedidoLocal = app.method.obterValorSessao('order');
            if (pedidoLocal) {
                try {
                    let salvo = JSON.parse(pedidoLocal);
                    if (app.method.registroEhDaLojaAtual(salvo)) {
                        telefone = (salvo.telefonecliente || '').replace(/\D/g, '');
                    }
                } catch (e) {}
            }
        }
        if (!telefone) return;

        pedido.method.abrirPedidoBuscado({ idpedido: p.idpedido }, telefone);

    },

    // abre o acompanhamento de um pedido achado pela busca (ou
    // tocado na lista "Meus pedidos").
    abrirPedidoBuscado: (p, telefone) => {

        PEDIDO_BUSCADO = { idpedido: p.idpedido, telefone: telefone };
        CARGA_PEDIDO_SEQ++; // invalida resposta atrasada do pedido anterior
        PEDIDO_PRIMEIRA_CARGA = true;
        NAO_ABRIR_PEDIDO_SALVO = false;

        document.querySelector('#containerNenhumPedido').classList.add('hidden');
        document.querySelector('#containerAcompanhamento').classList.remove('hidden');
        pedido.method.renderizarLista();
        pedido.method.obterUltimoPedido();

    },

    // carrega o acompanhamento de um pedido achado pela busca: o
    // mesmo GET /pedido/:id?telefone= do pedido salvo. O id é
    // numérico (curto), então o servidor devolve `data` + `cart`
    // (itens) — a partir daí monta o ORDER que o modal espera.
    carregarPedidoBuscado: (idpedido, telefone) => {

        if (PEDIDO_PRIMEIRA_CARGA) app.method.loading(true);

        let seq = ++CARGA_PEDIDO_SEQ;
        app.method.get('/pedido/' + idpedido + '?telefone=' + encodeURIComponent(telefone),
            (response) => {

                if (seq !== CARGA_PEDIDO_SEQ) return; // resposta atrasada
                PEDIDO_PRIMEIRA_CARGA = false;
                app.method.loading(false);

                if (response.status == "error" || !pedido.method.respostaEhDoPedido(response, idpedido)) {
                    console.log(response.message)
                    if (PEDIDO_CARREGADO_ID !== Number(idpedido)) {
                        PEDIDO_BUSCADO = null;
                        pedido.method.mostrarFormularioBusca();
                        let msg = document.querySelector('#msgBuscaPedido');
                        if (msg) {
                            msg.textContent = 'Não foi possível abrir este pedido nesta loja. Confira o telefone e tente novamente.';
                            msg.classList.remove('hidden');
                        }
                    }
                    return;
                }

                ORDER = pedido.method.montarOrderBuscado(response.data, response.cart, idpedido);
                PEDIDO_CARREGADO_ID = Number(idpedido);
                pedido.method.mesclarPedidoServidor(response.data, idpedido);
                pedido.method.exibirAcompanhamento(response, idpedido);

            },
            (error) => {
                if (seq !== CARGA_PEDIDO_SEQ) return;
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
            idpedido: idpedido,
            loja: app.method.obterChaveLojaAtual(),
            codigo_retirada: data.codigo_retirada || null,
            nomecliente: data.nomecliente,
            telefonecliente: data.telefonecliente,
            idformapagamento: data.idformapagamento,
            troco: data.troco,
            taxaentrega: Number(data.taxaentrega || 0),
            cart: itens
        };

    },

    // volta ao formulário de busca (mantém o telefone digitado e a
    // lista). O poll não reabre o pedido salvo sozinho: o
    // cliente voltou para a busca de propósito. Ele reabre o pedido
    // salvo tocando nele na lista "Meus pedidos".
    voltarParaBusca: () => {

        PEDIDO_BUSCADO = null;
        ORDER = null;
        CARGA_PEDIDO_SEQ++;
        NAO_ABRIR_PEDIDO_SALVO = true;

        document.querySelector('#containerAcompanhamento').classList.add('hidden');
        document.querySelector('#containerOutrosPedidos').classList.add('hidden');
        document.querySelector('#containerNenhumPedido').classList.remove('hidden');
        pedido.method.mesclarLista();
        pedido.method.renderizarLista();

    },

    // carrega as etapas do pedido (4 passos desde 2026-12-08):
    // "Pedido enviado!" → "Pedido aceito" → "Preparando" →
    // "Pedido pronto!" (retirada) / "Indo até você" (entrega).
    // Ativação por status: 1 → passo 1, 2 → passo 2, 3 → passo 3,
    // 4 → passo 4, 5 → passo 4 verde (concluído), 6 → template
    // cancelado. O passo ativo ganha a cor DO STATUS (classe
    // .status-* no cartão, mesmos tokens do painel) — nunca por
    // posição: o cartão de código de retirada desloca as posições
    // dentro de #containerAcompanhamento. Passos anteriores ficam
    // neutros (concluídos, sem `active`); passos seguintes ficam
    // `pending` (apagados). Status desconhecido não acende nenhum
    // passo (não afirma nada errado).
    carregarEtapas: (data) => {

        // Pedido recusado
        if (data.idpedidostatus == 6) {
            let temp = pedido.template.cancelado;
            document.querySelector("#containerAcompanhamento").innerHTML += temp;
            return;
        }

        let passos = [
            {
                icone: '<i class="fas fa-clock"></i>',
                titulo: 'Pedido enviado!',
                classe: 'status-pendente',
                descricao: 'Aguardando a confirmação da loja'
            },
            {
                // Ícone igual ao da pílula Aceito do painel
                // (painel/js/pedidos.js: `far fa-thumbs-up`).
                icone: '<i class="far fa-thumbs-up"></i>',
                titulo: 'Pedido aceito',
                classe: 'status-aceito',
                descricao: 'A loja confirmou seu pedido'
            },
            {
                icone: '<i class="fas fa-utensils"></i>',
                titulo: 'Preparando',
                classe: 'status-preparo',
                descricao: 'Seu pedido está sendo preparado'
            },
            {
                icone: data.idtipoentrega == 1 ? '<i class="fas fa-motorcycle"></i>' : '<i class="fas fa-box"></i>',
                titulo: data.idtipoentrega == 1 ? 'Indo até você' : 'Pedido pronto!',
                classe: 'status-entrega',
                descricao: data.idtipoentrega == 1 ? 'Saiu para entrega' : 'Seu pedido já pode ser retirado'
            }
        ];

        // Passo ativo por status (0 = "Pedido enviado!"). Status 5
        // (Concluído) acende o último passo em verde — a classe
        // vira `status-concluido` e o subtítulo depende do tipo:
        // retirada não é "entregue", é "retirado".
        let indiceAtivo = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 3 }[Number(data.idpedidostatus)];
        if (indiceAtivo === undefined) indiceAtivo = -1;

        passos.forEach((passo, i) => {
            let html = pedido.template.etapa
                .replace(/\${icone}/g, passo.icone)
                .replace(/\${titulo}/g, passo.titulo);

            if (i === indiceAtivo) {
                let classeAtiva = Number(data.idpedidostatus) === 5 ? 'status-concluido' : passo.classe;
                let descricao = Number(data.idpedidostatus) === 5
                    ? (data.idtipoentrega == 1 ? 'Seu pedido foi entregue' : 'Seu pedido foi retirado')
                    : passo.descricao;
                html = html.replace(/\${status}/g, 'active ' + classeAtiva)
                    .replace(/\${status-icon}/g, '')
                    .replace(/\${descricao}/g, descricao);
            } else {
                html = html.replace(/\${status}/g, i < indiceAtivo ? '' : 'pending')
                    .replace(/\${status-icon}/g, 'status')
                    .replace(/\${descricao}/g, '');
            }

            document.querySelector("#containerAcompanhamento").innerHTML += html;
        });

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

        // Código de retirada no modal: o mesmo data.codigo_retirada
        // do servidor exibido no cartão e gravado no painel.
        let caixaCodigo = document.querySelector("#containerCodigoRetiradaModal");
        if (caixaCodigo) {
            let mostrarCodigo = data.idtipoentrega == 2 && data.codigo_retirada && data.idpedidostatus != 6;
            caixaCodigo.classList.toggle('hidden', !mostrarCodigo);
            if (mostrarCodigo) {
                document.querySelector("#lblCodigoRetiradaModal").innerText = data.codigo_retirada;
            }
        }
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
                    <p class="name-total mb-0"><b>\${numero}</b></p>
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

    // Linha fina da lista única ("Meus pedidos", 2026-12-08):
    // só "Pedido Nº N · DD/MM", uma linha só, fonte pequena.
    // Sem tipo, sem status e sem total e sem setinha — a linha
    // inteira é o botão que abre o pedido pelo id em
    // PEDIDOS_LISTA. A classe `ativo` marca o pedido aberto.
    // (2026-12-08) Mesma estrutura da linha do tempo
    // (.img-icon-details + texto): o quadradinho leva o ícone
    // do status (${icone}) e a classe de cor (${status}).
    itemBusca: `
        <button type="button" class="card card-busca-pedido \${status} \${ativo}" onclick="pedido.method.abrirPedido(\${idpedido})">
            <span class="img-icon-details img-icon-busca">\${icone}</span>
            <span class="name">Pedido Nº \${idpedido} · \${data}</span>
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
