import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { classificarPergunta } from "./pergunta";
import { concluir, decidirSemIA, preparar } from "./n8nEntry";
import { PERSONAS, NO_AR } from "./abertura";

// Estes testes são do CONTEÚDO (endereço, frases, e-mail de cada um), não
// do piloto. Com só o Diego no ar os outros calariam e o teste não diria
// nada sobre o que ele deveria falar. Quem guarda o piloto é piloto.test.ts.
beforeAll(() => {
  for (const chave of Object.keys(PERSONAS)) {
    if (!NO_AR.includes(chave)) NO_AR.push(chave);
  }
});
afterAll(() => {
  NO_AR.splice(0, NO_AR.length, "diego");
});
import { validar } from "./estilo";
import { FRASES, frase, type ChaveFrase } from "./frases";

/**
 * A frase aprovada como ela sai NAQUELE momento: o tempo dela é calculado
 * (Elen, 08/12/2026 — "não pode falar amanhã no escritório").
 *
 * Estes testes todos rodam de noite, que é quando o bot fala.
 */
const NOITE_DOS_TESTES = "2026-12-03T23:00:00Z"; // quinta, 20h BRT
const F = (chave: ChaveFrase, agoraISO = NOITE_DOS_TESTES) =>
  frase(chave, new Date(agoraISO));

describe("classificar a pergunta do cliente", () => {
  // As frases abaixo são de leads reais (crm_atendimento_mensagens, 90 dias).
  const reais: Array<[string, string]> = [
    ["Onde fica mesmo o loteamento", "localizacao"],
    ["Aonde q e o endereço desse terreno ?", "localizacao"],
    ["Onde fica?", "localizacao"],
    ["Aonde se localiza", "localizacao"],
    ["Sim. Poderia me dizer, onde é esse bairro?", "localizacao"],
    ["Bom dia, onde ficam os terrenos?!", "localizacao"],
    ["Qual o valor da entrada?", "dinheiro"],
    ["Sim quanto seria a entrada e prestações", "dinheiro"],
    ["vi seu anúncio sobre a entrada e parcela, como funciona?", "dinheiro"],
    ["Que dias vocês atendem?", "dias_de_visita"],
    ["Qual o horário de vocês?", "dias_de_visita"],
    ["Vocês atendem sábado?", "dias_de_visita"],
    ["quando posso ir conhecer?", "dias_de_visita"],
    ["A escritura sai em quanto tempo depois de quitar?", "dinheiro"],
    ["Tem água e luz no terreno?", "outra"],
    ["Oi", "outra"],
    ["", "outra"],
  ];

  for (const [texto, esperado] of reais) {
    it(`"${texto.slice(0, 40)}" -> ${esperado}`, () => {
      expect(classificarPergunta(texto)).toBe(esperado);
    });
  }

  it("dinheiro ganha de localização quando vêm juntos", () => {
    // "Queria saber onde fica e qual valor" — se responder só o endereço,
    // parece que fugiu da pergunta de preço. Melhor tratar o valor.
    expect(
      classificarPergunta("Queria saber mais sobre o loteamento onde fica e qual valor"),
    ).toBe("dinheiro");
  });
});

describe("o recuo responde o que dá para responder", () => {
  const daIA = (t: string) => JSON.stringify({ mensagens: [t], visita: null });
  const NOITE = "2026-12-03T23:00:00Z";
  const ctx = (consultora: string, pergunta: string) => ({
    consultora,
    nomeCliente: "Jeferson",
    mensagensJaEnviadas: 2,
    agoraISO: NOITE,
    historico: [{ de: "cliente" as const, texto: pergunta }],
  });

  it("onde fica: responde com o texto do próprio consultor", () => {
    const d = concluir(ctx("diego", "Onde fica?"), daIA("Fica ali — perto do centro."));
    expect(d.mensagens[0]).toBe(PERSONAS.diego.ondeFica);
    expect(d.mensagens[0]).toContain("Passo das Pedras");
  });

  it("cada empreendimento tem o seu endereço", () => {
    const d = concluir(ctx("helen", "onde ficam os terrenos?"), daIA("Vale ressaltar que estou à disposição para ajudar."));
    expect(d.mensagens[0]).toContain("BR-158");
    expect(d.mensagens[0]).not.toContain("Passo das Pedras");
  });

  it("que dias atendem: responde a janela de visita", () => {
    const d = concluir(ctx("luciane", "Vocês atendem sábado?"), daIA("Vale ressaltar que estou à disposição para ajudar."));
    expect(d.mensagens[0]).toBe(F("dias_de_visita"));
  });

  it("valor: a desculpa do escritório", () => {
    const d = concluir(ctx("diego", "Qual o valor da entrada?"), daIA("Vale ressaltar que estou à disposição para ajudar."));
    expect(d.mensagens[0]).toBe(F("sem_valor_so_no_escritorio"));
  });

  it("o resto continua indo para amanhã, com o gancho", () => {
    const d = concluir(ctx("diego", "Tem água e luz no terreno?"), daIA("Tem sim — tudo pronto, não hesite em perguntar."));
    expect(d.mensagens[0]).toBe(F("duvida_tecnica_amanha"));
    expect(d.mensagens[0]).toContain("já conhece o empreendimento");
  });

  it("toda saída do recuo passa no validador", () => {
    const perguntas = [
      "Onde fica?",
      "Vocês atendem sábado?",
      "Qual o valor?",
      "Tem asfalto?",
      "",
    ];
    for (const consultora of Object.keys(PERSONAS)) {
      for (const p of perguntas) {
        const d = concluir(ctx(consultora, p), daIA("texto qualquer reprovado R$ 10.000"));
        expect(validar(d.mensagens).ok, `${consultora}: ${p}`).toBe(true);
      }
    }
  });
});

