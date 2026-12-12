require('dotenv').config();

global.config = require('./config').get('dev');

const restify = require("restify");
const recursiveReaddir = require('recursive-readdir');
const path = require('path');

// Inicia o servidor
const server = restify.createServer({
    name: 'Delivery',
    version: '1.0.0'
});

// Adiciona as extensões do restify para o funcionamento do JSON nas requisições
server.use(restify.plugins.acceptParser(server.acceptable));
server.use(restify.plugins.queryParser());
server.use(restify.plugins.bodyParser());
server.use(restify.plugins.urlEncodedBodyParser())

// Adiciona todas as Rotas dentro da inicialização do server (para escutar todas as rotas)
const pathFiles = path.resolve(path.resolve('./').concat('/server/routes'));

// Banner da loja (2026-12-11): garante a coluna empresa.banner na
// subida (idempotente, sem derrubar o servidor se o banco dormir).
require('./common/migracaoBanner.js').garantirColunaBanner();

recursiveReaddir(pathFiles, ['!*.js'], (err, files) => {
    if (err) { console.log(err); process.exit(1) }
    files.forEach(element => { require(element)(server) })
});

// Utilizado para nçao dar problema com requisições no Chrome (Cors)
server.use(
    function nocache(req, res, next) {
        res.header("Access-Control-Allow-Origin", "*");
        res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept");
        res.header('Pragma', 'no-cache');
        next();
    }
);

// Cria a rota pública dentro do server para as imagens do cardapio.
// O serveStatic aponta para a pasta FINAL das imagens (nunca para uma
// pasta pai): antes era directory = __dirname (server/), e um
// /public/images/../../scripts/empresa.sql normalizava para dentro de
// server/ e era servido (traversal). Agora a URL é reescrita para o
// resto dentro de server/public/images/ e resto com '..', '\\' ou
// %2e%2e é recusado antes (common/caminhoEstatico.js).
var caminhoEstatico = require('./common/caminhoEstatico.js');
var servirImagens = restify.plugins.serveStatic({
    directory: path.join(__dirname, 'public', 'images')
});
server.get('/public/images/*', (req, res, next) => {
    var resto = req.params['*'] || '';
    if (!caminhoEstatico.restoSeguro(resto)) {
        res.send(404, { status: 'error', message: 'Imagem não encontrada.' });
        return next(false);
    }
    var query = req.getQuery();
    req.url = '/' + resto + (query ? '?' + query : '');
    return servirImagens(req, res, next);
})

// ---------------------------------------------------------------------------
// Roteamento por loja — MARCO 3
// GET /<slug> e /<slug>/* servem o storefront daquela loja; GET / continua
// servindo a Konoha exatamente como hoje (rota estática /* do index.js).
//
// O roteador do Restify casa por especificidade (árvore radix): as rotas da
// API (/categoria, /produto, /empresa, ...) e /public/images/* vencem
// /:lojaSlug, então nenhum endpoint existente muda de comportamento. O que
// cai aqui é só caminho sem rota própria — o primeiro segmento vira
// candidato a slug de loja.
//
// Identificação da loja nas chamadas públicas: o frontend (client/js/app.js)
// acrescenta ?loja=<slug> às chamadas quando a página está sob /<slug>/;
// o resolverLojaPublica (Marco 2) resolve o slug antes de qualquer
// controller público. NÃO há rota de API prefixada (/:lojaSlug/empresa,
// ...): ela seria ambígua com o storefront (/:lojaSlug/* serve arquivos),
// por isso a API continua plana e o identificador vai na query.
// ---------------------------------------------------------------------------

// Serve arquivos estáticos de ./client com a mesma configuração do index.js
// (usado para delegar caminhos que não são slug de loja e para servir as
// páginas/arquivos do storefront sob /<slug>/).
var servirEstatico = restify.plugins.serveStatic({
    directory: './client',
    default: 'index.html'
});

