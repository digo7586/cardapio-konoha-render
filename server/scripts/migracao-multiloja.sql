-- ============================================================================
-- MIGRACAO MULTI-LOJA — MARCO 1
-- Cardapio Online (ex-Cardapio Konoha)
--
-- O QUE FAZ:
--   1. Adiciona a coluna `idempresa` (INT) as 12 tabelas que ainda nao a tem.
--   2. Adiciona `slug` e `whatsapp` a `empresa` e preenche os dados da Konoha.
--   3. Faz o backfill: todas as linhas existentes passam a pertencer a
--      empresa id = 1 (Konoha).
--   4. Cria indice unico em `empresa.slug` e indices em `idempresa` nas
--      tabelas que serao filtradas por loja (Marco 2 — isolamento).
--
-- COMO APLICAR:
--   Colar no painel do MySQL no Railway (aba Data do servico MySQL) e
--   executar BLOCO POR BLOCO, na ordem (passo01 -> passo06), conferindo
--   cada passo com o bloco `verificacao` (ver runbook
--   ~/workspace/cardapio-review/MIGRACAO-MULTILOJA.md).
--   NAO aplicar com a loja em horario de pico e SEMPRE com backup feito.
--
-- IDEMPOTENCIA:
--   Este arquivo NAO e idempotente: o MySQL nao permite
--   `ADD COLUMN IF NOT EXISTS` em SQL puro. Se a execucao parar no meio,
--   NAO rode o arquivo inteiro de novo — consulte o runbook (secao
--   "Se a migracao parar no meio") e pule os passos ja aplicados, ou use
--   `migracao-multiloja-idempotente.sql` (mesma migracao, via procedures,
--   para mysql CLI / Workbench / DBeaver — pode ser rodada varias vezes).
--
-- NAO MUDA COMPORTAMENTO DO CODIGO:
--   As colunas novas tem DEFAULT 1 (idempresa) ou NULL (slug/whatsapp) e
--   nenhuma consulta existente as referencia ainda. O codigo atual
--   continua funcionando exatamente como hoje; o isolamento por loja
--   (filtrar por idempresa) e o roteamento /<slug> chegam no Marco 2.
--   As tabelas de referencia globais (tipoentrega, taxaentregatipo,
--   formapagamento) recebem a coluna + backfill, mas SEGUEM globais
--   nesta fase: o codigo continua lendo todas as linhas delas, sem
--   filtrar por idempresa. Customizacao por loja (ex.: formas de
--   pagamento por loja) e um passo posterior — ver runbook.
--
-- TIPO DE idempresa:
--   INT, igual a PK `empresa.idempresa` (confirmado pelo script
--   `criar-tabela-recuperacao.sql`: `idempresa int NOT NULL` com FK para
--   `empresa(idempresa)`). Confirmar antes de aplicar com
--   `SHOW CREATE TABLE empresa;` — ver runbook (pre-voo).
-- ============================================================================

--INIT#passo01_adicionar_idempresa#

-- Adiciona idempresa INT NOT NULL DEFAULT 1 as 12 tabelas.
-- DEFAULT 1: enquanto so existe a Konoha, qualquer linha criada antes
-- do codigo de isolamento (Marco 2) ja nasce pertencendo a ela, em vez
-- de nascer com 0 (orfao de qualquer empresa). O DEFAULT pode ser
-- removido numa migracao futura, quando o codigo sempre informar
-- idempresa explicitamente.

ALTER TABLE categoria ADD COLUMN idempresa INT NOT NULL DEFAULT 1;
ALTER TABLE produto ADD COLUMN idempresa INT NOT NULL DEFAULT 1;
ALTER TABLE produtoopcional ADD COLUMN idempresa INT NOT NULL DEFAULT 1;
ALTER TABLE opcional ADD COLUMN idempresa INT NOT NULL DEFAULT 1;
ALTER TABLE opcionalitem ADD COLUMN idempresa INT NOT NULL DEFAULT 1;
ALTER TABLE pedido ADD COLUMN idempresa INT NOT NULL DEFAULT 1;
ALTER TABLE pedidoitem ADD COLUMN idempresa INT NOT NULL DEFAULT 1;
ALTER TABLE pedidoitemopcional ADD COLUMN idempresa INT NOT NULL DEFAULT 1;
ALTER TABLE tipoentrega ADD COLUMN idempresa INT NOT NULL DEFAULT 1;
ALTER TABLE taxaentrega ADD COLUMN idempresa INT NOT NULL DEFAULT 1;
ALTER TABLE taxaentregatipo ADD COLUMN idempresa INT NOT NULL DEFAULT 1;
ALTER TABLE formapagamento ADD COLUMN idempresa INT NOT NULL DEFAULT 1;

