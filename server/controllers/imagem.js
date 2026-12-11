const AcessoDados = require('../db/acessodados.js');
const db = new AcessoDados();
const ReadCommandSql = require('../common/readCommandSql.js');
const readCommandSql = new ReadCommandSql();
const isolamento = require('../common/isolamentoLoja.js');

const mv = require('mv');
const fs = require('fs');
const path = require('path');

// Pastas onde as imagens podem ficar — nada fora delas pode ser
// lido, escrito ou apagado por aqui.
const PASTA_IMAGENS = path.resolve('server/public/images');
const PASTA_IMAGENS_EMPRESA = path.resolve('server/public/images/empresa');

// Só imagens, no máximo 5 MB por arquivo.
const EXTENSOES_IMAGEM = ['jpg', 'jpeg', 'png', 'webp'];
const TAMANHO_MAXIMO_IMAGEM = 5 * 1024 * 1024;

// Devolve o caminho absoluto de um arquivo dentro da pasta base, ou null
// se o nome for inválido / tentar sair da pasta (path traversal).
function caminhoSeguro(pastaBase, nomeArquivo) {
    if (typeof nomeArquivo !== 'string' || nomeArquivo.length === 0) {
        return null;
    }
    // Nome de arquivo não pode conter separador de pasta nem byte nulo.
    if (nomeArquivo.indexOf('/') !== -1 || nomeArquivo.indexOf('\\') !== -1 || nomeArquivo.indexOf('\0') !== -1) {
        return null;
    }
    var resolvido = path.resolve(pastaBase, nomeArquivo);
    if (resolvido !== pastaBase && resolvido.indexOf(pastaBase + path.sep) !== 0) {
        return null;
    }
    return resolvido;
}

function extensaoImagemValida(nomeArquivo) {
    var partes = String(nomeArquivo || '').split('.');
    var extensao = partes[partes.length - 1].toLowerCase();
    return EXTENSOES_IMAGEM.indexOf(extensao) !== -1 ? extensao : null;
}

// Arquivo de imagem compartilhado entre lojas (auditoria 2026-12-11,
// item 2): lojas com menu copiado usam os MESMOS nomes de arquivo.
// Antes de apagar do disco, conferir se outro registro ainda aponta
// para o nome — se apontar, o arquivo fica (só o vínculo no banco da
// loja que removeu é desfeito). Em dúvida (erro de banco), NÃO apaga.
async function imagemProdutoAindaReferenciada(imagem, idproduto, idempresa) {
    var ComandoSQL = await readCommandSql.retornaStringSql('obterReferenciaImagem', 'produto');
    var refs = await db.Query(ComandoSQL, {
        imagem: imagem,
        idproduto: idproduto || 0,
        idempresa: idempresa || 0
    });
    if (refs instanceof Error || !Array.isArray(refs)) return true;
    return refs.length > 0;
}

async function bannerAindaReferenciado(imagem, idempresa) {
    var ComandoSQL = await readCommandSql.retornaStringSql('obterReferenciaBanner', 'empresa');
    var refs = await db.Query(ComandoSQL, { banner: imagem, idempresa: idempresa });
    if (refs instanceof Error || !Array.isArray(refs)) return true;
    return refs.length > 0;
}

async function logotipoAindaReferenciado(imagem, idempresa) {
    var ComandoSQL = await readCommandSql.retornaStringSql('obterReferenciaLogotipo', 'empresa');
    var refs = await db.Query(ComandoSQL, { logotipo: imagem, idempresa: idempresa });
    if (refs instanceof Error || !Array.isArray(refs)) return true;
    return refs.length > 0;
}

function mvAsync(origem, destino, opcoes) {
    return new Promise((resolve, reject) => {
        mv(origem, destino, opcoes, (err) => {
            if (err) reject(err);
            else resolve();
        });
    });
}

