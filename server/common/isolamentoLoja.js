// Helpers de isolamento multi-loja (Marco 2).
// Nenhum controller operacional consulta ehSuperAdmin: o flag existe só
// para o futuro marco 6 (aba "Lojas", gestão de empresas) e para o
// frontend mostrar/esconder a aba. Dados operacionais (produtos, pedidos,
// faturamento) são SEMPRE filtrados por idempresa, para todo mundo.
var EMPRESA_SUPER_ADMIN = 1;

function obterEmpresaId(req) {
    var id = req && req.empresaId;
    var n = Number(id);
    return (Number.isInteger(n) && n > 0) ? n : null;
}

function ehSuperAdmin(req) {
    return obterEmpresaId(req) === EMPRESA_SUPER_ADMIN;
}

function erroSemLoja() {
    return { status: 'error', message: 'Loja não identificada.' };
}

function erroSemPermissao() {
    return { status: 'error', message: 'Registro não pertence à sua loja.', httpStatus: 403 };
}

// OkPacket do mysql2 (objeto) ou o formato dos mocks de teste (array com o OkPacket).
function afetouLinha(resultado) {
    if (!resultado || typeof resultado !== 'object' || resultado instanceof Error) return false;
    if (Array.isArray(resultado)) {
        return resultado.length > 0 && typeof resultado[0].affectedRows === 'number' && resultado[0].affectedRows > 0;
    }
    return typeof resultado.affectedRows === 'number' && resultado.affectedRows > 0;
}

// insertId do OkPacket do mysql2 (objeto) ou do formato dos mocks de
// teste (array com o OkPacket). Devolve undefined quando não há insertId.
function obterInsertId(resultado) {
    if (!resultado || typeof resultado !== 'object' || resultado instanceof Error) return undefined;
    if (Array.isArray(resultado)) {
        return resultado.length > 0 && typeof resultado[0].insertId === 'number' ? resultado[0].insertId : undefined;
    }
    return typeof resultado.insertId === 'number' ? resultado.insertId : undefined;
}

// A escrita falhou de verdade (erro de banco)? db.Query devolve o
// Error em vez de lançar. Diferente de affectedRows = 0, que também
// acontece ao salvar sem mudar nada (auditoria 2026-12-11, item 7):
// posse se prova por SELECT de existência na loja, nunca por
// affectedRows — senão editar sem alterar valor vira 403 falso.
function escritaFalhou(resultado) {
    return resultado instanceof Error;
}

// O SELECT de existência/posse achou o registro na loja?
function existeRegistro(resultado) {
    return Array.isArray(resultado) && resultado.length > 0;
}

module.exports = { EMPRESA_SUPER_ADMIN, obterEmpresaId, ehSuperAdmin, erroSemLoja, erroSemPermissao, afetouLinha, obterInsertId, escritaFalhou, existeRegistro };
