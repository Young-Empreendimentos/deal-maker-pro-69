import { describe, it, expect } from "vitest";
import {
  preparar,
  decidirSemIA,
  decidirBomDia,
  type EntradaDoBot,
} from "./n8nEntry";
import {
  ATRASO_MIN_SEG,
  ATRASO_MAX_SEG,
  ATRASO_CHAMADA_MIN_SEG,
  ATRASO_CHAMADA_MAX_SEG,
} from "./janela";

/**
 * OS DOIS RITMOS — e por que eles são opostos.
 *
 * ✅ Elen (08/12/2026): *"quando os leads entrarem no funil, ele deve chamar
 * na hr, so para responder que pode leva um dois minutos, para nao verem q
 * e ia."*
 *
 * PUXAR conversa com quem acabou de se cadastrar é o caso em que velocidade
 * é tudo: a pessoa está com o celular na mão e não escreveu nada — não há
 * com o que comparar, então "rápido demais" nem existe.
 *
 * RESPONDER quem escreveu é o caso oposto: aí responder em 2 segundos é o
 * jeito mais rápido de a pessoa perceber que falou com um robô.
 *
 * Este arquivo existe porque os dois ritmos saem do MESMO `montar()`. Se um
 * dia alguém unificar de novo, um dos dois lados quebra em silêncio: o bot
 * ou vira lento para chamar, ou vira instantâneo para responder. Nenhum dos
 * dois dá erro, e nenhum dos dois aparece no log.
 */

/** Quinta 03/12/2026, 20h BRT — dentro da janela do bot. */
const NOITE = "2026-12-03T23:00:00Z";

const lead = (extra: Partial<EntradaDoBot> = {}): EntradaDoBot => ({
  consultora: "diego",
  telefone: "5553997030304",
  nomeCliente: "Jeferson",
  agoraISO: NOITE,
  ...extra,
});

/** O bot PUXANDO conversa: lead novo no funil, que nunca escreveu. */
const chamada = (extra: Partial<EntradaDoBot> = {}) =>
  lead({ minutosDesdeCadastro: 3, ...extra });

/** O bot RESPONDENDO: o lead escreveu primeiro. */
const resposta = (extra: Partial<EntradaDoBot> = {}) =>
  lead({ mensagemDoLead: "Oi, vi o anúncio de vocês", ...extra });

describe("chamar lead novo: na hora", () => {
  it("o atraso fica na faixa de chamada, não na de resposta", () => {
    const d = decidirSemIA(chamada());
    expect(d.acao).toBe("enviar");
    expect(d.origem).toBe("abertura");
    expect(d.atrasoSeg).toBeGreaterThanOrEqual(ATRASO_CHAMADA_MIN_SEG);
    expect(d.atrasoSeg).toBeLessThanOrEqual(ATRASO_CHAMADA_MAX_SEG);
  });

  it("nunca demora o que uma resposta demoraria", () => {
    // 200 sorteios: se as duas faixas se encostarem, isto pega.
    for (let i = 0; i < 200; i++) {
      expect(decidirSemIA(chamada()).atrasoSeg).toBeLessThan(ATRASO_MIN_SEG);
    }
  });

  it("mas não sai no mesmo segundo: uma rodada com vários leads vira fila", () => {
    for (let i = 0; i < 200; i++) {
      expect(decidirSemIA(chamada()).atrasoSeg).toBeGreaterThan(0);
    }
  });
});

describe("responder quem escreveu: 1 a 2 minutos", () => {
  it("o atraso fica na faixa de resposta", () => {
    const p = preparar(resposta());
    expect(p.etapa).toBe("responder");
    if (p.etapa !== "responder") return;
    expect(p.decisao.atrasoSeg).toBeGreaterThanOrEqual(ATRASO_MIN_SEG);
    expect(p.decisao.atrasoSeg).toBeLessThanOrEqual(ATRASO_MAX_SEG);
  });

  it("nunca responde na hora, em 200 sorteios", () => {
    for (let i = 0; i < 200; i++) {
      const p = preparar(resposta());
      if (p.etapa !== "responder") throw new Error("devia responder");
      expect(p.decisao.atrasoSeg).toBeGreaterThan(ATRASO_CHAMADA_MAX_SEG);
    }
  });

  it("a pergunta respondida por frase fixa também espera", () => {
    // Com jaEnviadas 0 o caminho e a abertura; a frase fixa so entra depois.
    const p = preparar(
      resposta({ mensagemDoLead: "onde fica?", mensagensJaEnviadas: 1 }),
    );
    if (p.etapa !== "responder") throw new Error("devia responder");
    expect(p.decisao.origem).toBe("frase_fixa");
    expect(p.decisao.atrasoSeg).toBeGreaterThanOrEqual(ATRASO_MIN_SEG);
  });
});

describe("o bom dia das 7h45 fica no ritmo de resposta", () => {
  // Não é primeira abordagem: é mensagem dentro de uma conversa que já
  // existe, com alguém que o bot atendeu de madrugada. Sair instantâneo às
  // 7h45 entregaria o robô.
  it("espera como quem responde, não como quem chama", () => {
    const d = decidirBomDia({
      consultora: "diego",
      telefone: "5553997030304",
      nomeCliente: "Jeferson",
      agoraISO: "2026-12-03T10:45:00Z",
      minutosDesdeUltimaDoBot: 600,
      leadRespondeu: false,
      jaMandouBomDia: false,
    });
    expect(d.acao).toBe("enviar");
    expect(d.atrasoSeg).toBeGreaterThanOrEqual(ATRASO_MIN_SEG);
    expect(d.atrasoSeg).toBeLessThanOrEqual(ATRASO_MAX_SEG);
  });
});

describe("as duas faixas não se encostam", () => {
  it("o teto da chamada é menor que o piso da resposta", () => {
    expect(ATRASO_CHAMADA_MAX_SEG).toBeLessThan(ATRASO_MIN_SEG);
  });

  it("chamar é pelo menos três vezes mais rápido que responder", () => {
    expect(ATRASO_MIN_SEG / ATRASO_CHAMADA_MAX_SEG).toBeGreaterThanOrEqual(3);
  });
});
