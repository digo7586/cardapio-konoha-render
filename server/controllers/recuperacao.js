const AcessoDados = require('../db/acessodados.js');
const db = new AcessoDados();
const ReadCommandSql = require('../common/readCommandSql.js');
const readCommandSql = new ReadCommandSql();

const bcrypt = require('bcrypt');
const crypto = require('crypto');
const nodemailer = require('nodemailer');

const SALT_ROUNDS = 12;
const SENHA_MINIMA = 6;
const MAX_PEDIDOS_POR_HORA = 3;

// Resposta genérica de "pedido recebido": é a MESMA exista o e-mail ou
// não, para nunca revelar se um e-mail está cadastrado.
const RESPOSTA_GENERICA = {
    status: 'success',
    message: 'Se o e-mail estiver cadastrado, você receberá o link de redefinição de senha.'
};

// Erro genérico de token: nunca revela se o token existe, expirou ou já foi usado.
const ERRO_TOKEN = {
    status: 'error',
    message: 'Link inválido ou expirado. Solicite uma nova redefinição de senha.'
};

// Gera o token que vai no link e o hash que vai para o banco. O token em
// texto claro NUNCA é gravado no banco nem escrito em log: só o SHA256.
function gerarToken() {
    var token = crypto.randomBytes(32).toString('hex');
    var tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    return { token: token, tokenHash: tokenHash };
}

function hashToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

// O envio usa a API do Gmail via OAuth2 (HTTPS), e NÃO o SMTP: o Render
// bloqueia as portas SMTP (587 e 465 deram "Connection timeout" em 07/12/2026).
// O nodemailer renova o access token sozinho usando o refresh token.
// Variáveis: GMAIL_USER, GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN.
// A senha de app (GMAIL_APP_PASSWORD) não é mais usada.
function emailConfigurado() {
    return !!(process.env.GMAIL_USER && process.env.GMAIL_CLIENT_ID
        && process.env.GMAIL_CLIENT_SECRET && process.env.GMAIL_REFRESH_TOKEN);
}

// INSERT/UPDATE devolvem OkPacket (objeto com affectedRows); SELECT devolve
// array de linhas; erro vira objeto Error (devolvido por db.Query).
// Um INSERT bem-sucedido NÃO é array — testar Array.isArray aqui diria
// que ele falhou, e o e-mail nunca seria enviado.
function escritaOk(resultado) {
    if (!resultado || typeof resultado !== 'object') return false;
    if (resultado instanceof Error) return false;
    if (Array.isArray(resultado)) return true;
    return typeof resultado.affectedRows === 'number' && resultado.affectedRows >= 1;
}

// URL pública do app, para montar o link do e-mail. Prefere a variável
// URL (já usada no config do app); sem ela, usa o host da requisição.
function baseUrl(req) {
    var url = (process.env.URL || '').replace(/\/+$/, '');
    if (url) {
        return url;
    }
    var host = req && req.headers && req.headers.host;
    if (!host) {
        return '';
    }
    var proto = ((req.headers['x-forwarded-proto'] || 'https') + '').split(',')[0].trim();
    return proto + '://' + host;
}

// O transportador é criado só quando precisa enviar, e só se as variáveis
// de ambiente existirem. O app NUNCA falha na inicialização por falta delas.
function criarTransportador() {
    if (!emailConfigurado()) {
        return null;
    }
    // OAuth2: o nodemailer busca o access token em oauth2.googleapis.com
    // (HTTPS, liberado no Render) e o renova sozinho com o refresh token.
    return nodemailer.createTransport({
        service: 'gmail',
        auth: {
            type: 'OAuth2',
            user: process.env.GMAIL_USER,
            clientId: process.env.GMAIL_CLIENT_ID,
            clientSecret: process.env.GMAIL_CLIENT_SECRET,
            refreshToken: process.env.GMAIL_REFRESH_TOKEN
        }
    });
}

async function enviarEmailRecuperacao(email, link) {
    var transportador = criarTransportador();
    var texto = 'Olá!\n\n'
        + 'Você pediu para redefinir a senha do painel da Pizzaria Konoha.\n\n'
        + 'Clique no link abaixo para criar uma nova senha:\n'
        + link + '\n\n'
        + 'O link vale por 1 hora e só pode ser usado uma vez.\n\n'
        + 'Se não foi você quem pediu, ignore este e-mail. Ninguém vai conseguir trocar a sua senha por este link sem acesso ao seu e-mail.\n\n'
        + 'Pizzaria Konoha';
    var html = '<p>Olá!</p>'
        + '<p>Você pediu para redefinir a senha do painel da <strong>Pizzaria Konoha</strong>.</p>'
        + '<p><a href="' + link + '">Clique aqui para criar uma nova senha</a></p>'
        + '<p>O link vale por <strong>1 hora</strong> e só pode ser usado uma vez.</p>'
        + '<p>Se não foi você quem pediu, ignore este e-mail.</p>'
        + '<p>Pizzaria Konoha</p>';
    await transportador.sendMail({
        from: '"Pizzaria Konoha" <' + process.env.GMAIL_USER + '>',
        to: email,
        subject: 'Redefinição de senha — Pizzaria Konoha',
        text: texto,
        html: html
    });
}

