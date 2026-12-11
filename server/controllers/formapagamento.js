const AcessoDados = require('../db/acessodados.js');
const db = new AcessoDados();
const ReadCommandSql = require('../common/readCommandSql.js');
const readCommandSql = new ReadCommandSql();
const isolamento = require('../common/isolamentoLoja.js');

const controllers = () => {

    // obtem as formas de pagamento ativas
    const obterFormasPagamentoAtivas = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var ComandoSQL = await readCommandSql.retornaStringSql('obterFormasPagamentoAtivas', 'formapagamento');
            var result = await db.Query(ComandoSQL, { idempresa: empresaId });

            return {
                status: 'success',
                data: result,
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter as formas de pagamento.'
            }
        }

    }

    // obtem todas as formas de pagamento
    const obterTodasFormasPagamento = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var ComandoSQL = await readCommandSql.retornaStringSql('obterTodasFormasPagamento', 'formapagamento');
            var result = await db.Query(ComandoSQL, { idempresa: empresaId });

            return {
                status: 'success',
                data: result,
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter as formas de pagamento.'
            }
        }

    }

    // Ativa ou desativa
    const ativarFormaPagamento = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            let idformapagamento = req.body.forma;
            let ativo = req.body.ativar;

            // Posse por existência na lista da loja (ativar o que já
            // está ativo não é 403).
            var ComandoSQLFormas = await readCommandSql.retornaStringSql('obterTodasFormasPagamento', 'formapagamento');
            var formasDaLoja = await db.Query(ComandoSQLFormas, { idempresa: empresaId });
            var formaDaLoja = Array.isArray(formasDaLoja) && formasDaLoja.some(function (f) {
                return Number(f.idformapagamento) === Number(idformapagamento);
            });
            if (!formaDaLoja) {
                return isolamento.erroSemPermissao();
            }

            var ComandoSQL = await readCommandSql.retornaStringSql('ativarFormaPagamento', 'formapagamento');
            var result = await db.Query(ComandoSQL, { idformapagamento: idformapagamento, ativo: ativo, idempresa: empresaId });

            if (isolamento.escritaFalhou(result)) {
                return { status: 'error', message: 'Falha ao atualizar forma de pagamento.' };
            }

            return {
                status: 'success',
                message: 'Forma de pagamento atualizada.',
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao atualizar forma de pagamento.'
            }
        }

    }

    return Object.create({
        obterFormasPagamentoAtivas
        , obterTodasFormasPagamento
        , ativarFormaPagamento
    })

}

module.exports = Object.assign({ controllers })