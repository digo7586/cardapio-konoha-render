-- ============================================================================
-- MIGRACAO CODIGO DE RETIRADA — VERSAO IDEMPOTENTE
-- Cardapio Online (ex-Cardapio Konoha)
--
-- Adiciona a coluna `codigo_retirada` (VARCHAR(4) NULL) a `pedido`:
-- todo pedido de RETIRADA gera um codigo de 4 numeros no servidor;
-- o cliente informa o codigo na retirada e a loja confere no painel.
-- Pedidos de ENTREGA ficam com a coluna NULL.
--
-- Pode ser rodada QUANTAS VEZES FOR NECESSARIO: cada ALTER so executa
-- se a coluna ou o indice ainda nao existir (checagem em
-- INFORMATION_SCHEMA). Nao ha backfill: pedidos antigos continuam com
-- codigo NULL e funcionam normalmente.
--
-- COMO APLICAR:
--   Aba Data do servico MySQL no painel do Railway (ver o runbook
--   ~/workspace/cardapio-review/MIGRACAO-CODIGO-RETIRADA.md), ou via
--   mysql CLI / Workbench / DBeaver:
--
--   mysql -h <host> -P <porta> -u <usuario> -p <banco> < migracao-codigo-retirada.sql
--
--   O arquivo NAO usa DELIMITER nem procedures (usa o padrao
--   SET @ddl / PREPARE / EXECUTE, igual ao passo 05 de
--   `migracao-multiloja-idempotente.sql`), justamente para funcionar
--   tambem no painel web do Railway, que pode nao aceitar DELIMITER.
--
-- ORDEM DO DEPLOY (obrigatoria):
--   1. Aplicar ESTA migracao no banco.
--   2. So depois, fazer o deploy do codigo que usa a coluna.
--   Sem a coluna, o INSERT novo de pedido falha ("Unknown column").
--
-- ROLLBACK (so antes do deploy do codigo ir ao ar):
--   ALTER TABLE pedido DROP COLUMN codigo_retirada;
--   (o indice some junto com a coluna). Ver o runbook, secao 5.
-- ============================================================================

-- Passo 01 — adiciona a coluna so se ela ainda nao existir.
SET @tem_codigo_retirada = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'pedido'
    AND COLUMN_NAME = 'codigo_retirada'
);
SET @ddl = IF(@tem_codigo_retirada = 0,
  'ALTER TABLE pedido ADD COLUMN codigo_retirada VARCHAR(4) NULL',
  'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Passo 02 — indice simples na coluna (so cria se nao existir).
--   Opcional, mas recomendado: a consulta de codigos em uso
--   (obterCodigosRetiradaAbertos) filtra por codigo_retirada.
SET @tem_idx_codigo_retirada = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'pedido'
    AND INDEX_NAME = 'idx_pedido_codigo_retirada'
);
SET @ddl = IF(@tem_idx_codigo_retirada = 0,
  'ALTER TABLE pedido ADD INDEX idx_pedido_codigo_retirada (codigo_retirada)',
  'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Verificacao.
-- Esperado no 1o SELECT: 1 linha — codigo_retirada, varchar(4), YES (NULL).
SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'pedido'
  AND COLUMN_NAME = 'codigo_retirada';

-- Esperado no 2o SELECT: 1 linha — idx_pedido_codigo_retirada.
SELECT INDEX_NAME, COLUMN_NAME, NON_UNIQUE
FROM INFORMATION_SCHEMA.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'pedido'
  AND INDEX_NAME = 'idx_pedido_codigo_retirada';

-- Esperado no 3o SELECT: 0 linhas (nenhum pedido tem codigo ainda —
-- os codigos so passam a existir nos pedidos de retirada criados
-- depois do deploy do codigo).
SELECT codigo_retirada FROM pedido LIMIT 5;
