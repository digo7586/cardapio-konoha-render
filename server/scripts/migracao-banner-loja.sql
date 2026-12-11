-- ============================================================================
-- MIGRACAO BANNER DA LOJA — empresa.banner (2026-12-11)
-- Cardapio Online
--
-- Adiciona a coluna `banner` (VARCHAR(255)) a `empresa`: nome do arquivo
-- da imagem de capa do cardápio do cliente, enviada por cada loja no
-- próprio painel (aba Empresa). NULL = sem banner; a capa usa a foto
-- padrão de comida (client/img/calabresa.jpg), sem blur do logotipo.
--
-- NORMALMENTE NAO PRECISA RODAR: o servidor garante a coluna sozinho na
-- subida (server/common/migracaoBanner.js, idempotente). Este arquivo é
-- a alternativa manual / conferência.
--
-- COMO APLICAR MANUALMENTE (UM COMANDO POR VEZ, na ordem):
--   Aba Data do serviço MySQL no painel do Railway. O editor não preserva
--   variáveis de sessão e rejeita vários comandos colados de uma vez.
--
-- ROLLBACK (só antes do deploy do código novo ir ao ar):
--   ALTER TABLE empresa DROP COLUMN banner;
-- ============================================================================

-- Passo 0 — PRÉ-VOO (só leitura). Esperado: lojas existentes; o 2º
-- SELECT volta 0 linhas se a coluna ainda não existe (1 linha se o
-- servidor já a criou na subida — nesse caso, pare aqui).
SELECT idempresa, nome, slug FROM empresa ORDER BY idempresa;
SHOW COLUMNS FROM empresa LIKE 'banner';

-- Passo 1 — adiciona a coluna (NULL nas lojas existentes = sem banner).
ALTER TABLE empresa ADD COLUMN banner VARCHAR(255) NULL DEFAULT NULL COMMENT 'Imagem de capa/banner do cardapio da loja; NULL = foto padrao';

-- Verificação. Esperado: 1 linha — banner, varchar(255), YES (NULL).
SHOW COLUMNS FROM empresa LIKE 'banner';

-- Verificação final. Esperado: banner NULL em todas as lojas.
SELECT idempresa, nome, banner FROM empresa ORDER BY idempresa;
