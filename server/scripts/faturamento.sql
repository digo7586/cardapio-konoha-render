--INIT#filtrarFaturamento#

SELECT
	SUM(total) as total,
    DATE(datafinalizado) as filtro,
    COUNT(idpedido) as pedidos
FROM
	pedido
WHERE
	idpedidostatus = 5
    AND datafinalizado BETWEEN @datainicio AND @datafim
    @filtroCategoria AND idempresa = @idempresa
GROUP BY
	filtro
ORDER BY
	filtro ASC
    
--END#filtrarFaturamento#

--INIT#maisVendidos#

SELECT
    pi.idproduto
    , p.nome AS produto
    , SUM(pi.quantidade) AS quantidade
    , SUM(pi.quantidade * p.valor) AS total
FROM
    pedidoitem AS pi
    JOIN pedido AS pe ON pe.idpedido = pi.idpedido
        AND pe.idempresa = @idempresa
    JOIN produto AS p ON p.idproduto = pi.idproduto
        AND p.idempresa = @idempresa
WHERE
    pe.idpedidostatus = 5
    AND pe.datafinalizado BETWEEN @datainicio AND @datafim
    @filtroCategoria AND pe.idempresa = @idempresa
    AND pi.idempresa = @idempresa
GROUP BY
    pi.idproduto, p.nome
ORDER BY
    quantidade DESC, total DESC
LIMIT 10

--END#maisVendidos#