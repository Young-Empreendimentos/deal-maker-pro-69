/**
 * Exemplos de conversa do Bot de Plantão — para a Elen e para as consultoras
 * lerem ANTES de o bot falar com alguém.
 *
 * ⚠️ Nada aqui é texto escrito à mão. Cada linha sai do motor de verdade
 * (`dist-n8n/bot-plantao.js`, o mesmo bloco que vai para o n8n), com o relógio
 * congelado na hora de cada cena. Se o texto mudar no código, muda aqui.
 *
 *   node scripts/exemplos-bot.mjs     (ou: npm run bot:exemplos)
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";

const RAIZ = path.resolve(import.meta.dirname, "..");
const BLOCO = await readFile(path.join(RAIZ, "dist-n8n/bot-plantao.js"), "utf8");

/** Carrega o motor com o relógio parado num instante. */
function motorEm(instanteISO) {
  const Real = Date;
  const Congelado = new Proxy(Real, {
    construct: (alvo, args) =>
      args.length === 0 ? new alvo(instanteISO) : new alvo(...args),
    get: (alvo, prop) =>
      prop === "now" ? () => new Real(instanteISO).getTime() : alvo[prop],
  });
  const ctx = vm.createContext({ Date: Congelado, console });
  vm.runInContext(BLOCO, ctx);
  return ctx.BotPlantao;
}

/* ------------------------------------------------------------------ *
 * Impressão
 * ------------------------------------------------------------------ */

const cinza = (t) => `\x1b[90m${t}\x1b[0m`;
const verde = (t) => `\x1b[32m${t}\x1b[0m`;
const amarelo = (t) => `\x1b[33m${t}\x1b[0m`;
const negrito = (t) => `\x1b[1m${t}\x1b[0m`;

function cena(titulo, quando, consultora) {
  const d = new Date(quando);
  const hora = d.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  console.log(`\n${negrito("── " + titulo)}`);
  console.log(cinza(`   ${hora} (BRT) · caixa: ${consultora}`));
}

const cliente = (t) => console.log(cinza("   cliente ·") + ` ${t}`);

function bot(d) {
  if (!d || d.acao === "calar" || !d.mensagens?.length) {
    console.log(amarelo("   (o bot fica quieto)") + cinza(` — ${d?.motivo ?? ""}`));
    return;
  }
  const min = Math.round(d.atrasoSeg / 60);
  console.log(cinza(`   bot · depois de ${min} min:`));
  for (const m of d.mensagens) {
    for (const linha of m.split("\n")) console.log(verde(`        ${linha}`));
    console.log("");
  }
  if (d.origem === "frase_fixa" && d.motivo) {
    console.log(cinza(`        ↑ texto fixo, porque ${d.motivo}`));
  }
  if (d.email) {
    console.log(cinza(`   e-mail para ${d.email.para}:`));
    console.log(cinza(`        ${d.email.assunto}`));
    for (const l of d.email.corpo.split("\n")) console.log(cinza(`        ${l}`));
  }
}

/** A IA responde isto; o validador decide se sai. */
const daIA = (mensagens, visita = null) =>
  JSON.stringify({ mensagens, visita });

/* ------------------------------------------------------------------ *
 * As cenas
 * ------------------------------------------------------------------ */

const NOITE = "2026-12-03T23:10:00Z"; // quinta, 20h10 BRT
const MADRUGADA = "2026-12-04T04:30:00Z"; // sexta, 1h30 BRT
const MEIO_DIA = "2026-12-03T15:20:00Z"; // quinta, 12h20 BRT
const MANHA = "2026-12-04T10:45:00Z"; // sexta, 7h45 BRT
const EXPEDIENTE = "2026-12-03T12:00:00Z"; // quinta, 9h BRT

console.log(negrito("\nCOMO O BOT RESPONDE — saído do motor, não escrito à mão\n"));
console.log(cinza("Seis consultores: Helen, Joana, Andreza, Diego, Bernardo, Luciane."));

/* 1 — lead novo escreve à noite -------------------------------------- */
{
  cena("1. Lead novo escreve à noite", NOITE, "Luciane");
  const B = motorEm(NOITE);
  cliente("Boa noite, vi os terrenos de vocês. Ainda tem disponível?");
  bot(
    B.decidirSemIA({
      consultora: "luciane",
      nomeCliente: "Marcos Antônio",
      mensagemDoLead: "Boa noite, vi os terrenos de vocês. Ainda tem disponível?",
      telefone: "5553999112233",
    }),
  );
}

/* 2 — veio de anúncio: não pergunta o óbvio -------------------------- */
{
  cena("2. O cliente já disse que veio do anúncio", NOITE, "Diego");
  const B = motorEm(NOITE);
  const msg =
    "Olá, vi seu anúncio sobre a entrada e parcela, como funciona?\n" +
    "Terrenos à venda 🏡Terrenos disponíveis no Morada!";
  cliente(msg.split("\n")[0]);
  cliente(cinza("[mensagem veio com o card do anúncio do Facebook]"));
  bot(
    B.decidirSemIA({
      consultora: "diego",
      nomeCliente: "Jeferson",
      mensagemDoLead: msg,
      referralDoMeta: true,
      telefone: "5553988776655",
    }),
  );
  console.log(cinza("   ↑ não repete 'veio de anúncio?': ele já disse."));
}

