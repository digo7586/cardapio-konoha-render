const mysql = require('mysql2/promise');
// O pool é criado uma vez, usando as configs do global.config (veja config.js para garantir as variáveis de ambiente certas)
const pool = mysql.createPool(global.config.database);

module.exports = class AcessoDados {
    async Query(SqlQuery, parametros) {
        try {
            // Converte os marcadores @campo do SQL em placeholders "?" e
            // vincula os valores como dados (prepared statement). Nenhum
            // valor é concatenado na string SQL — é isso que impede
            // SQL injection: uma string maliciosa vira apenas um valor.
            // A ordem dos valores segue a ordem em que os marcadores
            // aparecem no SQL, não a ordem das chaves do objeto.
            let valores = [];
            let sqlFinal = SqlQuery.replace(/@([A-Za-z0-9_]+)/g, (trecho, campo) => {
                if (parametros && Object.prototype.hasOwnProperty.call(parametros, campo)) {
                    // undefined vira NULL (o mysql2 rejeita undefined nos valores)
                    valores.push(parametros[campo] === undefined ? null : parametros[campo]);
                    return '?';
                }
                // Marcador sem valor correspondente: mantém como está para
                // não quebrar SQL que use "@" por outro motivo.
                return trecho;
            });

            // Executa a query com os valores vinculados (safe/melhor para produção)
            const [rows] = await pool.execute(sqlFinal, valores);
            return rows;
        } catch (error) {
            console.log('error', error)
            return error;
        }
    }
}
