const ct = require('../controllers/recuperacao')

module.exports = (server) => {

    server.post('/recuperar-senha', async (req, res) => {
        const result = await ct.controllers().solicitarRecuperacao(req)
        res.send(result);
    });

    server.post('/redefinir-senha', async (req, res) => {
        const result = await ct.controllers().redefinirSenha(req)
        res.send(result);
    });

}
