const ct = require('../controllers/pedido')
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const { responder } = require('../common/responder.js');
const { resolverLojaPublica } = require('../common/resolverLoja.js');
const Acesso = new UsuarioTokenAcesso();

module.exports = (server) => {

    // calcula a taxa do delivery
    server.post('/pedido/taxa', resolverLojaPublica, async (req, res) => {
        const result = await ct.controllers().calcularTaxaDelivery(req);
        responder(res, result);
    });

    // cria um novo pedido
    server.post('/pedido', resolverLojaPublica, async (req, res) => {
        const result = await ct.controllers().salvarPedido(req);
        responder(res, result);
    });

    // busca os pedidos recentes pelo telefone do cliente (público,
    // sem login). Registrada ANTES de /pedido/:idpedido: o caminho
    // tem dois segmentos e não casa com :idpedido, mas a ordem deixa
    // a intenção explícita.
    server.get('/pedido/telefone/:telefone', resolverLojaPublica, async (req, res) => {
        const result = await ct.controllers().obterPedidosPorTelefone(req);
        responder(res, result);
    });

    // obtem o pedido por id
    server.get('/pedido/:idpedido', resolverLojaPublica, async (req, res) => {
        const result = await ct.controllers().obterPedidoPorId(req);
        responder(res, result);
    });

    server.get('/pedido/painel/:idpedidostatus', Acesso.verificaTokenAcesso, async (req, res) => {
        const result = await ct.controllers().obterPedidoPorStatus(req);
        responder(res, result);
    });

    server.post('/pedido/mover', Acesso.verificaTokenAcesso, async (req, res) => {
        const result = await ct.controllers().atualizarStatusPedido(req);
        responder(res, result);
    });

    // Relatório de histórico dos pedidos
    server.post('/pedido/historico', Acesso.verificaTokenAcesso, async (req, res) => {
        const result = await ct.controllers().historicoPedidos(req);
        responder(res, result);
    });
}