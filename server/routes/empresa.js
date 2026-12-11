const ct = require('../controllers/empresa');
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const Acesso = new UsuarioTokenAcesso();
const moment = require('moment-timezone');
const horarioAberto = require('../common/horarioAberto.js');
const AcessoDados = require('../db/acessodados.js');
const ReadCommandSql = require('../common/readCommandSql.js');
const { responder } = require('../common/responder.js');
const { resolverLojaPublica } = require('../common/resolverLoja.js');

module.exports = (server) => {

    // obtem as informações da empresa para listar no cardapio
    server.get('/empresa', resolverLojaPublica, async (req, res) => {
        const result = await ct.controllers().obterDados(req);
        responder(res, result);
    });

    // ✅ ROTA PÚBLICA - SEM AUTENTICAÇÃO (VERSÃO CORRIGIDA)
    server.get('/empresa/open', resolverLojaPublica, async (req, res) => {
        try {
            const db = new AcessoDados();
            const readCommandSql = new ReadCommandSql();

            // Busca horários da loja resolvida (sem slug: Konoha, id 1)
            const sql = await readCommandSql.retornaStringSql('obterHorarios', 'horario');
            const horarios = await db.Query(sql, { idempresa: req.empresaId, ignoreAtivo: 1 });

            if (!horarios || horarios.length === 0) {
                return res.send({ status: 'error', message: 'Estabelecimento fechado.', data: false });
            }

            // Regra única de aberto/fechado (server/common/horarioAberto.js)
            const agora = moment().tz('America/Sao_Paulo');
            const aberto = horarioAberto.estaAberto(horarios, agora.day(), agora.hours() * 60 + agora.minutes());

            if (aberto) {
                return res.send({ status: 'success', data: true });
            }

            return res.send({ status: 'error', message: 'Estabelecimento fechado.', data: false });

        } catch (ex) {
            console.error('[OPEN] Erro:', ex);
            return res.send({ status: 'error', message: 'Falha ao validar horário.', data: false });
        }
    });

    // obtem todas as informações da empresa para exibir na página "Sobre"
    server.get('/empresa/sobre', resolverLojaPublica, async (req, res) => {
        const result = await ct.controllers().obterDadosCompletos(req);
        responder(res, result);
    });

    // salva as informações da empresa na página "Sobre"
    server.post('/empresa/sobre', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().salvarDadosSobre(req);
        responder(res, result);
    });

    // salva as informações da empresa na página "Endereço"
    server.post('/empresa/endereco', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().salvarDadosEndereco(req);
        responder(res, result);
    });

    // salva a cor de destaque do cardápio da loja (aba Empresa, painel)
    server.post('/empresa/cor', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().salvarCor(req);
        responder(res, result);
    });

};
