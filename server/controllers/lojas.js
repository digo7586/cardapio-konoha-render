// Gestão de lojas — MARCO 4 (aba "Lojas", super-admin).
// Só o super-admin (admin da empresa 1, Konoha) usa estes endpoints:
// listar todas as empresas, criar uma loja nova e bloquear/desbloquear.
// Regra dura (Marco 2 §1.5): estes endpoints NÃO dão acesso a dados
// operacionais de outras lojas (produtos, pedidos, faturamento) — só à
// gestão de empresas. Qualquer outro admin recebe 403 e nada é executado.
const AcessoDados = require('../db/acessodados.js');
const db = new AcessoDados();
const ReadCommandSql = require('../common/readCommandSql.js');
const readCommandSql = new ReadCommandSql();
const isolamento = require('../common/isolamentoLoja.js');
const UsuarioTokenAcesso = require('../common/protecaoAcesso');
const bcrypt = require('bcrypt');

const SALT_ROUNDS = 12;

// Horário padrão da loja nova: igual ao provisório da Konoha
// (todos os dias, 08:00–22:00, um só período). A loja ajusta depois
// na aba Empresa > Horário de funcionamento.
const HORARIO_PADRAO = {
    diainicio: 0,
    diafim: 6,
    iniciohorarioum: '08:00',
    fimhorarioum: '22:00',
    iniciohorariodois: null,
    fimhorariodois: null
};

// Slugs que colidiriam com rotas/páginas do app e nunca podem ser
// endereço de loja. Lista derivada de SEGMENTOS_RESERVADOS_LOJA
// (server/server.js) + prefixos de todas as rotas de server/routes/
// + pastas do client/ — loja com um destes slugs teria a vitrine
// inacessível (a rota da API/estática vence o /<slug>). 'konoha' não
// está aqui: ele já existe (empresa 1) e é barrado pela unicidade.
// Ao criar rota/pasta nova na raiz, acrescentar aqui E em server.js.
const SLUGS_RESERVADOS = [
    'painel', 'api', 'public', 'login', 'admin', 'lojas', 'check',
    'categoria', 'produto', 'empresa', 'pedido', 'entrega',
    'formapagamento', 'opcional', 'recuperacao', 'faturamento',
    'horario', 'taxaentrega', 'taxaentregatipo', 'imagem', 'image',
    'css', 'js', 'img', 'fonts', 'recuperar-senha', 'redefinir-senha',
    'privacidade', 'termos'
];

// Gera o slug (endereço /<slug>) a partir do nome: minúsculas, sem
// acentos, sem espaços — só letras, números e hífen.
function gerarSlug(nome) {
    var slug = String(nome || '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .replace(/-{2,}/g, '-');
    return slug;
}

function slugValido(slug) {
    return typeof slug === 'string'
        && slug.length >= 2 && slug.length <= 100
        && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)
        && SLUGS_RESERVADOS.indexOf(slug) === -1;
}

function soDigitos(valor) {
    return String(valor || '').replace(/\D/g, '');
}

function erroSuperAdmin() {
    return { status: 'error', message: 'Acesso restrito ao super-admin.', httpStatus: 403 };
}

// Portão de todos os endpoints de gestão: token válido E super-admin.
// Devolve o erro a retornar, ou null quando pode prosseguir.
function exigirSuperAdmin(req) {
    var empresaId = isolamento.obterEmpresaId(req);
    if (!empresaId) return isolamento.erroSemLoja();
    if (!isolamento.ehSuperAdmin(req)) return erroSuperAdmin();
    return null;
}

