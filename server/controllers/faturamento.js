const AcessoDados = require('../db/acessodados.js');
const db = new AcessoDados();
const ReadCommandSql = require('../common/readCommandSql.js');
const readCommandSql = new ReadCommandSql();
const isolamento = require('../common/isolamentoLoja.js');

const controllers = () => {

    const filtrarFaturamento = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            let datainicio = `${req.body.datainicio} 00:00:00`;
            let datafim = `${req.body.datafim} 23:59:59`;

            // O filtro de categoria vira uma lista de inteiros validados.
            // Só vale o que for um número inteiro do início ao fim —
            // nada vindo do cliente é interpolado no SQL.
            let entradaCategorias = req.body.categoria == 0 ? [1, 2] : [req.body.categoria];
            let categorias = entradaCategorias
                .map((c) => String(c).trim())
                .filter((c) => /^-?\d+$/.test(c))
                .map((c) => parseInt(c, 10));

            if (categorias.length === 0) {
                return {
                    status: 'error',
                    message: 'Filtro de categoria inválido.'
                };
            }

            console.log(datainicio);
            console.log(datafim);
            console.log(categorias);

            var ComandoSQL = await readCommandSql.retornaStringSql('filtrarFaturamento', 'faturamento');

            // Gera um placeholder "?" por categoria e vincula os valores
            // como parâmetros nomeados (o Query converte @cat0, @cat1...
            // em "?" na ordem em que aparecem no SQL).
            var placeholders = categorias.map((_, i) => `@cat${i}`).join(', ');
            ComandoSQL = ComandoSQL.replace('@filtroCategoria', `AND idtipoentrega IN(${placeholders})`);

            var parametros = {
                datainicio: datainicio,
                datafim: datafim,
                idempresa: empresaId
            };
            categorias.forEach((c, i) => { parametros['cat' + i] = c; });

            var result = await db.Query(ComandoSQL, parametros);

            return {
                status: 'success',
                data: result
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter os faturamentos. Por favor, tente novamente.'
            }
        }

    }

    // produtos mais vendidos no período (quantidade e valor)
    const maisVendidos = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            let datainicio = `${req.body.datainicio} 00:00:00`;
            let datafim = `${req.body.datafim} 23:59:59`;

            // Mesmo filtro de categoria do faturamento (1 = Delivery, 2 = Retirada).
            let entradaCategorias = req.body.categoria == 0 ? [1, 2] : [req.body.categoria];
            let categorias = entradaCategorias
                .map((c) => String(c).trim())
                .filter((c) => /^-?\d+$/.test(c))
                .map((c) => parseInt(c, 10));

            if (categorias.length === 0) {
                return {
                    status: 'error',
                    message: 'Filtro de categoria inválido.'
                };
            }

            var ComandoSQL = await readCommandSql.retornaStringSql('maisVendidos', 'faturamento');

            var placeholders = categorias.map((_, i) => `@cat${i}`).join(', ');
            ComandoSQL = ComandoSQL.replace('@filtroCategoria', `AND pe.idtipoentrega IN(${placeholders})`);

            var parametros = {
                datainicio: datainicio,
                datafim: datafim,
                idempresa: empresaId
            };
            categorias.forEach((c, i) => { parametros['cat' + i] = c; });

            var result = await db.Query(ComandoSQL, parametros);

            return {
                status: 'success',
                data: result
            }

        } catch (ex) {
            console.log(ex);
            return {
                status: 'error',
                message: 'Falha ao obter os produtos mais vendidos. Por favor, tente novamente.'
            }
        }

    }

    return Object.create({
        filtrarFaturamento
        , maisVendidos
    })

}

module.exports = Object.assign({ controllers })
