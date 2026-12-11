--INIT#obterPorProdutoId#

SELECT
	o.idopcional
    , oi.idopcionalitem
	, o.nome as titulo
    , o.tiposimples
    , o.minimo
    , o.maximo
    , oi.idopcionalitem
    , oi.nome as nomeopcional
    , oi.valor as valoropcional
FROM
	produtoopcional AS po
    JOIN opcional AS o ON o.idopcional = po.idopcional
		AND o.apagado = 0
	RIGHT JOIN opcionalitem AS oi ON oi.idopcional = po.idopcional
		AND oi.apagado = 0
		AND oi.idempresa = @idempresa
WHERE
	po.idproduto = @idproduto
	AND o.idempresa = @idempresa

--END#obterPorProdutoId#


--INIT#adicionarOpcionalItem#

INSERT INTO opcionalitem
(idopcional, nome, valor, idempresa)
VALUES
(@idopcional, @nome, @valor, @idempresa)

--END#adicionarOpcionalItem#


--INIT#obterProdutoOpcionalPorOpcional#

SELECT 
	* 
FROM 
	produtoopcional AS po
	JOIN opcional AS op ON op.idopcional = po.idopcional
    AND op.tiposimples = 1
    AND op.idempresa = @idempresa
WHERE
	po.idproduto = @idproduto
	AND op.idempresa = @idempresa

--END#obterProdutoOpcionalPorOpcional#


--INIT#adicionarOpcionalProduto#

INSERT INTO produtoopcional
(idproduto, idopcional, idempresa)
VALUES
(@idproduto, @idopcional, @idempresa)

--END#adicionarOpcionalProduto#

--INIT#adicionarNovoOpcional#

INSERT INTO opcional
(nome, tiposimples, minimo, maximo, idempresa)
VALUES
(@nome, @tiposimples, @minimo, @maximo, @idempresa)

--END#adicionarNovoOpcional#


--INIT#removerOpcionalItem#

UPDATE opcionalitem
SET apagado = 1
WHERE idopcionalitem = @idopcionalitem AND idempresa = @idempresa

--END#removerOpcionalItem#

--INIT#removerPorProdutoId#

DELETE FROM produtoopcional
WHERE idproduto = @idproduto AND idempresa = @idempresa

--END#removerPorProdutoId#

--INIT#obterValorPorId#

SELECT
    idopcionalitem
    , valor
    , nome
FROM
    opcionalitem
WHERE
    idopcionalitem = @idopcionalitem
    AND apagado = 0
    AND idempresa = @idempresa

--END#obterValorPorId#
