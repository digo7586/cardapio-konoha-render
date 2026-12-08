// Envio de e-mail pela API REST do Gmail (HTTPS, porta 443) — NÃO SMTP.
// Módulo compartilhado: a recuperação de senha (controllers/recuperacao.js)
// e o aviso de pedido novo (controllers/pedido.js) usam o mesmo transporte,
// as mesmas credenciais e o mesmo formato de mensagem.
//
// Atenção: o nodemailer, mesmo com OAuth2, entrega a mensagem por SMTP
// (smtp.gmail.com, portas 587/465) — só a autenticação muda (token em vez
// de senha). O Render bloqueia SMTP: as duas portas deram "Connection
// timeout" em 07/12/2026, com senha de app E com OAuth2. Por isso o envio
// vai direto pela API do Gmail; o OAuth2 aqui serve só para trocar o
// refresh token por um access token, também por HTTPS (porta 443, liberada).
// Variáveis: GMAIL_USER, GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN.
// A senha de app (GMAIL_APP_PASSWORD) não é mais usada.
const crypto = require('crypto');
const https = require('https');

// Verdadeiro quando as 4 variáveis do Gmail estão definidas. Sem elas,
// nenhum e-mail é tentado — quem chama decide o que fazer (a recuperação
// responde erro; o aviso de pedido novo só registra no log e segue).
function emailConfigurado() {
    return !!(process.env.GMAIL_USER && process.env.GMAIL_CLIENT_ID
        && process.env.GMAIL_CLIENT_SECRET && process.env.GMAIL_REFRESH_TOKEN);
}

// URL pública do app, para montar links nos e-mails. Prefere a variável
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
// O assunto vai em encoded-word UTF-8/base64, para os acentos chegarem
// certos; o remetente é sempre o nome do sistema ("Cardápio Online").
function montarMensagem(para, assunto, texto, html) {
    var boundary = 'konoha_' + crypto.randomBytes(8).toString('hex');
    var assuntoCodificado = '=?UTF-8?B?' + Buffer.from(assunto, 'utf8').toString('base64') + '?=';
    var linhas = [
        'From: "Cardápio Online" <' + process.env.GMAIL_USER + '>',
        'To: ' + para,
        'Subject: ' + assuntoCodificado,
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

// Envia um e-mail genérico pela API do Gmail: POST
// /gmail/v1/users/me/messages/send com a mensagem em base64url.
// Nada de SMTP — só HTTPS (porta 443). Rejeita se a troca do token ou
// o envio falhar; quem chama decide o que fazer com a falha.
async function enviarEmail(para, assunto, texto, html) {
    var accessToken = await obterAccessToken();
    var mensagem = montarMensagem(para, assunto, texto, html);
    var raw = Buffer.from(mensagem, 'utf8').toString('base64')
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    var corpo = JSON.stringify({ raw: raw });
    await postHttps('gmail.googleapis.com', '/gmail/v1/users/me/messages/send',
        {
            'Authorization': 'Bearer ' + accessToken,
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(corpo)
        }, corpo);
    console.log('email: e-mail enviado');
}

module.exports = {
    emailConfigurado: emailConfigurado,
    postHttps: postHttps,
    obterAccessToken: obterAccessToken,
    baseUrl: baseUrl,
    montarMensagem: montarMensagem,
    enviarEmail: enviarEmail
};
