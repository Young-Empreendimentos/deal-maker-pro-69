import { describe, it, expect } from "vitest";
import { semelhanca, tirarRepetidas, LIMITE_SEMELHANCA } from "./repeticao";
import { concluir } from "./n8nEntry";
import { promptDeConversa } from "./prompt";
import { PERSONAS } from "./abertura";

const DESPEDIDA = "Vou te responder certinho amanhã, combinado?";

describe("semelhança entre frases", () => {
  it("frase idêntica é repetição", () => {
    expect(semelhanca(DESPEDIDA, DESPEDIDA)).toBe(1);
  });

  it("mesma frase com pontuação diferente também", () => {
    expect(semelhanca(DESPEDIDA, "Vou te responder certinho amanhã combinado")).toBeGreaterThanOrEqual(
      LIMITE_SEMELHANCA,
    );
  });

  it("mesma ideia com outras palavras conta como repetição", () => {
    expect(
      semelhanca("Tem disponibilidade para vir essa semana?", "Tens disponibilidade de vir essa semana?"),
    ).toBeGreaterThanOrEqual(LIMITE_SEMELHANCA);
  });

  it("frases diferentes que dividem uma palavra NÃO são repetição", () => {
    const s = semelhanca(
      "Vale a pena vir conhecer o loteamento",
      "O loteamento fica na saída para Dom Pedrito",
    );
    expect(s).toBeLessThan(LIMITE_SEMELHANCA);
  });

  it("perguntas diferentes continuam podendo sair", () => {
    expect(
      semelhanca("Que horas fica bom pra ti?", "Tu procura terreno para investir ou para morar?"),
    ).toBeLessThan(LIMITE_SEMELHANCA);
  });
});

describe("tirar repetidas", () => {
  it("o caso real: a despedida que saiu duas vezes", () => {
    const historico = [
      { de: "consultor" as const, texto: DESPEDIDA },
      { de: "cliente" as const, texto: "Ok." },
    ];
    const r = tirarRepetidas([DESPEDIDA], historico);
    expect(r.mensagens).toEqual([]);
    expect(r.cortadas).toEqual([DESPEDIDA]);
  });

  it("não repete dentro do mesmo lote", () => {
    const r = tirarRepetidas(["Que horas fica bom pra ti?", "Que horas fica bom pra ti?"], []);
    expect(r.mensagens).toHaveLength(1);
  });

  it("o que o CLIENTE disse pode ser repetido de volta", () => {
    const historico = [{ de: "cliente" as const, texto: "Quero conhecer o loteamento" }];
    const r = tirarRepetidas(["Quero conhecer o loteamento"], historico);
    expect(r.mensagens).toHaveLength(1);
  });

  it("mensagem nova passa inteira", () => {
    const historico = [{ de: "consultor" as const, texto: DESPEDIDA }];
    const r = tirarRepetidas(["Tu já conhece a localização?"], historico);
    expect(r.mensagens).toEqual(["Tu já conhece a localização?"]);
    expect(r.cortadas).toEqual([]);
  });

  it("sem histórico nenhum, nada é cortado", () => {
    const r = tirarRepetidas(["Boa noite, tudo bem?"]);
    expect(r.mensagens).toHaveLength(1);
  });
});

describe("a trava age na decisão de verdade", () => {
  const base = {
    consultora: "diego",
    telefone: "5553999887766",
    nomeCliente: "Marlene",
    agoraISO: new Date("2026-12-15T23:00:00Z").toISOString(),
    mensagensJaEnviadas: 3,
    mensagemDoLead: "Ok.",
  };

  it("a IA repetindo a despedida não chega no cliente", () => {
    const d = concluir(
      { ...base, historico: [{ de: "consultor", texto: DESPEDIDA }, { de: "cliente", texto: "Ok." }] },
      JSON.stringify({ mensagens: [DESPEDIDA], visita: null }),
    );
    expect(d.mensagens).not.toContain(DESPEDIDA);
  });

  it("de duas mensagens, só a repetida cai", () => {
    const d = concluir(
      { ...base, historico: [{ de: "consultor", texto: DESPEDIDA }] },
      JSON.stringify({ mensagens: [DESPEDIDA, "Posso te chamar amanhã cedo?"], visita: null }),
    );
    expect(d.mensagens).toEqual(["Posso te chamar amanhã cedo?"]);
    expect(d.log).toContain("cortei 1");
  });
});

describe("o prompt mostra a conversa inteira", () => {
  const ctx = {
    persona: PERSONAS.diego,
    nomeCliente: "Marlene",
    jaEnviadas: 2,
    agora: new Date("2026-12-15T23:00:00Z"),
    idioma: "pt" as const,
    historico: [
      { de: "consultor" as const, texto: "Já visitou o loteamento ou conhece a localização?" },
      { de: "cliente" as const, texto: "Ainda não" },
      { de: "cliente" as const, texto: "Gostaria de saber os valores" },
    ],
  };

  it("a IA vê o que ela mesma já perguntou", () => {
    const p = promptDeConversa(ctx);
    expect(p).toContain("Já visitou o loteamento");
    expect(p).toContain("Ainda não");
    expect(p).toContain(`${PERSONAS.diego.nome}:`);
  });

  it("e é avisada de que aquelas linhas são dela", () => {
    expect(promptDeConversa(ctx)).toMatch(/são SUAS|já as escreveu/);
  });

  it("com uma linha só não enche o prompt de aviso à toa", () => {
    const p = promptDeConversa({ ...ctx, historico: [{ de: "cliente", texto: "Oi" }] });
    expect(p).not.toMatch(/são SUAS/);
  });
});