const controllers = () => {

    // Remove a imagem do Produto da pasta
    const remove = async (req) => {

        try {

            const imagem = req.body.imagem

            var filePath = caminhoSeguro(PASTA_IMAGENS, imagem);
            if (!filePath) {
                return {
                    status: 'error',
                    message: 'Nome de imagem inválido.',
                }
            }

            // Outra loja (ou outro produto ativo) usa o mesmo nome de
            // arquivo? Então o arquivo NÃO é apagado.
            if (await imagemProdutoAindaReferenciada(imagem, 0, 0)) {
                return {
                    status: 'success',
                    message: 'Imagem mantida: outro produto ainda usa este arquivo.',
                    imagemMantida: true
                }
            }
            fs.unlinkSync(filePath);

            return {
                status: 'success',
                message: 'Imagem removida com sucesso!',
            }

        } catch (ex) {
            return {
                status: 'error',
                message: 'Falha ao remover imagem.',
            }
        }

    }

    // Copia a imagem do Produto na pasta (cria uma cópia)
    const copy = async (imagem, id) => {

        try {

            // obtem a imagem atual
            var origem = caminhoSeguro(PASTA_IMAGENS, imagem);
            var destino = caminhoSeguro(PASTA_IMAGENS, `${id}-${imagem}`);
            if (!origem || !destino) {
                return {
                    status: 'error',
                    message: 'Nome de imagem inválido.',
                }
            }

            var inStr = fs.createReadStream(origem);

            // cria um "modelo" da imagem, com o ID na frente (passado nos parâmetros)
            var outStr = fs.createWriteStream(destino);

            // aqui faz a cópia da imagem para o modelo, com o ID na frente (pra diferenciar)
            inStr.pipe(outStr);
            
            return {
                status: 'success',
                message: 'Imagem duplicada com sucesso!',
            }

        } catch (ex) {
            return {
                status: 'error',
                message: 'Falha ao duplicar imagem.',
            }
        }

    }

    // Faz o upload do Logotipo na pasta
    const uploadLogo = async (req) => {

        try {

            // obtem a empresa logada
            let _empresaId = isolamento.obterEmpresaId(req);
            if (!_empresaId) return isolamento.erroSemLoja();

            const imagem = req.files.image;

            if (!imagem || !imagem.name) {
                return {
                    status: 'error',
                    message: 'Nenhuma imagem enviada.',
                }
            }

            let name = imagem.name.split('.');
            const extension = extensaoImagemValida(imagem.name);

            if (!extension) {
                return {
                    status: 'error',
                    message: 'Formato de imagem inválido. Envie JPG, PNG ou WEBP.',
                }
            }

            if (typeof imagem.size === 'number' && imagem.size > TAMANHO_MAXIMO_IMAGEM) {
                return {
                    status: 'error',
                    message: 'Imagem muito grande. O tamanho máximo é 5 MB.',
                }
            }

            // Nome único por loja (Marco 5, multi-loja): prefixo com o id
            // da empresa. Antes, duas lojas enviando "logo.png" se
            // sobrescreviam na mesma pasta. A logo atual da Konoha
            // ("logo.png", sem prefixo) continua funcionando: o banco segue
            // apontando para o nome antigo e o arquivo fica no disco; só o
            // PRÓXIMO upload passa a gravar com prefixo (ex.: "1-logo.png").
            // Renomear o arquivo atual é migração manual — ver o relatório
            // do Marco 5 (não aplicado aqui).
            var base = name[0];
            // Evita "1-1-logo.png" se o arquivo já vier com o prefixo.
            if (base.indexOf(_empresaId + '-') !== 0) base = _empresaId + '-' + base;
            const nomeArquivo = `${base}.${extension}`;
            const new_path = caminhoSeguro(PASTA_IMAGENS_EMPRESA, nomeArquivo);

            if (!new_path) {
                return {
                    status: 'error',
                    message: 'Nome de imagem inválido.',
                }
            }

            // Aguarda o arquivo ser salvo antes de atualizar o banco.
            await mvAsync(imagem.path, new_path, {
                mkdirp: true // se não exisir, cria o diretorio
            });

            var ComandoSQL = await readCommandSql.retornaStringSql('adicionarImagem', 'empresa');
            await db.Query(ComandoSQL, { idempresa: _empresaId, logotipo: nomeArquivo });

            return {
                status: 'success',
                message: 'Imagem atualizada com sucesso!',
                logotipo: nomeArquivo
            }

        } catch (ex) {
            console.log(ex)
            return {
                status: 'error',
                message: 'Falha ao salvar imagem.',
            }
        }

    }

    // Remove o Logotipo da pasta
    const removeLogo = async (req) => {

        try {

            // obtem a empresa logada
            let _empresaId = isolamento.obterEmpresaId(req);
            if (!_empresaId) return isolamento.erroSemLoja();

            const imagem = req.body.imagem

            // Só apaga o arquivo que está gravado como logotipo DA LOJA.
            // Sem esta checagem, qualquer admin apagaria o arquivo do
            // logotipo de outra loja informando o nome dele no corpo —
            // o UPDATE do banco já era por idempresa, mas o unlink não.
            var ComandoSQLAtual = await readCommandSql.retornaStringSql('obterLogotipo', 'empresa');
            var dadosAtuais = await db.Query(ComandoSQLAtual, { idempresa: _empresaId });
            var logotipoAtual = dadosAtuais && dadosAtuais[0] ? dadosAtuais[0].logotipo : null;
            if (!imagem || !logotipoAtual || imagem !== logotipoAtual) {
                return isolamento.erroSemPermissao();
            }

            var filePath = caminhoSeguro(PASTA_IMAGENS_EMPRESA, imagem);
            if (!filePath) {
                return {
                    status: 'error',
                    message: 'Nome de imagem inválido.',
                }
            }
            // Outra loja com o mesmo nome de logotipo: mantém o
            // arquivo, desfaz só o vínculo desta loja (UPDATE abaixo).
            var manterArquivo = await logotipoAindaReferenciado(imagem, _empresaId);
            if (!manterArquivo) {
                fs.unlinkSync(filePath);
            }

            var ComandoSQL = await readCommandSql.retornaStringSql('removerImagem', 'empresa');
            await db.Query(ComandoSQL, { idempresa: _empresaId });

            return {
                status: 'success',
                message: 'Imagem removida com sucesso!',
            }

        } catch (ex) {
            console.log('ex', ex)
            return {
                status: 'error',
                message: 'Falha ao remover imagem.',
            }
        }

    }


    // Faz o upload do Banner (capa do cardápio) da loja logada.
    // Mesmo mecanismo/validações do logotipo; nome de arquivo único
    // por loja e por envio ("<idempresa>-banner-<timestamp>.<ext>"),
    // para nunca colidir com banner/logo de outra loja nem com fotos
    // copiadas entre lojas. Trocar o banner apaga o arquivo antigo
    // só se nenhuma outra loja o referencia (banner ou logotipo).
    const uploadBanner = async (req) => {

        try {

            let _empresaId = isolamento.obterEmpresaId(req);
            if (!_empresaId) return isolamento.erroSemLoja();

            const imagem = req.files && req.files.image;

            if (!imagem || !imagem.name) {
                return { status: 'error', message: 'Nenhuma imagem enviada.' }
            }

            const extension = extensaoImagemValida(imagem.name);
            if (!extension) {
                return { status: 'error', message: 'Formato de imagem inválido. Envie JPG, PNG ou WEBP.' }
            }

            if (typeof imagem.size === 'number' && imagem.size > TAMANHO_MAXIMO_IMAGEM) {
                return { status: 'error', message: 'Imagem muito grande. O tamanho máximo é 5 MB.' }
            }

            // Banner atual (para limpar o arquivo antigo depois).
            var ComandoSQLAtual = await readCommandSql.retornaStringSql('obterBanner', 'empresa');
            var dadosAtuais = await db.Query(ComandoSQLAtual, { idempresa: _empresaId });
            var bannerAnterior = dadosAtuais && dadosAtuais[0] ? dadosAtuais[0].banner : null;

            const nomeArquivo = `${_empresaId}-banner-${new Date().valueOf()}.${extension}`;
            const new_path = caminhoSeguro(PASTA_IMAGENS_EMPRESA, nomeArquivo);
            if (!new_path) {
                return { status: 'error', message: 'Nome de imagem inválido.' }
            }

            await mvAsync(imagem.path, new_path, { mkdirp: true });

            var ComandoSQL = await readCommandSql.retornaStringSql('adicionarBanner', 'empresa');
            var resultado = await db.Query(ComandoSQL, { idempresa: _empresaId, banner: nomeArquivo });
            if (isolamento.escritaFalhou(resultado)) {
                return { status: 'error', message: 'Falha ao salvar imagem.' }
            }

            if (bannerAnterior && bannerAnterior !== nomeArquivo) {
                var caminhoAnterior = caminhoSeguro(PASTA_IMAGENS_EMPRESA, bannerAnterior);
                if (caminhoAnterior && !(await bannerAindaReferenciado(bannerAnterior, _empresaId))) {
                    try { fs.unlinkSync(caminhoAnterior); } catch (e) { /* arquivo já não existe */ }
                }
            }

            return {
                status: 'success',
                message: 'Banner atualizado com sucesso!',
                banner: nomeArquivo
            }

        } catch (ex) {
            console.log(ex)
            return { status: 'error', message: 'Falha ao salvar imagem.' }
        }

    }

    // Remove o Banner da loja logada (volta à foto padrão de comida).
    // Só apaga o arquivo que está gravado como banner DA LOJA — mesmo
    // isolamento do removeLogo.
    const removeBanner = async (req) => {

        try {

            let _empresaId = isolamento.obterEmpresaId(req);
            if (!_empresaId) return isolamento.erroSemLoja();

            const imagem = req.body && req.body.imagem

            var ComandoSQLAtual = await readCommandSql.retornaStringSql('obterBanner', 'empresa');
            var dadosAtuais = await db.Query(ComandoSQLAtual, { idempresa: _empresaId });
            var bannerAtual = dadosAtuais && dadosAtuais[0] ? dadosAtuais[0].banner : null;
            if (!imagem || !bannerAtual || imagem !== bannerAtual) {
                return isolamento.erroSemPermissao();
            }

            var filePath = caminhoSeguro(PASTA_IMAGENS_EMPRESA, imagem);
            if (!filePath) {
                return { status: 'error', message: 'Nome de imagem inválido.' }
            }
            var manterArquivo = await bannerAindaReferenciado(imagem, _empresaId);
            if (!manterArquivo) {
                try { fs.unlinkSync(filePath); } catch (e) { /* arquivo já não existe */ }
            }

            var ComandoSQL = await readCommandSql.retornaStringSql('removerBanner', 'empresa');
            await db.Query(ComandoSQL, { idempresa: _empresaId });

            return {
                status: 'success',
                message: 'Banner removido com sucesso!',
            }

        } catch (ex) {
            console.log('ex', ex)
            return { status: 'error', message: 'Falha ao remover imagem.' }
        }

    }

    // Faz o upload da Imagem do produto na pasta
    const uploadImagemProduto = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            const idproduto = req.params.idproduto;
            const imagem = req.files.image;

            if (!imagem || !imagem.name) {
                return {
                    status: 'error',
                    message: 'Nenhuma imagem enviada.',
                }
            }

            const idImagemNovo = new Date().valueOf();

            let name = imagem?.name?.split('.');
            const extension = extensaoImagemValida(imagem.name);

            if (!extension) {
                return {
                    status: 'error',
                    message: 'Formato de imagem inválido. Envie JPG, PNG ou WEBP.',
                }
            }

            if (typeof imagem.size === 'number' && imagem.size > TAMANHO_MAXIMO_IMAGEM) {
                return {
                    status: 'error',
                    message: 'Imagem muito grande. O tamanho máximo é 5 MB.',
                }
            }

            // Checa a posse do produto ANTES de mover o arquivo.
            var ComandoSQLPosse = await readCommandSql.retornaStringSql('obterPorId', 'produto');
            var produtoDono = await db.Query(ComandoSQLPosse, { idproduto: idproduto, idempresa: empresaId });
            if (!produtoDono || produtoDono.length === 0) {
                return isolamento.erroSemPermissao();
            }

            // nova imagem
            const nomeArquivo = `${idImagemNovo}-${name[0]}.${extension}`;
            const new_path = caminhoSeguro(PASTA_IMAGENS, nomeArquivo);

            if (!new_path) {
                return {
                    status: 'error',
                    message: 'Nome de imagem inválido.',
                }
            }

            // Aguarda o arquivo ser salvo antes de atualizar o banco.
            await mvAsync(imagem.path, new_path, {
                mkdirp: true // se não exisir, cria o diretorio
            });

            var ComandoSQL = await readCommandSql.retornaStringSql('adicionarImagemProduto', 'produto');
            var resultadoImagem = await db.Query(ComandoSQL, { idproduto: idproduto, imagem: nomeArquivo, idempresa: empresaId });
            if (isolamento.escritaFalhou(resultadoImagem)) {
                return { status: 'error', message: 'Falha ao salvar imagem.' };
            }

            return {
                status: 'success',
                message: 'Imagem atualizada com sucesso!',
            }

        } catch (ex) {
            console.log(ex)
            return {
                status: 'error',
                message: 'Falha ao salvar imagem.',
            }
        }

    }

    // Remove o Logotipo da pasta
    const removeImagemProduto = async (req) => {

        try {

            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();

            // obtem o produto pelo id
            var idproduto = req.body.idproduto;

            var ComandoSQL = await readCommandSql.retornaStringSql('obterPorId', 'produto');
            var dados_produto = await db.Query(ComandoSQL, { idproduto: idproduto, idempresa: empresaId });

            if (!dados_produto || dados_produto.length === 0) {
                return isolamento.erroSemPermissao();
            }

            if (!dados_produto[0].imagem) {
                return {
                    status: 'error',
                    message: 'Produto sem imagem para remover.',
                }
            }

            var filePath = caminhoSeguro(PASTA_IMAGENS, dados_produto[0].imagem);
            if (!filePath) {
                return {
                    status: 'error',
                    message: 'Nome de imagem inválido.',
                }
            }
            // Mesmo nome usado por outro produto/loja: mantém o
            // arquivo e desfaz só o vínculo deste produto.
            var manterArquivo = await imagemProdutoAindaReferenciada(dados_produto[0].imagem, idproduto, empresaId);
            if (!manterArquivo) {
                fs.unlinkSync(filePath);
            }

            var ComandoSQL = await readCommandSql.retornaStringSql('removerImagemProduto', 'produto');
            await db.Query(ComandoSQL, { idproduto: idproduto, idempresa: empresaId });

            return {
                status: 'success',
                message: 'Imagem removida com sucesso!',
            }

        } catch (ex) {
            console.log('ex', ex)
            return {
                status: 'error',
                message: 'Falha ao remover imagem.',
            }
        }

    }


    return Object.create({
        remove,
        copy,
        uploadLogo,
        removeLogo,
        uploadBanner,
        removeBanner,
        uploadImagemProduto,
        removeImagemProduto
    })

}

module.exports = Object.assign({ controllers })
