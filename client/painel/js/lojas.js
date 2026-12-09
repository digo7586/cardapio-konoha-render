document.addEventListener("DOMContentLoaded", function (event) {
    lojas.event.init();
});

var lojas = {};

// O slug só é preenchido sozinho enquanto o super-admin não digitar
// um endereço manualmente.
var SLUG_EDITADO_MANUALMENTE = false;

// Wizard de cadastro: etapa atual (1 a 3) e travas contra duplo envio.
lojas.etapaAtual = 1;
lojas._criando = false;
lojas._acaoEmAndamento = false;

// Menu de ações das linhas de loja: listeners de fechar (clique
// fora / Esc) registrados uma só vez por inicializarMenuAcoes.
lojas._menuAcoesInit = false;

lojas.event = {

    init: () => {

        app.method.loading(true);
        app.method.validaToken();
        app.method.carregarDadosEmpresa();

        // Máscaras (mesmas da aba Empresa).
        $('.cep').mask('00000-000');
        $('.whatsapp').mask('(00) 00000-0000');

        // Slug automático a partir do nome, até ser editado à mão.
        document.querySelector("#txtLojaNome").addEventListener('input', lojas.method.atualizarSlugAutomatico);
        document.querySelector("#txtLojaSlug").addEventListener('input', () => {
            SLUG_EDITADO_MANUALMENTE = true;
            lojas.method.atualizarPreviaUrl();
        });

        // O erro do campo some sozinho quando o super-admin volta a digitar.
        [
            ['#txtLojaNome', 'erro-txtLojaNome'],
            ['#txtLojaEmail', 'erro-txtLojaEmail'],
            ['#txtLojaSenha', 'erro-txtLojaSenha'],
            ['#txtLojaWhatsapp', 'erro-txtLojaWhatsapp'],
            ['#txtLojaCep', 'erro-txtLojaCep'],
            ['#txtLojaEndereco', 'erro-txtLojaEndereco']
        ].forEach(([campo, erro]) => {
            var el = document.querySelector(campo);
            if (el) el.addEventListener('input', () => lojas.method.limparErroCampo(campo.replace('#', ''), erro));
        });
        var uf = document.querySelector('#ddlLojaUf');
        if (uf) uf.addEventListener('change', () => lojas.method.limparErroCampo('ddlLojaUf', 'erro-ddlLojaUf'));

        // Estado inicial do wizard (etapa 1, sem Voltar e sem Criar loja).
        lojas.method.irParaEtapa(1);

        // Menu de ações (três pontinhos) das linhas de loja: fecha
        // ao clicar fora, ao apertar Esc e ao clicar num item.
        lojas.method.inicializarMenuAcoes();

        // Só o super-admin entra aqui: qualquer outro admin é mandado
        // de volta ao Início (o servidor também barra com 403).
        app.method.get('/lojas/perfil',
            (response) => {
                if (!response || response.status !== 'success' || !response.data || !response.data.ehSuperAdmin) {
                    app.method.mensagem('Acesso restrito ao super-admin.');
                    setTimeout(() => { window.location.href = './home.html'; }, 1200);
                    app.method.loading(false);
                    return;
                }
                lojas.method.carregarLojas();
            },
            () => {
                app.method.loading(false);
                window.location.href = './home.html';
            }
        );

    }

}

