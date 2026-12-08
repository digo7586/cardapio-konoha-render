--INIT#obterFormasPagamentoAtivas#

SELECT
	idformapagamento ,
	nome
FROM 
	formapagamento
WHERE
	ativo = 1
	AND idempresa = @idempresa

--END#obterFormasPagamentoAtivas#


--INIT#obterTodasFormasPagamento#

SELECT
	*
FROM 
	formapagamento
WHERE
	idempresa = @idempresa

--END#obterTodasFormasPagamento#

--INIT#ativarFormaPagamento#

UPDATE 
	formapagamento
SET
    ativo = @ativo
WHERE
    idformapagamento = @idformapagamento
    AND idempresa = @idempresa
	

--END#ativarFormaPagamento#
