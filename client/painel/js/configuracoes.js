document.addEventListener("DOMContentLoaded", function (event) {
    config.event.init();
});

var config = {};

var TAXA_UNICA_ID = 0;
var TAXA_DISTANCIA_SELECIONADA = 0;

config.event = {

    init: () => {

        app.method.validaToken();
        app.method.carregarDadosEmpresa();

        // Os tipos de entrega (Delivery/Retirada) são GLOBAIS: valem
        // para todas as lojas e só o super-admin pode alterar. Antes
        // de abrir a aba, confere o perfil e, se não for super-admin,
        // trava os controles da aba (o servidor também barra com 403).
        app.method.get('/lojas/perfil',
            function (response) {
                config._ehSuperAdmin = !!(response && response.status === 'success' && response.data && response.data.ehSuperAdmin);
                if (!config._ehSuperAdmin) config.method.bloquearTipoEntregaGlobal();
                // inicia a primeira Tab
                config.method.openTab('delivery-retirada');
            },
            function () {
                // Sem perfil (token inválido, sem rede etc.): abre a aba
                // mesmo assim — o servidor barra a gravação com 403.
                config.method.openTab('delivery-retirada');
            }
        );

        $('.money').mask('#.##0,00', { reverse: true });

    }

}

config.method = {

    // método para carregar as tabs
    openTab: (tab) => {

        Array.from(document.querySelectorAll(".tab-content")).forEach(e => e.classList.remove('active'));
        Array.from(document.querySelectorAll(".tab-item")).forEach(e => e.classList.add('hidden'));

        var abaAtiva = document.querySelector("#tab-" + tab);
        abaAtiva.classList.add('active');
        // Aba ativa sempre visível na fileira com rolagem
        // horizontal (block: 'nearest' não move a página
        // na vertical).
        if (abaAtiva.scrollIntoView) {
            abaAtiva.scrollIntoView({ inline: 'nearest', block: 'nearest' });
        }
        document.querySelector("#" + tab).classList.remove('hidden');

        switch (tab) {
            case 'delivery-retirada':
                config.method.obterConfigTipoEntrega();
                break;

            case 'taxa-entrega':
                config.method.obterConfigTaxaEntrega();
                break;

            case 'forma-pagamento':
                config.method.obterConfigFormaPagamento();
                break;

            default:
                break;
        }

    },

    // -------- TAB DELIVERY E RETIRADA -----------

    // obtem os dados da empresa
    obterConfigTipoEntrega: () => {

        app.method.loading(true);

        app.method.get('/entrega/tipo',
            (response) => {

                app.method.loading(false);

                if (response.status == "error") {
                    console.log(response.message)
                    return;
                }

                console.log(response.data)

                let delivery = response.data.filter((e) => { return e.idtipoentrega == 1 });
                let retirada = response.data.filter((e) => { return e.idtipoentrega == 2 });

                // valida as configs do delivery
                config.method.changeOpcaoDelivery(delivery[0].ativo);
                document.querySelector("#txtTempoMinimoDelivery").value = delivery[0].tempominimo != null ? delivery[0].tempominimo : 0;
                document.querySelector("#txtTempoMaximoDelivery").value = delivery[0].tempomaximo != null ? delivery[0].tempomaximo : 0;

                // valida as configs da Retirada
                config.method.changeOpcaoRetirada(retirada[0].ativo);
                document.querySelector("#txtTempoMinimoRetirada").value = retirada[0].tempominimo != null ? retirada[0].tempominimo : 0;
                document.querySelector("#txtTempoMaximoRetirada").value = retirada[0].tempomaximo != null ? retirada[0].tempomaximo : 0;

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // Trava a aba Delivery/Retirada para quem não é super-admin: os
    // tipos de entrega são globais (valem para todas as lojas) e só o
    // super-admin altera. É só visibilidade — a segurança real está no
    // servidor (403). Chamado no init e no fim de cada changeOpcao*,
    // porque o carregamento dos valores reabilita os controles.
    bloquearTipoEntregaGlobal: () => {

        ['#chkOpcaoDelivery', '#chkOpcaoRetirada'].forEach(function (sel) {
            var el = document.querySelector(sel);
            if (el) el.disabled = true;
        });
        ['#txtTempoMinimoDelivery', '#txtTempoMaximoDelivery', '#txtTempoMinimoRetirada', '#txtTempoMaximoRetirada'].forEach(function (sel) {
            var el = document.querySelector(sel);
            if (el) el.disabled = true;
        });
        ['#btnSalvarOpcaoDelivery', '#btnSalvarOpcaoRetirada'].forEach(function (sel) {
            var el = document.querySelector(sel);
            if (el) el.classList.add('disabled');
        });
        var msg = document.querySelector('#msgTipoEntregaGlobal');
        if (msg) msg.classList.remove('hidden');

    },

    // clique na opção de retirada
    changeOpcaoRetirada: (isCheck) => {

        let check = document.querySelector("#chkOpcaoRetirada").checked;

        if (isCheck != undefined) {
            check = isCheck;
        }

        if (check) {
            document.querySelector("#chkOpcaoRetirada").checked = true;
            document.querySelector("#lblSwitchRetirada").innerText = 'Ligado';
            document.querySelector("#containerTempoRetirada").classList.remove('disabled');
            document.querySelector("#txtTempoMinimoRetirada").disabled = false;
            document.querySelector("#txtTempoMaximoRetirada").disabled = false;
            document.querySelector("#btnSalvarOpcaoRetirada").classList.remove('disabled');

            // valida se é o click no botão
            if (isCheck == undefined) {
                config.method.salvarOpcaoRetiradaCheck(true);
            }
        }
        else {
            document.querySelector("#chkOpcaoRetirada").checked = false;
            document.querySelector("#lblSwitchRetirada").innerText = 'Desligado';
            document.querySelector("#containerTempoRetirada").classList.add('disabled');
            document.querySelector("#txtTempoMinimoRetirada").disabled = true;
            document.querySelector("#txtTempoMaximoRetirada").disabled = true;
            document.querySelector("#btnSalvarOpcaoRetirada").classList.add('disabled');

            // valida se é o click no botão
            if (isCheck == undefined) {
                config.method.salvarOpcaoRetiradaCheck(false);
            }
        }

        // Não-super-admin: o trecho acima reabilita os controles ao
        // carregar os valores; trava de novo.
        if (config._ehSuperAdmin === false) config.method.bloquearTipoEntregaGlobal();

    },

    // clique na opção de delivery
    changeOpcaoDelivery: (isCheck) => {

        let check = document.querySelector("#chkOpcaoDelivery").checked;

        if (isCheck != undefined) {
            check = isCheck;
        }

        if (check) {
            document.querySelector("#chkOpcaoDelivery").checked = true;
            document.querySelector("#lblSwitchDelivery").innerText = 'Ligado';
            document.querySelector("#containerTempoDelivery").classList.remove('disabled');
            document.querySelector("#txtTempoMinimoDelivery").disabled = false;
            document.querySelector("#txtTempoMaximoDelivery").disabled = false;
            document.querySelector("#btnSalvarOpcaoDelivery").classList.remove('disabled');

            // valida se é o click no botão
            if (isCheck == undefined) {
                config.method.salvarOpcaoDeliveryCheck(true);
            }

        }
        else {
            document.querySelector("#chkOpcaoDelivery").checked = false;
            document.querySelector("#lblSwitchDelivery").innerText = 'Desligado';
            document.querySelector("#containerTempoDelivery").classList.add('disabled');
            document.querySelector("#txtTempoMinimoDelivery").disabled = true;
            document.querySelector("#txtTempoMaximoDelivery").disabled = true;
            document.querySelector("#btnSalvarOpcaoDelivery").classList.add('disabled');

            // valida se é o click no botão
            if (isCheck == undefined) {
                config.method.salvarOpcaoDeliveryCheck(false);
            }
        }

        // Não-super-admin: o trecho acima reabilita os controles ao
        // carregar os valores; trava de novo.
        if (config._ehSuperAdmin === false) config.method.bloquearTipoEntregaGlobal();

    },

    // salva as configurações de Retirada
    salvarOpcaoRetirada: () => {

        // Tipos de entrega são globais — só o super-admin altera.
        if (config._ehSuperAdmin === false) {
            app.method.mensagem('Os tipos de entrega valem para todas as lojas — só o super-admin pode alterar.');
            return;
        }

        let minimo = parseInt(document.querySelector("#txtTempoMinimoRetirada").value);
        let maximo = parseInt(document.querySelector("#txtTempoMaximoRetirada").value);

        if (isNaN(minimo) || minimo < 0) {
            app.method.mensagem("Tempo mínimo da retirada incorreto.");
            return;
        }

        if (isNaN(maximo) || maximo < 0) {
            app.method.mensagem("Tempo máximo da retirada incorreto.");
            return;
        }

        let dados = {
            tipo: 2,
            minimo: minimo,
            maximo: maximo
        }

        app.method.loading(true);

        app.method.post('/entrega/tipo', JSON.stringify(dados),
            (response) => {
                console.log(response)

                app.method.loading(false);

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                app.method.mensagem(response.message, 'green');

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // salva as configurações do Delivery
    salvarOpcaoDelivery: () => {

        // Tipos de entrega são globais — só o super-admin altera.
        if (config._ehSuperAdmin === false) {
            app.method.mensagem('Os tipos de entrega valem para todas as lojas — só o super-admin pode alterar.');
            return;
        }

        let minimo = parseInt(document.querySelector("#txtTempoMinimoDelivery").value);
        let maximo = parseInt(document.querySelector("#txtTempoMaximoDelivery").value);

        if (isNaN(minimo) || minimo < 0) {
            app.method.mensagem("Tempo mínimo do delivery incorreto.");
            return;
        }

        if (isNaN(maximo) || maximo < 0) {
            app.method.mensagem("Tempo máximo do delivery incorreto.");
            return;
        }

        let dados = {
            tipo: 1,
            minimo: minimo,
            maximo: maximo
        }

        app.method.loading(true);

        app.method.post('/entrega/tipo', JSON.stringify(dados),
            (response) => {
                console.log(response)

                app.method.loading(false);

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                app.method.mensagem(response.message, 'green');

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // salva a opção de ativar ou desativar
    salvarOpcaoRetiradaCheck: (ativar) => {

        // Tipos de entrega são globais — só o super-admin altera.
        if (config._ehSuperAdmin === false) {
            app.method.mensagem('Os tipos de entrega valem para todas as lojas — só o super-admin pode alterar.');
            return;
        }

        app.method.loading(true);

        var dados = {
            tipo: 2,
            ativar: ativar ? 1 : 0
        }

        app.method.post('/entrega/tipo/ativar', JSON.stringify(dados),
            (response) => {
                console.log(response)

                app.method.loading(false);

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                app.method.mensagem(response.message, 'green');

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // salva a opção de ativar ou desativar
    salvarOpcaoDeliveryCheck: (ativar) => {

        // Tipos de entrega são globais — só o super-admin altera.
        if (config._ehSuperAdmin === false) {
            app.method.mensagem('Os tipos de entrega valem para todas as lojas — só o super-admin pode alterar.');
            return;
        }

        app.method.loading(true);

        var dados = {
            tipo: 1,
            ativar: ativar ? 1 : 0
        }

        app.method.post('/entrega/tipo/ativar', JSON.stringify(dados),
            (response) => {
                console.log(response)

                app.method.loading(false);

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                app.method.mensagem(response.message, 'green');

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },


    // -------- TAB TAXA ENTREGA -----------

    obterConfigTaxaEntrega: () => {

        app.method.loading(true);

        app.method.get('/taxaentregatipo',
            (response) => {

                app.method.loading(false);

                if (response.status == "error") {
                    console.log(response.message)
                    return;
                }

                console.log(response.data)

                // O modo é identificado pelo `codigo` (1 = taxa única,
                // 2 = distância, 3 = sem taxa), estável por loja —
                // nunca pelo idtaxaentregatipo, que difere por loja.
                let taxaunica = response.data.filter((e) => { return e.codigo == 1 });
                let taxadistancia = response.data.filter((e) => { return e.codigo == 2 });
                let semtaxa = response.data.filter((e) => { return e.codigo == 3 });

                document.querySelector("#chkSemTaxa").checked = semtaxa[0].ativo ? true : false;
                document.querySelector("#chkTaxaUnica").checked = taxaunica[0].ativo ? true : false;
                document.querySelector("#chkTaxaDistancia").checked = taxadistancia[0].ativo ? true : false;

                Array.from(document.querySelectorAll(".tab-item-taxa")).forEach(e => e.classList.add('hidden'));
        
                if (semtaxa[0].ativo) {
                    document.querySelector("#container-sem-taxa").classList.remove('hidden');
                }
                else if (taxaunica[0].ativo) {
                    document.querySelector("#container-taxa-unica").classList.remove('hidden');
                    config.method.listarTaxaUnica();
                }
                else {
                    document.querySelector("#container-taxa-distancia").classList.remove('hidden');
                    config.method.listarTaxaDistancia();
                }

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // abre a tab da taxa selecionada
    openTabTaxa: (tab, pai) => {

        Array.from(document.querySelectorAll(".tab-item-taxa")).forEach(e => e.classList.add('hidden'));
        document.querySelector("#" + tab).classList.remove('hidden');

        document.querySelector("#chkSemTaxa").checked = false;
        document.querySelector("#chkTaxaUnica").checked = false;
        document.querySelector("#chkTaxaDistancia").checked = false;

        document.querySelector("#" + pai).checked = true;

        switch (tab) {
            case 'container-sem-taxa':
                config.method.obterConfigSemTaxa();
                break;

            case 'container-taxa-unica':
                config.method.obterConfigTaxaUnica();
                break;

            case 'container-taxa-distancia':
                config.method.obterConfigTaxaDistancia();
                break;

            default:
                break;
        }

    },

    // seta as configurações da tab de Sem taxa
    obterConfigSemTaxa: () => {

        // Primeiro, já seta a taxa como ativa
        var dados = {
            semtaxa: 1,
            taxaunica: 0,
            taxadistancia: 0
        }

        TAXA_UNICA_ID = 0;

        app.method.loading(true);

        app.method.post('/taxaentregatipo/ativar', JSON.stringify(dados),
            (response) => {
                console.log(response)

                app.method.loading(false);

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                app.method.mensagem(response.message, 'green');

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // seta as configurações da tab de Taxa Unica
    obterConfigTaxaUnica: () => {

        // Primeiro, já seta a taxa como ativa
        var dados = {
            semtaxa: 0,
            taxaunica: 1,
            taxadistancia: 0
        }

        TAXA_DISTANCIA_SELECIONADA = 0;

        app.method.loading(true);

        app.method.post('/taxaentregatipo/ativar', JSON.stringify(dados),
            (response) => {
                console.log(response)

                app.method.loading(false);

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                app.method.mensagem(response.message, 'green');

                // agora, seta as opções da taxa única
                config.method.listarTaxaUnica();

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // seta as configurações da tab de Taxa por Distancia
    obterConfigTaxaDistancia: () => {

        // Primeiro, já seta a taxa como ativa
        var dados = {
            semtaxa: 0,
            taxaunica: 0,
            taxadistancia: 1
        }

        app.method.loading(true);

        app.method.post('/taxaentregatipo/ativar', JSON.stringify(dados),
            (response) => {
                console.log(response)

                app.method.loading(false);

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                app.method.mensagem(response.message, 'green');

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // obtem as configurações da taxa única
    listarTaxaUnica: () => {

        app.method.get('/taxaentregatipo/taxaunica',
            (response) => {
                console.log(response)

                app.method.loading(false);

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                // se existir uma config, mostra na tela
                if (response.data.length > 0) {

                    TAXA_UNICA_ID = response.data[0].idtaxaentrega;

                   document.querySelector("#txtTaxaUnicaValor").value = Number(response.data[0].valor).toFixed(2).replace('.', ',');
                    document.querySelector("#txtTaxaUnicaTempoMinimoEntrega").value = response.data[0].tempominimo;
                    document.querySelector("#txtTaxaUnicaTempoMaximoEntrega").value = response.data[0].tempomaximo;

                }

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // obtem as configurações das taxas por distancia
    listarTaxaDistancia: () => {

        app.method.get('/taxaentregatipo/taxadistancia',
            (response) => {
                console.log(response)

                app.method.loading(false);

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                // carrega a lista de taxas por distancia
                config.method.carregarListaTaxasDistancia(response.data);

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // método para carregar a lista das taxas por distancia cadastradas
    carregarListaTaxasDistancia: (list) => {

        document.querySelector('#listaTaxasDistancia').innerHTML = '';

        if (list.length > 0) {

            // preenche os produtos na tela
            list.forEach((e, i) => {

                let tempo = '';
                let acoes = `<a class="dropdown-item" href="#!" onclick="config.method.ativarTaxaDistancia('${e.idtaxaentrega}', 0)"><i data-lucide="ban"></i>&nbsp; <b>Desativar</b></a>`;
                let status = '<span class="badge badge-success">Ativado</span>';
            
                // valida se existe tempo
                if ((e.tempominimo != null && e.tempominimo != '') && (e.tempomaximo != null && e.tempomaximo != '')) {
                    tempo = `de ${e.tempominimo} a ${e.tempomaximo} min`;
                }

                // valida os status
                if (e.ativo == 0) {
                    status = '<span class="badge badge-danger">Desativado</span>';
                    acoes = `<a class="dropdown-item" href="#!" onclick="config.method.ativarTaxaDistancia('${e.idtaxaentrega}', 1)"><i data-lucide="check"></i>&nbsp; <b>Ativar</b></a>`;
                }

                let temp = config.template.taxadistancia.replace(/\${idtaxaentrega}/g, e.idtaxaentrega)
                    .replace(/\${km}/g, `${e.distancia} km`)
                    .replace(/\${valor}/g, `R$ ${Number(e.valor).toFixed(2).replace('.', ',')}`)

                    .replace(/\${tempo}/g, tempo)
                    .replace(/\${status}/g, status)
                    .replace(/\${acao}/g, acoes)

                // adiciona a taxa na tabela
                document.querySelector("#listaTaxasDistancia").innerHTML += temp;

            });

        }
        else {

            // nenhum item cadastrado
            document.querySelector("#listaTaxasDistancia").innerHTML = `
                <tr>
                    <td colspan="5">Nenhuma taxa cadastrada.</td>
                </tr>
            `;

        }

        // Icones Lucide injetados pelo JS acima.
        if (window.lucide) lucide.createIcons();

    },

    // método para salvar a configuração de taxa única
    salvarTaxaUnica: () => {

        // valida os campos
        let valor = parseFloat(document.querySelector("#txtTaxaUnicaValor").value.replace(/\./g, '').replace(',', '.'));
        let tempominimo = parseInt(document.querySelector("#txtTaxaUnicaTempoMinimoEntrega").value.trim());
        let tempomaximo = parseInt(document.querySelector("#txtTaxaUnicaTempoMaximoEntrega").value.trim());

        if (isNaN(valor) || valor <= 0) {
            app.method.mensagem("Informe o valor da taxa, por favor.")
            return;
        }

        if (isNaN(tempominimo)) {
            tempominimo = '';
        }

        if (isNaN(tempomaximo)) {
            tempominimo = '';
        }

        let dados = {
            idtaxaentrega: TAXA_UNICA_ID,
            valor: valor,
            tempominimo: tempominimo,
            tempomaximo: tempomaximo
        }

        app.method.loading(true);

        app.method.post('/taxaentregatipo/taxaunica', JSON.stringify(dados),
            (response) => {
                console.log(response)

                app.method.loading(false);

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                app.method.mensagem(response.message, 'green');

                config.method.listarTaxaUnica();

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // adiciona uma nova taxa por distancia
    adicionarTaxaDistancia: () => {

        // valida os campos
        let distancia = parseFloat(document.querySelector('#txtTaxaDistanciaKm').value.trim());
        let valor = parseFloat(document.querySelector("#txtTaxaDistanciaValor").value.replace(/\./g, '').replace(',', '.'));
        let tempominimo = parseInt(document.querySelector("#txtTaxaDistanciaTempoMinimoEntrega").value.trim());
        let tempomaximo = parseInt(document.querySelector("#txtTaxaDistanciaTempoMaximoEntrega").value.trim());

        if (isNaN(distancia) || valor <= 0) {
            app.method.mensagem("Informe a distância corretamente (somente números).")
            return;
        }

        if (isNaN(valor) || valor <= 0) {
            app.method.mensagem("Informe o valor da taxa, por favor.")
            return;
        }

        if (isNaN(tempominimo)) {
            tempominimo = '';
        }

        if (isNaN(tempomaximo)) {
            tempominimo = '';
        }

        let dados = {
            distancia: distancia, 
            valor: valor,
            tempominimo: tempominimo,
            tempomaximo: tempomaximo
        }

        app.method.loading(true);

        app.method.post('/taxaentregatipo/taxadistancia', JSON.stringify(dados),
            (response) => {
                console.log(response)

                app.method.loading(false);

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                app.method.mensagem(response.message, 'green');

                // limpa os campos
                document.querySelector('#txtTaxaDistanciaKm').value = '';
                document.querySelector("#txtTaxaDistanciaValor").value = '';
                document.querySelector("#txtTaxaDistanciaTempoMinimoEntrega").value = '';
                document.querySelector("#txtTaxaDistanciaTempoMaximoEntrega").value = '';

                // carrega a tabela novamente
                config.method.listarTaxaDistancia();

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )


    },

    // abre a modal de remover a linha da taxa por distancia
    abrirModalRemoverTaxaDistancia: (idtaxaentrega) => {

        TAXA_DISTANCIA_SELECIONADA = idtaxaentrega;

        // abre a modal
        $('#modalRemoverTaxaDistancia').modal('show');

    },

    // remove a taxa por distancia selecionada
    removerTaxaDistancia: () => {

        app.method.loading(true);

        var dados = {
            idtaxaentrega: TAXA_DISTANCIA_SELECIONADA
        }

        app.method.post('/taxaentregatipo/taxadistancia/remover', JSON.stringify(dados),
            (response) => {
                console.log(response)

                app.method.loading(false);

                $('#modalRemoverTaxaDistancia').modal('hide');

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                app.method.mensagem(response.message, 'green');

                // carrega a tabela novamente
                config.method.listarTaxaDistancia();

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // ativar ou desativar uma taxa de distancia
    ativarTaxaDistancia: (idtaxaentrega, ativar) => {

        app.method.loading(true);

        var dados = {
            idtaxaentrega: idtaxaentrega,
            ativar: ativar
        }

        app.method.post('/taxaentregatipo/taxadistancia/ativar', JSON.stringify(dados),
            (response) => {
                console.log(response)

                app.method.loading(false);

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                app.method.mensagem(response.message, 'green');

                // carrega a tabela novamente
                config.method.listarTaxaDistancia();

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // -------- TAB FORMAS DE PAGAMENTO -----------

    // obtem as formas de pagamento
    obterConfigFormaPagamento: () => {

        app.method.loading(true);

        app.method.get('/formapagamento/painel',
            (response) => {

                app.method.loading(false);

                if (response.status == "error") {
                    console.log(response.message)
                    return;
                }

                console.log(response.data)

                let pix = response.data.filter((e) => { return e.idformapagamento == 1 });
                let dinheiro = response.data.filter((e) => { return e.idformapagamento == 2 });
                let cartaocredito = response.data.filter((e) => { return e.idformapagamento == 3 });
                let cartaodebito = response.data.filter((e) => { return e.idformapagamento == 4 });

                // valida as configs
                config.method.changeOpcaoFormaPagamento(1, 'pix', pix[0].ativo);
                config.method.changeOpcaoFormaPagamento(2, 'dinheiro', dinheiro[0].ativo);
                config.method.changeOpcaoFormaPagamento(3, 'cartaocredito', cartaocredito[0].ativo);
                config.method.changeOpcaoFormaPagamento(4, 'cartaodebito', cartaodebito[0].ativo);


            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )

    },

    // clique na forma de pagamento
    changeOpcaoFormaPagamento: (id, input, isCheck) => {

        let check = document.querySelector("#chkFormaPagamento-" + input).checked;

        if (isCheck != undefined) {
            check = isCheck;
        }

        if (check) {
            document.querySelector("#chkFormaPagamento-" + input).checked = true;

            // valida se é o click no botão
            if (isCheck == undefined) {
                config.method.salvarOpcaoFormaPagamento(id, true);
            }

        }
        else {
            document.querySelector("#chkFormaPagamento-" + input).checked = false;

            // valida se é o click no botão
            if (isCheck == undefined) {
                config.method.salvarOpcaoFormaPagamento(id, false);
            }
        }


    },

    // salva a opção de forma de pagamento
    salvarOpcaoFormaPagamento: (id, ativar) => {

        app.method.loading(true);

        var dados = {
            forma: id,
            ativar: ativar ? 1 : 0
        }

        app.method.post('/formapagamento/ativar', JSON.stringify(dados),
            (response) => {
                console.log(response)

                app.method.loading(false);

                if (response.status === 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                app.method.mensagem(response.message, 'green');

            },
            (error) => {
                app.method.loading(false);
                console.log('error', error)
            }
        )


    }


}

config.template = {

    taxadistancia: `
        <tr>
            <td>Até \${km}</td>
            <td>\${valor}</td>
            <td>\${tempo}</td>
            <td>\${status}</td>
            <td>
                <div class="dropdown">
                    <button class="btn btn-white btn-sm" type="button" data-bs-toggle="dropdown" aria-expanded="false">
                        <i data-lucide="ellipsis-vertical"></i>
                    </button>
                    <div class="dropdown-menu">
                        \${acao}
                        <a class="dropdown-item color-red" href="#!" onclick="config.method.abrirModalRemoverTaxaDistancia('\${idtaxaentrega}')"><i data-lucide="trash-2"></i>&nbsp; <b>Remover</b></a>
                    </div>
                </div>
            </td>
        </tr>
    `

}