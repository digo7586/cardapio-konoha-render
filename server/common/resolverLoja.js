// Resolve a loja de uma requisição PÚBLICA (sem token) e fixa req.empresaId
// + req.lojaSlug antes do controller. Ver MARCO2-PLANO.md §2 (contrato com
// o marco de roteamento). Sem slug: Konoha (idempresa 1) — preserva a rota `/`.
var AcessoDados = require('../db/acessodados.js');
var ReadCommandSql = require('../common/readCommandSql.js');

var SLUG_PADRAO = 'konoha';
var IDEMPRESA_PADRAO = 1;

// NOTA (Marco 3, 2026-12-07): este middleware PRECISA ser uma função comum
// com (req, res, next) — o Restify 11.0.0 (versão travada no package-lock)
// rejeita no boot handler async com 3 argumentos ("accepts a third
// argument but is also an async function"). A versão async anterior
// impedia o servidor de subir; a conversão para promise preserva o
// comportamento exato. Não voltar para `async function` aqui.
function resolverLojaPublica(req, res, next) {
    var slug = (req.params && req.params.lojaSlug) || (req.query && req.query.loja) || null;
    if (slug) slug = String(slug).trim().toLowerCase();

    if (!slug) {
        req.empresaId = IDEMPRESA_PADRAO;
        req.lojaSlug = SLUG_PADRAO;
        return next();
    }

    var db = new AcessoDados();
    var readCommandSql = new ReadCommandSql();
    // NÃO devolver a promise: o Restify 11 chama next() de novo quando um
    // handler devolve promise resolvida (chain.js: result.then(resolve)),
    // e o next() dentro do .then abaixo já é a continuação — devolver
    // causaria next() duplo (handler seguinte rodando 2x). Quem precisa
    // esperar o resolver (ex.: teste) usa o callback next()/res.send().
    readCommandSql.retornaStringSql('obterPorSlug', 'empresa').then(function (sql) {
        return db.Query(sql, { slug: slug });
    }).then(function (linhas) {
        if (Array.isArray(linhas) && linhas.length > 0 && linhas[0].idempresa) {
            req.empresaId = Number(linhas[0].idempresa);
            req.lojaSlug = slug;
            return next();
        }

        return res.send(404, { status: 'error', message: 'Loja não encontrada.' });
    }).catch(function (ex) {
        console.log('[resolverLoja] falha ao resolver a loja:', ex && ex.message);
        return res.send(500, { status: 'error', message: 'Falha ao identificar a loja.' });
    });
}

module.exports = { resolverLojaPublica, SLUG_PADRAO, IDEMPRESA_PADRAO };
