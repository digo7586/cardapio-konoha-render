--INIT#login#

SELECT idempresa, nome, email, senha, logotipo, ativo FROM empresa WHERE email = @email

--END#login#