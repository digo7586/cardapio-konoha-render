const AcessoDados = require('../db/acessodados.js');
const db = new AcessoDados();
const ReadCommandSql = require('../common/readCommandSql.js');
const readCommandSql = new ReadCommandSql();
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const Acesso = new UsuarioTokenAcesso();

const bcrypt = require('bcrypt');
const crypto = require('crypto');

const SALT_ROUNDS = 12;

// Hash antigo (HMAC-SHA256 sem salt) — mantido só para verificar senhas
// que ainda não foram migradas para bcrypt. Nunca gerar hash novo com ele.
function hashLegado(senha) {
    return crypto.createHmac('sha256', senha).digest('hex');
}

function ehHashBcrypt(hash) {
    return typeof hash === 'string'
        && (hash.startsWith('$2a$') || hash.startsWith('$2b$') || hash.startsWith('$2y$'));
}

const controllers = () => {

    const login = async (req) => {

        var password = req.body.senha;

        var ComandoSQL = await readCommandSql.retornaStringSql('login', 'login');
        var usuarioBanco = await db.Query(ComandoSQL, req.body);

        // Se existir o usuário no banco
        if (usuarioBanco != undefined && usuarioBanco.length > 0) {

            var senhaBanco = usuarioBanco[0].senha;
            var senhaOk = false;

            if (ehHashBcrypt(senhaBanco)) {
                // Senha já migrada: verifica com bcrypt.
                senhaOk = await bcrypt.compare(password, senhaBanco);
            } else {
                // Senha no formato antigo (HMAC-SHA256): verifica com o
                // método antigo e, se estiver correta, migra para bcrypt
                // na hora — o próximo login já usa o hash novo.
                var hashAntigo = hashLegado(password);
                if (hashAntigo.toLowerCase() === String(senhaBanco).toLowerCase()) {
                    senhaOk = true;
                    var novoHash = await bcrypt.hash(password, SALT_ROUNDS);
                    var ComandoSQLSenha = await readCommandSql.retornaStringSql('atualizarSenha', 'empresa');
                    await db.Query(ComandoSQLSenha, { senha: novoHash, idempresa: usuarioBanco[0].idempresa });
                }
            }

            // valida se as senhas são diferentes
            if (!senhaOk) {
                return {
                    status: 'error',
                    message: "Usuário ou senha incorretos"
                };
            }

            // Loja bloqueada (ativo = 0) não entra no painel — nem com
            // a senha certa. Checado DEPOIS da senha para não revelar
            // o bloqueio a quem não tem a senha.
            if (Number(usuarioBanco[0].ativo) === 0) {
                return {
                    status: 'error',
                    message: "Sua loja está bloqueada. Fale com o administrador do sistema."
                };
            }

            // se estiver tudo ok, gera o token e retorna o json
            var tokenAcesso = Acesso.gerarTokenAcesso(usuarioBanco[0]);

            return {
                status: 'success',
                TokenAcesso: tokenAcesso,
                Nome: usuarioBanco[0].nome,
                Email: usuarioBanco[0].email,
                Logo: usuarioBanco[0].logotipo
            };

        }
        else {
            return {
                status: 'error',
                message: "Usuário ou senha incorretos" // "Usuário não cadastrado no sistema"
            };
        }
    };

    return Object.create({
        login
    })

}

module.exports = Object.assign({ controllers })