/* 3 — o bot puxa conversa (outbound) --------------------------------- */
{
  cena("3. Lead se cadastrou no site e não escreveu", NOITE, "Bernardo");
  const B = motorEm(NOITE);
  cliente(cinza("(não escreveu nada — só preencheu o formulário, há 4 minutos)"));
  bot(
    B.decidirSemIA({
      consultora: "bernardo",
      nomeCliente: "Patrícia",
      minutosDesdeCadastro: 4,
      telefone: "5553977665544",
    }),
  );
}

/* 4 — pergunta de preço ---------------------------------------------- */
{
  cena("4. O cliente pergunta o preço", NOITE, "Helen");
  const B = motorEm(NOITE);
  cliente("Qual o valor da entrada?");
  console.log(cinza("   a IA tentou responder: 'A entrada fica em torno de R$ 15.000...'"));
  bot(
    B.concluir(
      { consultora: "helen", nomeCliente: "Carla", mensagensJaEnviadas: 2, agoraISO: NOITE },
      daIA(["A entrada fica em torno de R$ 15.000 e as parcelas em 36x."]),
    ),
  );
  console.log(cinza("   ↑ o validador barrou e trocou por texto aprovado."));
}

/* 5 — pergunta sobre o financiamento --------------------------------- */
{
  cena("5. O cliente pergunta do financiamento", MADRUGADA, "Joana");
  const B = motorEm(MADRUGADA);
  cliente("Vocês financiam? Preciso passar no banco?");
  bot(
    B.concluir(
      { consultora: "joana", nomeCliente: "Rogério", mensagensJaEnviadas: 2, agoraISO: MADRUGADA },
      daIA([B.FRASES.modalidade_sem_burocracia]),
    ),
  );
  console.log(cinza("   ↑ frase aprovada pela Elen, sai palavra por palavra."));
}

/* 6 — marca a visita -------------------------------------------------- */
{
  cena("6. O cliente marca a visita", NOITE, "Diego");
  const B = motorEm(NOITE);
  cliente("Posso ir sexta às 10h?");
  bot(
    B.concluir(
      {
        consultora: "diego",
        nomeCliente: "Jeferson",
        telefone: "5553988776655",
        mensagensJaEnviadas: 3,
        agoraISO: NOITE,
      },
      daIA(["Perfeito!"], {
        dataISO: "2026-12-04T10:00:00-03:00",
        trechoDoCliente: "posso ir sexta às 10h",
      }),
    ),
  );
}

/* 7 — horário que não dá --------------------------------------------- */
{
  cena("7. O cliente pede um horário fora da agenda", NOITE, "Luciane");
  const B = motorEm(NOITE);
  cliente("Só consigo depois das 20h, pode ser?");
  bot(
    B.concluir(
      { consultora: "luciane", nomeCliente: "Marcos", telefone: "5553999112233", mensagensJaEnviadas: 3, agoraISO: NOITE },
      daIA(["Vou ver aqui"], { dataISO: "2026-12-04T20:30:00-03:00", trechoDoCliente: "depois das 20h" }),
    ),
  );
}

/* 8 — domingo --------------------------------------------------------- */
{
  cena("8. O cliente pede domingo", NOITE, "Helen");
  const B = motorEm(NOITE);
  cliente("Domingo de manhã dá?");
  bot(
    B.concluir(
      { consultora: "helen", nomeCliente: "Carla", mensagensJaEnviadas: 3, agoraISO: NOITE },
      daIA(["Deixa eu ver"], { dataISO: "2026-12-06T10:00:00-03:00", trechoDoCliente: "domingo de manhã" }),
    ),
  );
}

/* 9 — dúvida técnica -------------------------------------------------- */
{
  cena("9. Pergunta que o bot não sabe responder", MEIO_DIA, "Andreza");
  const B = motorEm(MEIO_DIA);
  cliente("A escritura sai em quanto tempo depois de quitar?");
  console.log(cinza("   a IA tentou explicar o processo de escritura"));
  bot(
    B.concluir(
      { consultora: "andreza", nomeCliente: "Dona Íris", mensagensJaEnviadas: 2, agoraISO: MEIO_DIA },
      daIA(["A escritura costuma sair em até 90 dias após a quitação do contrato."]),
    ),
  );
}

/* 10 — o bom dia das 7h45 --------------------------------------------- */
{
  cena("10. Não respondeu a noite toda", MANHA, "Diego");
  const B = motorEm(MANHA);
  cliente(cinza("(o bot falou às 20h10 e ele não respondeu)"));
  bot(
    B.decidirBomDia({
      consultora: "diego",
      nomeCliente: "Jeferson",
      telefone: "5553988776655",
      minutosDesdeUltimaDoBot: 695,
      leadRespondeu: false,
      jaMandouBomDia: false,
      agoraISO: MANHA,
    }),
  );
}