lojas.method = {

    // Gera o slug no navegador igual ao servidor (minúsculas, sem
    // acentos, só letras/números/hífen). O servidor valida de novo.
    gerarSlug: (nome) => {
        return String(nome || '')
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .replace(/-{2,}/g, '-');
    },

    atualizarSlugAutomatico: () => {
        if (SLUG_EDITADO_MANUALMENTE) return;
        let nome = document.querySelector("#txtLojaNome").value;
        document.querySelector("#txtLojaSlug").value = lojas.method.gerarSlug(nome);
        lojas.method.atualizarPreviaUrl();
    },

    atualizarPreviaUrl: () => {
        let slug = document.querySelector("#txtLojaSlug").value.trim();
        document.querySelector("#lblLojaUrl").innerText = slug
            ? 'A loja vai ficar em /' + slug
            : 'A loja vai ficar em /nome-da-loja';
    },

    // Indicadores do topo, calculados dos dados reais carregados.
    atualizarIndicadores: (dados) => {
        var total = dados.length;
        var ativas = dados.filter((e) => Number(e.ativo) === 1).length;
        var bloqueadas = total - ativas;

        var totalEl = document.querySelector('#lblTotalLojas');
        var ativasEl = document.querySelector('#lblLojasAtivas');
        var bloqueadasEl = document.querySelector('#lblLojasBloqueadas');
        var pillEl = document.querySelector('#lblLojasAtivasTexto');

        if (totalEl) totalEl.innerText = total;
        if (ativasEl) ativasEl.innerText = ativas;
        if (bloqueadasEl) bloqueadasEl.innerText = bloqueadas;
        if (pillEl) pillEl.innerText = ativas + (ativas === 1 ? ' ativa' : ' ativas');
    },

    // lista todas as lojas
    carregarLojas: () => {

        document.querySelector('#listaLojas').innerHTML = '';

        app.method.get('/lojas',
            (response) => {

                app.method.loading(false);

                if (response.status == "error") {
                    app.method.mensagem(response.message);
                    return;
                }

                if (!response.data || response.data.length === 0) {
                    lojas.method.atualizarIndicadores([]);
                    document.querySelector('#listaLojas').innerHTML = `
                        <div class="lojas-lista-vazia">
                            <b>Nenhuma loja além da Konoha por aqui ainda.</b>
                            <span>Crie a primeira loja no formulário abaixo.</span>
                        </div>
                    `;
                    return;
                }

                lojas.method.atualizarIndicadores(response.data);

                response.data.forEach((e) => {

                    let ativa = Number(e.ativo) === 1;
                    let status = ativa
                        ? '<span class="badge badge-success">Ativa</span>'
                        : '<span class="badge badge-danger">Bloqueada</span>';

                    // URL pública real da loja (mesmo domínio do painel).
                    let url = window.location.origin + '/' + encodeURIComponent(e.slug || '');
                    let urlTexto = window.location.host + '/' + (e.slug || '');

                    // A Konoha (empresa 1) é a loja do super-admin e nunca
                    // pode ser bloqueada nem excluída: o menu dela só tem
                    // "Visualizar loja". As outras têm bloquear/desbloquear
                    // e excluir, com os mesmos handlers e confirmações de
                    // sempre (não há edição de loja no sistema).
                    let nomeSeguro = e.nome.replace(/'/g, "");
                    let menuItens = `
                        <a class="loja-menu-item" href="${url}" target="_blank" rel="noopener" role="menuitem">
                            <i class="fas fa-eye"></i> Visualizar loja
                        </a>`;
                    if (Number(e.idempresa) !== 1) {
                        menuItens += ativa
                            ? `<button type="button" class="loja-menu-item" role="menuitem" onclick="lojas.method.bloquearLoja('${e.idempresa}', '${nomeSeguro}')">
                                    <i class="fas fa-ban"></i> Bloquear loja
                                </button>`
                            : `<button type="button" class="loja-menu-item" role="menuitem" onclick="lojas.method.desbloquearLoja('${e.idempresa}', '${nomeSeguro}')">
                                    <i class="fas fa-check"></i> Desbloquear loja
                                </button>`;
                        menuItens += `<button type="button" class="loja-menu-item loja-menu-item--perigo" role="menuitem" onclick="lojas.method.excluirLoja('${e.idempresa}', '${nomeSeguro}')">
                                <i class="fas fa-trash"></i> Excluir loja
                            </button>`;
                    }

                    let temp = lojas.template.loja.replace(/\${nome}/g, e.nome)
                        .replace(/\${status}/g, status)
                        .replace(/\${url}/g, url)
                        .replace(/\${urlTexto}/g, urlTexto)
                        .replace(/\${menuItens}/g, menuItens)
                        .replace(/\${classeCard}/g, ativa ? '' : 'loja-linha--bloqueada');

                    document.querySelector("#listaLojas").innerHTML += temp;

                });

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // Menu de ações (três pontinhos) de cada linha de loja.
    // Registrado uma vez: fecha ao clicar fora do menu, ao
    // apertar Esc e ao clicar num item do menu.
    inicializarMenuAcoes: () => {
        if (lojas._menuAcoesInit) return;
        lojas._menuAcoesInit = true;
        document.addEventListener('click', (e) => {
            var dentro = e.target.closest ? e.target.closest('.loja-menu') : null;
            if (!dentro) {
                lojas.method.fecharMenusAcoes();
                return;
            }
            if (e.target.closest('.loja-menu-item')) lojas.method.fecharMenusAcoes();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') lojas.method.fecharMenusAcoes();
        });
    },

    // Abre o menu da linha e fecha qualquer outro aberto; clicar
    // de novo no mesmo botão fecha. Só um menu aberto por vez.
    alternarMenuAcoes: (event) => {
        event.stopPropagation();
        var menu = event.currentTarget.closest('.loja-menu');
        if (!menu) return;
        var estavaAberto = menu.classList.contains('aberto');
        lojas.method.fecharMenusAcoes();
        if (!estavaAberto) {
            menu.classList.add('aberto');
            event.currentTarget.setAttribute('aria-expanded', 'true');
        }
    },

    fecharMenusAcoes: () => {
        document.querySelectorAll('.loja-menu.aberto').forEach((menu) => {
            menu.classList.remove('aberto');
            var botao = menu.querySelector('.loja-menu-botao');
            if (botao) botao.setAttribute('aria-expanded', 'false');
        });
    },

    // ---------- Wizard de cadastro (3 etapas) ----------

    // Mostra a etapa pedida e atualiza o stepper e os botões.
    irParaEtapa: (n) => {
        lojas.etapaAtual = n;

        document.querySelectorAll('.lojas-etapa').forEach((painel) => {
            painel.classList.toggle('lojas-etapa--ativa', Number(painel.getAttribute('data-etapa')) === n);
        });

        document.querySelectorAll('#lojasStepper li').forEach((li) => {
            var etapa = Number(li.getAttribute('data-etapa'));
            li.classList.toggle('ativo', etapa === n);
            li.classList.toggle('concluido', etapa < n);
            var num = li.querySelector('.lojas-stepper-num');
            if (num) num.innerHTML = etapa < n ? '<i class="fas fa-check"></i>' : String(etapa);
        });

        var voltar = document.querySelector('#btnEtapaVoltar');
        if (voltar) voltar.style.visibility = n === 1 ? 'hidden' : 'visible';

        var continuar = document.querySelector('#btnEtapaContinuar');
        var criar = document.querySelector('#btnCriarLoja');
        if (continuar) continuar.style.display = n < 3 ? '' : 'none';
        if (criar) criar.style.display = n === 3 ? '' : 'none';

        var stepper = document.querySelector('#lojasStepper');
        if (stepper) stepper.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    },

    // Avança só se a etapa atual estiver válida.
    avancarEtapa: () => {
        if (!lojas.method.validarEtapa(lojas.etapaAtual)) return;
        if (lojas.etapaAtual < 3) lojas.method.irParaEtapa(lojas.etapaAtual + 1);
    },

    // Voltar não valida nada: os dados digitados continuam lá.
    voltarEtapa: () => {
        if (lojas.etapaAtual > 1) lojas.method.irParaEtapa(lojas.etapaAtual - 1);
    },

    // Mostra o erro colado no campo (borda vermelha + texto abaixo)
    // e mantém o aviso no topo, com as mesmas mensagens de antes.
    mostrarErroCampo: (inputId, erroId, mensagem) => {
        var campo = document.querySelector('#' + inputId);
        var erro = document.querySelector('#' + erroId);
        if (campo) campo.classList.add('campo-invalido');
        if (erro) erro.innerText = mensagem;
        app.method.mensagem(mensagem);
        if (campo) campo.focus();
    },

    limparErroCampo: (inputId, erroId) => {
        var campo = document.querySelector('#' + inputId);
        var erro = document.querySelector('#' + erroId);
        if (campo) campo.classList.remove('campo-invalido');
        if (erro) erro.innerText = '';
    },

    limparErrosEtapa: (etapa) => {
        var painel = document.querySelector('.lojas-etapa[data-etapa="' + etapa + '"]');
        if (!painel) return;
        painel.querySelectorAll('.campo-invalido').forEach((el) => el.classList.remove('campo-invalido'));
        painel.querySelectorAll('.lojas-erro').forEach((el) => { el.innerText = ''; });
    },

    // Valida uma etapa com as mesmas regras e mensagens do formulário
    // antigo, só que divididas por etapa. Para no primeiro erro.
    validarEtapa: (etapa) => {
        lojas.method.limparErrosEtapa(etapa);

        if (etapa === 1) {
            let nome = document.querySelector("#txtLojaNome").value.trim();
            if (nome.length < 2) {
                lojas.method.mostrarErroCampo('txtLojaNome', 'erro-txtLojaNome', 'Informe o nome da loja, por favor.');
                return false;
            }
            return true;
        }

        if (etapa === 2) {
            let cep = document.querySelector("#txtLojaCep").value.trim();
            if (cep.replace(/\D/g, '').length != 8) {
                lojas.method.mostrarErroCampo('txtLojaCep', 'erro-txtLojaCep', 'Informe o CEP, por favor.');
                return false;
            }

            let endereco = document.querySelector("#txtLojaEndereco").value.trim();
            let numero = document.querySelector("#txtLojaNumero").value.trim();
            let bairro = document.querySelector("#txtLojaBairro").value.trim();
            let cidade = document.querySelector("#txtLojaCidade").value.trim();
            if (endereco.length == 0 || numero.length == 0 || bairro.length == 0 || cidade.length == 0) {
                ['txtLojaEndereco', 'txtLojaNumero', 'txtLojaBairro', 'txtLojaCidade'].forEach((id) => {
                    if (document.querySelector('#' + id).value.trim().length == 0) {
                        document.querySelector('#' + id).classList.add('campo-invalido');
                    }
                });
                var erroEndereco = document.querySelector('#erro-endereco');
                if (erroEndereco) erroEndereco.innerText = 'Preencha o endereço completo da loja, por favor.';
                app.method.mensagem('Preencha o endereço completo da loja, por favor.');
                var primeiroVazio = ['txtLojaEndereco', 'txtLojaNumero', 'txtLojaBairro', 'txtLojaCidade']
                    .find((id) => document.querySelector('#' + id).value.trim().length == 0);
                if (primeiroVazio) document.querySelector('#' + primeiroVazio).focus();
                return false;
            }

            let estado = document.querySelector("#ddlLojaUf").value;
            if (estado == "-1") {
                lojas.method.mostrarErroCampo('ddlLojaUf', 'erro-ddlLojaUf', 'Informe a UF, por favor.');
                return false;
            }
            return true;
        }

        if (etapa === 3) {
            let email = document.querySelector("#txtLojaEmail").value.trim();
            if (email.length == 0) {
                lojas.method.mostrarErroCampo('txtLojaEmail', 'erro-txtLojaEmail', 'Informe o e-mail da loja, por favor.');
                return false;
            }

            let senha = document.querySelector("#txtLojaSenha").value.trim();
            if (senha.length < 6) {
                lojas.method.mostrarErroCampo('txtLojaSenha', 'erro-txtLojaSenha', 'A senha precisa ter pelo menos 6 caracteres.');
                return false;
            }

            let whatsapp = document.querySelector("#txtLojaWhatsapp").value.trim();
            if (whatsapp.replace(/\D/g, '').length < 10) {
                lojas.method.mostrarErroCampo('txtLojaWhatsapp', 'erro-txtLojaWhatsapp', 'Informe o WhatsApp da loja, por favor.');
                return false;
            }
            return true;
        }

        return true;
    },

    // valida os campos e cria a loja nova
    criarLoja: () => {

        // Trava contra duplo envio.
        if (lojas._criando) return;
        if (!lojas.method.validarEtapa(3)) return;

        let nome = document.querySelector("#txtLojaNome").value.trim();
        let slug = document.querySelector("#txtLojaSlug").value.trim();
        let email = document.querySelector("#txtLojaEmail").value.trim();
        let senha = document.querySelector("#txtLojaSenha").value.trim();
        let whatsapp = document.querySelector("#txtLojaWhatsapp").value.trim();
        let sobre = document.querySelector("#txtLojaSobre").value.trim();
        let cep = document.querySelector("#txtLojaCep").value.trim();
        let endereco = document.querySelector("#txtLojaEndereco").value.trim();
        let numero = document.querySelector("#txtLojaNumero").value.trim();
        let bairro = document.querySelector("#txtLojaBairro").value.trim();
        let cidade = document.querySelector("#txtLojaCidade").value.trim();
        let complemento = document.querySelector("#txtLojaComplemento").value.trim();
        let estado = document.querySelector("#ddlLojaUf").value;

        let dados = {
            nome: nome,
            slug: slug,
            email: email,
            senha: senha,
            whatsapp: whatsapp,
            sobre: sobre,
            cep: cep,
            endereco: endereco,
            numero: numero,
            bairro: bairro,
            complemento: complemento,
            cidade: cidade,
            estado: estado
        }

        lojas._criando = true;
        var botaoCriar = document.querySelector('#btnCriarLoja');
        if (botaoCriar) {
            botaoCriar.classList.add('is-desabilitado');
            botaoCriar.setAttribute('aria-disabled', 'true');
        }

        app.method.loading(true);

        app.method.post('/lojas', JSON.stringify(dados),
            (response) => {
                console.log(response)

                lojas._criando = false;
                if (botaoCriar) {
                    botaoCriar.classList.remove('is-desabilitado');
                    botaoCriar.removeAttribute('aria-disabled');
                }

                app.method.loading(false);

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                app.method.mensagem(response.message, 'green');

                // limpa o formulário, volta para a etapa 1 e recarrega a lista
                [
                    "#txtLojaNome", "#txtLojaSlug", "#txtLojaEmail", "#txtLojaSenha",
                    "#txtLojaWhatsapp", "#txtLojaSobre", "#txtLojaCep", "#txtLojaEndereco",
                    "#txtLojaNumero", "#txtLojaBairro", "#txtLojaCidade", "#txtLojaComplemento"
                ].forEach((sel) => { document.querySelector(sel).value = ''; });
                document.querySelector("#ddlLojaUf").value = "-1";
                SLUG_EDITADO_MANUALMENTE = false;
                lojas.method.atualizarPreviaUrl();
                lojas.method.limparErrosEtapa(1);
                lojas.method.limparErrosEtapa(2);
                lojas.method.limparErrosEtapa(3);
                lojas.method.irParaEtapa(1);

                lojas.method.carregarLojas();
            },
            (error) => {
                lojas._criando = false;
                if (botaoCriar) {
                    botaoCriar.classList.remove('is-desabilitado');
                    botaoCriar.removeAttribute('aria-disabled');
                }
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // Desabilita o botão clicado enquanto a ação roda (evita duplo clique).
    // Na lista recriada após o sucesso o botão some junto; no erro ele volta.
    _travarBotaoAcao: (botao) => {
        if (!botao) return;
        botao.classList.add('is-desabilitado');
        botao.setAttribute('aria-disabled', 'true');
    },

    _liberarBotaoAcao: (botao) => {
        if (!botao) return;
        botao.classList.remove('is-desabilitado');
        botao.removeAttribute('aria-disabled');
    },

    _botaoClicado: () => {
        return (typeof event !== 'undefined' && event && event.currentTarget) ? event.currentTarget : null;
    },

    // bloqueia a loja (some do cardápio público e não aceita pedidos)
    bloquearLoja: (idempresa, nome) => {

        if (lojas._acaoEmAndamento) return;

        if (!confirm('Bloquear a loja ' + nome + '? Ela some do cardápio público e não aceita mais pedidos até ser desbloqueada.')) {
            return;
        }

        lojas._acaoEmAndamento = true;
        var botao = lojas.method._botaoClicado();
        lojas.method._travarBotaoAcao(botao);

        app.method.loading(true);

        app.method.post('/lojas/' + idempresa + '/bloquear', JSON.stringify({}),
            (response) => {
                lojas._acaoEmAndamento = false;
                lojas.method._liberarBotaoAcao(botao);
                app.method.loading(false);
                app.method.mensagem(response.message, response.status === 'error' ? 'red' : 'green');
                if (response.status !== 'error') lojas.method.carregarLojas();
            },
            (error) => {
                lojas._acaoEmAndamento = false;
                lojas.method._liberarBotaoAcao(botao);
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // desbloqueia a loja (volta ao cardápio público na hora)
    desbloquearLoja: (idempresa, nome) => {

        if (lojas._acaoEmAndamento) return;

        if (!confirm('Desbloquear a loja ' + nome + '? Ela volta a aparecer no cardápio público e a aceitar pedidos.')) {
            return;
        }

        lojas._acaoEmAndamento = true;
        var botao = lojas.method._botaoClicado();
        lojas.method._travarBotaoAcao(botao);

        app.method.loading(true);

        app.method.post('/lojas/' + idempresa + '/desbloquear', JSON.stringify({}),
            (response) => {
                lojas._acaoEmAndamento = false;
                lojas.method._liberarBotaoAcao(botao);
                app.method.loading(false);
                app.method.mensagem(response.message, response.status === 'error' ? 'red' : 'green');
                if (response.status !== 'error') lojas.method.carregarLojas();
            },
            (error) => {
                lojas._acaoEmAndamento = false;
                lojas.method._liberarBotaoAcao(botao);
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // exclui a loja para sempre (categorias, produtos, pedidos e
    // configurações somem junto — sem volta)
    excluirLoja: (idempresa, nome) => {

        if (lojas._acaoEmAndamento) return;

        if (!confirm('Excluir a loja ' + nome + ' para sempre?\n\nIsso apaga categorias, produtos, pedidos, opcionais, horários, taxas e formas de pagamento dessa loja. Não dá para desfazer.')) {
            return;
        }

        lojas._acaoEmAndamento = true;
        var botao = lojas.method._botaoClicado();
        lojas.method._travarBotaoAcao(botao);

        app.method.loading(true);

        app.method.delete('/lojas/' + idempresa,
            (response) => {
                lojas._acaoEmAndamento = false;
                lojas.method._liberarBotaoAcao(botao);
                app.method.loading(false);
                app.method.mensagem(response.message, response.status === 'error' ? 'red' : 'green');
                if (response.status !== 'error') lojas.method.carregarLojas();
            },
            (error) => {
                lojas._acaoEmAndamento = false;
                lojas.method._liberarBotaoAcao(botao);
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // API ViaCEP (mesmo padrão da aba Empresa)
    buscarCep: () => {

        var cep = document.getElementById("txtLojaCep").value.trim().replace(/\D/g, '');

        if (cep != "") {

            var validacep = /^[0-9]{8}$/;

            if (validacep.test(cep)) {

                var script = document.createElement('script');
                script.src = 'https://viacep.com.br/ws/' + cep + '/json/?callback=lojas.method.callbackCep';
                document.body.appendChild(script);

            }
            else {
                app.method.mensagem('Formato do CEP inválido.');
                document.getElementById("txtLojaCep").focus();
            }

        }
        else {
            app.method.mensagem('Informe o CEP, por favor.');
            document.getElementById("txtLojaCep").focus();
        }

    },

    callbackCep: (dados) => {

        if (!("erro" in dados)) {

            document.getElementById("txtLojaEndereco").value = dados.logradouro;
            document.getElementById("txtLojaBairro").value = dados.bairro;
            document.getElementById("txtLojaCidade").value = dados.localidade;
            document.getElementById("ddlLojaUf").value = dados.uf;
            document.getElementById("txtLojaNumero").focus();

        }
        else {
            app.method.mensagem('CEP não encontrado. Preencha as informações manualmente.');
        }

    },

}

lojas.template = {

    loja: `
        <div class="loja-linha \${classeCard}">
            <div class="loja-linha-icone">
                <i class="fas fa-store"></i>
            </div>
            <div class="loja-linha-infos">
                <p class="loja-linha-nome mb-0"><b>\${nome}</b> \${status}</p>
                <a class="loja-linha-url" href="\${url}" target="_blank" rel="noopener">\${urlTexto}</a>
            </div>
            <div class="loja-menu">
                <button type="button" class="loja-menu-botao" aria-label="Ações da loja" aria-haspopup="true" aria-expanded="false" onclick="lojas.method.alternarMenuAcoes(event)">
                    <i class="fas fa-ellipsis-v"></i>
                </button>
                <div class="loja-menu-itens" role="menu">
                    \${menuItens}
                </div>
            </div>
        </div>
    `

}
