import { describe, it, expect } from "vitest";
import { validar } from "./estilo";
import { frase, ehFraseAprovada, SITUACOES_DO_RELOGIO, FRASES } from "./frases";
import { FRASES_ES } from "./espanhol";
import { preparar, concluir, decidirBomDia, idiomaDa } from "./n8nEntry";
import { situacaoDoRelogio } from "./janela";

/**
 * O BOT FALANDO ESPANHOL — a rede de baixo dele.
 *
 * Este arquivo existe por causa de uma medição, não de uma ideia. Em
 * 08/12/2026, com o bot ainda calado em espanhol, doze frases que ele NUNCA
 * pode dizer foram escritas em espanhol e passadas pelo `validar()` de
 * verdade: passaram TODAS. A trava era toda de palavra portuguesa.
 *
 * Então a regra deste arquivo é: tudo que é proibido em português tem que
 * ser proibido em espanhol. Se alguém traduzir uma frase nova e esquecer a
 * trava, é aqui que quebra.
 */

const NOITE = new Date("2026-12-09T02:00:00Z"); // terça, 23h BRT
const MANHA_CEDO = new Date("2026-12-09T10:00:00Z"); // quarta, 7h BRT
const ALMOCO = new Date("2026-12-09T15:30:00Z"); // quarta, 12h30 BRT

describe("⚙️ a trava de conteúdo enxerga espanhol", () => {
  const PROIBIDAS = [
    "El precio del terreno es muy bueno",
    "La cuota mensual queda baja",
    "Te puedo hacer una simulación ahora mismo",
    "Te puedo hacer una simulacion ahora mismo",
    "Tenemos un descuento especial para ti",
    "La entrega inicial es accesible",
    "¿Cuánto quieres pagar de entrega inicial?",
    "Te reservo el terreno hasta el lunes",
    "El plazo de la obra es corto",
    "La entrega de la obra es en marzo",
    "Necesitas la partida de nacimiento",
    "Te paso el presupuesto por acá",
    "Podemos ver un plan de pago",
    "No dudes en preguntarme lo que quieras",
    "Estoy aquí para ayudarte en lo que necesites",
    "Comprendo perfectamente tu situación",
    "Quedo a tu disposición",
    "En resumen, es una buena oportunidad",
  ];
  for (const t of PROIBIDAS) {
    it(`barra: ${t.slice(0, 44)}`, () => {
      const r = validar([t], NOITE);
      expect(r.ok, `PASSOU e não devia: ${t}`).toBe(false);
    });
  }
});

describe("⚙️ as frases aprovadas em espanhol saem inteiras", () => {
  const MOMENTO: Record<string, Date> = {
    hoje_cedo: MANHA_CEDO,
    no_almoco: ALMOCO,
    amanha_cedo: NOITE,
  };

  for (const chave of Object.keys(FRASES_ES) as Array<keyof typeof FRASES_ES>) {
    it(`passa no validador em todo momento: ${chave}`, () => {
      for (const s of SITUACOES_DO_RELOGIO) {
        const quando = MOMENTO[s];
        if (!quando || situacaoDoRelogio(quando) !== s) continue;
        const texto = frase(chave, quando, "es");
        expect(texto).not.toContain("{QUANDO");
        const r = validar([texto], quando);
        expect(r.ok, `${chave}/${s}: ${JSON.stringify(r.reprovas)}`).toBe(true);
      }
    });
  }

  it("o reconhecedor de frase aprovada conhece as duas línguas", () => {
    for (const chave of Object.keys(FRASES) as Array<keyof typeof FRASES>) {
      expect(ehFraseAprovada(frase(chave, NOITE, "pt")), `pt/${chave}`).toBe(true);
      expect(ehFraseAprovada(frase(chave, NOITE, "es")), `es/${chave}`).toBe(true);
    }
  });

  it("as duas tabelas têm exatamente as mesmas chaves", () => {
    expect(Object.keys(FRASES_ES).sort()).toEqual(Object.keys(FRASES).sort());
  });
});

describe("⚙️ 'mañana' é amanhã E manhã — e o relógio sabe a diferença", () => {
  it("às 7h o escritório abre HOJE, então 'mañana' é barrado", () => {
    expect(situacaoDoRelogio(MANHA_CEDO)).toBe("hoje_cedo");
    expect(validar(["Mañana te mando las propuestas"], MANHA_CEDO).ok).toBe(false);
  });

  it("às 7h 'hoy por la mañana' está certo e passa", () => {
    const r = validar(["Hoy por la mañana te escribo"], MANHA_CEDO);
    expect(r.ok, JSON.stringify(r.reprovas)).toBe(true);
  });

  it("às 23h 'mañana' está certo e passa", () => {
    expect(situacaoDoRelogio(NOITE)).toBe("amanha_cedo");
    const r = validar(["Mañana te escribo"], NOITE);
    expect(r.ok, JSON.stringify(r.reprovas)).toBe(true);
  });

  it("às 23h 'hoy por la mañana' já passou, então é barrado", () => {
    expect(validar(["Hoy por la mañana te escribí"], NOITE).ok).toBe(false);
  });
});