--END#passo01_adicionar_idempresa#

--INIT#passo02_empresa_slug_whatsapp#

-- slug: identificador da loja na URL (/konoha, /pizza-do-zezinho).
--   VARCHAR(100), NULL por enquanto (vira NOT NULL quando o fluxo de
--   criacao de loja do Marco 3 garantir slug para toda loja nova).
-- whatsapp: numero da loja em digitos (padrao wa.me), ex. 19996042597.
--   NULL ate a loja informar o numero.

ALTER TABLE empresa ADD COLUMN slug VARCHAR(100) NULL;
ALTER TABLE empresa ADD COLUMN whatsapp VARCHAR(20) NULL;

--END#passo02_empresa_slug_whatsapp#

--INIT#passo03_backfill_idempresa#

-- Todas as linhas existentes passam a pertencer a Konoha (idempresa = 1).
-- O ALTER do passo01 ja preenche as linhas existentes com o DEFAULT 1;
-- estes UPDATEs sao a garantia extra (reparam qualquer linha que por
-- algum motivo tenha ficado com 0 ou NULL) e deixam a intencao explicita.
-- Sao idempotentes: rodar de novo nao muda nada.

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

--END#passo03_backfill_idempresa#

--INIT#passo04_backfill_empresa#

-- Konoha: slug 'konoha' (a rota da loja sera /konoha; a rota raiz `/`
-- continua mostrando a Konoha, como hoje).
-- whatsapp preenchido com o numero da loja ja registrado
-- ((19) 99604-2597) em digitos. CONFERIR no painel depois de aplicar;
-- se o numero da loja for outro, corrigir com:
--   UPDATE empresa SET whatsapp = '<numero em digitos>' WHERE idempresa = 1;

UPDATE empresa SET slug = 'konoha', whatsapp = '19996042597' WHERE idempresa = 1;

--END#passo04_backfill_empresa#

--INIT#passo05_indice_slug_unico#

-- Garante que duas lojas nunca tenham o mesmo slug (a URL /<slug>
-- precisa identificar uma loja so). Rodar APOS o passo04; se houver
-- slug duplicado, o ALTER falha — ver runbook (pre-voo).

ALTER TABLE empresa ADD UNIQUE KEY uq_empresa_slug (slug);

--END#passo05_indice_slug_unico#

--INIT#passo06_indices_idempresa#

-- Indices para as consultas do Marco 2, que vao filtrar por idempresa.
-- Passo OPCIONAL (a migracao funciona sem ele), mas recomendado: sem
-- indice, o filtro por loja em `pedido`/`pedidoitem`/`produto` faria
-- varredura completa da tabela.
-- As tabelas de referencia globais (tipoentrega, taxaentregatipo,
-- formapagamento) NAO ganham indice: elas seguem lidas inteiras, sem
-- filtro por loja, nesta fase.

ALTER TABLE categoria ADD INDEX idx_categoria_idempresa (idempresa);
ALTER TABLE produto ADD INDEX idx_produto_idempresa (idempresa);
ALTER TABLE produtoopcional ADD INDEX idx_produtoopcional_idempresa (idempresa);
ALTER TABLE opcional ADD INDEX idx_opcional_idempresa (idempresa);
ALTER TABLE opcionalitem ADD INDEX idx_opcionalitem_idempresa (idempresa);
ALTER TABLE pedido ADD INDEX idx_pedido_idempresa (idempresa);
ALTER TABLE pedidoitem ADD INDEX idx_pedidoitem_idempresa (idempresa);
ALTER TABLE pedidoitemopcional ADD INDEX idx_pedidoitemopcional_idempresa (idempresa);
ALTER TABLE taxaentrega ADD INDEX idx_taxaentrega_idempresa (idempresa);

--END#passo06_indices_idempresa#

--INIT#verificacao#

-- SELECTs de conferencia — rodar APOS todos os passos (e apos cada
-- passo, se quiser conferir passo a passo; ver runbook).
-- Esperado: 17 linhas no primeiro SELECT (idempresa nas 15 tabelas —
-- 12 novas + empresa, horario e recuperacao_senha, que ja tinham — mais
-- slug e whatsapp em empresa), 0 linhas sem empresa no segundo, 1 linha
-- da Konoha no terceiro, e nenhum slug duplicado no quarto.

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

--END#verificacao#
