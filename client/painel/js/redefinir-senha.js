document.addEventListener("DOMContentLoaded", function (event) {
    redefinirSenha.event.init();
});

var redefinirSenha = {};

redefinirSenha.event = {

    init: () => {

        var token = new URLSearchParams(window.location.search).get('token');

        if (!token) {
            app.method.mensagem("Link inválido ou expirado. Solicite uma nova redefinição de senha.", 'red', 6000);
            document.querySelector("#btnRedefinirSenha").style.display = 'none';
            return;
        }

        document.querySelector("#btnRedefinirSenha").onclick = (e) => {
            e.preventDefault();
            redefinirSenha.method.validaSenhas(token);
        }

    }

}

redefinirSenha.method = {

    validaSenhas: (token) => {

        let novaSenha = document.querySelector("#txtNovaSenha").value.trim();
        let confirmarSenha = document.querySelector("#txtConfirmarSenha").value.trim();

        if (novaSenha.length == 0 || confirmarSenha.length == 0) {
            app.method.mensagem("Informe a nova senha e a confirmação, por favor", 'red', 3000);
            return;
        }

        if (novaSenha.length < 6) {
            app.method.mensagem("A nova senha precisa ter no mínimo 6 caracteres", 'red', 3000);
            document.querySelector("#txtNovaSenha").focus();
            return;
        }

        if (novaSenha != confirmarSenha) {
            app.method.mensagem("As senhas não são iguais. Confira e tente de novo", 'red', 3000);
            document.querySelector("#txtConfirmarSenha").focus();
            return;
        }

        redefinirSenha.method.enviar(token, novaSenha);

    },

    enviar: (token, novaSenha) => {

        var dados = {
            token: token,
            novaSenha: novaSenha
        }

        app.method.post('/redefinir-senha', JSON.stringify(dados),
            (response) => {
                console.log(response)

                if (response.status == 'error') {
                    app.method.mensagem(response.message);
                    return;
                }

                if (response.status == "success") {
                    app.method.mensagem(response.message, 'green', 5000);
                    setTimeout(() => {
                        window.location.href = '/painel/login.html';
                    }, 3000);
                }

            },
            (xhr, ajaxOptions, error) => {
                console.log('xhr', xhr)
                console.log('ajaxOptions', ajaxOptions)
                console.log('error', error)
                app.method.mensagem("Não foi possível redefinir a senha. Tente novamente mais tarde.");
            }, true
        )

    }

}
