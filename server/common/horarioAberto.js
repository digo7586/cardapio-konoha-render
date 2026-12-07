// Regra única de "loja aberta?" — usada por:
//   - server/controllers/empresa.js (validarEmpresaAberta)
//   - server/routes/empresa.js (GET /empresa/open)
//   - server/routes/horario.js (GET /api/horario)
//
// Entrada:
//   horarios: linhas da tabela horario
//     { diainicio, diafim, iniciohorarioum, fimhorarioum,
//       iniciohorariodois, fimhorariodois }
//     diainicio/diafim: 0 (domingo) .. 6 (sábado)
//     horários no formato "HH:mm" (ou "HH:mm:ss").
//   diaSemana: dia de "hoje" no fuso da loja, 0 (domingo) .. 6 (sábado)
//   minutosAgora: minutos desde 00:00 de hoje (0..1439)
//
// Regras:
//   - Um dia está no intervalo [diainicio, diafim], com volta de semana
//     (ex.: sexta(5) a domingo(0) cobre 5, 6 e 0).
//   - Um período [inicio, fim] com fim > inicio vale no mesmo dia.
//   - Um período com fim < inicio cruza a meia-noite (ex.: 18:00–01:00):
//     vale da abertura até 23:59 do dia e de 00:00 até o fechamento do
//     dia seguinte — por isso também se olha o dia anterior.
//   - Período com fim == inicio é vazio e é ignorado.
//   - Período 2 vazio (null) é ignorado.

function toMinutes(str) {
    if (str === null || str === undefined || str === '') return null;
    const partes = String(str).split(':');
    const h = Number(partes[0]);
    const m = Number(partes[1] || 0);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    return h * 60 + m;
}

// dia d está dentro do intervalo de dias [inicio, fim] (com volta de semana)
function diaNoIntervalo(d, inicio, fim) {
    if (inicio <= fim) return d >= inicio && d <= fim;
    return d >= inicio || d <= fim; // ex.: sexta(5) a domingo(0)
}

// O período cobre "agora" na parte do dia em que ele começa?
function periodoCobreHoje(inicio, fim, minutos) {
    if (inicio == null || fim == null) return false;
    if (fim > inicio) return minutos >= inicio && minutos <= fim;
    if (fim < inicio) return minutos >= inicio; // cruza a meia-noite: parte da noite
    return false; // fim == inicio: período vazio
}

// O período (que começou ontem e cruzou a meia-noite) cobre "agora"
// na madrugada de hoje?
function periodoCobreMadrugada(inicio, fim, minutos) {
    if (inicio == null || fim == null) return false;
    if (fim < inicio) return minutos <= fim; // parte da madrugada
    return false;
}

function estaAberto(horarios, diaSemana, minutosAgora) {
    if (!horarios || horarios.length === 0) return false;

    const diaAnterior = (diaSemana + 6) % 7;

    return horarios.some((h) => {
        const di = Number(h.diainicio);
        const df = Number(h.diafim);
        if (!Number.isFinite(di) || !Number.isFinite(df)) return false;

        const i1 = toMinutes(h.iniciohorarioum);
        const f1 = toMinutes(h.fimhorarioum);
        const i2 = toMinutes(h.iniciohorariodois);
        const f2 = toMinutes(h.fimhorariodois);

        // Hoje: períodos do dia (inclui a parte da noite de quem cruza a meia-noite)
        if (diaNoIntervalo(diaSemana, di, df)) {
            if (periodoCobreHoje(i1, f1, minutosAgora)) return true;
            if (periodoCobreHoje(i2, f2, minutosAgora)) return true;
        }

        // Madrugada: faixa que começou ontem e cruzou a meia-noite
        if (diaNoIntervalo(diaAnterior, di, df)) {
            if (periodoCobreMadrugada(i1, f1, minutosAgora)) return true;
            if (periodoCobreMadrugada(i2, f2, minutosAgora)) return true;
        }

        return false;
    });
}

module.exports = { estaAberto, toMinutes, diaNoIntervalo };
