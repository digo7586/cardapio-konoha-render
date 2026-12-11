const AcessoDados = require('../db/acessodados.js');
const db = new AcessoDados();
const ReadCommandSql = require('../common/readCommandSql.js');
const readCommandSql = new ReadCommandSql();
const isolamento = require('../common/isolamentoLoja.js');

const ctImagem = require('../controllers/imagem')

const controllers = () => {

    // Lista as categorias no cardápio
    const listarTodas = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var ComandoSQL = await readCommandSql.retornaStringSql('listarTodas', 'categoria');
            var result = await db.Query(ComandoSQL, { idempresa: empresaId });

            return {
                status: 'success',
                data: result,
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter as categorias.'
            }
        }

    }

    // Salva os dados da categoria
    const salvarDados = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            // a loja do token sempre vence o que vier do cliente
            req.body.idempresa = empresaId;

            // valida se é pra adicionar ou atualizar uma categoria

            var idcategoria = req.body.idcategoria;

            if (idcategoria > 0) {

                // atualizar categoria: posse provada por SELECT na
                // loja (salvar sem mudar nada não é 403).
                var ComandoSQLPosse = await readCommandSql.retornaStringSql('obterPorId', 'categoria');
                var categoriaDono = await db.Query(ComandoSQLPosse, { idcategoria: idcategoria, idempresa: empresaId });
                if (!isolamento.existeRegistro(categoriaDono)) {
                    return isolamento.erroSemPermissao();
                }

                var ComandoSQL = await readCommandSql.retornaStringSql('atualizarCategoria', 'categoria');
                var result = await db.Query(ComandoSQL, req.body);

                console.log(result);

                if (isolamento.escritaFalhou(result)) {
                    return { status: "error", message: "Falha ao salvar categoria. Tente novamente." };
                }

                return {
                    status: "success",
                    message: "Categoria atualizada com sucesso!"
                }

            }
            else {

                // adicionar categoria

                var ComandoSQL = await readCommandSql.retornaStringSql('adicionarCategoria', 'categoria');
                var result = await db.Query(ComandoSQL, req.body);

                console.log(result);

                return {
                    status: "success",
                    message: "Categoria adicionada com sucesso!"
                }

            }

        } catch (ex) {
            return {
                status: "error",
                message: "Falha ao salvar categoria. Tente novamente.",
                ex: ex
            }
        }

    }

    // Ordena as categorias
    const ordenarCategorias = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var lista = req.body;

            // Pré-validação de posse: todas as categorias da lista precisam
            // pertencer à loja antes de qualquer UPDATE ser executado.
            if (Array.isArray(lista) && lista.length > 0) {
                var placeholders = lista.map((_, i) => `@id${i}`).join(', ');
                var ComandoSQLContagem = await readCommandSql.retornaStringSql('contarPorIds', 'categoria');
                ComandoSQLContagem = ComandoSQLContagem.replace('@filtroIds', placeholders);
                var parametrosContagem = { idempresa: empresaId };
                lista.forEach((elem, i) => { parametrosContagem['id' + i] = elem.idcategoria; });
                var contagem = await db.Query(ComandoSQLContagem, parametrosContagem);
                var total = contagem && contagem[0] ? Number(contagem[0].total) : 0;
                if (total !== lista.length) {
                    return isolamento.erroSemPermissao();
                }
            }

            console.log('Inicio')

            const promises = lista.map(async elem => {
                var ComandoSQL = await readCommandSql.retornaStringSql('atualizarOrdemCategoria', 'categoria');
                await db.Query(ComandoSQL, { idcategoria: elem.idcategoria, ordem: elem.ordem, idempresa: empresaId });
                return elem;
            })

            console.log('Fim')

            await Promise.all(promises);

            return {
                status: 'success',
                message: 'Categorias ordenadas com sucesso.'
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao ordenar as categorias.'
            }
        }

    }

    // Duplica a categoria
    const duplicarCategoria = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var idcategoria = req.body.idcategoria;

            // primeiro, checa se a categoria pertence à loja (antes de
            // qualquer leitura/escrita)
            var ComandoSQLCategoria = await readCommandSql.retornaStringSql('obterPorId', 'categoria');
            var dados_categoria = await db.Query(ComandoSQLCategoria, { idcategoria: idcategoria, idempresa: empresaId });

            if (!dados_categoria || dados_categoria.length === 0) {
                return isolamento.erroSemPermissao();
            }

            // depois, obtem todos os produtos da categoria

            var ComandoSQLProdutos = await readCommandSql.retornaStringSql('obterPorCategoriaIdSemOrdenacao', 'produto');
            var produtos_categoria = await db.Query(ComandoSQLProdutos, { idcategoria: idcategoria, idempresa: empresaId });

            // altera o nome para "Cópia" e insere no banco de dados

            dados_categoria[0].nome = dados_categoria[0].nome + " - Cópia";
            dados_categoria[0].idempresa = empresaId;

            var ComandoSQLAddCategoria = await readCommandSql.retornaStringSql('adicionarCategoria', 'categoria');
            var nova_categoria = await db.Query(ComandoSQLAddCategoria, dados_categoria[0]);
            var novaCategoriaId = isolamento.obterInsertId(nova_categoria);

            if (novaCategoriaId != undefined && novaCategoriaId > 0) {

                // percorre os produtos e adiciona na nova categoria

                console.log('Inicio')

                const promises = await produtos_categoria.map(async elem => {

                    const idImagemNovo = new Date().valueOf();

                    var ComandoSQLAddProduto = await readCommandSql.retornaStringSql('adicionarProduto', 'produto');
                    await db.Query(ComandoSQLAddProduto, {
                        idcategoria: novaCategoriaId,
                        nome: elem.nome,
                        descricao: elem.descricao,
                        valor: elem.valor,
                        imagem: idImagemNovo + "-" + elem.imagem,
                        ordem: elem.ordem,
                        idempresa: empresaId
                    });

                    // faz uma cópia da imagem para pasta
                    await ctImagem.controllers().copy(elem.imagem, idImagemNovo);

                })

                await Promise.all(promises);

                console.log('fim')

                return {
                    status: 'success',
                    message: 'Categoria duplicada com sucesso.'
                }

            }
            else {
                return {
                    status: 'error',
                    message: 'Falha ao duplicar a categoria.'
                }
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao duplicar a categoria.'
            }
        }

    }

    // Remover a categoria
    const removerCategoria = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var idcategoria = req.body.idcategoria;

            // primeiro, checa se a categoria pertence à loja (antes de
            // qualquer DELETE)
            var ComandoSQLCategoriaCheck = await readCommandSql.retornaStringSql('obterPorId', 'categoria');
            var categoriaDono = await db.Query(ComandoSQLCategoriaCheck, { idcategoria: idcategoria, idempresa: empresaId });

            if (!categoriaDono || categoriaDono.length === 0) {
                return isolamento.erroSemPermissao();
            }

            // obtem todos os produtos da categoria (para remover as imagens)
            var ComandoSQLSelectProdutos = await readCommandSql.retornaStringSql('obterPorCategoriaIdSemOrdenacao', 'produto');
            var produtos_categoria = await db.Query(ComandoSQLSelectProdutos, { idcategoria: idcategoria, idempresa: empresaId });

            // agora remove todos os produtos da categoria

            var ComandoSQLProdutos = await readCommandSql.retornaStringSql('removerPorCategoriaId', 'produto');
            await db.Query(ComandoSQLProdutos, { idcategoria: idcategoria, idempresa: empresaId });

            // depois, remove a categoria

            var ComandoSQLCategoria = await readCommandSql.retornaStringSql('removerPorId', 'categoria');
            await db.Query(ComandoSQLCategoria, { idcategoria: idcategoria, idempresa: empresaId });

            // por fim, remove as imagens dos produtos da pasta
            // e os vínculos de opcionais dos produtos removidos

            const promises = await produtos_categoria.map(async elem => {

                // remove os opcionais vinculados ao produto
                var ComandoSQLOpcionais = await readCommandSql.retornaStringSql('removerPorProdutoId', 'opcional');
                await db.Query(ComandoSQLOpcionais, { idproduto: elem.idproduto, idempresa: empresaId });

                // cria um objeto da mesma estrutura que o método espera
                const requisicao = {
                    body: {
                        imagem: elem.imagem
                    }
                }

                // remove a imagem
                await ctImagem.controllers().remove(requisicao);

            })

            await Promise.all(promises);

            return {
                status: 'success',
                message: 'Categoria removida.'
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao remover a categoria.'
            }
        }

    }

    return Object.create({
        listarTodas
        , salvarDados
        , ordenarCategorias
        , duplicarCategoria
        , removerCategoria
    })

}

module.exports = Object.assign({ controllers })