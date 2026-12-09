const AcessoDados = require('../db/acessodados.js');
const db = new AcessoDados();
const ReadCommandSql = require('../common/readCommandSql.js');
const readCommandSql = new ReadCommandSql();
const isolamento = require('../common/isolamentoLoja.js');
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const Acesso = new UsuarioTokenAcesso();

const controllers = () => {

    // Portão das gravações em tipoentrega (tabela GLOBAL, sem
    // idempresa — ver obterTiposEntrega): ativar/desativar ou mudar o
    // tempo afeta TODAS as lojas. Só o super-admin (empresa 1) grava
    // aqui; qualquer outro admin recebe 403 e nada é executado. A
    // leitura (GET /entrega/tipo) continua pública/global.
    // Devolve o erro a retornar, ou null quando pode prosseguir.
    function exigirSuperAdmin(req) {
        var empresaId = isolamento.obterEmpresaId(req);
        if (!empresaId) return isolamento.erroSemLoja();
        if (!isolamento.ehSuperAdmin(req)) return { status: 'error', message: 'Acesso restrito ao super-admin.', httpStatus: 403 };
        return null;
    }

    // Obtem os dados da empresa
    // tipoentrega é GLOBAL (exceção documentada, Marco 2 §1.3): só 2 linhas
    // (Delivery/Retirada), referência compartilhada entre as lojas.
    // Ressalva: ativar/desativar ou mudar o tempo afeta todas as lojas.
    const obterTiposEntrega = async (req) => {

        try {

            var ComandoSQL = await readCommandSql.retornaStringSql('obterTiposEntrega', 'entrega');
            var result = await db.Query(ComandoSQL);

            return {
                status: 'success',
                data: result,
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter os tipos de entrega.'
            }
        }

    }

    // Ativa ou desativa
    const ativarTipoEntrega = async (req) => {

        try {

            // tipoentrega é GLOBAL (sem idempresa): ativar/desativar
            // afeta TODAS as lojas — só o super-admin grava aqui.
            var bloqueioAtivar = exigirSuperAdmin(req);
            if (bloqueioAtivar) return bloqueioAtivar;

            let idtipoentrega = req.body.tipo;
            let ativo = req.body.ativar;

            var ComandoSQL = await readCommandSql.retornaStringSql('ativarTipoEntrega', 'entrega');
            var result = await db.Query(ComandoSQL, { idtipoentrega: idtipoentrega, ativo: ativo });

            return {
                status: 'success',
                message: 'Opção atualizada.',
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao atualizar opção.'
            }
        }

    }

    // Salva o tempo do tipo da entrega
    const salvarTempoTipoEntrega = async (req) => {

        try {

            // tipoentrega é GLOBAL (sem idempresa): mudar o tempo
            // afeta TODAS as lojas — só o super-admin grava aqui.
            var bloqueioTempo = exigirSuperAdmin(req);
            if (bloqueioTempo) return bloqueioTempo;

            console.log('req.body', req.body)

            var ComandoSQL = await readCommandSql.retornaStringSql('salvarTempoTipoEntrega', 'entrega');
            var result = await db.Query(ComandoSQL, req.body);

            return {
                status: 'success',
                message: 'Tempo atualizado.',
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao atualizar o tempo.'
            }
        }

    }

    // Obtem a taxa de entrega ativa
    const obterTaxaEntregaAtiva = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var ComandoSQL = await readCommandSql.retornaStringSql('obterTaxaEntregaAtiva', 'entrega');
            var result = await db.Query(ComandoSQL, { idempresa: empresaId });

            return {
                status: 'success',
                data: result,
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter taxa de entrega.'
            }
        }

    }


    return Object.create({
        obterTiposEntrega
        , ativarTipoEntrega
        , salvarTempoTipoEntrega
        , obterTaxaEntregaAtiva
    })

}

module.exports = Object.assign({ controllers })