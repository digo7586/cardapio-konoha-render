--INIT#obterDados#

SELECT 
	nome
    , whatsapp
    , logotipo
    , banner
    , cor
FROM 
	empresa
WHERE idempresa = @idempresa

--END#obterDados#

--INIT#obterDadosCompletos#

SELECT 
	nome
    , cep
    , endereco
    , numero
    , bairro
    , complemento
    , cidade
    , estado
    , logotipo
    , banner
    , sobre
    , cor
FROM 
	empresa
WHERE idempresa = @idempresa

--END#obterDadosCompletos#

--INIT#removerImagem#

UPDATE empresa SET logotipo = NULL WHERE idempresa = @idempresa;

--END#removerImagem#

--INIT#obterLogotipo#

SELECT logotipo FROM empresa WHERE idempresa = @idempresa

--END#obterLogotipo#

--INIT#adicionarImagem#

UPDATE empresa SET logotipo = @logotipo WHERE idempresa = @idempresa;

--END#adicionarImagem#

--INIT#salvarDadosSobre#

UPDATE empresa SET nome = @nome, sobre = @sobre WHERE idempresa = @idempresa;

--END#salvarDadosSobre#

--INIT#salvarDadosEndereco#

UPDATE empresa SET cep = @cep, endereco = @endereco, numero = @numero, bairro = @bairro, complemento = @complemento, cidade = @cidade, estado = @estado WHERE idempresa = @idempresa;

--END#salvarDadosEndereco#

--INIT#salvarCor#

-- Cor de destaque do cardápio da loja (2026-12-10). O WHERE idempresa
-- é o isolamento: o controller só deixa gravar na própria loja (ou,
-- para o super-admin, na loja informada em `idempresa`).
UPDATE empresa SET cor = @cor WHERE idempresa = @idempresa;

--END#salvarCor#


--INIT#atualizarSenha#

UPDATE empresa SET senha = @senha WHERE idempresa = @idempresa;

--END#atualizarSenha#

--INIT#obterPorSlug#

SELECT idempresa, nome, slug, logotipo FROM empresa WHERE slug = @slug AND ativo = 1

--END#obterPorSlug#
-- ============================================================================
-- BLOCOS NOVOS — MARCO 4 (aba "Lojas", super-admin)
-- Anexar NO FIM de server/scripts/empresa.sql, sem tocar nos blocos
-- existentes. O leitor de blocos (server/common/readCommandSql.js) lê
-- por --INIT#chave# ... --END#chave#, então a ordem no arquivo não
-- importa — só os nomes das chaves precisam ser únicos no arquivo.
--
-- DEPENDÊNCIA: a coluna empresa.ativo só existe após aplicar
-- server/scripts/migracao-multiloja-lojas.sql (Marco 4). Sem ela, os
-- blocos listarEmpresas / obterEmpresaPorId / criarEmpresa /
-- alterarAtivoEmpresa falham com "Unknown column 'ativo'".
-- ============================================================================

--INIT#listarEmpresas#

SELECT
	idempresa
    , nome
    , email
    , slug
    , whatsapp
    , logotipo
    , sobre
    , cep
    , endereco
    , numero
    , bairro
    , complemento
    , cidade
    , estado
    , ativo
FROM
	empresa
ORDER BY nome

--END#listarEmpresas#

--INIT#obterEmpresaPorId#

SELECT idempresa, nome, email, slug, whatsapp, ativo FROM empresa WHERE idempresa = @idempresa

--END#obterEmpresaPorId#

--INIT#obterEmpresaPorEmail#

SELECT idempresa, nome, email, slug FROM empresa WHERE email = @email

--END#obterEmpresaPorEmail#

--INIT#criarEmpresa#

INSERT INTO empresa
(nome, email, senha, slug, whatsapp, logotipo, sobre, cep, endereco, numero, bairro, complemento, cidade, estado, ativo)
VALUES
(@nome, @email, @senha, @slug, @whatsapp, @logotipo, @sobre, @cep, @endereco, @numero, @bairro, @complemento, @cidade, @estado, 1)

--END#criarEmpresa#

--INIT#alterarAtivoEmpresa#

UPDATE empresa SET ativo = @ativo WHERE idempresa = @idempresa

--END#alterarAtivoEmpresa#

-- ============================================================================
-- BLOCOS NOVOS — EXCLUIR LOJA (super-admin)
-- Anexados no fim de server/scripts/empresa.sql, sem tocar nos blocos
-- existentes. Cada bloco apaga as linhas de UMA tabela da loja
-- (WHERE idempresa = @idempresa) — nunca sem WHERE. O controller
-- (server/controllers/lojas.js, excluirLoja) executa os dependentes
-- na ordem filhos → pais e a empresa por último; o horário usa o
-- bloco removerHorarios que já existe em horario.sql.
-- ============================================================================

--INIT#excluirPedidoItemOpcional#

DELETE FROM pedidoitemopcional WHERE idempresa = @idempresa

--END#excluirPedidoItemOpcional#

--INIT#excluirPedidoItem#

DELETE FROM pedidoitem WHERE idempresa = @idempresa

--END#excluirPedidoItem#

--INIT#excluirPedido#

DELETE FROM pedido WHERE idempresa = @idempresa

--END#excluirPedido#

--INIT#excluirProdutoOpcional#

DELETE FROM produtoopcional WHERE idempresa = @idempresa

--END#excluirProdutoOpcional#

--INIT#excluirOpcionalItem#

DELETE FROM opcionalitem WHERE idempresa = @idempresa

--END#excluirOpcionalItem#

--INIT#excluirOpcional#

