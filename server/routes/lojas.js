// Rotas de gestão de lojas — MARCO 4 (aba "Lojas", super-admin).
// Todas exigem token válido (verificaTokenAcesso fixa req.empresaId e
// req.ehSuperAdmin) e o controller barra quem não for super-admin com
// 403. Registradas automaticamente: server.js carrega todo arquivo em
// server/routes/*.js — nenhuma mudança em server.js é necessária.
const ct = require('../controllers/lojas');
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const Acesso = new UsuarioTokenAcesso();
const { responder } = require('../common/responder.js');

module.exports = (server) => {

    // Perfil do admin logado (qualquer admin) — o frontend usa
    // ehSuperAdmin para mostrar/esconder o link "Lojas" no menu.
    server.get('/lojas/perfil', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().obterPerfil(req);
        responder(res, result);
    });

    // Lista todas as lojas (só super-admin).
    server.get('/lojas', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().listarLojas(req);
        responder(res, result);
    });

    // Cria uma loja nova (só super-admin).
    server.post('/lojas', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().criarLoja(req);
        responder(res, result);
    });

    // Bloqueia uma loja (só super-admin; a Konoha não pode ser bloqueada).
    server.post('/lojas/:id/bloquear', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().bloquearLoja(req);
        responder(res, result);
    });

    // Desbloqueia uma loja (só super-admin).
    server.post('/lojas/:id/desbloquear', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().desbloquearLoja(req);
        responder(res, result);
    });

    // Exclui uma loja e todos os seus dados (só super-admin; a Konoha
    // não pode ser excluída).
    server.del('/lojas/:id', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().excluirLoja(req);
        responder(res, result);
    });

};
