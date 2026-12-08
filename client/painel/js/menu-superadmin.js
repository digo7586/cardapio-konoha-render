// Mostra o link "Lojas" do menu SÓ para o super-admin (empresa 1).
// Incluído em todas as páginas do painel, depois de app.js. O link
// nasce escondido (class "hidden") e só aparece quando o servidor
// confirma, via GET /lojas/perfil, que o admin logado é super-admin.
// A segurança real está no servidor (endpoints com 403); isto aqui é
// só visibilidade — um admin comum nunca vê o link, e mesmo digitando
// a URL direto ele é barrado (lojas.js redireciona + o servidor dá 403).
document.addEventListener("DOMContentLoaded", function (event) {
    try {
        app.method.get('/lojas/perfil',
            function (response) {
                if (response && response.status === 'success' && response.data && response.data.ehSuperAdmin) {
                    Array.from(document.querySelectorAll('.menu-item-lojas')).forEach(function (el) {
                        el.classList.remove('hidden');
                    });
                }
            },
            function () {
                // Sem perfil (token inválido, sem rede etc.): o link
                // continua escondido. Não faz nada — a página que
                // precisa do token já redireciona para o login.
            }
        );
    } catch (e) {
        // Se app.js ainda não carregou, o link continua escondido.
    }
});
