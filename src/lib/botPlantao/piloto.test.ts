import { describe, it, expect } from "vitest";
import { NO_AR, estaNoAr, PERSONAS } from "./abertura";
import { decidirSemIA, decidirBomDia, concluir, preparar } from "./n8nEntry";

/**
 * O PILOTO: o bot só fala no nome de quem está em NO_AR.
 *
 * Decisão da Elen (07/12/2026): soltar um consultor de cada vez, começando
 * pelo Diego, para a primeira mensagem errada atingir uma conversa e não
 * seis. Ter persona cadastrada NÃO basta.
 *
 * Este arquivo é o sensor disso. Os outros testes do bot soltam todo mundo
 * de propósito, porque conferem conteúdo; aqui é o contrário.
 */

/** 22h de quinta, 03/12/2026 (BRT = UTC-3). Fora do expediente. */
const NOITE = "2026-12-04T01:00:00Z";
/** 7h45 de quinta — a janela do bom dia. */
const MANHA = "2026-12-03T10:45:00Z";

const leadNovo = (consultora: string) => ({
  consultora,
  telefone: "5553999112233",
  nomeCliente: "Jeferson",
  mensagemDoLead: "Vi o anúncio, queria saber mais",
  mensagensJaEnviadas: 0,
  agoraISO: NOITE,
});

const falou = (d: { mensagens?: string[] }) =>
  Array.isArray(d.mensagens) && d.mensagens.length > 0;

describe("o piloto: só quem está no ar fala", () => {
  it("hoje só o Diego está no ar", () => {
    // Se este teste quebrar, alguém soltou mais gente. Pode ser de propósito
    // — mas é para ser uma decisão, não um descuido.
    expect(NO_AR).toEqual(["diego"]);
  });

  it("todo mundo em NO_AR tem persona cadastrada", () => {
    // Pega erro de digitação na lista, que calaria o bot sem ninguém notar.
    for (const chave of NO_AR) {
      expect(PERSONAS[chave], `"${chave}" não tem persona`).toBeDefined();
    }
  });

  it("o Diego fala quando o lead escreve de noite", () => {
    expect(falou(decidirSemIA(leadNovo("diego")))).toBe(true);
  });

  it.each(["helen", "joana", "andreza", "bernardo", "luciane"])(
    "%s tem persona, mas ainda cala",
    (consultora) => {
      expect(PERSONAS[consultora]).toBeDefined();
      const d = decidirSemIA(leadNovo(consultora));
      expect(falou(d)).toBe(false);
      expect(d.motivo).toContain("ainda não está no ar");
    },
  );

  it("o motivo do log diz que é piloto, não que deu errado", () => {
    const d = decidirSemIA(leadNovo("helen"));
    // Lendo o log tem que dar para saber POR QUE calou, e quem está solto.
    expect(d.motivo).toMatch(/helen/);
    expect(d.motivo).toMatch(/diego/);
  });

  it("o bom dia das 7h45 respeita o piloto", () => {
    const pendente = (consultora: string) => ({
      consultora,
      telefone: "5553999112233",
      nomeCliente: "Marcos",
      agoraISO: MANHA,
      leadRespondeu: false,
      jaMandouBomDia: false,
      minutosDesdeUltimaDoBot: 300,
    });
    expect(falou(decidirBomDia(pendente("diego")))).toBe(true);
    const fora = decidirBomDia(pendente("luciane"));
    expect(falou(fora)).toBe(false);
    expect(fora.motivo).toContain("ainda não está no ar");
  });

  it("nem a resposta da IA passa por cima do piloto", () => {
    // O caminho da fase 2: mesmo com texto bom da IA, quem está fora cala.
    const bom = JSON.stringify({ mensagens: ["Perfeito, te espero 😊"] });
    const d = concluir(leadNovo("bernardo"), bom);
    expect(falou(d)).toBe(false);
    expect(d.motivo).toContain("ainda não está no ar");
  });

  it("quem está fora nem chega a montar prompt para a IA", () => {
    // Importa pelo custo: sem esta trava, o fluxo pagaria a chamada do
    // modelo para depois jogar a resposta fora.
    const p = preparar(leadNovo("andreza"));
    expect(p.etapa).toBe("calar");
  });

  it("estaNoAr não se confunde com nome parecido ou caixa alta", () => {
    expect(estaNoAr("diego")).toBe(true);
    expect(estaNoAr("Diego")).toBe(false);
    expect(estaNoAr("diegos")).toBe(false);
    expect(estaNoAr("")).toBe(false);
  });
});
