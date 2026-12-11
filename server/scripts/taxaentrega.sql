--INIT#obterTaxaEntregaTipo#

SELECT 
    *
FROM 
	taxaentregatipo
WHERE idempresa = @idempresa

--END#obterTaxaEntregaTipo#

--INIT#ativarTaxaEntregaTipo#

-- O modo é identificado pelo `codigo` (1 = taxa única, 2 = distância,
-- 3 = sem taxa), estável por loja. NUNCA pelo idtaxaentregatipo: os ids
-- diferem por loja (a Konoha tem 1/2/3; uma loja nova tem outros ids).
UPDATE taxaentregatipo SET ativo = @ativo WHERE codigo = @codigo AND idempresa = @idempresa;

--END#ativarTaxaEntregaTipo#


--INIT#obterTaxaUnica#

SELECT 
    *
FROM 
	taxaentrega
WHERE
    idtaxaentregatipo = 1
    AND ativo = 1
    AND idempresa = @idempresa

--END#obterTaxaUnica#


--INIT#obterTaxaDistancia#

SELECT 
    *
FROM 
	taxaentrega
WHERE
    idtaxaentregatipo = 2
    AND ativo = 1
    AND idempresa = @idempresa

--END#obterTaxaDistancia#

--INIT#obterTaxaUnicaPorId#

SELECT 
    *
FROM 
	taxaentrega
WHERE
    idtaxaentrega = @idtaxaentrega
    AND idempresa = @idempresa

--END#obterTaxaUnicaPorId#


--INIT#desativarTaxaUnicaPorId#

UPDATE 
	taxaentrega
SET
    ativo = 0
WHERE
    idtaxaentrega = @idtaxaentrega
    AND idempresa = @idempresa

--END#desativarTaxaUnicaPorId#


--INIT#salvarTaxaUnica#

INSERT INTO taxaentrega
(idtaxaentregatipo, valor, tempominimo, tempomaximo, idempresa)
VALUES
(@idtaxaentregatipo, @valor, @tempominimo, @tempomaximo, @idempresa)

--END#salvarTaxaUnica#

--INIT#adicionarTaxaDistancia#

INSERT INTO taxaentrega
(idtaxaentregatipo, distancia, valor, tempominimo, tempomaximo, idempresa)
VALUES
(2, @distancia, @valor, @tempominimo, @tempomaximo, @idempresa)

--END#adicionarTaxaDistancia#

--INIT#ativarTaxaDistancia#

UPDATE 
	taxaentrega
SET
    ativo = @ativo
WHERE
    idtaxaentrega = @idtaxaentrega
    AND idempresa = @idempresa

--END#ativarTaxaDistancia#

--INIT#removerTaxaDistancia#

UPDATE 
	taxaentrega
SET
    ativo = 0
WHERE
    idtaxaentrega = @idtaxaentrega
    AND idempresa = @idempresa

--END#removerTaxaDistancia#

--INIT#obterTaxaPorId#

-- Existência/posse de uma taxa da loja (prova de posse por SELECT,
-- não por affectedRows — salvar sem mudar nada não é 403).
SELECT *
FROM taxaentrega
WHERE idtaxaentrega = @idtaxaentrega
    AND idempresa = @idempresa

--END#obterTaxaPorId#
