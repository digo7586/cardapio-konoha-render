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

var UsuarioTokenAcesso = new SchemaObject({ tokenAcesso: String },
    {
        methods: {

            gerarTokenAcesso(dados) {
                try {
                    return jwt.sign({ 'Email': dados.email, 'IdEmpresa': dados.idempresa, 'Nome': dados.nome }, JWT_SECRET, { expiresIn: "1d" });
                } catch (error) {
                    console.log(error)
                    throw error
                }
            },

            verificaTokenAcesso(req, res, next) {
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
            },

            // Devolve o token decodificado se o cabeçalho trouxer um token
            // válido, ou null caso contrário. Não envia resposta — serve para
            // rotas públicas que precisam distinguir admin de cliente.
            tokenValido(req) {
                try {
                    var headerTokenAcesso = req.headers && req.headers['authorization'];
                    if (!headerTokenAcesso || headerTokenAcesso === 'undefined' || headerTokenAcesso === 'null') {
                        return null;
                    }
                    return jwt.verify(headerTokenAcesso, JWT_SECRET);
                } catch (err) {
                    return null;
                }
            },

        }
    }
);

module.exports = UsuarioTokenAcesso;
