document.addEventListener("DOMContentLoaded", function (event) {
    esqueciSenha.event.init();
});

var esqueciSenha = {};

esqueciSenha.event = {

    init: () => {

        document.querySelector("#btnEnviarLink").onclick = (e) => {
            e.preventDefault();
            esqueciSenha.method.validaEmail();
        }

    }

}

esqueciSenha.method = {

    validaEmail: () => {

        let email = document.querySelector("#txtEmailRecuperacao").value.trim();

        if (email.length == 0) {
            app.method.mensagem("Informe o E-mail, por favor", 'red', 3000);
            document.querySelector("#txtEmailRecuperacao").focus();
            return;
        }

        if (email.indexOf('@') == -1 || email.indexOf('.') == -1) {
            app.method.mensagem("Informe um e-mail válido, por favor", 'red', 3000);
            document.querySelector("#txtEmailRecuperacao").focus();
            return;
        }

        esqueciSenha.method.enviarLink(email);

    },

    enviarLink: (email) => {

        var dados = {
            email: email
        }

        app.method.post('/recuperar-senha', JSON.stringify(dados),
            (response) => {
                console.log(response)

                // A resposta é a mesma exista o e-mail ou não: nunca revela
                // se o e-mail está cadastrado.
                if (response.status == 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                if (response.status == "success") {
                    // Mensagem verde, igual à vermelha de erro, mas de sucesso.
                    // Fica 10s na tela para dar tempo de ler.
                    app.method.mensagem(response.message, 'green', 10000);
                    document.querySelector("#txtEmailRecuperacao").value = '';
                }

            },
            (xhr, ajaxOptions, error) => {
                console.log('xhr', xhr)
                console.log('ajaxOptions', ajaxOptions)
                console.log('error', error)
                app.method.mensagem("Não foi possível enviar o pedido. Tente novamente mais tarde.");
            }, true
        )

    }

}
