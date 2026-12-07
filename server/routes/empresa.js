const ct = require('../controllers/empresa');
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const Acesso = new UsuarioTokenAcesso();
const moment = require('moment-timezone');
const horarioAberto = require('../common/horarioAberto.js');
const AcessoDados = require('../db/acessodados.js');
const ReadCommandSql = require('../common/readCommandSql.js');

module.exports = (server) => {

    // obtem as informações da empresa para listar no cardapio
    server.get('/empresa', async (req, res) => {
        const result = await ct.controllers().obterDados(req);
        res.send(result);
    });

    // ✅ ROTA PÚBLICA - SEM AUTENTICAÇÃO (VERSÃO CORRIGIDA)
    server.get('/empresa/open', async (req, res) => {
        try {
            const db = new AcessoDados();
            const readCommandSql = new ReadCommandSql();

            // Busca horários (idempresa = 1 fixo)
            const sql = await readCommandSql.retornaStringSql('obterHorarios', 'horario');
            const horarios = await db.Query(sql, { idempresa: 1, ignoreAtivo: 1 });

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
    server.get('/empresa/sobre', async (req, res) => {
        const result = await ct.controllers().obterDadosCompletos(req);
        res.send(result);
    });

    // salva as informações da empresa na página "Sobre"
    server.post('/empresa/sobre', Acesso.verificaTokenAcesso, async (req, res) => {
        const result = await ct.controllers().salvarDadosSobre(req);
        res.send(result);
    });

    // salva as informações da empresa na página "Endereço"
    server.post('/empresa/endereco', Acesso.verificaTokenAcesso, async (req, res) => {
        const result = await ct.controllers().salvarDadosEndereco(req);
        res.send(result);
    });

};
