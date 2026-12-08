import { describe, it, expect } from "vitest";
import { decidirSemIA, ensaiando } from "./n8nEntry";

/**
 * O ENSAIO: decidir ignorando o relógio, para dar para ver DE DIA o que o bot
 * faria DE NOITE.
 *
 * ✅ Elen (08/12/2026): *"vamos ativar essa sombra que faz isso, sem o horário,
 * assim conseguimos controlar hj o dia todo, ver o que ela faria e ativar a
 * noite."*
 *
 * Isto é a ÚNICA coisa no bot que afrouxa uma regra — então é a que mais
 * precisa de sensor. O que este arquivo garante:
 *  - em ensaio o bot fala de dia, que é o ponto;
 *  - mas NUNCA envia, em nenhuma combinação de flags;
 *  - e `ensaio` sem `modoSombra` não afrouxa relógio nenhum.
 *
 * Se alguém um dia inverter isso, o bot começa a falar no meio do expediente,
 * por cima do consultor. É o pior erro possível deste sistema.
 */

/** 10h de quinta, 03/12/2026 (BRT = UTC-3). Expediente cheio. */
const EXPEDIENTE = "2026-12-03T13:00:00Z";
/** 22h de quarta, 02/12/2026. Plantão. */
const NOITE = "2026-12-03T01:00:00Z";
/** 3h da manhã — nem no plantão o bot puxa conversa com lead da fila. */
const MADRUGADA = "2026-12-03T06:00:00Z";

const leadNovo = (extra: Record<string, unknown> = {}) => ({
  consultora: "diego",
  telefone: "5553999112233",
  nomeCliente: "Jeferson",
  // sem mensagemDoLead = o bot está PUXANDO conversa (outbound)
  minutosDesdeCadastro: 600,
  mensagensJaEnviadas: 0,
  agoraISO: EXPEDIENTE,
  modoSombra: true,
  ...extra,
});

const falou = (d: { mensagens?: string[] }) =>
  Array.isArray(d.mensagens) && d.mensagens.length > 0;

describe("o ensaio: ver de dia o que ele faria de noite", () => {
  it("sem ensaio, no expediente o bot cala", () => {
    const d = decidirSemIA(leadNovo());
    expect(falou(d)).toBe(false);
    expect(d.motivo).toContain("expediente");
  });

  it("com ensaio, no expediente ele monta a mensagem", () => {
    const d = decidirSemIA(leadNovo({ ensaio: true }));
    expect(falou(d)).toBe(true);
  });

  it("e mesmo assim NÃO envia", () => {
    const d = decidirSemIA(leadNovo({ ensaio: true }));
    expect(d.enviar).toBe(false);
  });

  it("o log diz ENSAIO, para não confundir com envio de verdade", () => {
    const d = decidirSemIA(leadNovo({ ensaio: true }));
    expect(d.log).toMatch(/^ENSAIO/);
    expect(d.log).not.toMatch(/ENVIA/);
  });

  it("ensaio SEM sombra não afrouxa o relógio", () => {
    // Quem esquecer a sombra perde o ensaio, não ganha um bot solto de dia.
    const d = decidirSemIA(leadNovo({ ensaio: true, modoSombra: false }));
    expect(falou(d)).toBe(false);
    expect(d.motivo).toContain("expediente");
  });

  it("ensaio SEM sombra também não envia, se chegar a montar mensagem", () => {
    // À noite o relógio deixa passar; aí é o segundo cinto que segura.
    const d = decidirSemIA(
      leadNovo({ ensaio: true, modoSombra: false, agoraISO: NOITE, minutosDesdeCadastro: 5 }),
    );
    expect(falou(d)).toBe(true);
    expect(d.enviar).toBe(false);
  });

  it("não existe combinação de flags em que o ensaio envie", () => {
    for (const ensaio of [true]) {
      for (const modoSombra of [true, false, undefined]) {
        for (const agoraISO of [EXPEDIENTE, NOITE, MADRUGADA]) {
          for (const minutosDesdeCadastro of [5, 600]) {
            const d = decidirSemIA(
              leadNovo({ ensaio, modoSombra, agoraISO, minutosDesdeCadastro }),
            );
            expect(
              d.enviar,
              `ensaio=${ensaio} sombra=${modoSombra} ${agoraISO} ${minutosDesdeCadastro}min`,
            ).toBe(false);
          }
        }
      }
    }
  });

  it("o ensaio pula só o relógio — o piloto continua valendo", () => {
    const d = decidirSemIA(leadNovo({ ensaio: true, consultora: "helen" }));
    expect(falou(d)).toBe(false);
    expect(d.motivo).toContain("ainda não está no ar");
  });

  it("o ensaio não inventa persona", () => {
    const d = decidirSemIA(leadNovo({ ensaio: true, consultora: "fulano" }));
    expect(falou(d)).toBe(false);
    expect(d.motivo).toContain("sem persona");
  });

  it("o ensaio não passa por cima da consultora que já atende", () => {
    const d = decidirSemIA(leadNovo({ ensaio: true, consultoraJaRespondeu: true }));
    expect(falou(d)).toBe(false);
  });

  it("de madrugada, em ensaio, ele mostra o que faria", () => {
    // Sem ensaio a madrugada barra lead da fila ("espera as 7h").
    expect(falou(decidirSemIA(leadNovo({ agoraISO: MADRUGADA })))).toBe(false);
    expect(falou(decidirSemIA(leadNovo({ agoraISO: MADRUGADA, ensaio: true })))).toBe(true);
  });

  it("sem a flag, nada muda: o ensaio é opt-in", () => {
    const d = decidirSemIA(leadNovo({ agoraISO: NOITE, minutosDesdeCadastro: 5 }));
    expect(falou(d)).toBe(true);
    expect(d.log).toMatch(/^SOMBRA/);
  });

  describe("ensaiando()", () => {
    it("exige as duas flags", () => {
      expect(ensaiando({ ensaio: true, modoSombra: true })).toBe(true);
      expect(ensaiando({ ensaio: true, modoSombra: false })).toBe(false);
      expect(ensaiando({ ensaio: true })).toBe(false);
      expect(ensaiando({ modoSombra: true })).toBe(false);
      expect(ensaiando({})).toBe(false);
    });

    it("não aceita valor parecido com true", () => {
      expect(ensaiando({ ensaio: "true" as unknown as boolean, modoSombra: true })).toBe(false);
      expect(ensaiando({ ensaio: 1 as unknown as boolean, modoSombra: true })).toBe(false);
    });
  });
});
