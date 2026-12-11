--INIT#obterTiposEntrega#

SELECT 
	*
FROM 
	tipoentrega
WHERE
	idempresa = 1

--END#obterTiposEntrega#


--INIT#ativarTipoEntrega#

UPDATE 
	tipoentrega
SET
    ativo = @ativo
WHERE
    idtipoentrega = @idtipoentrega
	AND idempresa = 1
	

--END#ativarTipoEntrega#


--INIT#salvarTempoTipoEntrega#

UPDATE 
	tipoentrega
SET
    tempominimo = @minimo
    , tempomaximo = @maximo
WHERE
    idtipoentrega = @tipo
	AND idempresa = 1
	

--END#salvarTempoTipoEntrega#


--INIT#obterTaxaEntregaAtiva#

-- Devolve o modo de taxa ATIVO da loja e as taxas dele. O JOIN é por
-- `codigo`: em `taxaentrega`, idtaxaentregatipo guarda o CÓDIGO do modo
-- (1 = única, 2 = distância) — não o id da linha do modo, que difere
-- por loja. Juntar pelo id quebrava lojas novas: as taxas da Lara
-- (código 2) nunca casavam com a linha do modo dela (id 5), e o
-- checkout ou barrava o pedido ou passava entrega grátis em silêncio.
SELECT 
	tet.codigo
    , tet.idtaxaentregatipo
    , te.idtaxaentrega
    , te.valor
    , te.distancia
    , te.tempominimo
    , te.tempomaximo
FROM 
	taxaentregatipo AS tet
    LEFT JOIN taxaentrega AS te ON te.idtaxaentregatipo = tet.codigo
		AND te.ativo = 1
		AND te.idempresa = @idempresa
WHERE
	tet.ativo = 1
	AND tet.idempresa = @idempresa

--END#obterTaxaEntregaAtiva#

--INIT#obterValorTaxaPorKm#

SELECT 
    idtaxaentrega,
	valor
FROM 
	taxaentrega
WHERE
    distancia >= @distancia
	AND idtaxaentregatipo = 2
    AND ativo = 1
    AND idempresa = @idempresa
ORDER BY
    distancia ASC
LIMIT 1

--END#obterValorTaxaPorKm#