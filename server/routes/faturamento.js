const ct = require('../controllers/faturamento')
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const { responder } = require('../common/responder.js');
const Acesso = new UsuarioTokenAcesso();

module.exports = (server) => {

    // filtrar os faturamentos
    server.post('/faturamento/filtrar', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().filtrarFaturamento(req);
        responder(res, result);
    });

    // produtos mais vendidos no período
    server.post('/faturamento/mais-vendidos', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().maisVendidos(req);
        responder(res, result);
    });

}