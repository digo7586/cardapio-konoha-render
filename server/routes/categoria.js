const ct = require('../controllers/categoria')
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const { responder } = require('../common/responder.js');
const { resolverLojaPublica } = require('../common/resolverLoja.js');
const Acesso = new UsuarioTokenAcesso();

module.exports = (server) => {

    // obtem as categorias em ordem para listar no cardapio
    server.get('/categoria', resolverLojaPublica, async (req, res) => {
        const result = await ct.controllers().listarTodas(req);
        responder(res, result);
    });

    // salva as informações da categoria na página "Cardápio"
    server.post('/categoria', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().salvarDados(req);
        responder(res, result);
    });

    // salva a nova ordem das categorias
    server.post('/categoria/ordenar', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().ordenarCategorias(req);
        responder(res, result);
    });

    // duplica a categoria
    server.post('/categoria/duplicar', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().duplicarCategoria(req);
        responder(res, result);
    });

    // remover a categoria
    server.post('/categoria/remover', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().removerCategoria(req);
        responder(res, result);
    });

}