const controllers = () => {

    // POST /recuperar-senha — recebe { email }.
    const solicitarRecuperacao = async (req) => {
        // A configuração é verificada ANTES de procurar o e-mail: assim a
        // resposta de "não configurado" não revela se o e-mail existe.
        if (!emailConfigurado()) {
            return {
                status: 'error',
                message: 'Recuperação por e-mail não configurada. Procure o responsável pelo sistema.'
            };
        }

        var email = ((req.body && req.body.email) || '').trim();
        if (!email) {
            return RESPOSTA_GENERICA;
        }

        try {
            var ComandoSQL = await readCommandSql.retornaStringSql('buscarEmpresaPorEmail', 'recuperacao');
            var empresas = await db.Query(ComandoSQL, { email: email });

            // E-mail não cadastrado: mesma resposta de sucesso, sem gerar
            // token e sem enviar nada.
            if (!Array.isArray(empresas) || empresas.length === 0) {
                return RESPOSTA_GENERICA;
            }

            var idempresa = empresas[0].idempresa;

            // Anti-abuso: no máximo 3 pedidos por e-mail na última hora.
            // Acima disso, responde o genérico em silêncio (sem token e sem e-mail).
            var ComandoContagem = await readCommandSql.retornaStringSql('contarPedidosRecentes', 'recuperacao');
            var contagem = await db.Query(ComandoContagem, { idempresa: idempresa });
            var totalRecente = (Array.isArray(contagem) && contagem.length > 0) ? Number(contagem[0].total) || 0 : 0;
            if (totalRecente >= MAX_PEDIDOS_POR_HORA) {
                return RESPOSTA_GENERICA;
            }

            var gerado = gerarToken();
            var ComandoToken = await readCommandSql.retornaStringSql('criarToken', 'recuperacao');
            var inserido = await db.Query(ComandoToken, { idempresa: idempresa, token_hash: gerado.tokenHash });

            // Se o INSERT falhou (ex.: tabela ainda não criada), não envia
            // o e-mail: o link seria inútil, pois o token não foi gravado.
            // (INSERT devolve OkPacket, não array — ver escritaOk.)
            if (!escritaOk(inserido)) {
                console.log('recuperar-senha: não foi possível gravar o token', inserido && inserido.code);
                return {
                    status: 'error',
                    message: 'Não foi possível processar o pedido. Tente novamente mais tarde.'
                };
            }

            var base = baseUrl(req);
            if (!base) {
                console.log('recuperar-senha: não foi possível montar o link (sem URL nem host)');
                return RESPOSTA_GENERICA;
            }
            var link = base + '/painel/redefinir-senha.html?token=' + gerado.token;

            try {
                await enviarEmailRecuperacao(email, link);
            } catch (erroEnvio) {
                // Se o e-mail não saiu, não adianta dizer "sucesso" — mas a
                // resposta continua genérica para não revelar que o e-mail existe.
                console.log('recuperar-senha: falha ao enviar e-mail', erroEnvio && erroEnvio.message);
                return RESPOSTA_GENERICA;
            }

            return RESPOSTA_GENERICA;
        } catch (erro) {
            console.log('recuperar-senha: erro', erro && erro.message);
            return {
                status: 'error',
                message: 'Não foi possível processar o pedido. Tente novamente mais tarde.'
            };
        }
    };

    // POST /redefinir-senha — recebe { token, novaSenha }.
    const redefinirSenha = async (req) => {
        var token = ((req.body && req.body.token) || '').trim();
        // A senha é aparada igual na tela de login, que também usa trim.
        var novaSenha = ((req.body && req.body.novaSenha) || '').trim();

        // Token: 64 caracteres hexadecimais (32 bytes). Senha: mínimo 6.
        if (!/^[0-9a-f]{64}$/.test(token) || novaSenha.length < SENHA_MINIMA) {
            return ERRO_TOKEN;
        }

        try {
            var ComandoSQL = await readCommandSql.retornaStringSql('buscarTokenValido', 'recuperacao');
            var tokens = await db.Query(ComandoSQL, { token_hash: hashToken(token) });

            // Sem linha: token inexistente, expirado ou já usado.
            if (!Array.isArray(tokens) || tokens.length === 0) {
                return ERRO_TOKEN;
            }

            var registro = tokens[0];

            // Marca o token como usado ANTES de trocar a senha: se a troca
            // falhar, o token já está consumido e não pode ser reutilizado.
            var ComandoUsado = await readCommandSql.retornaStringSql('marcarTokenUsado', 'recuperacao');
            await db.Query(ComandoUsado, { id: registro.id });

            var novoHash = await bcrypt.hash(novaSenha, SALT_ROUNDS);
            var ComandoSenha = await readCommandSql.retornaStringSql('atualizarSenha', 'empresa');
            var resultado = await db.Query(ComandoSenha, { senha: novoHash, idempresa: registro.idempresa });
            // UPDATE também devolve OkPacket, não array — ver escritaOk.
            if (!escritaOk(resultado)) {
                return {
                    status: 'error',
                    message: 'Não foi possível alterar a senha. Solicite uma nova redefinição de senha.'
                };
            }

            return {
                status: 'success',
                message: 'Senha alterada com sucesso. Você já pode entrar com a nova senha.'
            };
        } catch (erro) {
            console.log('redefinir-senha: erro', erro && erro.message);
            return {
                status: 'error',
                message: 'Não foi possível alterar a senha. Solicite uma nova redefinição de senha.'
            };
        }
    };

    return Object.create({
        solicitarRecuperacao,
        redefinirSenha
    })

}

module.exports = Object.assign({ controllers })
