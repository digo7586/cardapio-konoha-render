const moment = require('moment-timezone');
const AcessoDados = require('../db/acessodados.js');
const db = new AcessoDados();
const ReadCommandSql = require('../common/readCommandSql.js');
const readCommandSql = new ReadCommandSql();
const horarioAberto = require('../common/horarioAberto.js');
const isolamento = require('../common/isolamentoLoja.js');
const migracaoBanner = require('../common/migracaoBanner.js');


// obterDados/obterDadosCompletos trazem `banner`: se a coluna ainda
// não existe (primeira subida do código novo), garante a migração e
// tenta uma vez de novo em vez de devolver erro ao cardápio.
const queryComBanner = async (sql, params) => {
    var result = await db.Query(sql, params);
    if (result instanceof Error && result.code === 'ER_BAD_FIELD_ERROR') {
        await migracaoBanner.garantirColunaBanner();
        result = await db.Query(sql, params);
    }
    return result;
};

const controllers = () => {

    // Obtem os dados da empresa
    const obterDados = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var ComandoSQL = await readCommandSql.retornaStringSql('obterDados', 'empresa');
            var result = await queryComBanner(ComandoSQL, { idempresa: empresaId });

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
            var result = await queryComBanner(ComandoSQL, { idempresa: empresaId });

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

    // Salva a cor de destaque do cardápio da loja (2026-12-10).
    // ISOLAMENTO: cada loja só altera a PRÓPRIA cor. O super-admin
    // (empresa 1) pode informar `idempresa` no corpo para alterar a
    // cor de outra loja; qualquer outro admin que informe outra loja
    // recebe 403 e nada é executado. Sem `idempresa`, grava na loja
    // do token. Só aceita hex #RRGGBB; qualquer outro valor é rejeitado
    // antes de tocar no banco. NULL (loja sem cor) continua amarelo.
    const salvarCor = async (req) => {

        try {

            // obtem a empresa logada
            let _empresaId = isolamento.obterEmpresaId(req);
            if (!_empresaId) return isolamento.erroSemLoja();

            let alvo = req.body && req.body.idempresa != null ? Number(req.body.idempresa) : _empresaId;
            if (!Number.isInteger(alvo) || alvo <= 0) {
                return {
                    status: "error",
                    message: "Loja inválida."
                };
            }

            if (alvo !== _empresaId && !isolamento.ehSuperAdmin(req)) {
                return isolamento.erroSemPermissao();
            }

            let cor = String((req.body && req.body.cor) || '').trim();
            if (!/^#[0-9A-Fa-f]{6}$/.test(cor)) {
                return {
                    status: "error",
                    message: "Cor inválida. Use o formato #RRGGBB."
                };
            }
            cor = cor.toUpperCase();

            // Existência da loja alvo por SELECT: salvar a cor que já
            // está gravada é sucesso, não "loja não encontrada".
            var ComandoSQLLoja = await readCommandSql.retornaStringSql('obterEmpresaPorId', 'empresa');
            var lojaAlvo = await db.Query(ComandoSQLLoja, { idempresa: alvo });
            if (!isolamento.existeRegistro(lojaAlvo)) {
                return {
                    status: "error",
                    message: "Loja não encontrada."
                };
            }

            var ComandoSQL = await readCommandSql.retornaStringSql('salvarCor', 'empresa');
            var result = await db.Query(ComandoSQL, { cor: cor, idempresa: alvo });

            if (isolamento.escritaFalhou(result)) {
                return {
                    status: "error",
                    message: "Falha ao atualizar a cor. Tente novamente."
                };
            }

            return {
                status: "success",
                message: "Cor do cardápio atualizada!"
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: "error",
                message: "Falha ao atualizar a cor. Tente novamente.",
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
        , salvarCor
    })

}

module.exports = Object.assign({ controllers })