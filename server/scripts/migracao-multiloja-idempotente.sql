-- ============================================================================
-- MIGRACAO MULTI-LOJA — VERSAO IDEMPOTENTE — MARCO 1
-- Cardapio Online (ex-Cardapio Konoha)
--
-- MESMA migracao que `migracao-multiloja.sql`, mas pode ser rodada
-- QUANTAS VEZES FOR NECESSARIO: cada ALTER so executa se a coluna ou o
-- indice ainda nao existir (checagem em INFORMATION_SCHEMA), e os
-- UPDATEs de backfill so tocam linhas que ainda nao tem idempresa = 1.
--
-- COMO APLICAR:
--   Via mysql CLI, MySQL Workbench ou DBeaver (ferramentas que entendem
--   o comando DELIMITER). NAO colar no painel web do Railway sem antes
--   confirmar que ele aceita DELIMITER — se nao aceitar, use
--   `migracao-multiloja.sql` (versao simples) seguindo o runbook.
--
--   mysql -h <host> -P <porta> -u <usuario> -p <banco> < migracao-multiloja-idempotente.sql
--
-- O que cada parte faz (mesma ordem da versao simples):
--   1. sp_multiloja_add_column: adiciona a coluna so se ela nao existir.
--   2. sp_multiloja_add_index: adiciona o indice so se ele nao existir.
--   3. Chamadas para as 12 tabelas (idempresa INT NOT NULL DEFAULT 1)
--      e para empresa (slug VARCHAR(100), whatsapp VARCHAR(20)).
--   4. Backfills idempotentes (UPDATE ... WHERE ... = 0 / IS NULL).
--   5. Indice unico em empresa.slug (so se nao existir).
--   6. Indices em idempresa nas tabelas filtradas por loja.
--   7. SELECTs de verificacao (mesmos do bloco `verificacao` da versao
--      simples) e limpeza das procedures auxiliares no final.
--
-- ROLLBACK: ver `rollback-multiloja.sql` e o runbook
--   ~/workspace/cardapio-review/MIGRACAO-MULTILOJA.md
-- ============================================================================

DELIMITER $$

