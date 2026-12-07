// Configuração do aplicativo.
//
// As credenciais do banco de dados DEVEM vir de variáveis de ambiente
// (Render/Railway). Nunca escreva senhas neste arquivo nem em nenhum
// arquivo do repositório — o repositório é público.

// Falha rápida na inicialização se alguma credencial do banco estiver ausente.
var _faltando = ['MYSQLHOST', 'MYSQLPORT', 'MYSQLUSER', 'MYSQLPASSWORD', 'MYSQLDATABASE']
    .filter(function (nome) { return !process.env[nome]; });

if (_faltando.length > 0) {
    throw new Error(
        'Configuração do banco de dados ausente: defina as variáveis de ambiente ' +
        _faltando.join(', ') +
        ' antes de iniciar o aplicativo (nunca escreva a senha no código).'
    );
}

var config = {
    dev: {
        url: process.env.URL || 'http://localhost/',
        port: process.env.PORT || 3000,
        ambiente: process.env.NODE_ENV || 'DEV',
        database: {
            host: process.env.MYSQLHOST,
            port: process.env.MYSQLPORT,
            user: process.env.MYSQLUSER,
            password: process.env.MYSQLPASSWORD,
            database: process.env.MYSQLDATABASE,
            timezone: process.env.DBTIMEZONE || '-03:00'
        }
    }
};

exports.get = function get(ambiente) {
    if (ambiente && ambiente.toLowerCase() === 'dev') {
        return config.dev;
    }
    // Fallback para produção
    return config.dev;
};
