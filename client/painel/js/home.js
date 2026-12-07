document.addEventListener("DOMContentLoaded", function (event) {
    home.event.init();
});

var home = {};

home.event = {

    init: () => {

        app.method.loading(true);
        app.method.validaToken();
        app.method.carregarDadosEmpresa();
        home.method.carregarResumo();

        setTimeout(() => {
            app.method.loading(false);
        }, 1000);
        
    }

}

home.method = {

    // resumo do dia: pedidos, faturamento e ticket médio de hoje + pendentes agora
    carregarResumo: () => {

        const hoje = new Date();
        const dia = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;

        const formatarReais = (valor) => `R$ ${Number(valor).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

        // faturamento de hoje (mesma conta da página de relatório)
        app.method.post('/faturamento/filtrar', JSON.stringify({ datainicio: dia, datafim: dia, categoria: 0 }),
            (response) => {

                if (response.status === 'error' || !response.data) return;

                let totalFaturado = 0;
                let totalPedidos = 0;

                response.data.forEach((e) => {
                    totalFaturado += Number(e.total) || 0;
                    totalPedidos += Number(e.pedidos) || 0;
                });

                const elPedidos = document.querySelector('#lblPedidosHoje');
                const elFaturamento = document.querySelector('#lblFaturamentoHoje');
                const elTicket = document.querySelector('#lblTicketMedioHoje');

                if (elPedidos) elPedidos.textContent = totalPedidos;
                if (elFaturamento) elFaturamento.textContent = formatarReais(totalFaturado);
                if (elTicket) elTicket.textContent = totalPedidos > 0 ? formatarReais(totalFaturado / totalPedidos) : '-';

            },
            () => { }
        );

        // pedidos pendentes agora
        app.method.get('/pedido/painel/1',
            (response) => {

                if (response.status === 'error' || !response.data) return;

                const el = document.querySelector('#lblPendentesHoje');
                if (el) el.textContent = response.data.length;

            },
            () => { }
        );

    }

}