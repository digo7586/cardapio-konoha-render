--INIT#obterTaxaEntregaTipo#

SELECT 
    *
FROM 
	taxaentregatipo
WHERE idempresa = @idempresa

--END#obterTaxaEntregaTipo#

--INIT#ativarTaxaEntregaTipo#

UPDATE taxaentregatipo SET ativo = @ativo WHERE idtaxaentregatipo = @idtaxaentregatipo AND idempresa = @idempresa;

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