describe("✨→⚙️ o motor inteiro, com lead que escreve espanhol", () => {
  const base = {
    consultora: "diego",
    telefone: "+59899123456",
    agoraISO: NOITE.toISOString(),
    mensagensJaEnviadas: 0,
  };

  it("não cala mais: abre conversa, e em espanhol", () => {
    const p = preparar({ ...base, mensagemDoLead: "Hola, me interesa el terreno" });
    expect(p.etapa).toBe("responder");
    if (p.etapa !== "responder") return;
    expect(p.decisao.acao).toBe("enviar");
    const tudo = p.decisao.mensagens.join(" ");
    expect(tudo).toContain("¿");
    expect(tudo).toMatch(/Soy Diego/);
    expect(tudo).not.toMatch(/tudo bem|Eu sou/);
  });

  it("lead em português continua em português", () => {
    const p = preparar({ ...base, mensagemDoLead: "Bom dia, vi o anúncio" });
    expect(p.etapa).toBe("responder");
    if (p.etapa !== "responder") return;
    const tudo = p.decisao.mensagens.join(" ");
    expect(tudo).toMatch(/Eu sou o Diego/);
    expect(tudo).not.toContain("¿");
  });

  it("pergunta de valor em espanhol bate na frase fixa, em espanhol", () => {
    const p = preparar({
      ...base,
      mensagensJaEnviadas: 2,
      mensagemDoLead: "¿Cuánto cuesta el terreno?",
      historico: [{ de: "cliente" as const, texto: "¿Cuánto cuesta el terreno?" }],
    });
    expect(p.etapa).toBe("responder");
    if (p.etapa !== "responder") return;
    expect(p.decisao.mensagens[0]).toBe(
      frase("sem_valor_so_no_escritorio", NOITE, "es"),
    );
  });

  it("o prompt da IA manda escrever em espanhol", () => {
    const p = preparar({
      ...base,
      mensagensJaEnviadas: 2,
      mensagemDoLead: "Me gustaría conocer el lugar",
      historico: [{ de: "cliente" as const, texto: "Me gustaría conocer el lugar" }],
    });
    expect(p.etapa).toBe("perguntar_ia");
    if (p.etapa !== "perguntar_ia") return;
    expect(p.promptSistema).toContain("ESCREVA TODAS AS MENSAGENS EM ESPANHOL");
    expect(p.promptSistema).toContain("loteo");
    expect(p.promptSistema).toContain(frase("dias_de_visita", NOITE, "es"));
  });

  it("IA mandou texto reprovado: o recuo também sai em espanhol", () => {
    const d = concluir(
      {
        ...base,
        mensagensJaEnviadas: 2,
        mensagemDoLead: "¿Cuánto cuesta?",
        historico: [{ de: "cliente" as const, texto: "¿Cuánto cuesta?" }],
      },
      JSON.stringify({
        mensagens: ["El precio es muy bueno, tenemos descuento"],
        visita: null,
      }),
    );
    expect(d.mensagens[0]).toBe(frase("sem_valor_so_no_escritorio", NOITE, "es"));
    expect(d.motivo).toMatch(/reprovado/);
  });

  it("a confirmação de visita sai em espanhol", () => {
    const d = concluir(
      {
        ...base,
        mensagensJaEnviadas: 2,
        mensagemDoLead: "Puedo el jueves a las 10",
        historico: [{ de: "cliente" as const, texto: "Puedo el jueves a las 10" }],
      },
      JSON.stringify({
        mensagens: ["Dale"],
        visita: {
          dataISO: "2026-12-10T10:00:00-03:00",
          trechoDoCliente: "el jueves a las 10",
        },
      }),
    );
    expect(d.origem).toBe("confirmacao_visita");
    expect(d.mensagens[0]).toContain("¡Perfecto");
    expect(d.mensagens[0]).toContain("jueves");
    // O e-mail é para o consultor: continua em português, de propósito.
    expect(d.email?.corpo).toContain("Cliente:");
  });
});

describe("⚙️ o bom dia das 7h45 não quebra a língua", () => {
  const QUARTA_745 = new Date("2026-12-09T10:45:00Z"); // 7h45 BRT

  it("falou espanhol à noite, recebe '¡Buen día!'", () => {
    const d = decidirBomDia({
      consultora: "diego",
      telefone: "+59899123456",
      nomeCliente: "Juan Pérez",
      ultimaDoCliente: "Hola, me interesa",
      minutosDesdeUltimaDoBot: 600,
      agoraISO: QUARTA_745.toISOString(),
    });
    expect(d.acao).toBe("enviar");
    expect(d.mensagens[0]).toBe("¡Buen día, Juan! 😃");
    expect(d.mensagens[1]).toBe(frase("bom_dia_retomada", QUARTA_745, "es"));
  });

  it("falou português, recebe 'Bom dia!'", () => {
    const d = decidirBomDia({
      consultora: "diego",
      telefone: "+5553999000001",
      nomeCliente: "Maria",
      ultimaDoCliente: "Bom dia, vi o anúncio",
      minutosDesdeUltimaDoBot: 600,
      agoraISO: QUARTA_745.toISOString(),
    });
    expect(d.mensagens[0]).toBe("Bom dia, Maria! 😃");
  });

  it("sem saber o que o cliente escreveu, fala português", () => {
    const d = decidirBomDia({
      consultora: "diego",
      minutosDesdeUltimaDoBot: 600,
      agoraISO: QUARTA_745.toISOString(),
    });
    expect(d.mensagens[0]).toBe("Bom dia! 😃");
  });
});

describe("⚙️ quem decide a língua decide igual em todo lugar", () => {
  it("é um helper só, e o default é português", () => {
    expect(idiomaDa({ mensagemDoLead: "Hola, ¿cuánto cuesta?" })).toBe("es");
    expect(idiomaDa({ mensagemDoLead: "Bom dia" })).toBe("pt");
    expect(idiomaDa({})).toBe("pt");
    // Só o cliente conta: o consultor falar espanhol não muda a língua.
    expect(
      idiomaDa({
        mensagemDoLead: "Quanto custa?",
        historico: [{ de: "consultor", texto: "Hola, ¿cómo estás?" }],
      }),
    ).toBe("pt");
  });
});
