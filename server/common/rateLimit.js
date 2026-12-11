// Rate-limit simples em memória para as rotas públicas caras
// (auditoria de isolamento 2026-12-11, item 10):
//   POST /login       — força bruta de senha
//   POST /pedido      — spam de pedidos em qualquer loja ativa
//   POST /pedido/taxa — cada chamada consome cota da Geoapify
//
// Janela fixa por chave (IP; no login, IP + e-mail). Sem dependência
// nova. Limites por processo: com mais de uma instância do servidor,
// cada uma conta o seu — suficiente para o porte atual (1 instância
// no Render). Reiniciar o servidor zera os contadores.
//
// IP: atrás do proxy do Render o endereço real vem em
// x-forwarded-for (primeiro da lista). Sem proxy, usa o socket.
'use strict';

function obterIp(req) {
    var forwarded = req && req.headers && req.headers['x-forwarded-for'];
    if (forwarded) {
        var primeiro = String(forwarded).split(',')[0].trim();
        if (primeiro) return primeiro;
    }
    if (req && req.connection && req.connection.remoteAddress) return req.connection.remoteAddress;
    if (req && req.socket && req.socket.remoteAddress) return req.socket.remoteAddress;
    return 'desconhecido';
}

// Cria um middleware (req, res, next) — função comum, NÃO async:
// o Restify 11 rejeita handler async com 3 argumentos e chama next()
// de novo se o handler devolver promise (ver resolverLoja.js).
function criarLimitador(opcoes) {
    var janelaMs = opcoes.janelaMs;
    var maximo = opcoes.maximo;
    var mensagem = opcoes.mensagem;
    var chaveDe = opcoes.chave; // function(req) -> string
    var contadores = new Map(); // chave -> { total, expiraEm }

    function limparExpirados(agora) {
        contadores.forEach(function (registro, chave) {
            if (registro.expiraEm <= agora) contadores.delete(chave);
        });
    }

    return function limitador(req, res, next) {
        var agora = Date.now();
        if (contadores.size > 10000) limparExpirados(agora);

        var chave = chaveDe(req);
        var registro = contadores.get(chave);
        if (!registro || registro.expiraEm <= agora) {
            registro = { total: 0, expiraEm: agora + janelaMs };
            contadores.set(chave, registro);
        }
        registro.total += 1;

        if (registro.total > maximo) {
            var esperaSegundos = Math.max(1, Math.ceil((registro.expiraEm - agora) / 1000));
            if (res && typeof res.header === 'function') {
                res.header('Retry-After', String(esperaSegundos));
            }
            res.send(429, { status: 'error', message: mensagem });
            return;
        }
        next();
    };
}

var MENSAGEM_LIMITE = 'Muitas tentativas. Aguarde um pouco e tente novamente.';

// Login: 10 tentativas / 15 min por IP + e-mail (não trava o dono se
// outra pessoa na mesma rede errar a senha dela) e um teto maior por
// IP sozinho contra varredura de e-mails.
var limiteLoginPorEmail = criarLimitador({
    janelaMs: 15 * 60 * 1000,
    maximo: 10,
    mensagem: MENSAGEM_LIMITE,
    chave: function (req) {
        var email = String((req.body && req.body.email) || '').trim().toLowerCase();
        return 'login:' + obterIp(req) + '|' + email;
    }
});
var limiteLoginPorIp = criarLimitador({
    janelaMs: 15 * 60 * 1000,
    maximo: 50,
    mensagem: MENSAGEM_LIMITE,
    chave: function (req) { return 'login-ip:' + obterIp(req); }
});

// Pedido: 20/hora por IP. Cliente legítimo faz poucos pedidos; spam
// de pedidos falsos bate no teto rápido.
var limitePedido = criarLimitador({
    janelaMs: 60 * 60 * 1000,
    maximo: 20,
    mensagem: MENSAGEM_LIMITE,
    chave: function (req) { return 'pedido:' + obterIp(req); }
});

// Taxa de entrega: 60/hora por IP (o carrinho pode recalcular algumas
// vezes por pedido; cada chamada gasta cota da Geoapify).
var limiteTaxa = criarLimitador({
    janelaMs: 60 * 60 * 1000,
    maximo: 60,
    mensagem: MENSAGEM_LIMITE,
    chave: function (req) { return 'taxa:' + obterIp(req); }
});

module.exports = {
    criarLimitador: criarLimitador,
    obterIp: obterIp,
    limiteLogin: [limiteLoginPorIp, limiteLoginPorEmail],
    limitePedido: limitePedido,
    limiteTaxa: limiteTaxa
};
