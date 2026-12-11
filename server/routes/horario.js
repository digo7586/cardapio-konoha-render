const ct = require('../controllers/horario');
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const Acesso = new UsuarioTokenAcesso();
const moment = require('moment-timezone');
const horarioAberto = require('../common/horarioAberto.js');
const AcessoDados = require('../db/acessodados.js');
const ReadCommandSql = require('../common/readCommandSql.js');
const { responder } = require('../common/responder.js');
const { resolverLojaPublica } = require('../common/resolverLoja.js');

module.exports = (server) => {

    // GET - Obter horários da empresa (requer autenticação)
    server.get('/empresa/horario', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().obterHorarios(req);
        responder(res, result);
    });

    // POST - Salvar horários da empresa (requer autenticação)
    server.post('/empresa/horario', Acesso.autenticacaoPainel(), async (req, res) => {
        const result = await ct.controllers().salvarHorarios(req);
        responder(res, result);
    });

    // ========================================
    // ROTA PÚBLICA - SEM AUTENTICAÇÃO
    // ========================================
    
    // GET - Verificar se está aberto agora (PÚBLICO)
    server.get('/api/horario', resolverLojaPublica, async (req, res) => {
        try {
            const agora = moment().tz('America/Sao_Paulo');
            const diasSemanaArray = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
            const diaAtual = diasSemanaArray[agora.day()];
            const horaAtual = agora.format('HH:mm');

            // Usar o sistema de ReadCommandSql do projeto
            const db = new AcessoDados();
            const readCommandSql = new ReadCommandSql();

            // Busca o SQL correto do arquivo
            let ComandoSQL = await readCommandSql.retornaStringSql('obterHorarios', 'horario');

            // Executa a query da loja resolvida (sem slug: Konoha, id 1)
            let result = await db.Query(ComandoSQL, { idempresa: req.empresaId, ignoreAtivo: 1 });

            if (!result || result.length === 0) {
                return res.send({
                    status: 'error',
                    message: 'Falha ao validar horário.',
                    data: false,
                    aberto: false
                });
            }

            // Regra única de aberto/fechado (server/common/horarioAberto.js)
            // — trata faixas que cruzam a meia-noite (ex.: 18:00–01:00).
            const aberto = horarioAberto.estaAberto(result, agora.day(), agora.hours() * 60 + agora.minutes());

            res.send({
                status: aberto ? 'success' : 'error',
                message: aberto ? 'Loja aberta' : 'Falha ao validar horário.',
                data: aberto,
                aberto,
                dia: diaAtual,
                horaAtual
            });

        } catch (error) {
            console.error('[HORÁRIO] Erro:', error);
            res.send({
                status: 'error',
                message: 'Falha ao validar horário.',
                data: false,
                aberto: false,
                error: error.message
            });
        }
    });

};
