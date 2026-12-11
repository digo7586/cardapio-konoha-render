const moment = require('moment-timezone');
const AcessoDados = require('../db/acessodados.js');
const db = new AcessoDados();
const ReadCommandSql = require('../common/readCommandSql.js');
const readCommandSql = new ReadCommandSql();
const isolamento = require('../common/isolamentoLoja.js');
const email = require('../common/email.js');
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const Acesso = new UsuarioTokenAcesso();

// Chave da API Geoapify — NUNCA escreva a chave no código.
// Defina a variável de ambiente GEOAPIFY_KEY no Render e no Railway.
const key = process.env.GEOAPIFY_KEY;

if (!key) {
    throw new Error(
        'GEOAPIFY_KEY não definida: configure a variável de ambiente GEOAPIFY_KEY ' +
        'com a chave da API Geoapify antes de iniciar o aplicativo.'
    );
}

const controllers = () => {

    // obtem a rota (lat, long) e calcula a taxa do delivery por km (se for taxa por distancia)
    const calcularTaxaDelivery = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            // primeiro obtem a lat e long do endereço da empresa
            var ComandoSQL = await readCommandSql.retornaStringSql('obterDadosCompletos', 'empresa');
            var empresa = await db.Query(ComandoSQL, { idempresa: empresaId });

            if (!empresa || empresa.length === 0) {
                return { status: 'error', message: 'Loja não identificada.' };
            }

            const enderecoEmpresa = `${empresa[0].endereco}, ${empresa[0].numero}, ${empresa[0].bairro}, ${empresa[0].cidade}-${empresa[0].estado}, ${empresa[0].cep}`;
            const urlEncodeEmpresa = encodeURI(enderecoEmpresa);

                   console.log("ENDEREÇO EMPRESA:", enderecoEmpresa);

            const urlEmpresa = `https://api.geoapify.com/v1/geocode/search?text=${urlEncodeEmpresa}&apiKey=${key}`;
            const responseEmpresa = await fetch(urlEmpresa);
            const responseJsonEmpresa = await responseEmpresa.json();

             console.log('Geoapify empresa:', responseJsonEmpresa);

             // Validação da resposta empresa
            if (!responseJsonEmpresa.features || responseJsonEmpresa.features.length === 0) {
                return {
                status: 'error',
                message: 'Endereço da empresa não encontrado. Verifique os dados da empresa no cadastro!'
                }
            }


            // Agora obtem a lat e long do endereco do cliente
            const endereco = req.body.endereco;
            const urlEncode = encodeURI(endereco);

            console.log("ENDEREÇO CLIENTE:", endereco);

            const urlCliente = `https://api.geoapify.com/v1/geocode/search?text=${urlEncode}&apiKey=${key}`;
            const responseCliente = await fetch(urlCliente);
            const responseJsonCliente = await responseCliente.json();

            console.log('Geoapify cliente:', responseJsonCliente);

            // Validação da resposta cliente
        if (!responseJsonCliente.features || responseJsonCliente.features.length === 0) {
            return {
                status: 'error',
                message: 'Endereço de entrega não encontrado. Verifique o endereço digitado.'
            }
        }

         // Extrai lat/lon
        const latCliente = responseJsonCliente.features[0].properties.lat;
        const lonCliente = responseJsonCliente.features[0].properties.lon;
        const latEmpresa = responseJsonEmpresa.features[0].properties.lat;
        const lonEmpresa = responseJsonEmpresa.features[0].properties.lon;

        // Validação extra lat/lon
        if (latCliente == null || lonCliente == null || latEmpresa == null || lonEmpresa == null) {
            return {
                status: 'error',
                message: 'Não foi possível obter latitude/longitude dos endereços.'
            }
        }

        console.log('lat/lon empresa:', latEmpresa, lonEmpresa);
        console.log('lat/lon cliente:', latCliente, lonCliente);



             // Calcula a rota/distância entre empresa e cliente
        const distancia = await calcularDistancia(latCliente, lonCliente, latEmpresa, lonEmpresa);

        if (distancia.status == 'error') {
            return {
                status: 'error',
                message: 'Falha ao obter rota entre empresas e cliente.'
            }
        }

         // Validação do retorno da distância
        if (!distancia.data.features || distancia.data.features.length === 0) {
            return {
                status: 'error',
                message: 'Não foi possível calcular a distância da rota (API Geo).'
            }
        }
        if (distancia.data.features[0].properties.distance == null) {
            return {
                status: 'error',
                message: 'Distância da rota não encontrada (API Geo).'
            }
        }

            // calcula a distância em KM (a distancia vem em metros da api geo)
            const distanciaKm = (distancia.data.features[0].properties.distance) / 1000;

            console.log('distanciaKm:', distanciaKm);

            // obtem qual taxa se adequa a esta distancia
            var ComandoSQLTaxa = await readCommandSql.retornaStringSql('obterValorTaxaPorKm', 'entrega');
            var taxas = await db.Query(ComandoSQLTaxa, { distancia: distanciaKm, idempresa: empresaId });

            if (taxas.length > 0) {
                return {
                    status: 'success',
                    taxa: taxas[0].valor,
                    idtaxa: taxas[0].idtaxaentrega
                }
            }
            else {
                // Nenhuma faixa cobre a distância: o endereço está fora
                // da área de entrega da loja. Erro em vez de taxa 0 —
                // taxa 0 aqui seria entrega grátis fora da área.
                return {
                    status: 'error',
                    message: 'Endereço fora da área de entrega da loja.'
                }
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter localização. Por favor, selecione outro endereço ou altere o atual.'
            }
        }

    }

    // obtem a distancia entre a loja e o endereço
    const calcularDistancia = async (lat, lon, latLoja, lonLoja) => {

        try {

            const url = `https://api.geoapify.com/v1/routing?waypoints=${latLoja},${lonLoja}|${lat},${lon}&mode=drive&apiKey=${key}`;
            const response = await fetch(url);
            const responseJson = await response.json();

            return {
                status: 'success',
                data: responseJson,
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter localização. Por favor, selecione outro endereço ou altere o atual.',
                ex: ex
            }
        }

    }

    // Sorteia um código de retirada de 4 números (1000–9999) que ainda
    // não esteja em uso por um pedido de retirada aberto da mesma loja
    // (status diferente de 5 Concluído e 6 Cancelado). Tenta até 10
    // vezes; se não achar um código livre, devolve null e quem chamou
    // responde erro pedindo para tentar novamente.
    const gerarCodigoRetirada = async (empresaId) => {
        var ComandoSQLCodigos = await readCommandSql.retornaStringSql('obterCodigosRetiradaAbertos', 'pedido');
        var emUso = await db.Query(ComandoSQLCodigos, { idempresa: empresaId });
        var usados = new Set((Array.isArray(emUso) ? emUso : []).map((linha) => String(linha.codigo_retirada)));
        for (var tentativa = 0; tentativa < 10; tentativa++) {
            var codigo = String(Math.floor(Math.random() * 9000) + 1000);
            if (!usados.has(codigo)) {
                return codigo;
            }
        }
        return null;
    };

    // Formata um valor em reais (ex.: 127 -> "R$ 127,00").
    const formatarReal = (valor) => {
        return 'R$ ' + Number(valor || 0).toFixed(2).replace('.', ',');
    };

    // "2026-12-08 12:30:00" -> "08/12/2026 12:30". Sem o formato
    // esperado, devolve o valor como veio.
    const formatarDataHora = (dataHora) => {
        var m = String(dataHora || '').match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
        if (!m) return String(dataHora || '');
        return m[3] + '/' + m[2] + '/' + m[1] + ' ' + m[4] + ':' + m[5];
    };

    // Endereço completo de entrega em uma linha.
    const montarEnderecoEntrega = (endereco) => {
        if (!endereco) return '';
        var partes = [];
        var ruaNumero = [endereco.endereco, endereco.numero].filter(Boolean).join(', ');
        if (ruaNumero) partes.push(ruaNumero);
        if (endereco.bairro) partes.push(endereco.bairro);
        var cidadeEstado = [endereco.cidade, endereco.estado].filter(Boolean).join('-');
        if (cidadeEstado) partes.push(cidadeEstado);
        if (endereco.cep) partes.push('CEP ' + endereco.cep);
        var texto = partes.join(', ');
        if (endereco.complemento) texto += ' (' + endereco.complemento + ')';
        return texto;
    };

    // Monta o conteúdo (assunto, texto e HTML) do e-mail de pedido novo.
    // dadosPedido: { idpedido, empresa, nomeCliente, telefoneCliente,
    //   entrega, endereco, codigoRetirada, itens, total, taxaEntrega,
    //   formaPagamento, dataCadastro } — itens: [{ nome, quantidade,
    //   observacao, opcionais: [nome] }].
    const montarEmailPedidoNovo = (dadosPedido, linkPainel) => {
        var nomeLoja = ((dadosPedido.empresa && dadosPedido.empresa.nome) || '').trim() || 'Cardápio Online';
        var assunto = 'Novo pedido #' + dadosPedido.idpedido + ' — ' + nomeLoja;

        var linhasTexto = [
            'Novo pedido #' + dadosPedido.idpedido + ' — ' + nomeLoja,
            '',
            'Data/hora: ' + formatarDataHora(dadosPedido.dataCadastro),
            'Cliente: ' + (dadosPedido.nomeCliente || ''),
            'Telefone: ' + (dadosPedido.telefoneCliente || ''),
            'Tipo: ' + (dadosPedido.entrega ? 'Entrega' : 'Retirada')
        ];
        var linhasHtml = [
            '<p><strong>Novo pedido #' + dadosPedido.idpedido + '</strong> — ' + nomeLoja + '</p>',
            '<p>Data/hora: ' + formatarDataHora(dadosPedido.dataCadastro) + '<br>'
            + 'Cliente: ' + (dadosPedido.nomeCliente || '') + '<br>'
            + 'Telefone: ' + (dadosPedido.telefoneCliente || '') + '<br>'
            + 'Tipo: ' + (dadosPedido.entrega ? 'Entrega' : 'Retirada') + '</p>'
        ];

        if (dadosPedido.entrega) {
            var enderecoTexto = montarEnderecoEntrega(dadosPedido.endereco);
            linhasTexto.push('Endereço: ' + enderecoTexto);
            linhasHtml.push('<p>Endereço: ' + enderecoTexto + '</p>');
        } else {
            linhasTexto.push('Código de retirada: ' + dadosPedido.codigoRetirada);
            linhasHtml.push('<p>Código de retirada: <strong>' + dadosPedido.codigoRetirada + '</strong></p>');
        }

        linhasTexto.push('', 'Itens:');
        var itensTexto = (dadosPedido.itens || []).map((item) => {
            var linha = item.quantidade + 'x ' + item.nome;
            if (item.opcionais && item.opcionais.length > 0) {
                linha += ' (+ ' + item.opcionais.join(', ') + ')';
            }
            if (item.observacao) linha += ' — obs.: ' + item.observacao;
            return linha;
        });
        itensTexto.forEach((linha) => linhasTexto.push('- ' + linha));
        linhasHtml.push('<p>Itens:</p><ul>' + itensTexto.map((linha) => '<li>' + linha + '</li>').join('') + '</ul>');

        if (dadosPedido.entrega) {
            linhasTexto.push('', 'Taxa de entrega: ' + formatarReal(dadosPedido.taxaEntrega));
            linhasHtml.push('<p>Taxa de entrega: ' + formatarReal(dadosPedido.taxaEntrega) + '</p>');
        }
        linhasTexto.push('Total: ' + formatarReal(dadosPedido.total));
        linhasTexto.push('Pagamento: ' + (dadosPedido.formaPagamento || ''));
        linhasTexto.push('', 'Ver no painel: ' + linkPainel);
        linhasHtml.push('<p>Total: <strong>' + formatarReal(dadosPedido.total) + '</strong><br>'
            + 'Pagamento: ' + (dadosPedido.formaPagamento || '') + '</p>'
            + '<p><a href="' + linkPainel + '">Ver no painel</a></p>');

        return { assunto: assunto, texto: linhasTexto.join('\n'), html: linhasHtml.join('\n') };
    };

    // Dispara o e-mail de pedido novo para a loja (fire-and-forget).
    // Nunca rejeita e nunca quebra o pedido: sem e-mail na loja ou sem
    // configuração do Gmail, só registra no log e segue; qualquer falha
    // no envio também só vai para o log.
    const notificarPedidoNovo = async (req, dadosPedido) => {
        try {
            var emailLoja = ((dadosPedido.empresa && dadosPedido.empresa.email) || '').trim();
            if (!emailLoja) {
                console.log('pedido: loja sem e-mail cadastrado — e-mail de pedido novo não enviado (pedido #' + dadosPedido.idpedido + ')');
                return;
            }
            if (!email.emailConfigurado()) {
                console.log('pedido: e-mail não configurado — e-mail de pedido novo não enviado (pedido #' + dadosPedido.idpedido + ')');
                return;
            }
            var linkPainel = email.baseUrl(req) + '/painel/pedidos.html';
            var conteudo = montarEmailPedidoNovo(dadosPedido, linkPainel);
            await email.enviarEmail(emailLoja, conteudo.assunto, conteudo.texto, conteudo.html);
            console.log('pedido: e-mail de pedido novo enviado (pedido #' + dadosPedido.idpedido + ')');
        } catch (erro) {
            console.log('pedido: falha ao enviar e-mail de pedido novo', erro && erro.message);
        }
    };

    // salva o novo pedido
    const salvarPedido = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            // Loja bloqueada não aceita pedidos (defesa em profundidade: o
            // resolver já barra o slug bloqueado no público — ver §5.1).
            var sqlEmpresaAtiva = await readCommandSql.retornaStringSql('obterEmpresaPorId', 'empresa');
            var empresaPedido = await db.Query(sqlEmpresaAtiva, { idempresa: empresaId });
            if (!empresaPedido || empresaPedido.length === 0 || Number(empresaPedido[0].ativo) !== 1) {
                return { status: 'error', message: 'Loja indisponível no momento.' };
            }

            var pedido = req.body;

            if (!pedido.cart || !Array.isArray(pedido.cart) || pedido.cart.length === 0) {
                return {
                    status: 'error',
                    message: 'Carrinho vazio. Adicione itens antes de finalizar o pedido.'
                };
            }

            var idtipoentrega = pedido.entrega ? 1 : 2;

            // Os preços NUNCA vêm do cliente: cada produto e cada opcional
            // tem o preço buscado no banco, e só entram no pedido produtos
            // ativos (e opcionais não apagados). Os valores enviados pelo
            // navegador (e.valor, e.valoropcional, pedido.taxaentrega)
            // são ignorados — só IDs e quantidades são usados.
            var ComandoSQLPrecoProduto = await readCommandSql.retornaStringSql('obterPrecoPorId', 'produto');
            var ComandoSQLPrecoOpcional = await readCommandSql.retornaStringSql('obterValorPorId', 'opcional');

            var total = 0;

            // Itens com nomes (o SELECT de preço já traz o nome): vão no
            // e-mail de pedido novo. Sem nome (defensivo), usa o id.
            var itensEmail = [];

            for (const item of pedido.cart) {
                var quantidade = Number(item.quantidade);
                if (!Number.isInteger(quantidade) || quantidade <= 0) {
                    return {
                        status: 'error',
                        message: 'Quantidade inválida em um item do carrinho.'
                    };
                }

                var produtoDb = await db.Query(ComandoSQLPrecoProduto, { idproduto: item.idproduto, idempresa: empresaId });
                if (!produtoDb || produtoDb.length === 0 || produtoDb[0].valor == null) {
                    return {
                        status: 'error',
                        message: 'Produto indisponível no cardápio. Revise o carrinho e tente novamente.'
                    };
                }

                var subTotal = quantidade * Number(produtoDb[0].valor);
                var nomeProduto = (produtoDb[0].nome || '').toString().trim() || ('Produto #' + item.idproduto);
                var opcionaisEmail = [];

                var opcionais = Array.isArray(item.opcionais) ? item.opcionais : [];
                for (const opc of opcionais) {
                    var opcionalDb = await db.Query(ComandoSQLPrecoOpcional, { idopcionalitem: opc.idopcionalitem, idempresa: empresaId });
                    if (!opcionalDb || opcionalDb.length === 0 || opcionalDb[0].valor == null) {
                        return {
                            status: 'error',
                            message: 'Opcional indisponível no cardápio. Revise o carrinho e tente novamente.'
                        };
                    }
                    subTotal += quantidade * Number(opcionalDb[0].valor);
                    opcionaisEmail.push((opcionalDb[0].nome || '').toString().trim() || ('Opcional #' + opc.idopcionalitem));
                }

                total += subTotal;
                itensEmail.push({
                    nome: nomeProduto,
                    quantidade: quantidade,
                    observacao: (item.observacao || '').toString().trim(),
                    opcionais: opcionaisEmail
                });
            }

            // Taxa de entrega: o valor usado é o do banco, nunca o enviado
            // pelo cliente. A taxa precisa estar entre as taxas ativas
            // configuradas para a loja (tipo e valor conferidos no banco).
            var taxaEntregaValor = 0;
            var idTaxaEntregaFinal = null;

            if (pedido.entrega) {
                if (pedido.idtaxaentrega !== undefined && pedido.idtaxaentrega !== null && pedido.idtaxaentrega !== '') {
                    var ComandoSQLTaxasAtivas = await readCommandSql.retornaStringSql('obterTaxaEntregaAtiva', 'entrega');
                    var taxasAtivas = await db.Query(ComandoSQLTaxasAtivas, { idempresa: empresaId });
                    var taxaValida = (taxasAtivas || []).find((t) => Number(t.idtaxaentrega) === Number(pedido.idtaxaentrega));
                    if (!taxaValida) {
                        return {
                            status: 'error',
                            message: 'Taxa de entrega inválida. Selecione o endereço novamente.'
                        };
                    }
                    taxaEntregaValor = Number(taxaValida.valor);
                    idTaxaEntregaFinal = taxaValida.idtaxaentrega;
                } else {
                    // Entrega sem taxa informada: no modo distância isso
                    // significa endereço fora da área (o cálculo não
                    // achou faixa ou o carrinho não o chamou) — o pedido
                    // não pode passar sem taxa válida, senão seria
                    // entrega grátis. Nos modos taxa única (1) e sem
                    // taxa (3) a taxa null continua como hoje.
                    // O modo vem de `codigo` (nunca do id da linha, que
                    // difere por loja). Modo sem código, ou sem modo
                    // ativo: não dá para determinar a taxa — rejeita em
                    // vez de passar entrega grátis em silêncio.
                    var ComandoSQLTaxasAtivas = await readCommandSql.retornaStringSql('obterTaxaEntregaAtiva', 'entrega');
                    var taxasAtivas = await db.Query(ComandoSQLTaxasAtivas, { idempresa: empresaId });
                    var codigoModo = (taxasAtivas && taxasAtivas.length > 0 && taxasAtivas[0].codigo !== undefined && taxasAtivas[0].codigo !== null) ? Number(taxasAtivas[0].codigo) : null;
                    var modoTaxa = codigoModo;
                    if (modoTaxa === 2 || modoTaxa === null || Number.isNaN(modoTaxa)) {
                        return {
                            status: 'error',
                            message: 'Endereço fora da área de entrega da loja.'
                        };
                    }
                }
                total += taxaEntregaValor;
            }
            // Retirada: sem taxa de entrega.

            // Forma de pagamento: precisa estar entre as formas ativas
            // configuradas para a loja (o id vindo do cliente não é
            // confiado — qualquer id fora da lista é rejeitado).
            var ComandoSQLFormasAtivas = await readCommandSql.retornaStringSql('obterFormasPagamentoAtivas', 'formapagamento');
            var formasAtivas = await db.Query(ComandoSQLFormasAtivas, { idempresa: empresaId });
            var formaValida = (formasAtivas || []).find((f) => Number(f.idformapagamento) === Number(pedido.idformapagamento));
            if (!formaValida) {
                return {
                    status: 'error',
                    message: 'Forma de pagamento inválida.'
                };
            }

            // Troco só faz sentido em dinheiro. A forma "dinheiro" é
            // identificada pelo NOME da forma ativa DESTA loja (as
            // formas são copiadas da Konoha na criação da loja, com
            // ids novos — o id 2 fixo era só o Dinheiro da Konoha e
            // em loja nova o troco não gravava, ou gravava na forma
            // errada). Sem forma de dinheiro identificável, não grava.
            var nomeForma = String(formaValida.nome || '')
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
            var ehDinheiro = nomeForma.indexOf('dinheiro') !== -1 || nomeForma.indexOf('especie') !== -1;

            console.log('total', total);

            // Código de retirada (só para retirada): 4 números gerados
            // no servidor, único entre os pedidos de retirada ainda
            // abertos da loja. O cliente informa o código na retirada
            // e a loja confere no painel. Entrega não tem código.
            var codigoRetirada = null;
            if (idtipoentrega === 2) {
                codigoRetirada = await gerarCodigoRetirada(empresaId);
                if (codigoRetirada === null) {
                    return {
                        status: 'error',
                        message: 'Não foi possível gerar o código de retirada. Por favor, tente novamente.'
                    };
                }
            }

            const dados = {
                idpedidostatus: 1,
                idtipoentrega: idtipoentrega,
                idtaxaentrega: idTaxaEntregaFinal,
                idformapagamento: pedido.idformapagamento,
                troco: ehDinheiro ? pedido.troco : null,
                total: Number(total).toFixed(2),
                cep: pedido.entrega ? pedido.endereco.cep : null,
                endereco: pedido.entrega ? pedido.endereco.endereco : null,
                numero: pedido.entrega ? pedido.endereco.numero : null,
                bairro: pedido.entrega ? pedido.endereco.bairro : null,
                complemento: pedido.entrega ? pedido.endereco.complemento : null,
                cidade: pedido.entrega ? pedido.endereco.cidade : null,
                estado: pedido.entrega ? pedido.endereco.estado : null,
                nomecliente: pedido.nomecliente,
                telefonecliente: pedido.telefonecliente,
                datacadastro: moment().tz('America/Sao_Paulo').format('YYYY-MM-DD HH:mm:ss'),
                idempresa: empresaId,
                codigo_retirada: codigoRetirada
            }

            console.log('dados', dados)

            // primeiro, salva o pedido
            var ComandoSQLAddPedido = await readCommandSql.retornaStringSql('salvarPedido', 'pedido');
            var novoPedido = await db.Query(ComandoSQLAddPedido, dados);
            var novoPedidoId = isolamento.obterInsertId(novoPedido);

            // se tudo der ok, salva as outras informações
            if (novoPedidoId != undefined && novoPedidoId > 0) {

                var ComandoSQLAddPedidoItem = await readCommandSql.retornaStringSql('salvarPedidoItem', 'pedido');

                // salva os produtos do pedido
                await Promise.all(
                    pedido.cart.map(async (element) => {

                        var novoPedidoItem = await db.Query(ComandoSQLAddPedidoItem, {
                            idpedido: novoPedidoId,
                            idproduto: element.idproduto,
                            quantidade: element.quantidade,
                            observacao: element.observacao.length > 0 ? element.observacao : null,
                            idempresa: empresaId
                        });

                        // agora salva os opcionais
                        var ComandoSQLAddPedidoItemOpcional = await readCommandSql.retornaStringSql('salvarPedidoItemOpcional', 'pedido');

                        var novoPedidoItemId = isolamento.obterInsertId(novoPedidoItem);
                        if (novoPedidoItemId != undefined && novoPedidoItemId > 0) {

                            await Promise.all(
                                element.opcionais.map(async (e) => {
                                    await db.Query(ComandoSQLAddPedidoItemOpcional, {
                                        idpedidoitem: novoPedidoItemId,
                                        idopcionalitem: e.idopcionalitem,
                                        idempresa: empresaId
                                    });
                                })
                            )

                        }
                    })
                )

                /* var hash = new Date().getTime() + '' + novoPedido.insertId; */

                var resposta = {
                    status: 'success',
                    message: 'Pedido realizado!',
                    order: novoPedidoId // <--- Só o id do pedido
                };
                // Retirada: o cliente precisa do código para informar na
                // retirada. Entrega não tem código — a resposta não o traz.
                if (codigoRetirada !== null) {
                    resposta.codigo_retirada = codigoRetirada;
                }

                // E-mail de pedido novo para a loja: fire-and-forget (sem
                // await) — o envio nunca pode quebrar ou atrasar a
                // resposta do pedido. notificarPedidoNovo já trata as
                // falhas internamente; o .catch aqui é só uma segunda
                // rede de segurança.
                try {
                    notificarPedidoNovo(req, {
                        idpedido: novoPedidoId,
                        empresa: empresaPedido[0],
                        nomeCliente: pedido.nomecliente,
                        telefoneCliente: pedido.telefonecliente,
                        entrega: !!pedido.entrega,
                        endereco: pedido.entrega ? pedido.endereco : null,
                        codigoRetirada: codigoRetirada,
                        itens: itensEmail,
                        total: total,
                        taxaEntrega: taxaEntregaValor,
                        formaPagamento: formaValida.nome,
                        dataCadastro: dados.datacadastro
                    }).catch((erro) => {
                        console.log('pedido: falha ao enviar e-mail de pedido novo', erro && erro.message);
                    });
                } catch (erro) {
                    console.log('pedido: falha ao enviar e-mail de pedido novo', erro && erro.message);
                }

                return resposta;

            }

            return {
                status: 'error',
                message: 'Falha ao realizar o pedido. Por favor, tente novamente.'
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao realizar o pedido. Por favor, tente novamente.'
            }
        }

    }

    // obtem o pedido por id
    const obterPedidoPorId = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var hash = req.params.idpedido;
            var idpedido = 0;
            var painel = false;

            if (hash.length >= 13) {
                // remove os 13 primeiros numeros aleatorios e pega o ID correto
                idpedido = hash.toString().substr(13, hash.length);
            }
            else {
                idpedido = hash;
                painel = true; //quer dizer que a busca está sendo feita pelo painel
            }

            console.log('idpedido', idpedido)

            var ComandoSQL = await readCommandSql.retornaStringSql('obterPedidoPorId', 'pedido');
            var pedido = await db.Query(ComandoSQL, { idpedido: idpedido });

            if (!pedido || pedido.length === 0) {
                return {
                    status: 'error',
                    message: 'Pedido não encontrado.'
                };
            }

            // O pedido precisa pertencer à loja da requisição — o telefone
            // sozinho não basta (o mesmo telefone pode pedir em duas
            // lojas). Qualquer falha devolve o mesmo erro genérico, para
            // não revelar se o pedido existe (sem oráculo).
            var empresaDoPedido = Number(pedido[0].idempresa);
            var token = Acesso.tokenValido(req);
            // Vitrine com slug explícito (?loja=<slug>, enviado pelo
            // cliente): a loja da URL manda, mesmo se o navegador tiver
            // token de admin de OUTRA loja no localStorage. Sem isto,
            // pedidos da Konoha enriqueciam/apareciam na lista da Lara
            // (e vice-versa) quando o aparelho já tinha login do painel.
            var slugExplicito = req.query && req.query.loja ? String(req.query.loja).trim() : '';
            if (slugExplicito && empresaDoPedido !== empresaId) {
                return {
                    status: 'error',
                    message: 'Pedido não encontrado.'
                };
            }
            if (token && Number(token.IdEmpresa) === empresaDoPedido) {
                // Painel (ou admin na própria vitrine): sem telefone.
            } else if (token && !slugExplicito) {
                // Painel: o admin só vê pedido da própria loja.
                return {
                    status: 'error',
                    message: 'Pedido não encontrado.'
                };
            } else {
                // Cliente: telefone conferido E pedido da loja da requisição.
                if (empresaDoPedido !== empresaId) {
                    return {
                        status: 'error',
                        message: 'Pedido não encontrado.'
                    };
                }

                // Sem token de admin válido, só quem fez o pedido pode
                // consultá-lo: é preciso informar o telefone usado no pedido
                // (?telefone=...). Sem o telefone — ou com o telefone errado —
                // a resposta é a mesma de pedido inexistente, para não revelar
                // se o pedido existe. O painel (com token válido) continua
                // consultando só pelo ID, como antes.
                var telefoneInformado = req.query && req.query.telefone
                    ? String(req.query.telefone).replace(/\D/g, '')
                    : '';
                var telefonePedido = pedido[0].telefonecliente
                    ? String(pedido[0].telefonecliente).replace(/\D/g, '')
                    : '';
                if (!telefoneInformado || telefoneInformado !== telefonePedido) {
                    return {
                        status: 'error',
                        message: 'Pedido não encontrado.'
                    };
                }
            }

            // se for pelo painel, retorna o carrinho
            if (painel) {

                // busca os itens do carrinho
                var ComandoSQLItens = await readCommandSql.retornaStringSql('obterItensPedido', 'pedido');
                var itens = await db.Query(ComandoSQLItens, { idpedido: idpedido, idempresa: empresaDoPedido });

                return {
                    status: 'success',
                    data: pedido[0],
                    cart: itens
                }

            }
            else {
                return {
                    status: 'success',
                    data: pedido[0]
                }
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao realizar o pedido. Por favor, tente novamente.'
            }
        }

    }

    // obtem os pedidos recentes pelo telefone do cliente (busca
    // pública, sem login — 2026-12-08). O telefone é a credencial:
    // só devolve os pedidos daquele telefone E da loja da
    // requisição, mais recentes primeiro, no máximo 5. Telefone sem
    // pedidos devolve lista vazia com success — a resposta é
    // indistinguível de "telefone inexistente", para não permitir
    // enumeração. Telefone curto/inválido devolve o mesmo erro
    // genérico de "Pedido não encontrado." usado em obterPedidoPorId.
    const obterPedidosPorTelefone = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            // Normaliza para só dígitos, no mesmo padrão da conferência
            // de telefone de obterPedidoPorId. Exige o telefone
            // completo (mínimo 10 dígitos): menos que isso é recusado
            // com o erro genérico, sem oráculo.
            var telefone = req.params && req.params.telefone
                ? String(req.params.telefone).replace(/\D/g, '')
                : '';
            if (!telefone || telefone.length < 10) {
                return {
                    status: 'error',
                    message: 'Pedido não encontrado.'
                };
            }

            var ComandoSQL = await readCommandSql.retornaStringSql('obterPedidosPorTelefone', 'pedido');
            var pedidos = await db.Query(ComandoSQL, { idempresa: empresaId, telefone: telefone });

            return {
                status: 'success',
                data: pedidos || []
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao buscar os pedidos. Por favor, tente novamente.'
            }
        }

    }

    // obtem o pedido por status
    const obterPedidoPorStatus = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var idpedidostatus = req.params.idpedidostatus;

            var ComandoSQL = await readCommandSql.retornaStringSql('obterPedidoPorStatus', 'pedido');
            var result = await db.Query(ComandoSQL, { idpedidostatus: idpedidostatus, idempresa: empresaId });

            // além disso, já obtem os totais de cada tab e manda no retorno
            var ComandoSQLTotais = await readCommandSql.retornaStringSql('obterTotaisPedidos', 'pedido');
            var totais = await db.Query(ComandoSQLTotais, { idempresa: empresaId });

            return {
                status: 'success',
                data: result,
                totais: totais[0]
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter os pedidos. Por favor, tente novamente.'
            }
        }

    }

    // atualiza o status do pedido
    const atualizarStatusPedido = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            // Checa a posse ANTES de qualquer UPDATE: mover pedido de outra
            // loja não executa nada.
            var ComandoSQLPedido = await readCommandSql.retornaStringSql('obterPedidoPorId', 'pedido');
            var pedidoDono = await db.Query(ComandoSQLPedido, { idpedido: req.body.idpedido });
            if (!pedidoDono || pedidoDono.length === 0 || Number(pedidoDono[0].idempresa) !== empresaId) {
                return isolamento.erroSemPermissao();
            }

            var resultado;
            if (req.body.tab == 5) {

                // finalizar pedido

                var ComandoSQL = await readCommandSql.retornaStringSql('atualizarStatusPedidoFinalizado', 'pedido');
                resultado = await db.Query(ComandoSQL, { idpedidostatus: req.body.tab, idpedido: req.body.idpedido, idempresa: empresaId });
            }
            else {
                var ComandoSQL = await readCommandSql.retornaStringSql('atualizarStatusPedido', 'pedido');
                resultado = await db.Query(ComandoSQL, { idpedidostatus: req.body.tab, idpedido: req.body.idpedido, idempresa: empresaId });
            }

            if (isolamento.escritaFalhou(resultado)) {
                return { status: 'error', message: 'Falha ao atualizar pedido. Por favor, tente novamente.' };
            }

            return {
                status: 'success',
                message: 'Pedido atualizado com sucesso!'
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao atualizar pedido. Por favor, tente novamente.'
            }
        }

    }

    // filtra o histórico de pedidos
    const historicoPedidos = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            let datainicio = `${req.body.datainicio} 00:00:00`;
            let datafim = `${req.body.datafim} 23:59:59`;

            var ComandoSQL = await readCommandSql.retornaStringSql('historicoPedidos', 'pedido');
            var result = await db.Query(ComandoSQL, {
                datainicio: datainicio,
                datafim: datafim,
                idempresa: empresaId
            });

            return {
                status: 'success',
                data: result
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter o histórico dos pedidos. Por favor, tente novamente.'
            }
        }

    }

    return Object.create({
        calcularTaxaDelivery
        , salvarPedido
        , obterPedidoPorId
        , obterPedidosPorTelefone
        , obterPedidoPorStatus
        , atualizarStatusPedido
        , historicoPedidos
    })

}

module.exports = Object.assign({ controllers })
