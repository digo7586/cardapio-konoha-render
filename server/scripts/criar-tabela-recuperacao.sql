-- Tabela de tokens de recuperação de senha do painel admin.
-- Executar UMA VEZ no MySQL de produção (aba Data do serviço MySQL
-- no painel do Railway). O aplicativo NÃO cria a tabela sozinho:
-- o código só lê e grava nela depois que ela existir.
--
-- Como funciona:
-- - /recuperar-senha gera um token aleatório e grava SÓ o SHA256 dele
--   aqui (o token em texto claro só existe dentro do e-mail enviado).
-- - O token vale 1 hora (expira_em) e só pode ser usado 1 vez (usado).
-- - /redefinir-senha valida o token, troca a senha e marca usado = 1.

CREATE TABLE IF NOT EXISTS `recuperacao_senha` (
  `id` int NOT NULL AUTO_INCREMENT,
  `idempresa` int NOT NULL,
  `token_hash` char(64) NOT NULL,
  `expira_em` datetime NOT NULL,
  `usado` tinyint(1) NOT NULL DEFAULT 0,
  `criado_em` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_recuperacao_token` (`token_hash`),
  KEY `idx_recuperacao_empresa` (`idempresa`, `criado_em`),
  CONSTRAINT `fk_recuperacao_empresa` FOREIGN KEY (`idempresa`) REFERENCES `empresa` (`idempresa`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