const controllers = () => {

    // Perfil do admin logado (qualquer admin): o frontend usa
    // ehSuperAdmin para mostrar/esconder o link "Lojas" no menu.
    const obterPerfil = async (req) => {
        try {
            var empresaId = isolamento.obterEmpresaId(req);
            if (!empresaId) return isolamento.erroSemLoja();
            var payload = req.tokenPayload || {};
            return {
                status: 'success',
                data: {
                    nome: payload.Nome || null,
                    email: payload.Email || null,
                    idempresa: empresaId,
                    ehSuperAdmin: isolamento.ehSuperAdmin(req)
                }
            };
        } catch (ex) {
            console.log(ex);
            return { status: 'error', message: 'Falha ao obter o perfil.' };
        }
    };

    // Lista todas as lojas (ativas e bloqueadas) para o super-admin.
    const listarLojas = async (req) => {
        try {
            var bloqueio = exigirSuperAdmin(req);
            if (bloqueio) return bloqueio;

            var ComandoSQL = await readCommandSql.retornaStringSql('listarEmpresas', 'empresa');
            var result = await db.Query(ComandoSQL, {});

            return { status: 'success', data: result };
        } catch (ex) {
            console.log(ex);
            return { status: 'error', message: 'Falha ao listar as lojas.' };
        }
    };

    // Cria uma loja nova: empresa + senha em bcrypt + seeds
    // (horário padrão, modos de taxa e formas de pagamento copiados da
    // Konoha). A loja nova já consegue fazer login com o e-mail/senha
    // definidos — o login existente lê a tabela empresa.
    const criarLoja = async (req) => {
        try {
            var bloqueio = exigirSuperAdmin(req);
            if (bloqueio) return bloqueio;

            var body = req.body || {};

            var nome = String(body.nome || '').trim();
            var email = String(body.email || '').trim().toLowerCase();
            var senha = String(body.senha || '');
            var whatsapp = soDigitos(body.whatsapp);
            var sobre = String(body.sobre || '').trim() || null;
            var cep = soDigitos(body.cep);
            var endereco = String(body.endereco || '').trim();
            var numero = String(body.numero || '').trim();
            var bairro = String(body.bairro || '').trim();
            var complemento = String(body.complemento || '').trim() || null;
            var cidade = String(body.cidade || '').trim();
            var estado = String(body.estado || '').trim().toUpperCase();
            var logotipo = String(body.logotipo || '').trim() || null;

            if (nome.length < 2) {
                return { status: 'error', message: 'Informe o nome da loja.' };
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                return { status: 'error', message: 'Informe um e-mail válido.' };
            }
            if (senha.length < 6) {
                return { status: 'error', message: 'A senha precisa ter pelo menos 6 caracteres.' };
            }
            if (whatsapp.length < 10 || whatsapp.length > 15) {
                return { status: 'error', message: 'Informe o WhatsApp da loja (só números, com DDD).' };
            }
            if (cep.length !== 8) {
                return { status: 'error', message: 'Informe o CEP (8 números).' };
            }
            if (!endereco || !numero || !bairro || !cidade) {
                return { status: 'error', message: 'Preencha o endereço completo da loja.' };
            }
            if (!/^[A-Z]{2}$/.test(estado)) {
                return { status: 'error', message: 'Informe a UF (2 letras).' };
            }

            // Slug: usa o informado (se houver) ou gera a partir do nome.
            var slug = gerarSlug(body.slug ? body.slug : nome);
            if (!slugValido(slug)) {
                return { status: 'error', message: 'Não foi possível gerar um endereço válido para a loja. Ajuste o nome ou informe outro endereço (só letras, números e hífen).' };
            }

            // Unicidade do slug (o endereço /<slug> identifica uma loja
            // só) — incluindo loja BLOQUEADA: reutilizar o slug dela
            // geraria duas lojas com o mesmo endereço ao desbloquear.
            var sqlSlug = await readCommandSql.retornaStringSql('obterPorSlugQualquer', 'empresa');
            var porSlug = await db.Query(sqlSlug, { slug: slug });
            if (porSlug && porSlug.length > 0) {
                return { status: 'error', message: 'Já existe uma loja com este endereço (/' + slug + '). Escolha outro.' };
            }

            // Unicidade do e-mail (o login é por e-mail).
            var sqlEmail = await readCommandSql.retornaStringSql('obterEmpresaPorEmail', 'empresa');
            var porEmail = await db.Query(sqlEmail, { email: email });
            if (porEmail && porEmail.length > 0) {
                return { status: 'error', message: 'Já existe uma loja com este e-mail.' };
            }

            // A senha NUNCA vai em texto claro para o banco.
            var senhaHash = await bcrypt.hash(senha, SALT_ROUNDS);

            var sqlCriar = await readCommandSql.retornaStringSql('criarEmpresa', 'empresa');
            var criado = await db.Query(sqlCriar, {
                nome: nome,
                email: email,
                senha: senhaHash,
                slug: slug,
                whatsapp: whatsapp,
                logotipo: logotipo,
                sobre: sobre,
                cep: cep,
                endereco: endereco,
                numero: numero,
                bairro: bairro,
                complemento: complemento,
                cidade: cidade,
                estado: estado
            });

            var novaEmpresaId = isolamento.obterInsertId(criado);
            if (!novaEmpresaId) {
                return { status: 'error', message: 'Falha ao criar a loja. Tente novamente.' };
            }

            // Seeds da loja nova. Sem eles a loja nasce quebrada: sem
            // horário ela aparece como fechada, sem formas de pagamento
            // nenhum pedido passa (salvarPedido valida a forma) e sem os
            // modos de taxa a aba de taxas fica vazia. Os avisos voltam
            // na resposta em vez de desfazer a criação — não há
            // transação neste acesso a dados. Se um seed falhar, a loja
            // já existe (o slug/e-mail passam a existir) e o acerto é
            // manual: pela aba Empresa/Configurações da própria loja,
            // ou por SQL direto no banco.
            var avisos = [];

            try {
                var sqlHorario = await readCommandSql.retornaStringSql('salvarHorario', 'horario');
                await db.Query(sqlHorario, Object.assign({ idempresa: novaEmpresaId }, HORARIO_PADRAO));
            } catch (ex) {
                console.log('[lojas] falha ao semear horário da loja ' + novaEmpresaId + ':', ex && ex.message);
                avisos.push('horário padrão não foi criado — ajuste na aba Empresa > Horário.');
            }

            try {
                var sqlTaxa = await readCommandSql.retornaStringSql('semearTaxaEntregaTipo', 'empresa');
                await db.Query(sqlTaxa, { idempresa: novaEmpresaId });
            } catch (ex) {
                console.log('[lojas] falha ao semear taxas da loja ' + novaEmpresaId + ':', ex && ex.message);
                avisos.push('modos de taxa não foram criados — a loja nasce sem taxa de entrega.');
            }

            try {
                var sqlForma = await readCommandSql.retornaStringSql('semearFormaPagamento', 'empresa');
                await db.Query(sqlForma, { idempresa: novaEmpresaId });
            } catch (ex) {
                console.log('[lojas] falha ao semear formas de pagamento da loja ' + novaEmpresaId + ':', ex && ex.message);
                avisos.push('formas de pagamento não foram criadas — nenhum pedido será aceito até configurá-las.');
            }

            return {
                status: 'success',
                message: avisos.length > 0
                    ? 'Loja criada, mas com pendências: ' + avisos.join(' ')
                    : 'Loja criada com sucesso!',
                data: { idempresa: novaEmpresaId, nome: nome, slug: slug, url: '/' + slug },
                avisos: avisos
            };
        } catch (ex) {
            console.log(ex);
            return { status: 'error', message: 'Falha ao criar a loja. Tente novamente.' };
        }
    };

    // Liga/desliga o flag ativo da empresa. Loja bloqueada (ativo = 0):
    // some do cardápio público, não aceita pedidos, não faz login e o
    // token já emitido é recusado nas rotas do painel
    // (protecaoAcesso.verificaLojaAtiva); continua listada aqui, com
    // o botão Desbloquear.
    async function alterarAtivo(req, ativo, verbo) {
        try {
            var bloqueio = exigirSuperAdmin(req);
            if (bloqueio) return bloqueio;

            var idempresa = Number(req.params && req.params.id);
            if (!Number.isInteger(idempresa) || idempresa <= 0) {
                return { status: 'error', message: 'Loja inválida.' };
            }

            var sqlObter = await readCommandSql.retornaStringSql('obterEmpresaPorId', 'empresa');
            var loja = await db.Query(sqlObter, { idempresa: idempresa });
            if (!loja || loja.length === 0) {
                return { status: 'error', message: 'Loja não encontrada.' };
            }

            // A Konoha (empresa 1) é a loja do super-admin e está LIVE:
            // nunca pode ser bloqueada. (Desbloquear a 1 é permitido —
            // é o caminho de volta caso o flag seja zerado por engano.)
            if (ativo === 0 && idempresa === isolamento.EMPRESA_SUPER_ADMIN) {
                return { status: 'error', message: 'A loja Konoha não pode ser bloqueada.' };
            }

            if (Number(loja[0].ativo) === ativo) {
                return { status: 'success', message: 'A loja ' + loja[0].nome + ' já estava ' + (ativo === 0 ? 'bloqueada.' : 'desbloqueada.') };
            }

            var sqlAlterar = await readCommandSql.retornaStringSql('alterarAtivoEmpresa', 'empresa');
            var resultado = await db.Query(sqlAlterar, { ativo: ativo, idempresa: idempresa });
            if (isolamento.escritaFalhou(resultado)) {
                return { status: 'error', message: 'Falha ao ' + verbo + ' a loja. Tente novamente.' };
            }
            // Bloqueio/desbloqueio vale na hora para o token já emitido.
            UsuarioTokenAcesso.invalidarCacheEmpresa(idempresa);

            return { status: 'success', message: 'Loja ' + loja[0].nome + ' ' + (ativo === 0 ? 'bloqueada.' : 'desbloqueada.') };
        } catch (ex) {
            console.log(ex);
            return { status: 'error', message: 'Falha ao ' + verbo + ' a loja. Tente novamente.' };
        }
    }

    const bloquearLoja = async (req) => alterarAtivo(req, 0, 'bloquear');
    const desbloquearLoja = async (req) => alterarAtivo(req, 1, 'desbloquear');

    // Exclui a loja PARA SEMPRE: apaga as linhas dependentes em todas
    // as tabelas com idempresa (pedidos e itens, produtos e opcionais,
    // categorias, taxas, formas de pagamento, horários e tokens de
    // recuperação de senha) e por último a linha em empresa. A Konoha
    // (empresa 1) nunca pode ser excluída. Sem transação neste acesso
    // a dados: se um passo falhar, a empresa continua existindo e dá
    // para tentar de novo — os DELETEs já feitos são no-op na segunda
    // vez (a operação é idempotente). A exclusão NÃO apaga os arquivos
    // de imagem da loja/produtos no disco (uploads efêmeros).
    const excluirLoja = async (req) => {
        try {
            var bloqueio = exigirSuperAdmin(req);
            if (bloqueio) return bloqueio;

            var idempresa = Number(req.params && req.params.id);
            if (!Number.isInteger(idempresa) || idempresa <= 0) {
                return { status: 'error', message: 'Loja inválida.' };
            }

            // A Konoha (empresa 1) é a loja do super-admin e está LIVE:
            // nunca pode ser excluída.
            if (idempresa === isolamento.EMPRESA_SUPER_ADMIN) {
                return { status: 'error', message: 'A loja Konoha não pode ser excluída.' };
            }

            var sqlObter = await readCommandSql.retornaStringSql('obterEmpresaPorId', 'empresa');
            var loja = await db.Query(sqlObter, { idempresa: idempresa });
            if (!loja || loja.length === 0) {
                return { status: 'error', message: 'Loja não encontrada.' };
            }
            var nomeLoja = loja[0].nome;

            // Dependentes, filhos primeiro: itens de pedido e de
            // opcional antes de pedido/opcional/produto; a empresa por
            // último (recuperacao_senha tem FK para empresa).
            var dependentes = [
                { chave: 'excluirPedidoItemOpcional', arquivo: 'empresa', tabela: 'pedidoitemopcional' },
                { chave: 'excluirPedidoItem', arquivo: 'empresa', tabela: 'pedidoitem' },
                { chave: 'excluirPedido', arquivo: 'empresa', tabela: 'pedido' },
                { chave: 'excluirProdutoOpcional', arquivo: 'empresa', tabela: 'produtoopcional' },
                { chave: 'excluirOpcionalItem', arquivo: 'empresa', tabela: 'opcionalitem' },
                { chave: 'excluirOpcional', arquivo: 'empresa', tabela: 'opcional' },
                { chave: 'excluirProduto', arquivo: 'empresa', tabela: 'produto' },
                { chave: 'excluirCategoria', arquivo: 'empresa', tabela: 'categoria' },
                { chave: 'excluirTipoEntrega', arquivo: 'empresa', tabela: 'tipoentrega' },
                { chave: 'excluirTaxaEntrega', arquivo: 'empresa', tabela: 'taxaentrega' },
                { chave: 'excluirTaxaEntregaTipo', arquivo: 'empresa', tabela: 'taxaentregatipo' },
                { chave: 'excluirFormaPagamento', arquivo: 'empresa', tabela: 'formapagamento' },
                { chave: 'removerHorarios', arquivo: 'horario', tabela: 'horario' },
                { chave: 'excluirRecuperacaoSenha', arquivo: 'empresa', tabela: 'recuperacao_senha' }
            ];

            for (var i = 0; i < dependentes.length; i++) {
                var passo = dependentes[i];
                var sqlPasso = await readCommandSql.retornaStringSql(passo.chave, passo.arquivo);
                var feito = await db.Query(sqlPasso, { idempresa: idempresa });
                if (feito instanceof Error) {
                    console.log('[lojas] falha ao excluir ' + passo.tabela + ' da loja ' + idempresa + ':', feito && feito.message);
                    return { status: 'error', message: 'Falha ao excluir os dados da loja ' + nomeLoja + '. Tente novamente.' };
                }
            }

            var sqlExcluir = await readCommandSql.retornaStringSql('excluirEmpresa', 'empresa');
            var removido = await db.Query(sqlExcluir, { idempresa: idempresa });
            if (isolamento.escritaFalhou(removido)) {
                return { status: 'error', message: 'Falha ao excluir a loja ' + nomeLoja + '. Tente novamente.' };
            }
            // Token da loja excluída deixa de valer na hora.
            UsuarioTokenAcesso.invalidarCacheEmpresa(idempresa);

            return { status: 'success', message: 'Loja ' + nomeLoja + ' excluída.' };
        } catch (ex) {
            console.log(ex);
            return { status: 'error', message: 'Falha ao excluir a loja. Tente novamente.' };
        }
    };

    return Object.create({
        obterPerfil
        , listarLojas
        , criarLoja
        , bloquearLoja
        , desbloquearLoja
        , excluirLoja
    });
};

module.exports = Object.assign({ controllers });
