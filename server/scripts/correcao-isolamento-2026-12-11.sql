-- =====================================================================
-- Correções da auditoria de isolamento multi-loja — 2026-12-11
-- Rodar MANUALMENTE no Railway (aba Data do MySQL), DEPOIS do deploy
-- do código corrigido. Um comando por vez (o editor da aba Data não
-- aceita vários comandos colados e não preserva variáveis de sessão).
--
-- Tudo aqui é idempotente: rodar 2x não quebra nem duplica nada.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Backfill do vínculo de opcional (item 1 da auditoria)
-- produtoopcional.idempresa era gravado com o DEFAULT 1 para todas as
-- lojas: os grupos de opcionais da Lara (e de qualquer loja != 1)
-- estavam registrados como da Konoha. O código novo já grava certo;
-- este UPDATE corrige as linhas antigas a partir do produto dono.
-- Rodar de novo é no-op (as linhas já corretas não mudam).
-- ---------------------------------------------------------------------

UPDATE produtoopcional po
JOIN produto p ON p.idproduto = po.idproduto
SET po.idempresa = p.idempresa
WHERE po.idempresa <> p.idempresa;

-- Conferência (deve voltar 0):
-- SELECT COUNT(*) FROM produtoopcional po
-- JOIN produto p ON p.idproduto = po.idproduto
-- WHERE po.idempresa <> p.idempresa;

-- ---------------------------------------------------------------------
-- 2) Índices únicos de slug e e-mail (item 3 da auditoria) — OPCIONAL
-- O código já recusa slug/e-mail duplicados na criação da loja
-- (inclusive de loja bloqueada). O índice único é a trava no banco
-- contra corrida entre duas criações simultâneas.
--
-- ANTES de criar cada índice, confira se não há duplicados:
--   SELECT slug, COUNT(*) c FROM empresa GROUP BY slug HAVING c > 1;
--   SELECT email, COUNT(*) c FROM empresa GROUP BY email HAVING c > 1;
-- Se voltar alguma linha, resolva o duplicado antes (senão o
-- ALTER TABLE falha). E-mail/slug NULL não colidem em índice único
-- no MySQL; se as colunas aceitarem NULL e houver loja sem slug,
-- ela continua permitida.
--
-- Descomente UM por vez e execute. Se o índice já existir, o MySQL
-- devolve erro "Duplicate key name" — nesse caso já está aplicado,
-- pode ignorar.
-- ---------------------------------------------------------------------

-- ALTER TABLE empresa ADD UNIQUE INDEX uq_empresa_slug (slug);
-- ALTER TABLE empresa ADD UNIQUE INDEX uq_empresa_email (email);
