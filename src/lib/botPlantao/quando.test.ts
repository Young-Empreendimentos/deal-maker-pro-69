import { describe, it, expect } from "vitest";
import { situacaoDoRelogio, type SituacaoDoRelogio } from "./janela";
import { frase, renderizar, FRASES, SITUACOES_DO_RELOGIO } from "./frases";
import { validar } from "./estilo";
import { promptDeSistema } from "./prompt";
import { PERSONAS } from "./abertura";

/**
 * QUE DIA VAI SER — a trava contra o bot prometer um dia que não existe.
 *
 * ✅ Elen (08/12/2026): *"quando for falar de manhã, tem q cuidar, nao pode
 * falar amanha no escitorio ne, tem q ter o sentido q dia vai ser, se e noite
 * ou de manha, se e dia de atendimento e etc, atendimento de segunda a
 * sabado."*
 *
 * O bot fala em cinco momentos bem diferentes — madrugada, manhã antes das 8h,
 * almoço, noite e domingo inteiro — e "amanhã" só está certo em parte deles:
 *
 *   às 6h de uma terça,   "amanhã" é daqui a 25 horas (abre HOJE às 8h);
 *   num sábado às 21h,    "amanhã" é DOMINGO, quando não tem ninguém;
 *   no almoço,            "amanhã" é mentira: ela volta às 13h30.
 *
 * Por isso o tempo das frases é ⚙️ calculado, nunca escrito à mão e nunca
 * deixado para a IA. Este arquivo é o sensor disso.
 */

/* 2026-12-03 é QUINTA. Daí: 04 sexta, 05 sábado, 06 domingo, 07 segunda. */
const QUINTA_02H = "2026-12-03T05:00:00Z";
const QUINTA_06H = "2026-12-03T09:00:00Z";
const QUINTA_12H30 = "2026-12-03T15:30:00Z";
const QUINTA_13H20 = "2026-12-03T16:20:00Z";
const QUINTA_20H = "2026-12-03T23:00:00Z";
const SEXTA_20H = "2026-12-04T23:00:00Z";
const SABADO_06H = "2026-12-05T09:00:00Z";
const SABADO_12H30 = "2026-12-05T15:30:00Z";
const SABADO_20H = "2026-12-05T23:00:00Z";
const DOMINGO_10H = "2026-12-06T13:00:00Z";
const DOMINGO_23H = "2026-12-07T02:00:00Z";

const em = (iso: string) => new Date(iso);

describe("que dia vai ser", () => {
  const casos: Array<[string, string, SituacaoDoRelogio]> = [
    ["quinta 2h da manhã: o escritório abre HOJE", QUINTA_02H, "hoje_cedo"],
    ["quinta 6h: o escritório abre daqui a 2h", QUINTA_06H, "hoje_cedo"],
    ["quinta 12h30: ela está no almoço", QUINTA_12H30, "no_almoco"],
    ["quinta 13h20: ainda no almoço (vai até 13h30)", QUINTA_13H20, "no_almoco"],
    ["quinta 20h: amanhã tem atendimento", QUINTA_20H, "amanha_cedo"],
    ["sexta 20h: amanhã é sábado, e sábado atende", SEXTA_20H, "amanha_cedo"],
    ["sábado 6h: sábado é dia de atendimento", SABADO_06H, "hoje_cedo"],
    ["sábado 12h30: almoço de sábado", SABADO_12H30, "no_almoco"],
    ["sábado 20h: amanhã é DOMINGO", SABADO_20H, "na_segunda"],
    ["domingo 10h: o próximo é segunda, que é amanhã", DOMINGO_10H, "amanha_cedo"],
    ["domingo 23h: idem", DOMINGO_23H, "amanha_cedo"],
  ];

  for (const [nome, iso, esperado] of casos) {
    it(nome, () => {
      expect(situacaoDoRelogio(em(iso))).toBe(esperado);
    });
  }
});

