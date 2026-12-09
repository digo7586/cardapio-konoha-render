--INIT#obterDados#

SELECT 
	nome
    , whatsapp
    , logotipo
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
    , sobre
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

-- Copia os 3 modos de taxa da Konoha (empresa 1) para a loja nova.
-- O modo ativo copiado é o "sem taxa" (idtaxaentregatipo 3 na Konoha):
-- a loja nova nasce sem cobrar taxa de entrega; o modo é trocado
-- depois na aba Configurações — ver ressalva no APLICAR.md (os ids
-- 1/2/3 são fixos no código, ponto aberto do Marco 2 §8).
-- ATENÇÃO: este bloco assume que taxaentregatipo tem só as colunas
-- idtaxaentregatipo, ativo e idempresa (+ outras NULLABLE). Confirmar
-- com SHOW CREATE TABLE taxaentregatipo antes de aplicar (ver runbook
-- §10): se houver uma coluna nome NOT NULL, incluí-la aqui.

INSERT INTO taxaentregatipo (ativo, idempresa)
SELECT CASE WHEN idtaxaentregatipo = 3 THEN 1 ELSE 0 END, @idempresa
FROM taxaentregatipo WHERE idempresa = 1 ORDER BY idtaxaentregatipo

--END#semearTaxaEntregaTipo#

--INIT#semearFormaPagamento#

-- Copia as formas de pagamento da Konoha (Pix, Dinheiro, cartões)
-- para a loja nova, com os mesmos nomes e o mesmo ativo. Sem elas
-- nenhum pedido passa: salvarPedido valida a forma contra as formas
-- ativas da loja.

INSERT INTO formapagamento (nome, ativo, idempresa)
SELECT nome, ativo, @idempresa FROM formapagamento WHERE idempresa = 1 ORDER BY idformapagamento

--END#semearFormaPagamento#