DROP PROCEDURE IF EXISTS sp_multiloja_add_column $$
CREATE PROCEDURE sp_multiloja_add_column(
  IN p_tabela VARCHAR(64),
  IN p_coluna VARCHAR(64),
  IN p_definicao VARCHAR(255)
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = p_tabela
      AND COLUMN_NAME = p_coluna
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', p_tabela, '` ADD COLUMN `', p_coluna, '` ', p_definicao);
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END $$

DROP PROCEDURE IF EXISTS sp_multiloja_add_index $$
CREATE PROCEDURE sp_multiloja_add_index(
  IN p_tabela VARCHAR(64),
  IN p_indice VARCHAR(64),
  IN p_definicao VARCHAR(255)
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = p_tabela
      AND INDEX_NAME = p_indice
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', p_tabela, '` ADD INDEX `', p_indice, '` (', p_definicao, ')');
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END $$

DELIMITER ;

-- Passo 01 — idempresa nas 12 tabelas (so adiciona se nao existir).
CALL sp_multiloja_add_column('categoria', 'idempresa', 'INT NOT NULL DEFAULT 1');
CALL sp_multiloja_add_column('produto', 'idempresa', 'INT NOT NULL DEFAULT 1');
CALL sp_multiloja_add_column('produtoopcional', 'idempresa', 'INT NOT NULL DEFAULT 1');
CALL sp_multiloja_add_column('opcional', 'idempresa', 'INT NOT NULL DEFAULT 1');
CALL sp_multiloja_add_column('opcionalitem', 'idempresa', 'INT NOT NULL DEFAULT 1');
CALL sp_multiloja_add_column('pedido', 'idempresa', 'INT NOT NULL DEFAULT 1');
CALL sp_multiloja_add_column('pedidoitem', 'idempresa', 'INT NOT NULL DEFAULT 1');
CALL sp_multiloja_add_column('pedidoitemopcional', 'idempresa', 'INT NOT NULL DEFAULT 1');
CALL sp_multiloja_add_column('tipoentrega', 'idempresa', 'INT NOT NULL DEFAULT 1');
CALL sp_multiloja_add_column('taxaentrega', 'idempresa', 'INT NOT NULL DEFAULT 1');
CALL sp_multiloja_add_column('taxaentregatipo', 'idempresa', 'INT NOT NULL DEFAULT 1');
CALL sp_multiloja_add_column('formapagamento', 'idempresa', 'INT NOT NULL DEFAULT 1');

-- Passo 02 — slug e whatsapp em empresa (so adiciona se nao existir).
CALL sp_multiloja_add_column('empresa', 'slug', 'VARCHAR(100) NULL');
CALL sp_multiloja_add_column('empresa', 'whatsapp', 'VARCHAR(20) NULL');
CALL sp_multiloja_add_column('empresa', 'cor', 'VARCHAR(7) NULL');

-- Passo 03 — backfill idempresa = 1 (so toca linhas com 0 ou NULL).
UPDATE categoria SET idempresa = 1 WHERE idempresa IS NULL OR idempresa = 0;
UPDATE produto SET idempresa = 1 WHERE idempresa IS NULL OR idempresa = 0;
UPDATE produtoopcional SET idempresa = 1 WHERE idempresa IS NULL OR idempresa = 0;
UPDATE opcional SET idempresa = 1 WHERE idempresa IS NULL OR idempresa = 0;
UPDATE opcionalitem SET idempresa = 1 WHERE idempresa IS NULL OR idempresa = 0;
UPDATE pedido SET idempresa = 1 WHERE idempresa IS NULL OR idempresa = 0;
UPDATE pedidoitem SET idempresa = 1 WHERE idempresa IS NULL OR idempresa = 0;
UPDATE pedidoitemopcional SET idempresa = 1 WHERE idempresa IS NULL OR idempresa = 0;
UPDATE tipoentrega SET idempresa = 1 WHERE idempresa IS NULL OR idempresa = 0;
UPDATE taxaentrega SET idempresa = 1 WHERE idempresa IS NULL OR idempresa = 0;
UPDATE taxaentregatipo SET idempresa = 1 WHERE idempresa IS NULL OR idempresa = 0;
UPDATE formapagamento SET idempresa = 1 WHERE idempresa IS NULL OR idempresa = 0;

-- Passo 04 — slug 'konoha' + whatsapp da Konoha.
UPDATE empresa SET slug = 'konoha', whatsapp = '19996042597' WHERE idempresa = 1;

-- Passo 05 — indice unico em empresa.slug (so cria se nao existir).
--   (UNIQUE KEY nao passa pelo helper de indice comum porque a sintaxe
--   e diferente; a checagem em INFORMATION_SCHEMA.STATISTICS e a mesma.)
SET @tem_uq_slug = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'empresa'
    AND INDEX_NAME = 'uq_empresa_slug'
);
SET @ddl = IF(@tem_uq_slug = 0,
  'ALTER TABLE empresa ADD UNIQUE KEY uq_empresa_slug (slug)',
  'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Passo 06 — indices em idempresa (so cria se nao existir).
CALL sp_multiloja_add_index('categoria', 'idx_categoria_idempresa', 'idempresa');
CALL sp_multiloja_add_index('produto', 'idx_produto_idempresa', 'idempresa');
CALL sp_multiloja_add_index('produtoopcional', 'idx_produtoopcional_idempresa', 'idempresa');
CALL sp_multiloja_add_index('opcional', 'idx_opcional_idempresa', 'idempresa');
CALL sp_multiloja_add_index('opcionalitem', 'idx_opcionalitem_idempresa', 'idempresa');
CALL sp_multiloja_add_index('pedido', 'idx_pedido_idempresa', 'idempresa');
CALL sp_multiloja_add_index('pedidoitem', 'idx_pedidoitem_idempresa', 'idempresa');
CALL sp_multiloja_add_index('pedidoitemopcional', 'idx_pedidoitemopcional_idempresa', 'idempresa');
CALL sp_multiloja_add_index('taxaentrega', 'idx_taxaentrega_idempresa', 'idempresa');

-- Limpeza das procedures auxiliares (a migracao nao deixa lixo no banco).
DROP PROCEDURE IF EXISTS sp_multiloja_add_column;
DROP PROCEDURE IF EXISTS sp_multiloja_add_index;

-- Verificacao (mesmos SELECTs do bloco `verificacao` da versao simples).
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND COLUMN_NAME IN ('idempresa', 'slug', 'whatsapp')
ORDER BY TABLE_NAME, COLUMN_NAME;

SELECT 'categoria' AS tabela, COUNT(*) AS linhas_sem_empresa FROM categoria WHERE idempresa IS NULL OR idempresa = 0
UNION ALL SELECT 'produto', COUNT(*) FROM produto WHERE idempresa IS NULL OR idempresa = 0
UNION ALL SELECT 'produtoopcional', COUNT(*) FROM produtoopcional WHERE idempresa IS NULL OR idempresa = 0
UNION ALL SELECT 'opcional', COUNT(*) FROM opcional WHERE idempresa IS NULL OR idempresa = 0
UNION ALL SELECT 'opcionalitem', COUNT(*) FROM opcionalitem WHERE idempresa IS NULL OR idempresa = 0
UNION ALL SELECT 'pedido', COUNT(*) FROM pedido WHERE idempresa IS NULL OR idempresa = 0
UNION ALL SELECT 'pedidoitem', COUNT(*) FROM pedidoitem WHERE idempresa IS NULL OR idempresa = 0
UNION ALL SELECT 'pedidoitemopcional', COUNT(*) FROM pedidoitemopcional WHERE idempresa IS NULL OR idempresa = 0
UNION ALL SELECT 'tipoentrega', COUNT(*) FROM tipoentrega WHERE idempresa IS NULL OR idempresa = 0
UNION ALL SELECT 'taxaentrega', COUNT(*) FROM taxaentrega WHERE idempresa IS NULL OR idempresa = 0
UNION ALL SELECT 'taxaentregatipo', COUNT(*) FROM taxaentregatipo WHERE idempresa IS NULL OR idempresa = 0
UNION ALL SELECT 'formapagamento', COUNT(*) FROM formapagamento WHERE idempresa IS NULL OR idempresa = 0;

SELECT idempresa, nome, slug, whatsapp FROM empresa;

SELECT slug, COUNT(*) AS total FROM empresa WHERE slug IS NOT NULL GROUP BY slug HAVING COUNT(*) > 1;