// Primeiros segmentos que NUNCA são slug de loja: pastas do cliente, do
// painel e prefixos das rotas da API. Para eles, o comportamento continua
// sendo o do servidor estático (como antes deste marco).
var SEGMENTOS_RESERVADOS_LOJA = {
    painel: 1, public: 1, css: 1, js: 1, img: 1, fonts: 1,
    api: 1, categoria: 1, produto: 1, empresa: 1, pedido: 1,
    entrega: 1, formapagamento: 1, opcional: 1, lojas: 1,
    login: 1, recuperacao: 1, faturamento: 1, horario: 1,
    taxaentrega: 1, taxaentregatipo: 1, imagem: 1, image: 1,
    admin: 1, check: 1, 'recuperar-senha': 1, 'redefinir-senha': 1,
    privacidade: 1, termos: 1
};

// Slugs válidos: minúsculos, começam com letra ou número, resto com hífen.
// (O resolver do Marco 2 também normaliza para minúsculo.)
var SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

// Acesso ao banco só para resolver o slug (bloco obterPorSlug, empresa.sql).
var AcessoDadosLoja = require('./db/acessodados.js');
var ReadCommandSqlLoja = require('./common/readCommandSql.js');

async function buscarLojaPorSlug(slug) {
    // Retorna { loja } | { loja: null } (slug desconhecido) | { erro: true }
    // (falha de banco — AcessoDados.Query devolve o Error em vez de lançar).
    try {
        var db = new AcessoDadosLoja();
        var readCommandSql = new ReadCommandSqlLoja();
        var sql = await readCommandSql.retornaStringSql('obterPorSlug', 'empresa');
        var linhas = await db.Query(sql, { slug: slug });
        if (linhas instanceof Error) return { erro: true };
        if (Array.isArray(linhas) && linhas.length > 0 && linhas[0].idempresa) {
            return { loja: linhas[0] };
        }
        return { loja: null };
    } catch (ex) {
        console.log('[roteamentoLoja] falha ao resolver a loja:', ex && ex.message);
        return { erro: true };
    }
}

// 404 amigável do storefront: não vaza dados de nenhuma loja (nem da
// Konoha) — só diz que a loja não existe e aponta para a raiz.
// (writeHead+end em vez de res.send: o Restify troca o Content-Type de
// string para application/octet-stream no send.)
function paginaLojaNaoEncontrada(res, slug) {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(
        '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<title>Loja não encontrada — Cardápio Online</title>' +
        '<style>body{margin:0;font-family:system-ui,Arial,sans-serif;background:#FFF8E1;color:#333;' +
        'display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center}' +
        '.card{background:#fff;border-radius:16px;padding:32px 24px;max-width:420px;margin:16px;' +
        'box-shadow:0 4px 24px rgba(0,0,0,.12)}h1{color:#E6A200;font-size:22px;margin:0 0 8px}' +
        'p{margin:8px 0 20px;line-height:1.5}a{display:inline-block;background:#FFC107;color:#333;' +
        'font-weight:700;text-decoration:none;padding:12px 24px;border-radius:999px}</style></head>' +
        '<body><div class="card"><h1>Loja não encontrada</h1>' +
        '<p>A loja <b>' + String(slug || '').replace(/[^a-z0-9-]/g, '') + '</b> não existe ou foi removida.</p>' +
        '<a href="/">Voltar para a Pizzaria Konoha</a></div></body></html>');
}

function paginaFalhaLoja(res) {
    res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(
        '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<title>Loja indisponível — Cardápio Online</title>' +
        '<style>body{margin:0;font-family:system-ui,Arial,sans-serif;background:#FFF8E1;color:#333;' +
        'display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center}' +
        '.card{background:#fff;border-radius:16px;padding:32px 24px;max-width:420px;margin:16px;' +
        'box-shadow:0 4px 24px rgba(0,0,0,.12)}h1{color:#E6A200;font-size:22px;margin:0 0 8px}' +
        'p{margin:8px 0 20px;line-height:1.5}a{display:inline-block;background:#FFC107;color:#333;' +
        'font-weight:700;text-decoration:none;padding:12px 24px;border-radius:999px}</style></head>' +
        '<body><div class="card"><h1>Loja indisponível</h1>' +
        '<p>Não foi possível carregar esta loja agora. Tente novamente em instantes.</p>' +
        '<a href="/">Voltar para a Pizzaria Konoha</a></div></body></html>');
}

