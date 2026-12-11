const ct = require('../controllers/opcional')
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const { responder } = require('../common/responder.js');
const { resolverLojaPublica } = require('../common/resolverLoja.js');
const Acesso = new UsuarioTokenAcesso();

module.exports = (server) => {

    // obtem os opcionais do produto
    server.get('/opcional/produto/:idproduto', resolverLojaPublica, async (req, res) => {
        const result = await ct.controllers().obterOpcionaisProduto(req);
        responder(res, result);
    });

    // salva o opcional do produto
    server.post('/opcional/produto', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().salvarOpcionaisProduto(req);
        responder(res, result);
    });


    // remove o opcional item
    server.post('/opcional/item/remover', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().removerOpcionalItem(req);
        responder(res, result);
    });

}