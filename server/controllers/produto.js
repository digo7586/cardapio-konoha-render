const AcessoDados = require('../db/acessodados.js');
const db = new AcessoDados();
const ReadCommandSql = require('../common/readCommandSql.js');
const readCommandSql = new ReadCommandSql();
const isolamento = require('../common/isolamentoLoja.js');

const ctImagem = require('../controllers/imagem')

const controllers = () => {

    // obtem a lista de produtos para exibir no cardápio
    const listaCardapio = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var ComandoSQL = await readCommandSql.retornaStringSql('listaCardapio', 'produto');
            var result = await db.Query(ComandoSQL, { idempresa: empresaId });

            return {
                status: 'success',
                data: result,
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter os produtos.'
            }
        }

    }

    // obtem os dados do produto por ID
    const obterPorId = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            const id = req.params.id;

            var ComandoSQL = await readCommandSql.retornaStringSql('obterPorId', 'produto');
            var result = await db.Query(ComandoSQL, { idproduto: id, idempresa: empresaId });

            return {
                status: 'success',
                data: result,
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter dados do produto.'
            }
        }

    }

    // obtem os produtos pela categoria ID
    const obterPorCategoriaId = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            const id = req.params.id;

            var ComandoSQL = await readCommandSql.retornaStringSql('obterPorCategoriaId', 'produto');
            var result = await db.Query(ComandoSQL, { idcategoria: id, idempresa: empresaId });

            return {
                status: 'success',
                data: result,
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter os produtos.'
            }
        }

    }

    // Salva os dados do produto
    const salvarDados = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            // a loja do token sempre vence o que vier do cliente
            req.body.idempresa = empresaId;

            // valida se é pra adicionar ou atualizar um produto

            var idproduto = req.body.idproduto;

            if (idproduto > 0) {

                // atualizar produto: posse provada por SELECT na loja
                // (salvar sem mudar nada não é 403).
                var ComandoSQLPosse = await readCommandSql.retornaStringSql('obterPorId', 'produto');
                var produtoDono = await db.Query(ComandoSQLPosse, { idproduto: idproduto, idempresa: empresaId });
                if (!isolamento.existeRegistro(produtoDono)) {
                    return isolamento.erroSemPermissao();
                }

                var ComandoSQL = await readCommandSql.retornaStringSql('atualizarProduto', 'produto');
                var result = await db.Query(ComandoSQL, req.body);

                console.log(result);

                if (isolamento.escritaFalhou(result)) {
                    return { status: "error", message: "Falha ao salvar produto. Tente novamente." };
                }

                return {
                    status: "success",
                    message: "Produto atualizado com sucesso!"
                }

            }
            else {
                 // garantir valor no campo ordem
                if (!req.body.ordem || req.body.ordem === null) {
                    req.body.ordem = 1;
                 }

                // novo produto: a categoria precisa pertencer à loja
                var ComandoSQLCategoria = await readCommandSql.retornaStringSql('obterPorId', 'categoria');
                var categoriaDono = await db.Query(ComandoSQLCategoria, { idcategoria: req.body.idcategoria, idempresa: empresaId });
                if (!categoriaDono || categoriaDono.length === 0) {
                    return isolamento.erroSemPermissao();
                }

                // adicionar produto

                var ComandoSQL = await readCommandSql.retornaStringSql('adicionarProduto', 'produto');
                var result = await db.Query(ComandoSQL, req.body);

                console.log(result);

                return {
                    status: "success",
                    message: "Produto adicionado com sucesso!"
                }

            }

        } catch (ex) {
            return {
                status: "error",
                message: "Falha ao salvar produto. Tente novamente.",
                ex: ex
            }
        }

    }

    // Ordena os produtos
    const ordenarProdutos = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var lista = req.body;

            // Pré-validação de posse: todos os produtos da lista precisam
            // pertencer à loja antes de qualquer UPDATE ser executado.
            if (Array.isArray(lista) && lista.length > 0) {
                var placeholders = lista.map((_, i) => `@id${i}`).join(', ');
                var ComandoSQLContagem = await readCommandSql.retornaStringSql('contarPorIds', 'produto');
                ComandoSQLContagem = ComandoSQLContagem.replace('@filtroIds', placeholders);
                var parametrosContagem = { idempresa: empresaId };
                lista.forEach((elem, i) => { parametrosContagem['id' + i] = elem.idproduto; });
                var contagem = await db.Query(ComandoSQLContagem, parametrosContagem);
                var total = contagem && contagem[0] ? Number(contagem[0].total) : 0;
                if (total !== lista.length) {
                    return isolamento.erroSemPermissao();
                }
            }

            const promises = lista.map(async elem => {
                var ComandoSQL = await readCommandSql.retornaStringSql('atualizarOrdemProduto', 'produto');
                await db.Query(ComandoSQL, { idproduto: elem.idproduto, ordem: elem.ordem, idempresa: empresaId });
                return elem;
            })

            await Promise.all(promises);

            return {
                status: 'success',
                message: 'Produtos ordenados com sucesso.'
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao ordenar os produtos.'
            }
        }

    }

    // Duplica o produto
    const duplicarProduto = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var idproduto = req.body.idproduto;

            // cria um ID baseado na data e hora (para ser único), para passar pra imagem na hora de copiar
            const idImagemNovo = new Date().valueOf();

            // obtem as informações do produto

            var ComandoSQLProduto = await readCommandSql.retornaStringSql('obterPorId', 'produto');
            var dados_produto = await db.Query(ComandoSQLProduto, { idproduto: idproduto, idempresa: empresaId });

            // o produto precisa pertencer à loja (antes de qualquer escrita)
            if (!dados_produto || dados_produto.length === 0) {
                return isolamento.erroSemPermissao();
            }

            // guarda o valor da imagem antiga
            const imagemOld = dados_produto[0].imagem;

            // altera o nome para "Cópia" e o nome da imagem para o ID criado
            dados_produto[0].nome = dados_produto[0].nome + " - Cópia";
            dados_produto[0].imagem = idImagemNovo + "-" + dados_produto[0].imagem;
            dados_produto[0].idempresa = empresaId;

            // adiciona no banco
            var ComandoSQLAddProduto = await readCommandSql.retornaStringSql('adicionarProduto', 'produto');
            await db.Query(ComandoSQLAddProduto, dados_produto[0]);

            // faz uma cópia da imagem para pasta
            await ctImagem.controllers().copy(imagemOld, idImagemNovo);

            return {
                status: 'success',
                message: 'Produto duplicado com sucesso.'
            }


        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao duplicar o produto.'
            }
        }

    }

    // Remover o produto
    const removerProduto = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var idproduto = req.body.idproduto;

            // obtem o produto (para pegar a url da imagem)
            var ComandoSQLSelect = await readCommandSql.retornaStringSql('obterPorId', 'produto');
            const produto = await db.Query(ComandoSQLSelect, { idproduto: idproduto, idempresa: empresaId });

            // o produto precisa pertencer à loja (antes do delete e da
            // remoção da imagem)
            if (!produto || produto.length === 0) {
                return isolamento.erroSemPermissao();
            }

            // remove o produto

            var ComandoSQL = await readCommandSql.retornaStringSql('removerPorProdutoId', 'produto');
            await db.Query(ComandoSQL, { idproduto: idproduto, idempresa: empresaId });

            // remove a imagem do produto
            // cria um objeto da mesma estrutura que o método espera
            const requisicao = {
                body: {
                    imagem: produto[0].imagem
                }
            }

            await ctImagem.controllers().remove(requisicao);

            return {
                status: 'success',
                message: 'Produto removido.'
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao remover o produto.'
            }
        }

    }

    // Alterna a disponibilidade do produto (ativo 1 = no cardápio, 0 = esgotado)
    const alternarDisponibilidade = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            var idproduto = Number(req.body.idproduto);
            var ativo = Number(req.body.ativo);

            if (!idproduto || idproduto <= 0 || (ativo !== 0 && ativo !== 1)) {
                return {
                    status: 'error',
                    message: 'Dados inválidos para alterar a disponibilidade.'
                }
            }

            // Posse por SELECT: marcar o estado que já está não é 403.
            var ComandoSQLPosse = await readCommandSql.retornaStringSql('obterPorId', 'produto');
            var produtoDono = await db.Query(ComandoSQLPosse, { idproduto: idproduto, idempresa: empresaId });
            if (!isolamento.existeRegistro(produtoDono)) {
                return isolamento.erroSemPermissao();
            }

            var ComandoSQL = await readCommandSql.retornaStringSql('atualizarDisponibilidadeProduto', 'produto');
            var resultado = await db.Query(ComandoSQL, { idproduto: idproduto, ativo: ativo, idempresa: empresaId });

            if (isolamento.escritaFalhou(resultado)) {
                return { status: 'error', message: 'Falha ao alterar a disponibilidade do produto.' };
            }

            return {
                status: 'success',
                message: ativo === 1 ? 'Produto disponível no cardápio.' : 'Produto marcado como esgotado.'
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao alterar a disponibilidade do produto.'
            }
        }

    }

    return Object.create({
        listaCardapio
        , obterPorId
        , obterPorCategoriaId
        , salvarDados
        , ordenarProdutos
        , duplicarProduto
        , removerProduto
        , alternarDisponibilidade
    })

}

module.exports = Object.assign({ controllers })