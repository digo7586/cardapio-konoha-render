// Envia o retorno do controller respeitando httpStatus (403 de posse).
// Sem httpStatus, comporta-se exatamente como res.send(result) hoje.
function responder(res, result) {
    if (result && typeof result === 'object' && result.httpStatus) {
        var codigo = result.httpStatus;
        delete result.httpStatus;
        return res.send(codigo, result);
    }
    return res.send(result);
}

module.exports = { responder };
