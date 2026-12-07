--INIT#obterDados#

SELECT 
	nome
    , logotipo
FROM 
	empresa

--END#obterDados#

--INIT#obterDadosCompletos#

SELECT 
	nome
    , cep
    , endereco
    , numero
    , bairro
    , complemento
    , cidade
    , estado
    , logotipo
    , sobre
FROM 
	empresa

--END#obterDadosCompletos#

--INIT#removerImagem#

UPDATE empresa SET logotipo = NULL WHERE idempresa = @idempresa;

--END#removerImagem#

--INIT#adicionarImagem#

UPDATE empresa SET logotipo = @logotipo WHERE idempresa = @idempresa;

--END#adicionarImagem#

--INIT#salvarDadosSobre#

UPDATE empresa SET nome = @nome, sobre = @sobre WHERE idempresa = @idempresa;

--END#salvarDadosSobre#

--INIT#salvarDadosEndereco#

UPDATE empresa SET cep = @cep, endereco = @endereco, numero = @numero, bairro = @bairro, complemento = @complemento, cidade = @cidade, estado = @estado WHERE idempresa = @idempresa;

--END#salvarDadosEndereco#


--INIT#atualizarSenha#

UPDATE empresa SET senha = @senha WHERE idempresa = @idempresa;

--END#atualizarSenha#
