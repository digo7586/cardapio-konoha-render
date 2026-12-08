-- ============================================================================
-- ROLLBACK DA MIGRACAO MULTI-LOJA — MARCO 1
-- Cardapio Online (ex-Cardapio Konoha)
--
-- Desfaz, na ordem inversa, tudo que `migracao-multiloja.sql` (ou sua
-- versao idempotente) aplicou. Aplicar BLOCO POR BLOCO, na ordem
-- (passo06 -> passo01), conferindo com o bloco `verificacao`.
--
-- QUANDO USAR:
--   - A migracao deu errado e e preciso voltar o banco ao estado anterior
--     ANTES de tentar de novo.
--   - A decisao multi-loja foi revertida antes do Marco 2 (isolamento)
--     entrar em producao.
--
-- QUANDO NAO USAR:
--   - Depois que o codigo do Marco 2 (que filtra/grava idempresa e usa
--     slug) ja estiver em producao: o rollback quebraria o app. Nesse
--     caso, corrigir para frente, nao voltar.
--
-- O QUE SE PERDE:
--   - Nada de dados reais: as colunas removidas so continham o backfill
--     (idempresa = 1, slug = 'konoha', whatsapp da Konoha). Os dados
--     originais das tabelas NAO sao tocados por este rollback.
--   - DROP COLUMN e irreversivel por si so: depois de rodar, so uma
--     nova migracao recria as colunas (o backfill pode ser refeito).
--
-- IDEMPOTENCIA:
--   DROP COLUMN / DROP INDEX falham se a coluna/indice ja nao existir.
--   Antes de rodar cada bloco, conferir com INFORMATION_SCHEMA
--   (ver runbook) ou usar a versao defensiva: rode o bloco e, se der
--   erro "Can't DROP ... check that column/key exists", pule para o
--   proximo — o erro significa que aquele passo ja foi desfeito.
--
-- Runbook: ~/workspace/cardapio-review/MIGRACAO-MULTILOJA.md
-- ============================================================================

--INIT#rollback_passo06_indices#

-- Remove os indices em idempresa criados no passo06 da migracao.
-- (As tabelas de referencia globais nao tinham indice; nada a remover.)

ALTER TABLE categoria DROP INDEX idx_categoria_idempresa;
ALTER TABLE produto DROP INDEX idx_produto_idempresa;
ALTER TABLE produtoopcional DROP INDEX idx_produtoopcional_idempresa;
ALTER TABLE opcional DROP INDEX idx_opcional_idempresa;
ALTER TABLE opcionalitem DROP INDEX idx_opcionalitem_idempresa;
ALTER TABLE pedido DROP INDEX idx_pedido_idempresa;
ALTER TABLE pedidoitem DROP INDEX idx_pedidoitem_idempresa;
ALTER TABLE pedidoitemopcional DROP INDEX idx_pedidoitemopcional_idempresa;
ALTER TABLE taxaentrega DROP INDEX idx_taxaentrega_idempresa;

--END#rollback_passo06_indices#

--INIT#rollback_passo05_indice_slug#

-- Remove o indice unico em empresa.slug criado no passo05.

ALTER TABLE empresa DROP INDEX uq_empresa_slug;

--END#rollback_passo05_indice_slug#

--INIT#rollback_passo02_empresa_slug_whatsapp#

-- Remove as colunas slug e whatsapp de empresa (passo02).
-- O backfill do passo04 (valores 'konoha' / whatsapp) some junto —
-- nao ha nada a desfazer separadamente.

ALTER TABLE empresa DROP COLUMN slug;
ALTER TABLE empresa DROP COLUMN whatsapp;

--END#rollback_passo02_empresa_slug_whatsapp#

--INIT#rollback_passo01_idempresa#

-- Remove a coluna idempresa das 12 tabelas (passo01).
-- O backfill do passo03 (idempresa = 1) some junto com a coluna.

ALTER TABLE categoria DROP COLUMN idempresa;
ALTER TABLE produto DROP COLUMN idempresa;
ALTER TABLE produtoopcional DROP COLUMN idempresa;
ALTER TABLE opcional DROP COLUMN idempresa;
ALTER TABLE opcionalitem DROP COLUMN idempresa;
ALTER TABLE pedido DROP COLUMN idempresa;
ALTER TABLE pedidoitem DROP COLUMN idempresa;
ALTER TABLE pedidoitemopcional DROP COLUMN idempresa;
ALTER TABLE tipoentrega DROP COLUMN idempresa;
ALTER TABLE taxaentrega DROP COLUMN idempresa;
ALTER TABLE taxaentregatipo DROP COLUMN idempresa;
ALTER TABLE formapagamento DROP COLUMN idempresa;

--END#rollback_passo01_idempresa#

--INIT#verificacao#

-- Conferencia apos o rollback. Esperado:
--   - Primeiro SELECT: 0 linhas (nenhuma coluna idempresa/slug/whatsapp).
--   - Segundo SELECT: 1 linha, a Konoha, com as colunas originais.
--   - Terceiro SELECT: 0 linhas (nenhum indice idx_*_idempresa nem
--     uq_empresa_slug restante).

SELECT TABLE_NAME, COLUMN_NAME
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND COLUMN_NAME IN ('idempresa', 'slug', 'whatsapp')
ORDER BY TABLE_NAME, COLUMN_NAME;

SELECT idempresa, nome FROM empresa;

SELECT TABLE_NAME, INDEX_NAME
FROM INFORMATION_SCHEMA.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND (INDEX_NAME LIKE 'idx\_%\_idempresa' OR INDEX_NAME = 'uq_empresa_slug')
ORDER BY TABLE_NAME, INDEX_NAME;

--END#verificacao#
