const ct = require('../controllers/taxaentrega')
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const { responder } = require('../common/responder.js');
const Acesso = new UsuarioTokenAcesso();

module.exports = (server) => {

    // obtem os tipos de taxas de entrega
    server.get('/taxaentregatipo', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().obterTaxaEntregaTipo(req);
        responder(res, result);
    });

    // ativa o tipo de taxa de entrega
    server.post('/taxaentregatipo/ativar', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().ativarTaxaEntregaTipo(req);
        responder(res, result);
    });

    // obtem a taxa unica
    server.get('/taxaentregatipo/taxaunica', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().obterTaxaUnica(req);
        responder(res, result);
    });

    // obtem a lista de taxas por distancia
    server.get('/taxaentregatipo/taxadistancia', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().obterTaxaDistancia(req);
        responder(res, result);
    });

    // salva as configurações da taxa unica
    server.post('/taxaentregatipo/taxaunica', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().salvarTaxaUnica(req);
        responder(res, result);
    });

    // adiciona a configuração da taxa por distancia
    server.post('/taxaentregatipo/taxadistancia', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().salvarTaxaDistancia(req);
        responder(res, result);
    });

    // ativa ou desativa uma taxa por distancia
    server.post('/taxaentregatipo/taxadistancia/ativar', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().ativarTaxaDistancia(req);
        responder(res, result);
    });

    // remove uma taxa por distancia
    server.post('/taxaentregatipo/taxadistancia/remover', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().removerTaxaDistancia(req);
        responder(res, result);
    });

}