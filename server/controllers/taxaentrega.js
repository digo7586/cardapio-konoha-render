const AcessoDados = require('../db/acessodados.js');
const db = new AcessoDados();
const ReadCommandSql = require('../common/readCommandSql.js');
const readCommandSql = new ReadCommandSql();
const isolamento = require('../common/isolamentoLoja.js');

const controllers = () => {

    // Obtem as taxas de entrega
    const obterTaxaEntregaTipo = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var ComandoSQL = await readCommandSql.retornaStringSql('obterTaxaEntregaTipo', 'taxaentrega');
            var result = await db.Query(ComandoSQL, { idempresa: empresaId });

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

    // Obtem as taxas de entrega
    const ativarTaxaEntregaTipo = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            // Modos identificados pelo `codigo` (1 = taxa única,
            // 2 = distância, 3 = sem taxa), estável por loja — nunca
            // pelo idtaxaentregatipo, que difere por loja (a Konoha
            // tem 1/2/3; uma loja nova tem outros ids). Ver a coluna
            // `codigo` (migração migracao-codigo-taxaentrega.sql).
            // O filtro por idempresa garante que só as linhas da
            // loja do token são alteradas.
            // Os 3 modos precisam existir na loja (posse por SELECT,
            // antes de qualquer UPDATE — nada de troca parcial nem de
            // 403 ao selecionar o modo que já está ativo).
            var ComandoSQLModos = await readCommandSql.retornaStringSql('obterTaxaEntregaTipo', 'taxaentrega');
            var modosDaLoja = await db.Query(ComandoSQLModos, { idempresa: empresaId });
            var codigosPresentes = Array.isArray(modosDaLoja)
                ? modosDaLoja.map(function (m) { return Number(m.codigo); })
                : [];
            if ([1, 2, 3].some(function (c) { return codigosPresentes.indexOf(c) === -1; })) {
                return isolamento.erroSemPermissao();
            }

            var ComandoSQLTaxaUnica = await readCommandSql.retornaStringSql('ativarTaxaEntregaTipo', 'taxaentrega');
            var resultadoUnica = await db.Query(ComandoSQLTaxaUnica, { codigo: 1, ativo: req.body.taxaunica, idempresa: empresaId });

            var ComandoSQLTaxaDistancia = await readCommandSql.retornaStringSql('ativarTaxaEntregaTipo', 'taxaentrega');
            var resultadoDistancia = await db.Query(ComandoSQLTaxaDistancia, { codigo: 2, ativo: req.body.taxadistancia, idempresa: empresaId });

            var ComandoSQLSemTaxa = await readCommandSql.retornaStringSql('ativarTaxaEntregaTipo', 'taxaentrega');
            var resultadoSemTaxa = await db.Query(ComandoSQLSemTaxa, { codigo: 3, ativo: req.body.semtaxa, idempresa: empresaId });

            if (isolamento.escritaFalhou(resultadoUnica) || isolamento.escritaFalhou(resultadoDistancia) || isolamento.escritaFalhou(resultadoSemTaxa)) {
                return { status: 'error', message: 'Falha ao selecionar a taxa.' };
            }

            // se for taxa única, retona a configuração atual
            if (req.body.taxaunica === 1) {
                return {
                    status: 'success',
                    message: "Taxa selecionada com sucesso.",
                }
            }


            return {
                status: 'success',
                message: "Taxa selecionada com sucesso.",
            }


        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao selecionar a taxa.'
            }
        }

    }

    // Obtem a taxa única
    const obterTaxaUnica = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var ComandoSQL = await readCommandSql.retornaStringSql('obterTaxaUnica', 'taxaentrega');
            var result = await db.Query(ComandoSQL, { idempresa: empresaId });

            return {
                status: 'success',
                data: result
            }


        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter taxa.'
            }
        }

    }

    // Obtem as taxas por distancia
    const obterTaxaDistancia = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var ComandoSQL = await readCommandSql.retornaStringSql('obterTaxaDistancia', 'taxaentrega');
            var result = await db.Query(ComandoSQL, { idempresa: empresaId });

            return {
                status: 'success',
                data: result
            }


        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter taxa.'
            }
        }

    }

    // Salva as configurações da taxa única
    const salvarTaxaUnica = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            // primeiro, valida se já exite uma taxa única salva.
            const idtaxaentrega = req.body.idtaxaentrega;

            // já existe
            if (idtaxaentrega != null && idtaxaentrega > 0) {

                // se já existe, desativa a taxa atual (caso os dados forem diferentes)
                var ComandoSQLSelect = await readCommandSql.retornaStringSql('obterTaxaUnicaPorId', 'taxaentrega');
                var taxaExistente = await db.Query(ComandoSQLSelect, { idtaxaentrega: idtaxaentrega, idempresa: empresaId });

                console.log('taxaExistente', taxaExistente[0]);
                console.log('req.body', req.body);

                if (taxaExistente.length > 0) {

                    // valida se teve alguma alteração
                    if (taxaExistente[0].valor != req.body.valor || 
                        taxaExistente[0].tempominimo != req.body.tempominimo ||
                        taxaExistente[0].tempomaximo != req.body.tempomaximo) {

                        // desativa a taxa atual
                        var ComandoSQLRemove = await readCommandSql.retornaStringSql('desativarTaxaUnicaPorId', 'taxaentrega');
                        var resultadoDesativar = await db.Query(ComandoSQLRemove, { idtaxaentrega: idtaxaentrega, idempresa: empresaId });
                        if (isolamento.escritaFalhou(resultadoDesativar)) {
                            return { status: 'error', message: 'Falha ao salvar taxa.' };
                        }
                    }
                    else {

                        // Não faz nada, só devolve a msg de sucesso
                        return {
                            status: 'success',
                            message: 'Taxa cadastrada com sucesso!'
                        }

                    }


                }

            }

            // cria um novo registro no banco
            var ComandoSQL = await readCommandSql.retornaStringSql('salvarTaxaUnica', 'taxaentrega');
            await db.Query(ComandoSQL, {
                idtaxaentregatipo: 1,
                valor: req.body.valor,
                tempominimo: req.body.tempominimo,
                tempomaximo: req.body.tempomaximo,
                idempresa: empresaId
            });

            return {
                status: 'success',
                message: 'Taxa cadastrada com sucesso!'
            }


        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao salvar taxa.'
            }
        }

    }

    // Adiciona uma taxa por distancia
    const salvarTaxaDistancia = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            // a loja do token sempre vence o que vier do cliente
            req.body.idempresa = empresaId;

            var ComandoSQL = await readCommandSql.retornaStringSql('adicionarTaxaDistancia', 'taxaentrega');
            await db.Query(ComandoSQL, req.body);

            return {
                status: 'success',
                message: 'Taxa adicionada com sucesso!'
            }


        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao adicionar taxa.'
            }
        }

    }

    // Ativa ou desativa uma taxa por distancia
    const ativarTaxaDistancia = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            let idtaxaentrega = req.body.idtaxaentrega;
            let ativo = req.body.ativar;

            var ComandoSQLPosse = await readCommandSql.retornaStringSql('obterTaxaPorId', 'taxaentrega');
            var taxaDono = await db.Query(ComandoSQLPosse, { idtaxaentrega: idtaxaentrega, idempresa: empresaId });
            if (!isolamento.existeRegistro(taxaDono)) {
                return isolamento.erroSemPermissao();
            }

            var ComandoSQL = await readCommandSql.retornaStringSql('ativarTaxaDistancia', 'taxaentrega');
            var result = await db.Query(ComandoSQL, { idtaxaentrega: idtaxaentrega, ativo: ativo, idempresa: empresaId });

            if (isolamento.escritaFalhou(result)) {
                return { status: 'error', message: 'Falha ao atualizar taxa.' };
            }

            return {
                status: 'success',
                message: 'Taxa atualizada.',
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao atualizar taxa.'
            }
        }

    }

    // Remove uma taxa por distancia
    const removerTaxaDistancia = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            let idtaxaentrega = req.body.idtaxaentrega;

            var ComandoSQLPosse = await readCommandSql.retornaStringSql('obterTaxaPorId', 'taxaentrega');
            var taxaDono = await db.Query(ComandoSQLPosse, { idtaxaentrega: idtaxaentrega, idempresa: empresaId });
            if (!isolamento.existeRegistro(taxaDono)) {
                return isolamento.erroSemPermissao();
            }

            var ComandoSQL = await readCommandSql.retornaStringSql('removerTaxaDistancia', 'taxaentrega');
            var result = await db.Query(ComandoSQL, { idtaxaentrega: idtaxaentrega, idempresa: empresaId });

            if (isolamento.escritaFalhou(result)) {
                return { status: 'error', message: 'Falha ao remover taxa.' };
            }

            return {
                status: 'success',
                message: 'Taxa removida.',
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao remover taxa.'
            }
        }

    }

    return Object.create({
        obterTaxaEntregaTipo
        , ativarTaxaEntregaTipo
        , obterTaxaUnica
        , obterTaxaDistancia
        , salvarTaxaUnica
        , salvarTaxaDistancia
        , ativarTaxaDistancia
        , removerTaxaDistancia
    })

}

module.exports = Object.assign({ controllers })