document.addEventListener("DOMContentLoaded", function (event) {
    lojas.event.init();
});

var lojas = {};

// O slug só é preenchido sozinho enquanto o super-admin não digitar
// um endereço manualmente.
var SLUG_EDITADO_MANUALMENTE = false;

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
                    document.querySelector('#listaLojas').innerHTML = `
                        <div class="card card-address">
                            <div class="infos">
                                <p class="name mb-0"><b>Nenhuma loja além da Konoha por aqui ainda.</b></p>
                                <span class="text">Crie a primeira loja no formulário abaixo.</span>
                            </div>
                        </div>
                    `;
                    return;
                }

                response.data.forEach((e) => {

                    let ativa = Number(e.ativo) === 1;
                    let status = ativa
                        ? '<span class="badge badge-success">Ativa</span>'
                        : '<span class="badge badge-danger">Bloqueada</span>';
                    let endereco = [e.endereco, e.numero, e.bairro, e.cidade, e.estado].filter((v) => v).join(', ');
                    let url = e.slug ? '/' + e.slug : '';

                    // A Konoha (empresa 1) é a loja do super-admin e nunca
                    // pode ser bloqueada: sem botão nela.
                    let botao = '';
                    if (Number(e.idempresa) !== 1) {
                        botao = ativa
                            ? `<a class="btn btn-red btn-sm" onclick="lojas.method.bloquearLoja('${e.idempresa}', '${e.nome.replace(/'/g, "")}')">
                                    <i class="fas fa-ban"></i>&nbsp; Bloquear
                                </a>`
                            : `<a class="btn btn-yellow btn-sm" onclick="lojas.method.desbloquearLoja('${e.idempresa}', '${e.nome.replace(/'/g, "")}')">
                                    <i class="fas fa-check"></i>&nbsp; Desbloquear
                                </a>`;
                    }

                    let temp = lojas.template.loja.replace(/\${nome}/g, e.nome)
                        .replace(/\${slug}/g, url)
                        .replace(/\${status}/g, status)
                        .replace(/\${endereco}/g, endereco)
                        .replace(/\${email}/g, e.email || '')
                        .replace(/\${whatsapp}/g, e.whatsapp || '')
                        .replace(/\${botao}/g, botao);

                    document.querySelector("#listaLojas").innerHTML += temp;

                });

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // valida os campos e cria a loja nova
    criarLoja: () => {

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

        if (nome.length < 2) {
            app.method.mensagem('Informe o nome da loja, por favor.');
            document.querySelector("#txtLojaNome").focus();
            return;
        }

        if (email.length == 0) {
            app.method.mensagem('Informe o e-mail da loja, por favor.');
            document.querySelector("#txtLojaEmail").focus();
            return;
        }

        if (senha.length < 6) {
            app.method.mensagem('A senha precisa ter pelo menos 6 caracteres.');
            document.querySelector("#txtLojaSenha").focus();
            return;
        }

        if (whatsapp.replace(/\D/g, '').length < 10) {
            app.method.mensagem('Informe o WhatsApp da loja, por favor.');
            document.querySelector("#txtLojaWhatsapp").focus();
            return;
        }

        if (cep.replace(/\D/g, '').length != 8) {
            app.method.mensagem('Informe o CEP, por favor.');
            document.querySelector("#txtLojaCep").focus();
            return;
        }

        if (endereco.length == 0 || numero.length == 0 || bairro.length == 0 || cidade.length == 0) {
            app.method.mensagem('Preencha o endereço completo da loja, por favor.');
            return;
        }

        if (estado == "-1") {
            app.method.mensagem('Informe a UF, por favor.');
            document.querySelector("#ddlLojaUf").focus();
            return;
        }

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

        app.method.loading(true);

        app.method.post('/lojas', JSON.stringify(dados),
            (response) => {
                console.log(response)

                app.method.loading(false);

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                app.method.mensagem(response.message, 'green');

                // limpa o formulário e recarrega a lista
                [
                    "#txtLojaNome", "#txtLojaSlug", "#txtLojaEmail", "#txtLojaSenha",
                    "#txtLojaWhatsapp", "#txtLojaSobre", "#txtLojaCep", "#txtLojaEndereco",
                    "#txtLojaNumero", "#txtLojaBairro", "#txtLojaCidade", "#txtLojaComplemento"
                ].forEach((sel) => { document.querySelector(sel).value = ''; });
                document.querySelector("#ddlLojaUf").value = "-1";
                SLUG_EDITADO_MANUALMENTE = false;
                lojas.method.atualizarPreviaUrl();

                lojas.method.carregarLojas();
            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // bloqueia a loja (some do cardápio público e não aceita pedidos)
    bloquearLoja: (idempresa, nome) => {

        if (!confirm('Bloquear a loja ' + nome + '? Ela some do cardápio público e não aceita mais pedidos até ser desbloqueada.')) {
            return;
        }

        app.method.loading(true);

        app.method.post('/lojas/' + idempresa + '/bloquear', JSON.stringify({}),
            (response) => {
                app.method.loading(false);
                app.method.mensagem(response.message, response.status === 'error' ? 'red' : 'green');
                if (response.status !== 'error') lojas.method.carregarLojas();
            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // desbloqueia a loja (volta ao cardápio público na hora)
    desbloquearLoja: (idempresa, nome) => {

        if (!confirm('Desbloquear a loja ' + nome + '? Ela volta a aparecer no cardápio público e a aceitar pedidos.')) {
            return;
        }

        app.method.loading(true);

        app.method.post('/lojas/' + idempresa + '/desbloquear', JSON.stringify({}),
            (response) => {
                app.method.loading(false);
                app.method.mensagem(response.message, response.status === 'error' ? 'red' : 'green');
                if (response.status !== 'error') lojas.method.carregarLojas();
            },
            (error) => {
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
        <div class="card card-address mb-3">
            <div class="infos">
                <p class="name mb-0"><b>\${nome}</b> &nbsp; \${status}</p>
                <span class="text">\${slug}</span>
                <span class="text">\${endereco}</span>
                <span class="text">\${email} &nbsp;•&nbsp; \${whatsapp}</span>
            </div>
            <div class="actions">
                \${botao}
            </div>
        </div>
    `

}
