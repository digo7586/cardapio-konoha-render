-- ============================================================================
-- MIGRACAO MULTI-LOJA — MARCO 4 (aba "Lojas")
-- Cardapio Online (ex-Cardapio Konoha)
--
-- O QUE FAZ:
--   1. Adiciona a coluna `ativo` (TINYINT(1) NOT NULL DEFAULT 1) a
--      `empresa`: 1 = loja ativa, 0 = loja bloqueada pelo super-admin.
--      Loja bloqueada some do cardápio público e não aceita pedidos
--      (ver runbook §10 e APLICAR.md — a aplicação disso no resolver
--      e no pedido é um diff de 1 linha em cada arquivo).
--
-- COMO APLICAR:
--   Colar no painel do MySQL no Railway (aba Data do serviço MySQL) e
--   executar BLOCO POR BLOCO, na ordem (passo01 -> verificacao).
--   Aplicar DEPOIS da migração do Marco 1 (slug/whatsapp): a coluna
--   `ativo` não depende dela, mas a criação de loja (que usa `ativo`
--   junto com `slug`/`whatsapp`) precisa das duas.
--   NÃO aplicar com a loja em horário de pico e SEMPRE com backup feito.
--
-- IDEMPOTÊNCIA:
--   Este arquivo NÃO é idempotente: o MySQL não permite
--   `ADD COLUMN IF NOT EXISTS` em SQL puro. Se der "Duplicate column
--   name 'ativo'", o passo01 já foi aplicado — pular para a verificação.
--
-- NÃO MUDA COMPORTAMENTO DO CÓDIGO:
--   A coluna nasce com DEFAULT 1: todas as lojas existentes continuam
--   ativas. Nenhuma consulta existente a referencia até os diffs de
--   follow-up (obterPorSlug + salvarPedido) entrarem — ver APLICAR.md.
-- ============================================================================

--INIT#passo01_empresa_ativo#

-- ativo: 1 = loja ativa (padrão), 0 = loja bloqueada pelo super-admin.
-- O DEFAULT 1 garante que a Konoha e qualquer loja existente continuem
-- ativas sem backfill. O ALTER preenche as linhas existentes com 1.

ALTER TABLE empresa ADD COLUMN ativo TINYINT(1) NOT NULL DEFAULT 1;

--END#passo01_empresa_ativo#

--INIT#verificacao#

-- Esperado: a coluna aparece no 1º SELECT (Field 'ativo', Type
-- tinyint(1), Null NO, Default 1) e o 2º SELECT lista as empresas
-- com ativo = 1 (Konoha inclusa).

SHOW COLUMNS FROM empresa LIKE 'ativo';

SELECT idempresa, nome, slug, ativo FROM empresa ORDER BY idempresa;

--END#verificacao#

-- ============================================================================
-- ROLLBACK — só se for preciso desfazer este marco ANTES de qualquer
-- loja nova ser criada com ele. Depois que lojas forem criadas, o
-- rollback apaga o flag de todas elas (voltam a não ter como serem
-- bloqueadas); corrigir para frente, não voltar.
-- ============================================================================

--INIT#rollback_ativo#

ALTER TABLE empresa DROP COLUMN ativo;

--END#rollback_ativo#
