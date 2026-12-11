const ct = require('../controllers/entrega')
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const { responder } = require('../common/responder.js');
const { resolverLojaPublica } = require('../common/resolverLoja.js');
const Acesso = new UsuarioTokenAcesso();

module.exports = (server) => {

    // obtem as informações dos tipos de entrega
    server.get('/entrega/tipo', async (req, res) => {
        const result = await ct.controllers().obterTiposEntrega(req);
        responder(res, result);
    });

    // salva o tempo do tipo da entrega
    server.post('/entrega/tipo', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().salvarTempoTipoEntrega(req);
        responder(res, result);
    });

    // obtem as informações dos tipos de entrega
    server.post('/entrega/tipo/ativar', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().ativarTipoEntrega(req);
        responder(res, result);
    });

    // obtem a taxa de entrega ativa
    server.get('/entrega/taxa', resolverLojaPublica, async (req, res) => {
        const result = await ct.controllers().obterTaxaEntregaAtiva(req);
        responder(res, result);
    });


}