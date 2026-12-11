// Migração automática e idempotente da coluna empresa.banner
// (banner/capa da loja, 2026-12-11).
//
// Na subida do servidor, confere se a coluna existe e cria se não
// existir — assim o deploy do código novo não depende de DDL manual
// no Railway antes (o SELECT de obterDados já traz `banner`).
// Se o banco estiver dormindo/fora, tenta de novo algumas vezes e
// desiste sem derrubar o servidor; a próxima subida tenta outra vez.
// Alternativa manual: server/scripts/migracao-banner-loja.sql.
const AcessoDados = require('../db/acessodados.js');
const db = new AcessoDados();

let promessa = null;
let pronto = false;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function garantirColunaBanner() {
    if (pronto) return true;
    if (!promessa) {
        promessa = (async () => {
            for (let tentativa = 1; tentativa <= 6; tentativa++) {
                try {
                    const colunas = await db.Query(
                        "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'empresa' AND COLUMN_NAME = 'banner'",
                        {}
                    );
                    if (colunas instanceof Error) throw colunas;
                    if (Array.isArray(colunas) && colunas.length > 0) {
                        pronto = true;
                        return true;
                    }
                    const resultado = await db.Query(
                        "ALTER TABLE empresa ADD COLUMN banner VARCHAR(255) NULL DEFAULT NULL COMMENT 'Imagem de capa/banner do cardapio da loja; NULL = foto padrao'",
                        {}
                    );
                    if (resultado instanceof Error) {
                        // Corrida entre os 3 serviços subindo juntos:
                        // outro processo pode ter criado a coluna.
                        if (resultado.code === 'ER_DUP_FIELDNAME') {
                            pronto = true;
                            return true;
                        }
                        throw resultado;
                    }
                    console.log('[migracao] coluna empresa.banner criada.');
                    pronto = true;
                    return true;
                } catch (ex) {
                    if (tentativa === 6) {
                        console.warn('[migracao] nao foi possivel garantir empresa.banner:', ex && (ex.code || ex.message));
                        promessa = null;
                        return false;
                    }
                    await sleep(5000 * tentativa);
                }
            }
            return false;
        })();
    }
    return promessa;
}

module.exports = { garantirColunaBanner };