DELETE FROM opcional WHERE idempresa = @idempresa

--END#excluirOpcional#

--INIT#excluirProduto#

DELETE FROM produto WHERE idempresa = @idempresa

--END#excluirProduto#

--INIT#excluirCategoria#

DELETE FROM categoria WHERE idempresa = @idempresa

--END#excluirCategoria#

--INIT#excluirTipoEntrega#

DELETE FROM tipoentrega WHERE idempresa = @idempresa

--END#excluirTipoEntrega#

--INIT#excluirTaxaEntrega#

DELETE FROM taxaentrega WHERE idempresa = @idempresa

--END#excluirTaxaEntrega#

--INIT#excluirTaxaEntregaTipo#

DELETE FROM taxaentregatipo WHERE idempresa = @idempresa

--END#excluirTaxaEntregaTipo#

--INIT#excluirFormaPagamento#

DELETE FROM formapagamento WHERE idempresa = @idempresa

--END#excluirFormaPagamento#

--INIT#excluirRecuperacaoSenha#

DELETE FROM recuperacao_senha WHERE idempresa = @idempresa

--END#excluirRecuperacaoSenha#

--INIT#excluirEmpresa#

DELETE FROM empresa WHERE idempresa = @idempresa

--END#excluirEmpresa#

--INIT#semearTaxaEntregaTipo#

-- Copia os 3 modos de taxa da Konoha (empresa 1) para a loja nova,
-- com o `codigo` de cada modo (1 = taxa única, 2 = distância,
-- 3 = sem taxa). O modo ativo copiado é o "sem taxa" (codigo 3):
-- a loja nova nasce sem cobrar taxa de entrega; o modo é trocado
-- depois na aba Configurações.
-- O `nome` é gerado a partir do `codigo`, não copiado da Konoha:
-- a coluna `nome` é NOT NULL sem padrão (SHOW CREATE TABLE em
-- 2026-12-09), então omiti-la faz o INSERT falhar ("Field 'nome'
-- doesn't have a default value") e a loja nasce sem modos de taxa.
-- Os nomes gravados na Konoha estão fora de ordem em relação ao
-- codigo (a linha de codigo 2 traz "Sem taxa") — o `nome` não é
-- lido pelo código, só o `codigo` vale; a migração
-- migracao-codigo-taxaentrega.sql corrige os nomes da Konoha.

INSERT INTO taxaentregatipo (nome, codigo, ativo, idempresa)
SELECT CASE codigo WHEN 1 THEN 'Taxa única' WHEN 2 THEN 'Taxa por distância' WHEN 3 THEN 'Sem taxa' END, codigo, CASE WHEN codigo = 3 THEN 1 ELSE 0 END, @idempresa
FROM taxaentregatipo WHERE idempresa = 1 ORDER BY codigo

--END#semearTaxaEntregaTipo#

--INIT#semearFormaPagamento#

-- Copia as formas de pagamento da Konoha (Pix, Dinheiro, cartões)
-- para a loja nova, com os mesmos nomes e o mesmo ativo. Sem elas
-- nenhum pedido passa: salvarPedido valida a forma contra as formas
-- ativas da loja.

INSERT INTO formapagamento (nome, ativo, idempresa)
SELECT nome, ativo, @idempresa FROM formapagamento WHERE idempresa = 1 ORDER BY idformapagamento

--END#semearFormaPagamento#


--INIT#obterPorSlugQualquer#

-- Unicidade de slug na criação de loja: enxerga também loja BLOQUEADA
-- (ativo = 0). Sem isto, o slug de uma loja bloqueada podia ser
-- reutilizado e, ao desbloquear a antiga, duas lojas dividiriam o
-- mesmo endereço. (obterPorSlug, do público, continua filtrando
-- ativo = 1: loja bloqueada some da vitrine.)
SELECT idempresa, nome, slug, ativo FROM empresa WHERE slug = @slug

--END#obterPorSlugQualquer#

--INIT#obterReferenciaLogotipo#

-- Outra loja usa o mesmo nome de arquivo de logotipo? Antes de apagar
-- o arquivo do disco, o controller confere aqui: nomes compartilhados
-- (ex.: menu copiado entre lojas) não podem ser apagados.
SELECT idempresa FROM empresa WHERE logotipo = @logotipo AND idempresa <> @idempresa LIMIT 1

--END#obterReferenciaLogotipo#

-- ============================================================================
-- BANNER DA LOJA (2026-12-11): imagem de capa do cardápio do cliente,
-- enviada por cada loja no próprio painel (aba Empresa). NULL = sem
-- banner, capa usa a foto padrão de comida. Coluna criada pela
-- migração automática na subida do servidor
-- (server/common/migracaoBanner.js) ou manualmente com
-- server/scripts/migracao-banner-loja.sql.
-- ============================================================================

--INIT#adicionarBanner#

UPDATE empresa SET banner = @banner WHERE idempresa = @idempresa;

--END#adicionarBanner#

--INIT#removerBanner#

UPDATE empresa SET banner = NULL WHERE idempresa = @idempresa;

--END#removerBanner#

--INIT#obterBanner#

SELECT banner FROM empresa WHERE idempresa = @idempresa

--END#obterBanner#

--INIT#obterReferenciaBanner#

-- Outra loja usa o mesmo nome de arquivo como banner OU logotipo?
-- Antes de apagar o arquivo do disco, o controller confere aqui:
-- arquivo compartilhado nunca é apagado.
SELECT idempresa FROM empresa WHERE (banner = @banner OR logotipo = @banner) AND idempresa <> @idempresa LIMIT 1

--END#obterReferenciaBanner#
