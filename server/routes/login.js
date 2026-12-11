const ct = require('../controllers/login')
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const { responder } = require('../common/responder.js');
const rateLimit = require('../common/rateLimit.js');
const Acesso = new UsuarioTokenAcesso();

module.exports = (server) => {

    server.post('/login', rateLimit.limiteLogin, async (req, res) => {
        const result = await ct.controllers().login(req)
        responder(res, result);
    });

    server.get('/check', Acesso.autenticacaoPainel(), async (req, res) => {
        res.send(true);
    });

}