const ct = require('../controllers/produto')
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const { responder } = require('../common/responder.js');
const { resolverLojaPublica } = require('../common/resolverLoja.js');
const Acesso = new UsuarioTokenAcesso();

module.exports = (server) => {

    // obtem a lista de produtos para exibir no cardápio
    server.get('/produto', resolverLojaPublica, async (req, res) => {
        const result = await ct.controllers().listaCardapio(req);
        responder(res, result);
    });

    // obtem o produto por id
    server.get('/produto/:id', resolverLojaPublica, async (req, res) => {
        const result = await ct.controllers().obterPorId(req);
        responder(res, result);
    });

    // obtem a lista de produtos por Categoria ID
    server.get('/produto/categoria/:id', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().obterPorCategoriaId(req);
        responder(res, result);
    });

    // salva as informações do produto na página "Cardápio"
    server.post('/produto', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().salvarDados(req);
        responder(res, result);
    });

    // salva a nova ordem dos produtos
    server.post('/produto/ordenar', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().ordenarProdutos(req);
        responder(res, result);
    });

    // duplica o produto
    server.post('/produto/duplicar', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().duplicarProduto(req);
        responder(res, result);
    });

    // remover o produto
    server.post('/produto/remover', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().removerProduto(req);
        responder(res, result);
    });

    // marcar o produto como disponível / esgotado
    server.post('/produto/disponibilidade', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().alternarDisponibilidade(req);
        responder(res, result);
    });

}