var jwt = require('jsonwebtoken');
var SchemaObject = require('node-schema-object');

// O segredo do JWT NUNCA pode estar no código — o repositório é público.
// Defina a variável de ambiente JWT_SECRET (segredo longo e aleatório)
// no Render e no Railway. Sem ele, o aplicativo nem inicia.
var JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    throw new Error(
        'JWT_SECRET não definido: configure a variável de ambiente JWT_SECRET ' +
        '(segredo longo e aleatório) no Render e no Railway antes de iniciar o aplicativo.'
    );
}

// ---------------------------------------------------------------------------
// Loja bloqueada/excluída não usa o painel (auditoria 2026-12-11, item 4).
// O token dura 1 dia: sem esta checagem, bloquear/excluir a loja não
// tirava o admin dela do painel até o token expirar, e salvar dados
// inseria registros órfãos com idempresa inexistente.
//
// verificaLojaAtiva roda DEPOIS de verificaTokenAcesso nas rotas do
// painel (ver autenticacaoPainel abaixo) e confere no banco se a
// empresa do token ainda existe e está ativa (ativo = 1). Cache curto
// em memória (30s por loja) para não consultar o banco em toda
// requisição do painel; bloquear/desbloquear/excluir pela aba Lojas
// invalida o cache da loja na hora (invalidarCacheEmpresa), então o
// efeito é imediato no mesmo processo. Sem invalidação (ex.: mexer
// direto no banco), o bloqueio vale em até 30s.
//
// São DOIS middlewares callback (não um async): o Restify 11 rejeita
// handler async com 3 argumentos e chama next() de novo se o handler
// devolver promise — mesmo motivo do resolverLoja.js.
// ---------------------------------------------------------------------------
var CACHE_LOJA_TTL_MS = 30 * 1000;
var cacheLoja = new Map(); // idempresa -> { ativa: boolean, expiraEm: number }

function invalidarCacheEmpresa(idempresa) {
    cacheLoja.delete(Number(idempresa));
}

// Acesso ao banco preguiçoso: só carrega na primeira checagem (o pool
// de acessodados.js nasce do global.config, que server.js define antes
// de carregar as rotas).
var dbLoja = null;
var readCommandSqlLoja = null;
function obterDbLoja() {
    if (!dbLoja) {
        var AcessoDados = require('../db/acessodados.js');
        var ReadCommandSql = require('./readCommandSql.js');
        dbLoja = new AcessoDados();
        readCommandSqlLoja = new ReadCommandSql();
    }
    return { db: dbLoja, readCommandSql: readCommandSqlLoja };
}

function gerarTokenAcesso(dados) {
    try {
        return jwt.sign({ 'Email': dados.email, 'IdEmpresa': dados.idempresa, 'Nome': dados.nome }, JWT_SECRET, { expiresIn: "1d" });
    } catch (error) {
        console.log(error)
        throw error
    }
}

function verificaTokenAcesso(req, res, next) {
    var headerTokenAcesso = req.headers['authorization'];
    if (typeof headerTokenAcesso != 'undefined') {
        try {
            var decoded = jwt.verify(headerTokenAcesso, JWT_SECRET);
            req.empresaId = Number(decoded.IdEmpresa);
            req.tokenPayload = decoded;
            // Super-admin = admin da empresa 1 (Konoha). Só o marco 6 usa
            // este flag (aba "Lojas"); nunca afrouxa filtro de idempresa.
            req.ehSuperAdmin = Number(decoded.IdEmpresa) === 1;
            next();
        } catch (err) {
            res.send(401, { status: 'error', message: 'Token inválido ou expirado.' });
        }
    } else {
        res.send(401, { status: 'error', message: 'Token inválido ou expirado.' });
    }
}

// Segundo passo da autenticação do painel: a empresa do token ainda
// existe e está ativa? Bloqueada/excluída → 403 e o controller nem
// roda. Falha de banco → 503 (não deixa passar sem conferir).
function verificaLojaAtiva(req, res, next) {
    var idempresa = Number(req.empresaId);
    if (!Number.isInteger(idempresa) || idempresa <= 0) {
        return res.send(401, { status: 'error', message: 'Token inválido ou expirado.' });
    }

    var agora = Date.now();
    var emCache = cacheLoja.get(idempresa);
    if (emCache && emCache.expiraEm > agora) {
        if (emCache.ativa) return next();
        return res.send(403, { status: 'error', message: 'Sua loja está bloqueada. Fale com o administrador do sistema.' });
    }

    var acesso = obterDbLoja();
    // NÃO devolver a promise (Restify chamaria next() de novo).
    acesso.readCommandSql.retornaStringSql('obterEmpresaPorId', 'empresa').then(function (sql) {
        return acesso.db.Query(sql, { idempresa: idempresa });
    }).then(function (linhas) {
        if (linhas instanceof Error || !Array.isArray(linhas)) {
            return res.send(503, { status: 'error', message: 'Não foi possível validar o acesso. Tente novamente.' });
        }
        var ativa = linhas.length > 0 && Number(linhas[0].ativo) === 1;
        cacheLoja.set(idempresa, { ativa: ativa, expiraEm: Date.now() + CACHE_LOJA_TTL_MS });
        if (ativa) return next();
        return res.send(403, { status: 'error', message: 'Sua loja está bloqueada. Fale com o administrador do sistema.' });
    }).catch(function (ex) {
        console.log('[protecaoAcesso] falha ao validar a loja:', ex && ex.message);
        return res.send(503, { status: 'error', message: 'Não foi possível validar o acesso. Tente novamente.' });
    });
}

// Middlewares completos do painel, na ordem: token + loja ativa.
// As rotas usam Acesso.autenticacaoPainel() (o Restify achata arrays
// de handlers). Rota nova do painel deve usar isto, não só o token.
function autenticacaoPainel() {
    return [verificaTokenAcesso, verificaLojaAtiva];
}

// Devolve o token decodificado se o cabeçalho trouxer um token
// válido, ou null caso contrário. Não envia resposta — serve para
// rotas públicas que precisam distinguir admin de cliente.
function tokenValido(req) {
    try {
        var headerTokenAcesso = req.headers && req.headers['authorization'];
        if (!headerTokenAcesso || headerTokenAcesso === 'undefined' || headerTokenAcesso === 'null') {
            return null;
        }
        return jwt.verify(headerTokenAcesso, JWT_SECRET);
    } catch (err) {
        return null;
    }
}

var UsuarioTokenAcesso = new SchemaObject({ tokenAcesso: String },
    {
        methods: {
            gerarTokenAcesso: gerarTokenAcesso,
            verificaTokenAcesso: verificaTokenAcesso,
            verificaLojaAtiva: verificaLojaAtiva,
            autenticacaoPainel: autenticacaoPainel,
            invalidarCacheEmpresa: invalidarCacheEmpresa,
            tokenValido: tokenValido
        }
    }
);

UsuarioTokenAcesso.verificaLojaAtiva = verificaLojaAtiva;
UsuarioTokenAcesso.autenticacaoPainel = autenticacaoPainel;
UsuarioTokenAcesso.invalidarCacheEmpresa = invalidarCacheEmpresa;

module.exports = UsuarioTokenAcesso;
