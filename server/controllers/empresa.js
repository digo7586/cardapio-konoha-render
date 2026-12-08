const moment = require('moment-timezone');
const AcessoDados = require('../db/acessodados.js');
const db = new AcessoDados();
const ReadCommandSql = require('../common/readCommandSql.js');
const readCommandSql = new ReadCommandSql();
const horarioAberto = require('../common/horarioAberto.js');
const isolamento = require('../common/isolamentoLoja.js');

const controllers = () => {

    // Obtem os dados da empresa
    const obterDados = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var ComandoSQL = await readCommandSql.retornaStringSql('obterDados', 'empresa');
            var result = await db.Query(ComandoSQL, { idempresa: empresaId });

            return {
                status: 'success',
                data: result,
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter os dados da empresa.'
            }
        }

    }

    // Obtem os dados da empresa

const validarEmpresaAberta = async (req) => {
  try {
    const idempresa = isolamento.obterEmpresaId(req);
    if (!idempresa) return { status: 'error', message: 'Loja não identificada.', data: false };
    const sql = await readCommandSql.retornaStringSql('obterHorarios', 'horario');
    const horarios = await db.Query(sql, { idempresa, ignoreAtivo: 1 });

    if (!horarios || horarios.length === 0) {
      return { status: 'error', message: 'Estabelecimento fechado.', data: false };
    }

    const agora = moment().tz('America/Sao_Paulo');
    const aberto = horarioAberto.estaAberto(horarios, agora.day(), agora.hours() * 60 + agora.minutes());

    if (aberto) {
      return { status: 'success', data: true };
    }
    return { status: 'error', message: 'Estabelecimento fechado.', data: false };
  } catch (ex) {
    console.log(ex);
    return { status: 'error', message: 'Falha ao validar horário.', data: false };
  }
};


    // Obtem os dados da empresa
    const obterDadosCompletos = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var ComandoSQL = await readCommandSql.retornaStringSql('obterDadosCompletos', 'empresa');
            var result = await db.Query(ComandoSQL, { idempresa: empresaId });

            return {
                status: 'success',
                data: result,
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter os dados da empresa.'
            }
        }

    }

    // Salva os dados da empresa
    const salvarDadosSobre = async (req) => {

        try {

            // obtem a empresa logada
            let _empresaId = isolamento.obterEmpresaId(req);
            if (!_empresaId) return isolamento.erroSemLoja();

            req.body.idempresa = _empresaId;

            var ComandoSQL = await readCommandSql.retornaStringSql('salvarDadosSobre', 'empresa');
            var result = await db.Query(ComandoSQL, req.body);

            console.log(result);

            return {
                status: "success",
                message: "Dados atualizados com sucesso!"
            }


        } catch (ex) {
            return {
                status: "error",
                message: "Falha ao atualizar dados. Tente novamente.",
                ex: ex
            }
        }

    }

    // Salva os dados do endereço da empresa
    const salvarDadosEndereco = async (req) => {

        try {

            // obtem a empresa logada
            let _empresaId = isolamento.obterEmpresaId(req);
            if (!_empresaId) return isolamento.erroSemLoja();

            req.body.idempresa = _empresaId;

            var ComandoSQL = await readCommandSql.retornaStringSql('salvarDadosEndereco', 'empresa');
            var result = await db.Query(ComandoSQL, req.body);

            console.log(result);

            return {
                status: "success",
                message: "Dados atualizados com sucesso!"
            }


        } catch (ex) {
            return {
                status: "error",
                message: "Falha ao atualizar dados. Tente novamente.",
                ex: ex
            }
        }

    }

    return Object.create({
        obterDados
        , validarEmpresaAberta
        , obterDadosCompletos
        , salvarDadosSobre
        , salvarDadosEndereco
    })

}

module.exports = Object.assign({ controllers })