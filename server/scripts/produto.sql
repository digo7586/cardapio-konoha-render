--INIT#listaCardapio#

SELECT
	*
FROM 
	produto
WHERE
   apagado = 0
   AND ativo = 1
   AND idempresa = @idempresa
ORDER BY
	-ordem DESC, idproduto ASC

--END#listaCardapio#

--INIT#obterPorId#

SELECT
	idproduto
    , idcategoria
    , nome
    , descricao
    , valor
    , imagem
    , ordem
FROM 
	produto
WHERE
     idproduto = @idproduto
    AND apagado = 0
    AND idempresa = @idempresa
   

--END#obterPorId#


--INIT#obterPorCategoriaId#

SELECT
	p.idproduto
    , p.nome
    , p.descricao
    , p.valor
    , p.imagem
    , p.ordem
    , p.ativo
	, COUNT(op.idopcional) AS opcionais 
FROM 
	produto AS p
    LEFT JOIN produtoopcional AS po ON po.idproduto = p.idproduto
		AND po.idempresa = @idempresa
    LEFT JOIN opcional AS op ON op.idopcional = po.idopcional
		AND op.idempresa = @idempresa
WHERE
    p.idcategoria = @idcategoria
    AND p.apagado = 0
    AND p.idempresa = @idempresa

GROUP BY
	p.idproduto
ORDER BY
	-p.ordem DESC, p.idproduto ASC

--END#obterPorCategoriaId#

--INIT#adicionarProduto#

INSERT INTO
    produto
(idcategoria, nome, descricao, valor, imagem, ordem, ativo, idempresa)
VALUES
(@idcategoria, @nome, @descricao, @valor, @imagem, @ordem, 1, @idempresa)


--END#adicionarProduto#

--INIT#obterPorCategoriaIdSemOrdenacao#

SELECT
	idproduto
    , nome
    , descricao
    , valor
    , imagem
    , ordem
FROM 
	produto
WHERE
    idcategoria = @idcategoria
    AND apagado = 0
    AND idempresa = @idempresa
ORDER BY
	idproduto ASC

--END#obterPorCategoriaIdSemOrdenacao#

--INIT#atualizarOrdemProduto#

UPDATE
	produto
SET
	ordem = @ordem
WHERE
	idproduto = @idproduto
	AND idempresa = @idempresa

--END#atualizarOrdemProduto#

--INIT#removerPorCategoriaId#

UPDATE
	produto
SET
	apagado = 1
WHERE
	idcategoria = @idcategoria
	AND idempresa = @idempresa

--END#removerPorCategoriaId#

--INIT#removerPorProdutoId#

UPDATE
	produto
SET
	apagado = 1
WHERE
	idproduto = @idproduto
	AND idempresa = @idempresa

--END#removerPorProdutoId#


--INIT#atualizarProduto#

UPDATE
	produto
SET
	nome = @nome
    , descricao = @descricao
    , valor = @valor
WHERE
	idproduto = @idproduto
	AND idempresa = @idempresa

--END#atualizarProduto#

--INIT#atualizarDisponibilidadeProduto#

UPDATE
	produto
SET
	ativo = @ativo
WHERE
	idproduto = @idproduto
	AND idempresa = @idempresa

--END#atualizarDisponibilidadeProduto#


--INIT#adicionarImagemProduto#

UPDATE
	produto
SET
	imagem = @imagem
WHERE
	idproduto = @idproduto
	AND idempresa = @idempresa

--END#adicionarImagemProduto#

--INIT#removerImagemProduto#

UPDATE
	produto
SET
	imagem = NULL
WHERE
	idproduto = @idproduto
	AND idempresa = @idempresa

--END#removerImagemProduto#


--INIT#obterPrecoPorId#

SELECT
    idproduto
    , valor
    , nome
FROM
    produto
WHERE
    idproduto = @idproduto
    AND ativo = 1
    AND apagado = 0
    AND idempresa = @idempresa

--END#obterPrecoPorId#

--INIT#contarPorIds#

SELECT COUNT(*) AS total FROM produto WHERE idempresa = @idempresa AND idproduto IN (@filtroIds)

--END#contarPorIds#


--INIT#obterReferenciaImagem#

-- Algum produto ATIVO (apagado = 0) ainda referencia este nome de
-- imagem, fora o produto indicado? Lojas com menu copiado compartilham
-- os mesmos nomes de arquivo: apagar o arquivo quebraria a foto da
-- outra loja. Produto recém-removido já está apagado = 1 e não conta.
SELECT idproduto, idempresa FROM produto
WHERE imagem = @imagem AND apagado = 0
  AND NOT (idproduto = @idproduto AND idempresa = @idempresa)
LIMIT 1

--END#obterReferenciaImagem#