describe("as frases fixas falam o dia certo", () => {
  it("de noite promete amanhã", () => {
    expect(frase("duvida_tecnica_amanha", em(QUINTA_20H))).toContain("amanhã");
    expect(frase("sem_valor_so_no_escritorio", em(QUINTA_20H))).toContain(
      "Amanhã cedo",
    );
  });

  it("de manhã cedo NÃO promete amanhã — o escritório abre hoje", () => {
    const t = frase("duvida_tecnica_amanha", em(QUINTA_06H));
    expect(t).toContain("hoje de manhã");
    expect(t).not.toContain("amanhã");
  });

  it("de madrugada também é hoje", () => {
    expect(frase("limite_de_mensagens", em(QUINTA_02H))).toContain("hoje de manhã");
  });

  it("sábado à noite manda para segunda, não para domingo", () => {
    const t = frase("duvida_tecnica_amanha", em(SABADO_20H));
    expect(t).toContain("na segunda");
    expect(t).not.toContain("amanhã");
    expect(frase("sem_valor_so_no_escritorio", em(SABADO_20H))).toContain(
      "Na segunda de manhã",
    );
  });

  it("no almoço promete a volta do almoço", () => {
    expect(frase("visita_fora_do_horario", em(QUINTA_12H30))).toContain(
      "assim que eu voltar do almoço",
    );
  });

  it("a maiúscula acompanha: o marcador abre a segunda frase", () => {
    for (const situacao of SITUACOES_DO_RELOGIO) {
      const t = renderizar(FRASES.sem_valor_so_no_escritorio, situacao);
      const segunda = t.split(". ")[1] ?? "";
      expect(`${situacao}: ${segunda}`).toMatch(/: [A-ZÁÉÍÓÚÂÊÔÃÕÇ]/);
    }
  });

  it("nenhum marcador vaza para o cliente", () => {
    for (const situacao of SITUACOES_DO_RELOGIO) {
      for (const modelo of Object.values(FRASES)) {
        expect(renderizar(modelo, situacao)).not.toContain("{QUANDO");
      }
    }
  });
});

describe("a trava: o texto livre da IA não pode errar o dia", () => {
  it("'amanhã' às 6h da manhã é reprovado", () => {
    const r = validar(["Te explico direitinho amanhã"], em(QUINTA_06H));
    expect(r.ok).toBe(false);
    expect(r.reprovas.map((x) => x.motivo)).toContain("dia_errado");
  });

  it("'amanhã' num sábado à noite é reprovado", () => {
    const r = validar(["Amanhã cedo eu te retorno"], em(SABADO_20H));
    expect(r.ok).toBe(false);
    expect(r.reprovas.map((x) => x.motivo)).toContain("dia_errado");
  });

  it("'amanhã' no almoço é reprovado", () => {
    const r = validar(["Te mando amanhã"], em(QUINTA_12H30));
    expect(r.ok).toBe(false);
  });

  it("'amanhã' numa quinta à noite PASSA — ali está certo", () => {
    const r = validar(["Te explico direitinho amanhã"], em(QUINTA_20H));
    expect(r.ok).toBe(true);
  });

  it("'hoje de manhã' às 20h é reprovado: a manhã já passou", () => {
    const r = validar(["Te mando hoje de manhã"], em(QUINTA_20H));
    expect(r.ok).toBe(false);
    expect(r.reprovas.map((x) => x.motivo)).toContain("dia_errado");
  });

  it("toda frase aprovada passa na trava, em toda hora", () => {
    // Se uma frase da casa reprovasse aqui, o bot recuaria para a frase de
    // recuo — que é a mesma frase. Daria laço, e ninguém veria.
    const horas: Array<[SituacaoDoRelogio, string]> = [
      ["no_almoco", QUINTA_12H30],
      ["hoje_cedo", QUINTA_06H],
      ["amanha_cedo", QUINTA_20H],
      ["na_segunda", SABADO_20H],
    ];
    for (const [situacao, iso] of horas) {
      for (const [chave, modelo] of Object.entries(FRASES)) {
        const r = validar([renderizar(modelo, situacao)], em(iso));
        expect(`${situacao}/${chave}`).toBe(r.ok ? `${situacao}/${chave}` : "REPROVOU");
      }
    }
  });
});

describe("a IA recebe o relógio e o calendário", () => {
  const prompt = (iso: string) =>
    promptDeSistema({
      persona: PERSONAS.diego,
      historico: [],
      jaEnviadas: 0,
      agora: em(iso),
    });

  it("diz que dia da semana é, com o nome do dia", () => {
    expect(prompt(SABADO_20H)).toContain("sábado");
    expect(prompt(QUINTA_20H)).toContain("quinta-feira");
  });

  it("diz os dias de atendimento", () => {
    expect(prompt(QUINTA_20H)).toContain("SEGUNDA A SÁBADO");
  });

  it("manda usar a expressão certa, e proíbe inventar o dia", () => {
    const sabado = prompt(SABADO_20H);
    expect(sabado).toContain("na segunda");
    expect(sabado).toContain('NUNCA escreva "amanhã"');
    expect(prompt(QUINTA_06H)).toContain("hoje de manhã");
  });

  it("as frases que a IA deve copiar já vão com o dia resolvido", () => {
    expect(prompt(SABADO_20H)).not.toContain("{QUANDO");
    expect(prompt(QUINTA_06H)).not.toContain("{QUANDO");
  });
});
