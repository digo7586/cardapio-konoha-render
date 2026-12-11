// Segurança de caminho para arquivos estáticos (auditoria de
// isolamento 2026-12-11, item 12 — traversal).
//
// O serveStatic do Restify decodifica a URL uma vez e só confere se o
// caminho final começa com o diretório configurado. Com
// directory = server/ (como estava /public/images/*), um
// /public/images/../../scripts/empresa.sql normalizava para dentro de
// server/ e era SERVIDO. As defesas aqui:
//   1. restoSeguro(): rejeita resto com '..', '\', byte nulo ou
//      caminho absoluto, depois de decodificar %XX repetidamente
//      (%2e%2e, %252e%252e etc. não passam disfarçados).
//   2. caminhoDentroDaPasta(): resolve o caminho absoluto e exige
//      que ele fique dentro da pasta base.
// server.js usa os dois e ainda aponta o serveStatic para a pasta
// final (client/ ou server/public/images/), nunca para uma pasta pai.
'use strict';

var path = require('path');

// Decodifica %XX até estabilizar (no máximo 5 voltas). Devolve null
// se a codificação for inválida.
function decodificarTudo(texto) {
    var atual = String(texto == null ? '' : texto);
    for (var i = 0; i < 5; i++) {
        var proximo;
        try {
            proximo = decodeURIComponent(atual);
        } catch (ex) {
            return null;
        }
        if (proximo === atual) return atual;
        atual = proximo;
    }
    return atual;
}

// O resto do caminho (depois do prefixo da rota) é seguro para servir
// como arquivo dentro da pasta base? Resto vazio é seguro (serve o
// index/default da pasta).
function restoSeguro(resto) {
    if (resto == null || resto === '') return true;
    var decodificado = decodificarTudo(resto);
    if (decodificado === null) return false;
    if (decodificado.indexOf('\0') !== -1) return false;
    if (decodificado.indexOf('\\') !== -1) return false;
    if (decodificado.charAt(0) === '/') return false;
    var segmentos = decodificado.split('/');
    for (var i = 0; i < segmentos.length; i++) {
        if (segmentos[i] === '..') return false;
    }
    return true;
}

// Caminho absoluto de `resto` dentro de `pastaBase`, ou null se o
// resto tentar sair da pasta (defesa em profundidade além do
// restoSeguro e do regex do serveStatic).
function caminhoDentroDaPasta(pastaBase, resto) {
    if (!restoSeguro(resto)) return null;
    var base = path.resolve(pastaBase);
    var decodificado = decodificarTudo(resto || '');
    if (decodificado === null) return null;
    var resolvido = path.resolve(base, decodificado);
    if (resolvido !== base && resolvido.indexOf(base + path.sep) !== 0) return null;
    return resolvido;
}

module.exports = {
    decodificarTudo: decodificarTudo,
    restoSeguro: restoSeguro,
    caminhoDentroDaPasta: caminhoDentroDaPasta
};