/* 11 — quando ele NÃO fala -------------------------------------------- */
console.log(`\n${negrito("── 11. Quando o bot fica quieto")}`);
{
  const casos = [
    [
      "é horário de expediente",
      EXPEDIENTE,
      { consultora: "diego", mensagemDoLead: "oi", nomeCliente: "Ana" },
    ],
    [
      "a consultora já atende esse número",
      NOITE,
      { consultora: "diego", mensagemDoLead: "oi", consultoraJaRespondeu: true },
    ],
    [
      "caixa da Carolini (fora do bot)",
      NOITE,
      { consultora: "carolini", mensagemDoLead: "oi" },
    ],
    [
      "lead antigo da fila, de madrugada",
      MADRUGADA,
      { consultora: "luciane", minutosDesdeCadastro: 600 },
    ],
  ];
  for (const [nome, quando, entrada] of casos) {
    const B = motorEm(quando);
    const d = B.decidirSemIA({ ...entrada, agoraISO: quando });
    const falou = d.mensagens?.length > 0;
    const texto = falou ? verde("FALA") : amarelo("cala");
    console.log(`   ${texto} · ${nome}${falou ? "" : cinza(` — ${d.motivo}`)}`);
    if (falou) for (const m of d.mensagens) console.log(verde(`        ${m}`));
  }
}

/* 12 — o teto de mensagens ------------------------------------------- */
{
  cena("12. O bot já falou 6 vezes nesta conversa", NOITE, "Helen");
  const B = motorEm(NOITE);
  cliente("E aí, tem mais fotos?");
  bot(
    B.decidirSemIA({
      consultora: "helen",
      nomeCliente: "Carla",
      mensagemDoLead: "E aí, tem mais fotos?",
      mensagensJaEnviadas: 6,
      agoraISO: NOITE,
    }),
  );
  console.log(cinza("   ↑ teto de 6 por plantão: encerra educado em vez de insistir."));
}

/* 13 — onde fica ------------------------------------------------------ */
{
  cena("13. O cliente pergunta onde fica", NOITE, "Diego");
  const B = motorEm(NOITE);
  cliente("Onde fica mesmo o loteamento?");
  bot(
    B.decidirSemIA({
      consultora: "diego",
      nomeCliente: "Jeferson",
      mensagemDoLead: "Onde fica mesmo o loteamento?",
      mensagensJaEnviadas: 2,
      historico: [{ de: "cliente", texto: "Onde fica mesmo o loteamento?" }],
      agoraISO: NOITE,
    }),
  );
  console.log(cinza("   ↑ resposta do próprio consultor, sem IA nenhuma."));
}

/* 14 — que dias atendem ----------------------------------------------- */
{
  cena("14. O cliente pergunta que dias atendem", MADRUGADA, "Helen");
  const B = motorEm(MADRUGADA);
  cliente("Vocês atendem sábado?");
  bot(
    B.decidirSemIA({
      consultora: "helen",
      nomeCliente: "Carla",
      mensagemDoLead: "Vocês atendem sábado?",
      mensagensJaEnviadas: 2,
      historico: [{ de: "cliente", texto: "Vocês atendem sábado?" }],
      agoraISO: MADRUGADA,
    }),
  );
}

/* 15 — o diferencial do financiamento --------------------------------- */
{
  cena("15. O cliente pergunta do financiamento", NOITE, "Bernardo");
  const B = motorEm(NOITE);
  cliente("Meu nome está sujo, consigo comprar?");
  bot(
    B.decidirSemIA({
      consultora: "bernardo",
      nomeCliente: "Patrícia",
      mensagemDoLead: "Meu nome está sujo, consigo comprar?",
      mensagensJaEnviadas: 2,
      historico: [{ de: "cliente", texto: "Meu nome está sujo, consigo comprar?" }],
      agoraISO: NOITE,
    }),
  );
  console.log(cinza("   ↑ sem análise de crédito é o que mais segura o lead."));
}

/* 16 — o almoço -------------------------------------------------------- */
{
  cena("16. Conversa no horário do almoço", MEIO_DIA, "Luciane");
  const B = motorEm(MEIO_DIA);
  cliente("E aí, me conta mais sobre o bairro");
  bot(
    B.decidirSemIA({
      consultora: "luciane",
      nomeCliente: "Marcos",
      mensagemDoLead: "E aí, me conta mais sobre o bairro",
      mensagensJaEnviadas: 2,
      historico: [{ de: "cliente", texto: "E aí, me conta mais sobre o bairro" }],
      agoraISO: MEIO_DIA,
    }),
  );
  console.log(cinza("   ↑ vale das 12h às 13h30, que é quando ela está mesmo almoçando."));
}

console.log(cinza("\nTudo acima saiu de dist-n8n/bot-plantao.js. Mudou o código, muda aqui.\n"));
