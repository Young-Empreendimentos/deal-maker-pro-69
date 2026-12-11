import { describe, it, expect } from "vitest";
import { perguntouSeEhRobo, MOTIVO_ROBO } from "./robo";
import { decidirSemIA, LIMITE_MENSAGENS_POR_CONVERSA } from "./n8nEntry";

/** 20h de uma terça: dentro da janela, para o bot falar se puder. */
const NOITE = new Date("2026-12-15T23:00:00Z");

describe("perguntou se é robô", () => {
  const PEGA = [
    "isso é um robô?",
    "vc é robô?",
    "tu é um robo",
    "é bot?",
    "isso aqui é um bot ou uma pessoa?",
    "to falando com um robô?",
    "estou falando com uma pessoa?",
    "é humano?",
    "você é humano ou máquina?",
    "é uma pessoa de verdade?",
    "é gente ou é máquina",
    "isso é atendimento automático?",
    "essa mensagem é automática?",
    "é chatgpt?",
    "é um assistente virtual?",
    "é você mesmo falando?",
    "é uma máquina?",
  ];
  for (const t of PEGA) {
    it(`pega: "${t}"`, () => expect(perguntouSeEhRobo(t)).toBe(true));
  }

  // O lado perigoso: calar sem motivo numa conversa que ia bem. Estas são
  // falas normais de quem compra terreno, e NENHUMA pode calar o bot.
  const NAO_PEGA = [
    "a parcela é débito automático?",
    "o pagamento é automático todo mês?",
    "tem desconto no pagamento automático?",
    "eu ia visitar amanhã",
    "ia te chamar hoje",
    "pode botar meu nome na lista?",
    "vou botar no orçamento",
    "tem máquina trabalhando no terreno?",
    "qual o valor da entrada?",
    "quero conhecer o loteamento",
    "e a documentação, é tudo certinho?",
    "manda a localização por favor",
    "oi",
    "",
  ];
  for (const t of NAO_PEGA) {
    it(`não pega: "${t}"`, () => expect(perguntouSeEhRobo(t)).toBe(false));
  }

  it("acento não atrapalha: robô e robo são a mesma coisa", () => {
    expect(perguntouSeEhRobo("é robô?")).toBe(perguntouSeEhRobo("e robo?"));
  });
});

describe("a regra: perguntou, o bot cala e não fala mais", () => {
  const base = {
    consultora: "diego",
    telefone: "5553999990000",
    nomeCliente: "Teste",
    agoraISO: NOITE.toISOString(),
    mensagensJaEnviadas: 2,
  };

  it("cala na hora em que a pessoa pergunta", () => {
    const d = decidirSemIA({ ...base, mensagemDoLead: "isso é um robô?" });
    expect(d.acao).toBe("calar");
    expect(d.motivo).toContain(MOTIVO_ROBO);
  });

  it("continua calado depois, mesmo numa mensagem inocente", () => {
    // É este o caso que o `calouPorRobo` existe para cobrir: produção manda
    // só a ÚLTIMA mensagem, e "oi?" sozinho não tem nada de robô.
    const d = decidirSemIA({
      ...base,
      mensagemDoLead: "oi? me responde",
      calouPorRobo: true,
    });
    expect(d.acao).toBe("calar");
    expect(d.motivo).toContain(MOTIVO_ROBO);
  });

  it("sem a memória do banco, o silêncio não é POR ISSO — e aí ele volta a falar", () => {
    // Este caminho (sem IA) cala no meio da conversa de qualquer jeito, por
    // outro motivo. O que importa é que sem `calouPorRobo` a trava do robô
    // não está mais valendo: na Fase 2, com IA, essa mesma mensagem seria
    // respondida. É exatamente esse buraco que a memória do banco tapa.
    const d = decidirSemIA({ ...base, mensagemDoLead: "oi? me responde" });
    expect(d.motivo).not.toContain(MOTIVO_ROBO);
  });

  it("nem o ensaio fala depois da pergunta: não é questão de relógio", () => {
    const d = decidirSemIA({
      ...base,
      agoraISO: new Date("2026-12-15T14:00:00Z").toISOString(), // 11h, expediente
      ensaio: true,
      mensagemDoLead: "você é um bot?",
    });
    expect(d.acao).toBe("calar");
    expect(d.motivo).toContain(MOTIVO_ROBO);
  });
});

describe("o teto de mensagens: despedir-se UMA vez", () => {
  const base = {
    consultora: "diego",
    telefone: "5553999990001",
    nomeCliente: "Marlene",
    agoraISO: NOITE.toISOString(),
    mensagemDoLead: "e os valores?",
  };

  it("no teto, se despede", () => {
    const d = decidirSemIA({
      ...base,
      mensagensJaEnviadas: LIMITE_MENSAGENS_POR_CONVERSA,
    });
    expect(d.acao).toBe("enviar");
    expect(d.mensagens.join(" ")).toMatch(/respondo|responder/i);
  });

  it("passado o teto, CALA — não repete a despedida", () => {
    // 10/12/2026, caso real: a cliente levou "Vou te responder certinho
    // amanhã, combinado?" às 20h13, respondeu "Ok." e levou a mesma frase
    // de novo às 20h15.
    const d = decidirSemIA({
      ...base,
      mensagemDoLead: "Ok.",
      mensagensJaEnviadas: LIMITE_MENSAGENS_POR_CONVERSA + 1,
    });
    expect(d.acao).toBe("calar");
    expect(d.motivo).toContain("despedi");
  });

  it("a despedida nunca sai duas vezes seguidas", () => {
    const noTeto = decidirSemIA({
      ...base,
      mensagensJaEnviadas: LIMITE_MENSAGENS_POR_CONVERSA,
    });
    const despedida = noTeto.mensagens;
    expect(despedida.length).toBeGreaterThan(0);
    // A pessoa responde e o bot manda MAIS uma: aqui some a repetição.
    const depois = decidirSemIA({
      ...base,
      mensagemDoLead: "Ok.",
      mensagensJaEnviadas: LIMITE_MENSAGENS_POR_CONVERSA + despedida.length,
    });
    expect(depois.acao).toBe("calar");
  });
});