// Normaliza o primeiro segmento da URL como candidato a slug; devolve null
// quando não é slug (raiz, arquivo, segmento reservado) — nesses casos o
// comportamento continua sendo o do servidor estático de antes.
function slugDaUrl(req) {
    var slug = String((req.params && req.params.lojaSlug) || '').toLowerCase();
    if (!slug || !SLUG_VALIDO.test(slug) || SEGMENTOS_RESERVADOS_LOJA[slug]) return null;
    return slug;
}

// Páginas legais públicas: /privacidade e /termos (nunca slug de loja).
server.get('/privacidade', (req, res, next) => { res.redirect(302, '/privacidade.html', next); });
server.get('/termos', (req, res, next) => { res.redirect(302, '/termos.html', next); });

// GET /<slug> — resolve a loja e redireciona para /<slug>/ (com a barra
// final, os links relativos das páginas — index.html, item.html, css/, js/
// — continuam resolvendo dentro da loja). Slug desconhecido: 404 amigável.
// (Handler com (req, res, next) e promise — o Restify não aceita handler
// async com 3 argumentos.)
server.get('/:lojaSlug', (req, res, next) => {
    var slug = slugDaUrl(req);
    if (!slug) return servirEstatico(req, res, next);

    buscarLojaPorSlug(slug).then((resultado) => {
        if (resultado.erro) { paginaFalhaLoja(res); return next(false); }
        if (!resultado.loja) { paginaLojaNaoEncontrada(res, slug); return next(false); }

        var destino = '/' + slug + '/';
        var query = req.getQuery();
        if (query) destino += '?' + query;
        res.redirect(302, destino, next);
    }).catch((ex) => {
        console.log('[roteamentoLoja] falha ao resolver a loja:', ex && ex.message);
        paginaFalhaLoja(res);
        return next(false);
    });
});

// GET /<slug>/* — serve as páginas e arquivos do storefront daquela loja
// (index.html, item.html, carrinho.html, pedido.html, sobre.html, css/, js/,
// img/, ...). O slug é resolvido antes de servir qualquer arquivo; slug
// desconhecido: 404 amigável, sem vazar dados de outra loja.
server.get('/:lojaSlug/*', (req, res, next) => {
    var slug = slugDaUrl(req);
    if (!slug) return servirEstatico(req, res, next);

    var resto = req.params['*'] || '';
    // Nunca servir fora de ./client (ex.: /<slug>/../server.js,
    // /<slug>/%2e%2e/server.js, /<slug>/..\\server.js).
    if (!caminhoEstatico.restoSeguro(resto)) {
        paginaLojaNaoEncontrada(res, slug);
        return next(false);
    }

    buscarLojaPorSlug(slug).then((resultado) => {
        if (resultado.erro) { paginaFalhaLoja(res); return next(false); }
        if (!resultado.loja) { paginaLojaNaoEncontrada(res, slug); return next(false); }

        // Reescreve a URL para o caminho dentro de ./client e delega ao
        // servidor estático (getUrl() re-parseia quando req.url muda). Sem
        // resto (/<slug>/), o default index.html é servido.
        var query = req.getQuery();
        req.url = '/' + resto + (query ? '?' + query : '');
        return servirEstatico(req, res, next);
    }).catch((ex) => {
        console.log('[roteamentoLoja] falha ao resolver a loja:', ex && ex.message);
        paginaFalhaLoja(res);
        return next(false);
    });
});

// Modifica o array de erro (página não encontrada)
server.on('restifyError', function(req, res, err, callback) {
    err.toJSON = function customToJSON() {
        return {
            Erro: 'Página não encontrada :/'
        };
    };
    return callback();
});

module.exports = Object.assign({ server, restify, config })

