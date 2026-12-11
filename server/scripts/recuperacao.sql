--INIT#buscarEmpresaPorEmail#

SELECT idempresa, nome, email FROM empresa WHERE email = @email

--END#buscarEmpresaPorEmail#

--INIT#contarPedidosRecentes#

SELECT COUNT(*) AS total FROM recuperacao_senha WHERE idempresa = @idempresa AND criado_em >= DATE_SUB(NOW(), INTERVAL 1 HOUR)

--END#contarPedidosRecentes#

--INIT#criarToken#

INSERT INTO recuperacao_senha (idempresa, token_hash, expira_em, usado) VALUES (@idempresa, @token_hash, DATE_ADD(NOW(), INTERVAL 1 HOUR), 0)

--END#criarToken#

--INIT#buscarTokenValido#

SELECT id, idempresa FROM recuperacao_senha WHERE token_hash = @token_hash AND usado = 0 AND expira_em > NOW()

--END#buscarTokenValido#

--INIT#marcarTokenUsado#

UPDATE recuperacao_senha SET usado = 1 WHERE id = @id AND idempresa = @idempresa

--END#marcarTokenUsado#