describe("financiamento: o diferencial que a Elen quer reforçar", () => {
  // ✅ Elen (03/12/2026): "reforçar aquela parte que não pedimos comprovante
  // de renda e que o financiamento é direto conosco é muito bom."
  const NOITE = "2026-12-03T23:00:00Z";
  const perguntar = (texto: string, agoraISO = NOITE) =>
    decidirSemIA({
      consultora: "diego",
      nomeCliente: "Jeferson",
      mensagemDoLead: texto,
      mensagensJaEnviadas: 2,
      historico: [{ de: "cliente" as const, texto }],
      agoraISO,
    });

  const comoFunciona = [
    "Vocês financiam?",
    "Como funciona o financiamento?",
    "Precisa de comprovação de renda?",
    "Tem análise de crédito?",
    "Meu nome está sujo, consigo comprar?",
    "É pelo banco ou direto com vocês?",
  ];

  for (const p of comoFunciona) {
    it(`"${p}" -> explica a modalidade, sem IA`, () => {
      const d = perguntar(p);
      expect(d.mensagens[0]).toBe(F("modalidade_sem_burocracia"));
      expect(d.mensagens[0]).toContain("não há burocracia");
      expect(d.mensagens[0]).toContain("comprovação de renda");
    });
  }

  it("mas financiamento COM valor continua sendo assunto de escritório", () => {
    const d = perguntar("Qual o valor da parcela do financiamento?");
    expect(d.mensagens[0]).toBe(F("sem_valor_so_no_escritorio"));
  });

  it("a frase da modalidade nunca sai com número", () => {
    expect(FRASES.modalidade_sem_burocracia).not.toMatch(/\d/);
  });
});

describe("almoço: 12h às 13h30", () => {
  const MEIO_DIA = "2026-12-03T15:20:00Z"; // 12h20 BRT
  const UMA_E_VINTE = "2026-12-03T16:20:00Z"; // 13h20 BRT
  const DUAS = "2026-12-03T17:00:00Z"; // 14h BRT

  const conversa = (agoraISO: string) =>
    decidirSemIA({
      consultora: "luciane",
      nomeCliente: "Marcos",
      mensagemDoLead: "e aí, me conta mais sobre o bairro",
      mensagensJaEnviadas: 2,
      historico: [{ de: "cliente" as const, texto: "e aí, me conta mais sobre o bairro" }],
      agoraISO,
    });

  it("avisa que está no almoço e deixa o gancho", () => {
    const d = conversa(MEIO_DIA);
    expect(d.mensagens).toHaveLength(2);
    expect(d.mensagens[0]).toBe(F("almoco_volto_logo"));
    expect(d.mensagens[1]).toBe(F("modalidade_pergunta"));
  });

  it("13h20 ainda é almoço", () => {
    expect(conversa(UMA_E_VINTE).mensagens[0]).toBe(F("almoco_volto_logo"));
  });

  it("14h já não é: o bot nem fala", () => {
    const d = conversa(DUAS);
    expect(d.acao).toBe("calar");
  });

  it("no almoço, pergunta respondível ganha a resposta, não a desculpa", () => {
    // Se o cliente perguntou onde fica, responder "estou no almoço" seria pior
    // do que simplesmente responder. A resposta direta vem antes.
    const d = decidirSemIA({
      consultora: "diego",
      mensagemDoLead: "onde fica?",
      mensagensJaEnviadas: 2,
      historico: [{ de: "cliente" as const, texto: "onde fica?" }],
      agoraISO: MEIO_DIA,
    });
    expect(d.mensagens[0]).toContain("Passo das Pedras");
  });

  it("a rajada do almoço passa no validador", () => {
    expect(validar(conversa(MEIO_DIA).mensagens).ok).toBe(true);
  });
});
