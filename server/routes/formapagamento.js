const ct = require('../controllers/formapagamento')
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const { responder } = require('../common/responder.js');
const { resolverLojaPublica } = require('../common/resolverLoja.js');
const Acesso = new UsuarioTokenAcesso();

module.exports = (server) => {

    // obtem as formas de pagamento ativas
    server.get('/formapagamento', resolverLojaPublica, async (req, res) => {
        const result = await ct.controllers().obterFormasPagamentoAtivas(req);
        responder(res, result);
    });

    // obtem as formas de pagamento ativas
    server.get('/formapagamento/painel', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().obterTodasFormasPagamento(req);
        responder(res, result);
    });

    // obtem as informações dos tipos de entrega
    server.post('/formapagamento/ativar', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().ativarFormaPagamento(req);
        responder(res, result);
    });

}