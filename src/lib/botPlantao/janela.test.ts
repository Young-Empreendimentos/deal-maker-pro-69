import { describe, it, expect } from "vitest";
import {
  emBRT,
  botPodeFalar,
  motivoDaJanela,
  avaliarVisita,
  atrasoDeRespostaSeg,
  atrasoEntreMensagensSeg,
  ATRASO_MIN_SEG,
  ATRASO_MAX_SEG,
} from "./janela";

/**
 * Horários escritos em UTC de propósito: é assim que o instante chega do
 * Supabase/Chatwoot. O que se testa aqui é justamente a conversão para
 * Brasília não ser feita com offset na mão.
 *
 * Brasília está em UTC-3 (sem horário de verão desde 2019).
 *   22h BRT = 01h UTC do dia seguinte
 *   12h BRT = 15h UTC
 */
const utc = (iso: string) => new Date(iso);

describe("conversão para Brasília", () => {
  it("converte sem offset na mão", () => {
    const m = emBRT(utc("2026-12-03T15:30:00Z")); // quinta, 12h30 BRT
    expect(m.hora).toBe(12);
    expect(m.minuto).toBe(30);
    expect(m.diaSemana).toBe(4); // quinta
    expect(m.data).toBe("2026-12-03");
  });

  it("vira o dia corretamente na madrugada", () => {
    const m = emBRT(utc("2026-12-04T01:00:00Z")); // ainda quinta 22h BRT
    expect(m.hora).toBe(22);
    expect(m.diaSemana).toBe(4);
    expect(m.data).toBe("2026-12-03");
  });
});

describe("janela do bot (18h-8h + 12h-13h30)", () => {
  const casos: Array<[string, string, boolean]> = [
    ["quinta 09h BRT", "2026-12-03T12:00:00Z", false],
    ["quinta 11h59 BRT", "2026-12-03T14:59:00Z", false],
    ["quinta 12h30 BRT", "2026-12-03T15:30:00Z", true],
    // ✅ Elen (03/12/2026): o almoço vai até 13h30, não até 13h.
    ["quinta 13h BRT", "2026-12-03T16:00:00Z", true],
    ["quinta 13h29 BRT", "2026-12-03T16:29:00Z", true],
    ["quinta 13h30 BRT", "2026-12-03T16:30:00Z", false],
    ["quinta 14h BRT", "2026-12-03T17:00:00Z", false],
    ["quinta 17h59 BRT", "2026-12-03T20:59:00Z", false],
    ["quinta 18h BRT", "2026-12-03T21:00:00Z", true],
    ["quinta 23h BRT", "2026-12-04T02:00:00Z", true],
    ["sexta 03h BRT", "2026-12-04T06:00:00Z", true],
    ["sexta 07h59 BRT", "2026-12-04T10:59:00Z", true],
    ["sexta 08h BRT", "2026-12-04T11:00:00Z", false],
    ["sábado 10h BRT", "2026-12-05T13:00:00Z", false],
    ["domingo 10h BRT", "2026-12-06T13:00:00Z", true],
    ["domingo 15h BRT", "2026-12-06T18:00:00Z", true],
  ];

  it.each(casos)("%s -> %s", (_nome, iso, esperado) => {
    expect(botPodeFalar(utc(iso))).toBe(esperado);
  });

  it("explica o motivo", () => {
    expect(motivoDaJanela(utc("2026-12-06T13:00:00Z"))).toMatch(/domingo/);
    expect(motivoDaJanela(utc("2026-12-03T15:30:00Z"))).toMatch(/almoço/);
    expect(motivoDaJanela(utc("2026-12-03T12:00:00Z"))).toMatch(/expediente/);
  });
});

describe("visita (seg a sáb, 8h-18h)", () => {
  it("confirma dentro do horário", () => {
    // sexta 14h BRT
    expect(avaliarVisita(utc("2026-12-04T17:00:00Z"))).toEqual({ tipo: "confirma" });
  });

  it("confirma sábado de manhã", () => {
    // sábado 09h BRT
    expect(avaliarVisita(utc("2026-12-05T12:00:00Z"))).toEqual({ tipo: "confirma" });
  });

  it("encaminha pedido fora do horário em vez de recusar", () => {
    // sexta 19h BRT
    expect(avaliarVisita(utc("2026-12-04T22:00:00Z"))).toEqual({
      tipo: "encaminha",
      motivo: "fora_do_horario",
    });
  });

  it("não marca domingo, oferece outro dia", () => {
    // domingo 10h BRT
    expect(avaliarVisita(utc("2026-12-06T13:00:00Z"))).toEqual({
      tipo: "oferece_outro_dia",
      motivo: "domingo",
    });
  });

  it("18h já está fora", () => {
    expect(avaliarVisita(utc("2026-12-04T21:00:00Z")).tipo).toBe("encaminha");
  });
});

describe("ritmo de resposta", () => {
  it("nunca responde na hora", () => {
    expect(atrasoDeRespostaSeg(() => 0)).toBe(ATRASO_MIN_SEG);
    expect(atrasoDeRespostaSeg(() => 1)).toBe(ATRASO_MAX_SEG);
    // 1 min e o piso novo (Elen, 08/12/2026). Responder em 2 segundos e o
    // jeito mais rapido de a pessoa perceber que e robo.
    expect(atrasoDeRespostaSeg(() => 0)).toBeGreaterThanOrEqual(60);
  });

  it("fica dentro da faixa sorteada", () => {
    for (let i = 0; i < 200; i++) {
      const s = atrasoDeRespostaSeg();
      expect(s).toBeGreaterThanOrEqual(ATRASO_MIN_SEG);
      expect(s).toBeLessThanOrEqual(ATRASO_MAX_SEG);
    }
  });

  it("espera entre as duas mensagens da rajada como quem digita", () => {
    expect(atrasoEntreMensagensSeg("Oi")).toBeGreaterThanOrEqual(4);
    expect(atrasoEntreMensagensSeg("x".repeat(1000))).toBeLessThanOrEqual(25);
  });
});
