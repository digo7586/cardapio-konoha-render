const AcessoDados = require('../db/acessodados.js');
const db = new AcessoDados();
const ReadCommandSql = require('../common/readCommandSql.js');
const readCommandSql = new ReadCommandSql();

const bcrypt = require('bcrypt');
const crypto = require('crypto');
const https = require('https');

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

// O envio usa a API REST do Gmail (HTTPS, porta 443) e NÃO o SMTP.
// Atenção: o nodemailer, mesmo com OAuth2, entrega a mensagem por SMTP
// (smtp.gmail.com, portas 587/465) — só a autenticação muda (token em vez
// de senha). O Render bloqueia SMTP: as duas portas deram "Connection
// timeout" em 07/12/2026, com senha de app E com OAuth2. Por isso o envio
// vai direto pela API do Gmail; o OAuth2 aqui serve só para trocar o
// refresh token por um access token, também por HTTPS (porta 443, liberada).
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

// POST HTTPS genérico com timeout curto; resolve com o JSON da resposta
// (2xx) ou rejeita com o erro HTTP. Usado para o Google (token e Gmail).
function postHttps(hostname, path, headers, corpo) {
    return new Promise((resolve, reject) => {
        var req = https.request({
            hostname: hostname,
            path: path,
            method: 'POST',
            headers: headers,
            timeout: 15000
        }, (res) => {
            var dados = '';
            res.on('data', (chunk) => { dados += chunk; });
            res.on('end', () => {
                var json;
                try {
                    json = JSON.parse(dados);
                } catch (e) {
                    return reject(new Error('resposta inválida de ' + hostname + ': HTTP ' + res.statusCode));
                }
                if (res.statusCode >= 200 && res.statusCode < 300) {
                    return resolve(json);
                }
                var detalhe = json.error && (json.error.message || json.error);
                reject(new Error('HTTP ' + res.statusCode + ' de ' + hostname + (detalhe ? ': ' + detalhe : '')));
            });
        });
        req.on('timeout', () => { req.destroy(new Error('timeout ao falar com ' + hostname)); });
        req.on('error', reject);
        req.write(corpo);
        req.end();
    });
}

// Troca o refresh token por um access token (oauth2.googleapis.com, HTTPS).
async function obterAccessToken() {
    var corpo = 'client_id=' + encodeURIComponent(process.env.GMAIL_CLIENT_ID)
        + '&client_secret=' + encodeURIComponent(process.env.GMAIL_CLIENT_SECRET)
        + '&refresh_token=' + encodeURIComponent(process.env.GMAIL_REFRESH_TOKEN)
        + '&grant_type=refresh_token';
    var json = await postHttps('oauth2.googleapis.com', '/token',
        { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(corpo) }, corpo);
    if (!json.access_token) {
        throw new Error('Google não devolveu access_token');
    }
    return json.access_token;
}

// Monta a mensagem RFC 2822 (texto + HTML) que a API do Gmail espera.
// nomeLoja é o nome da empresa dona do e-mail (Marco 5, multi-loja):
// o corpo e o assunto usam o nome da LOJA; o remetente/nome do sistema
// ("Cardápio Online") é fixo. Sem nome (defensivo), usa "Cardápio Online".
function montarMensagem(email, link, nomeLoja) {
    var nome = (nomeLoja || '').trim() || 'Cardápio Online';
    var texto = 'Olá!\n\n'
        + 'Você pediu para redefinir a senha do painel da ' + nome + '.\n\n'
        + 'Clique no link abaixo para criar uma nova senha:\n'
        + link + '\n\n'
        + 'O link vale por 1 hora e só pode ser usado uma vez.\n\n'
        + 'Se não foi você quem pediu, ignore este e-mail. Ninguém vai conseguir trocar a sua senha por este link sem acesso ao seu e-mail.\n\n'
        + nome;
    var html = '<p>Olá!</p>'
        + '<p>Você pediu para redefinir a senha do painel da <strong>' + nome + '</strong>.</p>'
        + '<p><a href="' + link + '">Clique aqui para criar uma nova senha</a></p>'
        + '<p>O link vale por <strong>1 hora</strong> e só pode ser usado uma vez.</p>'
        + '<p>Se não foi você quem pediu, ignore este e-mail.</p>'
        + '<p>' + nome + '</p>';
    var boundary = 'konoha_' + crypto.randomBytes(8).toString('hex');
    var assunto = '=?UTF-8?B?' + Buffer.from('Redefinição de senha — ' + nome, 'utf8').toString('base64') + '?=';
    var linhas = [
        'From: "Cardápio Online" <' + process.env.GMAIL_USER + '>',
        'To: ' + email,
        'Subject: ' + assunto,
        'MIME-Version: 1.0',
        'Content-Type: multipart/alternative; boundary="' + boundary + '"',
        '',
        '--' + boundary,
        'Content-Type: text/plain; charset="UTF-8"',
        'Content-Transfer-Encoding: 8bit',
        '',
        texto,
        '',
        '--' + boundary,
        'Content-Type: text/html; charset="UTF-8"',
        'Content-Transfer-Encoding: 8bit',
        '',
        html,
        '',
        '--' + boundary + '--'
    ];
    return linhas.join('\r\n');
}

// Envia pela API do Gmail: POST /gmail/v1/users/me/messages/send com a
// mensagem em base64url. Nada de SMTP — só HTTPS (porta 443).
async function enviarEmailRecuperacao(email, link, nomeLoja) {
    var accessToken = await obterAccessToken();
    var mensagem = montarMensagem(email, link, nomeLoja);
    var raw = Buffer.from(mensagem, 'utf8').toString('base64')
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    var corpo = JSON.stringify({ raw: raw });
    await postHttps('gmail.googleapis.com', '/gmail/v1/users/me/messages/send',
        {
            'Authorization': 'Bearer ' + accessToken,
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(corpo)
        }, corpo);
    console.log('recuperar-senha: e-mail enviado');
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
            // Nome da loja dona do e-mail: vai no assunto/corpo do e-mail
            // (Marco 5). O e-mail só é enviado quando o e-mail EXISTE, então
            // usar o nome aqui não revela nada a quem não tem a conta.
            var nomeLoja = empresas[0].nome;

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
                await enviarEmailRecuperacao(email, link, nomeLoja);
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
