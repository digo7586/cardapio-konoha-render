// Resolve a loja de uma requisição PÚBLICA e fixa req.empresaId
// + req.lojaSlug antes do controller. Ver MARCO2-PLANO.md §2 (contrato com
// o marco de roteamento).
//
// Precedência (2026-12-08, bug multi-loja do painel):
//   1. slug explícito (params.lojaSlug, depois ?loja=) — o storefront do
//      cliente. O cliente envia o token do admin logado no mesmo
//      navegador (app.method.get sempre põe o header Authorization e o
//      localStorage é por origem), então preferir o token aqui mostraria
//      a loja do admin no storefront de outra loja (ex.: o super-admin
//      em /lara-burguer veria o cardápio da Konoha). O slug vence.
//   2. token de admin válido (tokenValido) — o painel logado, que fica
//      na raiz, sem slug. Sem ele, a aba Empresa/Cardápio do painel lia
//      a Konoha mesmo logado como outra loja — e salvar gravaria os
//      dados exibidos (da Konoha) no registro da loja do admin.
//   3. sem slug nem token válido: Konoha (idempresa 1) — o comportamento
//      público de sempre. Token ausente, inválido ou expirado nunca
//      quebra a rota pública: cai no slug/padrão.
//
// Limite conhecido: sem slug, um admin de outra loja navegando no
// storefront da raiz como cliente vê os dados da própria loja (o token
// vence o padrão). É só a loja dele — não há vazamento nem corrupção
// entre lojas — e o super-admin (empresa 1) não é afetado na raiz.
var AcessoDados = require('../db/acessodados.js');
var ReadCommandSql = require('../common/readCommandSql.js');
var UsuarioTokenAcesso = require('./protecaoAcesso.js');
var Acesso = new UsuarioTokenAcesso();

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
        // Sem slug: token de admin válido vence o padrão (é o painel
        // logado). tokenValido devolve null sem token ou com token
        // inválido/expirado — nesses casos cai no padrão público.
        var payload = Acesso.tokenValido(req);
        if (payload) {
            var id = Number(payload.IdEmpresa);
            if (Number.isInteger(id) && id > 0) {
                req.empresaId = id;
                // Resolvida pelo token, não por slug: nenhum controller
                // lê req.lojaSlug (só req.empresaId, via
                // isolamento.obterEmpresaId).
                req.lojaSlug = null;
                return next();
            }
        }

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
