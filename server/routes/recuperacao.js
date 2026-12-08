const ct = require('../controllers/recuperacao')
const { responder } = require('../common/responder.js');

module.exports = (server) => {

    server.post('/recuperar-senha', async (req, res) => {
        const result = await ct.controllers().solicitarRecuperacao(req)
        responder(res, result);
    });

    server.post('/redefinir-senha', async (req, res) => {
        const result = await ct.controllers().redefinirSenha(req)
        responder(res, result);
    });

}
