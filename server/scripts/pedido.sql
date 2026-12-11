--INIT#salvarPedido#

INSERT INTO
    pedido
(idpedidostatus, idtipoentrega, idtaxaentrega, idformapagamento, troco, total, cep, endereco, numero, bairro, complemento, cidade, estado, nomecliente, telefonecliente, datacadastro, idempresa, codigo_retirada)
    VALUES
(@idpedidostatus, @idtipoentrega, @idtaxaentrega, @idformapagamento, @troco, @total, @cep, @endereco, @numero, @bairro, @complemento, @cidade, @estado, @nomecliente, @telefonecliente, @datacadastro, @idempresa, @codigo_retirada)

--END#salvarPedido#


--INIT#salvarPedidoItem#

INSERT INTO
    pedidoitem
(idpedido, idproduto, quantidade, observacao, idempresa)
    VALUES
(@idpedido, @idproduto, @quantidade, @observacao, @idempresa)

--END#salvarPedidoItem#


--INIT#salvarPedidoItemOpcional#

INSERT INTO
    pedidoitemopcional
(idpedidoitem, idopcionalitem, idempresa)
    VALUES
(@idpedidoitem, @idopcionalitem, @idempresa)

--END#salvarPedidoItemOpcional#


--INIT#obterPedidoPorId#

SELECT
    p.idpedido
    , p.idpedidostatus
    , ps.descricao AS pedidostatus
    , p.idtipoentrega
    , p.idtaxaentrega
    , p.idformapagamento
    , fa.nome AS formapagamento
    , p.troco
    , p.total
    , p.cep
    , p.endereco
    , p.numero
    , p.bairro
    , p.complemento
    , p.cidade
    , p.estado
    , p.nomecliente
    , p.telefonecliente
    , p.datacadastro
    , p.idempresa
    , p.codigo_retirada
    , te.valor AS taxaentrega
    , te.tempominimo AS entregatempominimo
    , te.tempomaximo AS entregatempomaximo
FROM
    pedido AS p
    JOIN pedidostatus AS ps ON ps.idpedidostatus = p.idpedidostatus
    JOIN formapagamento AS fa ON fa.idformapagamento = p.idformapagamento
        AND fa.idempresa = p.idempresa
    LEFT JOIN taxaentrega AS te ON te.idtaxaentrega = p.idtaxaentrega
        AND te.idempresa = p.idempresa
WHERE
    idpedido = @idpedido

--END#obterPedidoPorId#

--INIT#obterPedidosPorTelefone#

SELECT
    p.idpedido
    , p.idpedidostatus
    , ps.descricao AS pedidostatus
    , p.idtipoentrega
    , p.total
    , p.nomecliente
    , p.telefonecliente
    , p.datacadastro
    , p.codigo_retirada
FROM
    pedido AS p
    JOIN pedidostatus AS ps ON ps.idpedidostatus = p.idpedidostatus
WHERE
    p.idempresa = @idempresa
    AND REGEXP_REPLACE(p.telefonecliente, '[^0-9]', '') = @telefone
ORDER BY
    p.idpedido DESC
LIMIT 5

--END#obterPedidosPorTelefone#

--INIT#obterPedidoPorStatus#

SELECT
	p.idpedido
    , p.idpedidostatus
    , p.idtipoentrega
    , p.idformapagamento
    , p.nomecliente
    , p.datacadastro
    , p.datafinalizado
    , p.total
    , p.troco
    , p.codigo_retirada
FROM
	pedido AS p
WHERE
	p.idpedidostatus = @idpedidostatus
    AND p.idempresa = @idempresa
    ORDER BY
    p.idpedido DESC

--END#obterPedidoPorStatus#


--INIT#obterCodigosRetiradaAbertos#

SELECT codigo_retirada FROM pedido WHERE idempresa = @idempresa AND codigo_retirada IS NOT NULL AND idpedidostatus NOT IN (5, 6)

--END#obterCodigosRetiradaAbertos#


--INIT#obterTotaisPedidos#

SELECT
	SUM(CASE WHEN idpedidostatus = 1 THEN 1 ELSE 0 END) AS `pendente`,
    SUM(CASE WHEN idpedidostatus = 2 THEN 1 ELSE 0 END) AS `aceito`,
    SUM(CASE WHEN idpedidostatus = 3 THEN 1 ELSE 0 END) AS `preparo`,
    SUM(CASE WHEN idpedidostatus = 4 THEN 1 ELSE 0 END) AS `entrega`
FROM
	pedido
WHERE
    idpedidostatus <> 5
    AND idpedidostatus <> 6
    AND idempresa = @idempresa;

--END#obterTotaisPedidos#


--INIT#obterItensPedido#

SELECT 
	 pi.idpedidoitem
	 , pi.quantidade
     , pi.observacao
     , p.nome
     , p.valor
     , op.idopcionalitem
     , op.nome as nomeopcional
     , op.valor as valoropcional
FROM 
	pedidoitem AS pi
	JOIN produto AS p ON p.idproduto = pi.idproduto
		AND p.idempresa = @idempresa
    LEFT JOIN pedidoitemopcional AS po ON po.idpedidoitem = pi.idpedidoitem
		AND po.idempresa = @idempresa
    LEFT JOIN opcionalitem AS op ON op.idopcionalitem = po.idopcionalitem
		AND op.idempresa = @idempresa
WHERE
	pi.idpedido = @idpedido
	AND pi.idempresa = @idempresa

--END#obterItensPedido#


--INIT#atualizarStatusPedido#

UPDATE pedido
SET idpedidostatus = @idpedidostatus
WHERE idpedido = @idpedido AND idempresa = @idempresa

--END#atualizarStatusPedido#


--INIT#atualizarStatusPedidoFinalizado#

UPDATE pedido
SET idpedidostatus = @idpedidostatus, datafinalizado = CURRENT_TIMESTAMP()
WHERE idpedido = @idpedido AND idempresa = @idempresa

--END#atualizarStatusPedidoFinalizado#


--INIT#historicoPedidos#

SELECT
	p.idpedido
    , p.nomecliente
    , te.nome as tipoentrega
    , fp.nome as formapagamento
    , p.datacadastro
    , ps.idpedidostatus
    , ps.descricao as pedidostatus
    , p.total
FROM
	pedido AS p
    JOIN pedidostatus AS ps ON ps.idpedidostatus = p.idpedidostatus
    JOIN tipoentrega AS te ON te.idtipoentrega = p.idtipoentrega
    JOIN formapagamento AS fp ON fp.idformapagamento = p.idformapagamento
        AND fp.idempresa = p.idempresa
WHERE
    p.datacadastro BETWEEN @datainicio AND @datafim
    AND p.idempresa = @idempresa
ORDER BY
	p.idpedido DESC

--END#historicoPedidos#


