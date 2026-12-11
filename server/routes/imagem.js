const ct = require('../controllers/imagem')
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const { responder } = require('../common/responder.js');
const Acesso = new UsuarioTokenAcesso();

module.exports = (server) => {

    // Faz o upload do Logotipo na pasta
    server.post('/image/logo/upload', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().uploadLogo(req);
        responder(res, result);
    });

    // Remove o Logotipo da pasta
    server.post('/image/logo/remove', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().removeLogo(req);
        responder(res, result);
    });

    // Faz o upload do Banner (capa) da loja logada
    server.post('/image/banner/upload', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().uploadBanner(req);
        responder(res, result);
    });

    // Remove o Banner da loja logada
    server.post('/image/banner/remove', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().removeBanner(req);
        responder(res, result);
    });

    // Faz o upload da Imagem do produto na pasta
    server.post('/image/produto/upload/:idproduto', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().uploadImagemProduto(req);
        responder(res, result);
    });

    // Remove a Imagem do produto da pasta
    server.post('/image/produto/remove', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().removeImagemProduto(req);
        responder(res, result);
    });

}