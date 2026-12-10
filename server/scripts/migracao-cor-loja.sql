-- ============================================================================
-- MIGRACAO COR DA LOJA — empresa.cor
-- Cardapio Online
--
-- Adiciona a coluna `cor` (VARCHAR(7)) a `empresa`: a cor de destaque
-- do cardápio do cliente, no formato #RRGGBB. Cada loja escolhe a sua
-- no painel (aba Empresa); lojas sem cor (NULL) continuam com o amarelo
-- padrão #F6A91B — o código só aplica a cor quando ela existe e é um
-- hex válido. O painel administrativo NÃO muda: continua amarelo para
-- todas as lojas; só o cardápio do cliente muda de cor por loja.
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
--   1. Aplicar ESTA migração no banco (passos abaixo).
--   2. Só depois, fazer o deploy do código que usa a coluna
--      (o SELECT de `obterDados` / `obterDadosCompletos` passa a
--      trazer `cor`, e a rota POST /empresa/cor passa a gravar).
--   Sem a coluna, o SELECT com `cor` falha ("Unknown column").
--   O código NOVO não pode ir ao ar antes.
--
-- ROLLBACK (só antes do deploy do código ir ao ar):
--   ALTER TABLE empresa DROP COLUMN cor;
-- ============================================================================

-- Passo 0 — PRÉ-VOO (só leitura). Esperado: 2 lojas (idempresa 1 e 4)
-- e a coluna `cor` ainda NÃO existe (o 2º SELECT volta 0 linhas).
SELECT idempresa, nome, slug FROM empresa ORDER BY idempresa;
SHOW COLUMNS FROM empresa LIKE 'cor';

-- Passo 1 — adiciona a coluna (NULL: as lojas existentes nascem sem
-- cor e continuam amarelas; o NOT NULL não se aplica aqui — NULL é o
-- "sem cor definida" que o código trata como amarelo padrão).
ALTER TABLE empresa ADD COLUMN cor VARCHAR(7) NULL DEFAULT NULL COMMENT 'Cor de destaque do cardápio da loja (#RRGGBB); NULL = amarelo padrão #F6A91B';

-- Verificação do passo 1. Esperado: 1 linha — cor, varchar(7), YES (NULL).
SHOW COLUMNS FROM empresa LIKE 'cor';

-- Verificação final. Esperado: 2 linhas (Konoha e Lara), cor NULL nas duas.
SELECT idempresa, nome, cor FROM empresa ORDER BY idempresa;
