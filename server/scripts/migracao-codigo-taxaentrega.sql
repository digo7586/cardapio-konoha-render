-- ============================================================================
-- MIGRACAO CODIGO DO MODO DE TAXA — taxaentregatipo.codigo
-- Cardapio Online (ex-Cardapio Konoha)
--
-- Adiciona a coluna `codigo` (INT) a `taxaentregatipo` e preenche:
--   1 = taxa única, 2 = taxa por distância, 3 = sem taxa.
--
-- POR QUE: os modos de taxa eram identificados pelo idtaxaentregatipo
-- (1/2/3, as linhas da Konoha). Com uma linha por loja, os ids diferem
-- por loja — a troca de modo no painel e o JOIN do checkout
-- (obterTaxaEntregaAtiva) quebravam para lojas novas: a Lara recebia
-- 403 ao trocar o modo, e no checkout a taxa dela não casava com o
-- modo (pedido barrado, ou entrega grátis em silêncio no modo
-- distância sem taxa informada). O `codigo` é estável por loja e é
-- ele que o código passa a usar (troca de modo, JOIN do checkout,
-- painel e carrinho do cliente).
--
-- COMO APLICAR (obrigatório UM COMANDO POR VEZ, na ordem):
--   Aba Data do serviço MySQL no painel do Railway (ver o runbook).
--   O editor da aba Data NÃO preserva variáveis de sessão entre
--   comandos (SET @x / PREPARE / EXECUTE viram no-op silencioso) e
--   rejeita vários comandos colados de uma vez — por isso este arquivo
--   NÃO usa o padrão SET/PREPARE/EXECUTE das migrações idempotentes
--   anteriores. Cole UMA DECLARAÇÃO por vez (cada SELECT, ALTER ou
--   UPDATE é uma declaração — inclusive as verificações), execute,
--   confira o resultado e só então passe à próxima. Se um passo
--   falhar, PARE e investigue antes de continuar (não avance com a
--   migração pela metade).
--
-- ORDEM DO DEPLOY (obrigatória):
--   1. Aplicar ESTA migração no banco (todos os passos abaixo).
--   2. Só depois, fazer o deploy do código que usa a coluna
--      (commit da correção do modo de taxa).
--   Sem a coluna, o UPDATE por codigo e o SELECT com codigo falham
--   ("Unknown column"). O código NOVO não pode ir ao ar antes.
--
-- ROLLBACK (só antes do deploy do código ir ao ar):
--   ALTER TABLE taxaentregatipo DROP COLUMN codigo;
--   (o índice único some junto com a coluna).
-- ============================================================================

-- Passo 0 — PRÉ-VOIO (só leitura). Esperado: 2 lojas (idempresa 1 e 4),
-- 3 linhas cada, e a coluna `codigo` ainda NÃO existe.
--   Se alguma loja tiver um número diferente de 3 linhas, PARE: o
--   backfill do passo 2 assume 3 linhas por loja (única, distância,
--   sem taxa, nesta ordem de id).
SELECT idempresa, COUNT(*) AS linhas FROM taxaentregatipo GROUP BY idempresa ORDER BY idempresa;
SELECT idtaxaentregatipo, ativo, idempresa FROM taxaentregatipo ORDER BY idempresa, idtaxaentregatipo;
SHOW COLUMNS FROM taxaentregatipo;

-- Passo 1 — adiciona a coluna (NULL por enquanto: as linhas existentes
-- ainda não têm código; o NOT NULL vem no passo 4, depois do backfill).
ALTER TABLE taxaentregatipo ADD COLUMN codigo INT NULL;

-- Verificação do passo 1. Esperado: 1 linha — codigo, int, YES (NULL).
SHOW COLUMNS FROM taxaentregatipo LIKE 'codigo';

-- Passo 2 — BACKFILL. Em cada loja, a 1ª linha (menor id) é a taxa
-- única (codigo 1), a 2ª é a distância (codigo 2) e a 3ª é sem taxa
-- (codigo 3). É a ordem em que a seed insere as 3 linhas copiadas da
-- Konoha. Não depende dos ids absolutos (a Lara pode ter ids 4/5/6,
-- 7/8/9 ou outros — o que vale é a ordem dentro da loja).
UPDATE taxaentregatipo t
INNER JOIN (
  SELECT idtaxaentregatipo,
         ROW_NUMBER() OVER (PARTITION BY idempresa ORDER BY idtaxaentregatipo) AS rn
  FROM taxaentregatipo
) r ON r.idtaxaentregatipo = t.idtaxaentregatipo
SET t.codigo = r.rn;

-- Verificação do passo 2. Esperado no 1º SELECT: 6 linhas, codigo
-- 1/2/3 em cada loja, com o ativo que já estava (Konoha: só o 2 ativo;
-- Lara: só o 3 ativo). Esperado no 2º SELECT: 0 linhas (nenhuma linha
-- sem código).
SELECT idtaxaentregatipo, codigo, ativo, idempresa FROM taxaentregatipo ORDER BY idempresa, codigo;
SELECT COUNT(*) AS sem_codigo FROM taxaentregatipo WHERE codigo IS NULL;

-- Passo 3 — trava a coluna: sem NULL a partir daqui (toda linha tem
-- código; a seed de loja nova já insere o codigo).
ALTER TABLE taxaentregatipo MODIFY COLUMN codigo INT NOT NULL;

-- Passo 4 — unicidade: uma linha por (loja, código). Se este passo
-- falhar com "Duplicate entry", alguma loja tem 2 linhas com o mesmo
-- código — volte ao passo 2 e confira a ordem dos ids dessa loja.
ALTER TABLE taxaentregatipo ADD UNIQUE KEY uk_taxaentregatipo_loja_codigo (idempresa, codigo);

-- Verificação final. Esperado no 1º SELECT: 6 linhas, 3 por loja,
-- codigo 1/2/3. Esperado no 2º SELECT: 1 linha — o índice único.
SELECT idtaxaentregatipo, codigo, ativo, idempresa FROM taxaentregatipo ORDER BY idempresa, codigo;
SELECT INDEX_NAME, COLUMN_NAME, NON_UNIQUE
FROM INFORMATION_SCHEMA.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'taxaentregatipo'
  AND INDEX_NAME = 'uk_taxaentregatipo_loja_codigo';
