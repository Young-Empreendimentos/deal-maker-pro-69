import { describe, it, expect } from "vitest";
import {
  PERSONAS,
  MOLDE_CAROLINI,
  abertura,
  aberturaAdaptativa,
  veioDeAnuncio,
  primeiraMensagem,
  segundaMensagem,
  segundaMensagemComAnuncio,
  saudacao,
  podeIniciarConversa,
  personaDaInbox,
  PERSONA_POR_INBOX,
} from "./abertura";
import { validar, resumirReprovas, MAX_CHARS } from "./estilo";
import {
  FRASES,
  FRASES_DE_MODALIDADE,
  frase,
  ehFraseAprovada,
  renderizar,
  SITUACOES_DO_RELOGIO,
} from "./frases";
import type { SituacaoDoRelogio } from "./janela";

/** Um instante real para cada situação do relógio, em BRT. */
const QUANDO_DA_SITUACAO: Record<SituacaoDoRelogio, string> = {
  no_almoco: "2026-12-03T15:30:00Z", // quinta, 12h30
  hoje_cedo: "2026-12-03T09:00:00Z", // quinta, 6h
  amanha_cedo: "2026-12-03T23:00:00Z", // quinta, 20h
  na_segunda: "2026-12-05T23:00:00Z", // sábado, 20h
};

const utc = (iso: string) => new Date(iso);

describe("abertura no padrão da Carolini", () => {
  it("abre com pergunta fácil, sem se apresentar ainda", () => {
    const m = primeiraMensagem("Maria", utc("2026-12-03T23:00:00Z")); // 20h BRT
    expect(m).toContain("tudo bem?");
    expect(m).toContain("chegou até nós através de um anúncio");
    expect(m).not.toContain("Eu sou a");
  });

  it("não pede visita na abertura, pergunta se já conhece", () => {
    const m = segundaMensagem(MOLDE_CAROLINI);
    expect(m).toMatch(/já visitou|conhece a localização/);
    expect(m).not.toMatch(/agendar|que horário/i);
  });

  it("reproduz o molde real da Carolini", () => {
    expect(segundaMensagem(MOLDE_CAROLINI)).toBe(
      "Eu sou a Carolini, recebi o seu cadastro de interesse nos terrenos do loteamento Aurora, para darmos andamento em seu atendimento. Gostaria de saber se já visitou o loteamento ou se conhece a localização?😊",
    );
  });

  it("usa o artigo certo: o time tem homens e mulheres", () => {
    expect(segundaMensagem(PERSONAS.diego)).toContain("Eu sou o Diego");
    expect(segundaMensagem(PERSONAS.bernardo)).toContain("Eu sou o Bernardo");
    expect(segundaMensagem(PERSONAS.luciane)).toContain("Eu sou a Luciane");
    expect(segundaMensagemComAnuncio(PERSONAS.diego)).toContain("Eu sou o Diego");
  });

  it("nenhuma persona fica sem artigo", () => {
    for (const [chave, p] of Object.entries(PERSONAS)) {
      expect(`${chave}:${p.artigo}`).toMatch(/:(a|o)$/);
    }
  });

  it("funciona sem o nome do cliente", () => {
    const m = primeiraMensagem(undefined, utc("2026-12-04T05:00:00Z")); // 2h BRT
    expect(m.startsWith("Boa noite, tudo bem?")).toBe(true);
  });
});

describe("saudação conforme a hora de Brasília", () => {
  const casos: Array<[string, string]> = [
    ["2026-12-03T21:00:00Z", "Boa noite"], // 18h em ponto
    ["2026-12-03T23:00:00Z", "Boa noite"], // 20h
    ["2026-12-04T02:00:00Z", "Boa noite"], // 23h
    ["2026-12-04T05:00:00Z", "Boa noite"], // 2h — madrugada ainda é noite
    ["2026-12-04T11:00:00Z", "Bom dia"], // 8h
    ["2026-12-03T15:30:00Z", "Bom dia"], // 12h30 — janela do almoço
    ["2026-12-03T16:30:00Z", "Boa tarde"], // 13h30
    ["2026-12-03T20:59:00Z", "Boa tarde"], // 17h59
  ];
  it.each(casos)("%s -> %s", (iso, esperado) => {
    expect(saudacao(utc(iso))).toBe(esperado);
  });

  it("no almoço cumprimenta com bom dia, não boa tarde", () => {
    expect(saudacao(utc("2026-12-03T15:00:00Z"))).toBe("Bom dia"); // 12h
    expect(saudacao(utc("2026-12-03T15:59:00Z"))).toBe("Bom dia"); // 12h59
    expect(saudacao(utc("2026-12-03T16:00:00Z"))).toBe("Boa tarde"); // 13h
  });

  it("nunca dá bom dia de madrugada", () => {
    expect(saudacao(utc("2026-12-04T06:00:00Z"))).toBe("Boa noite"); // 3h BRT
  });
});

describe("a abertura de TODA consultora passa no validador", () => {
  const chaves = Object.keys(PERSONAS);

  it.each(chaves)("%s", (chave) => {
    const msgs = abertura(PERSONAS[chave], "Maria", utc("2026-12-03T23:00:00Z"));
    const r = validar(msgs);
    expect(resumirReprovas(r.reprovas)).toBe("ok");
    expect(r.ok).toBe(true);
  });

  it.each(chaves)("%s cabe no limite de tamanho", (chave) => {
    for (const m of abertura(PERSONAS[chave], "Maria")) {
      expect(m.length).toBeLessThanOrEqual(MAX_CHARS);
    }
  });

  it("a abertura sem nome do cliente também passa", () => {
    const r = validar(abertura(PERSONAS.luciane, undefined, utc("2026-12-04T05:00:00Z")));
    expect(resumirReprovas(r.reprovas)).toBe("ok");
  });
});

describe("iniciar conversa (outbound)", () => {
  it("chama no começo da noite", () => {
    expect(podeIniciarConversa(utc("2026-12-03T23:00:00Z"))).toBe(true); // 20h
  });
  it("NÃO chama de madrugada", () => {
    expect(podeIniciarConversa(utc("2026-12-04T05:00:00Z"))).toBe(false); // 2h
    expect(podeIniciarConversa(utc("2026-12-04T08:00:00Z"))).toBe(false); // 5h
  });
  it("chama no almoço e às 7h", () => {
    expect(podeIniciarConversa(utc("2026-12-03T15:30:00Z"))).toBe(true); // 12h30
    expect(podeIniciarConversa(utc("2026-12-04T10:00:00Z"))).toBe(true); // 7h
  });
});

describe("lead que já mostrou que veio do anúncio", () => {
  /** Mensagem real de clique em anúncio do Meta, como chega no WhatsApp. */
  const DO_ANUNCIO = `Olá, vi seu anúncio sobre a entrada e parcela, como funciona?

Terrenos à venda
🏡Terrenos disponíveis no Morada!
Fale com um consultor e garanta seu terre…
https://fb.me/baJzvQa2V`;

  it("reconhece o clique em anúncio", () => {
    expect(veioDeAnuncio(DO_ANUNCIO)).toBe(true);
  });

  it("reconhece pelo referral do Meta mesmo sem texto revelador", () => {
    expect(veioDeAnuncio("Oi, tenho interesse", true)).toBe(true);
  });

  it("não inventa anúncio onde não tem", () => {
    expect(veioDeAnuncio("Oi, tudo bem? Queria saber sobre os terrenos")).toBe(false);
    expect(veioDeAnuncio("Me indicaram vocês")).toBe(false);
  });

  it("NÃO pergunta de novo se o cliente já disse que veio do anúncio", () => {
    const msgs = aberturaAdaptativa(PERSONAS.diego, {
      nomeCliente: "Jeferson",
      primeiraMensagemDoLead: DO_ANUNCIO,
      quando: utc("2026-12-03T23:00:00Z"),
    });
    expect(msgs.join(" ")).not.toMatch(/chegou até nós através de um anúncio/);
    expect(msgs.join(" ")).toMatch(/chegou pelo nosso anúncio/);
  });

  it("a abertura adaptada passa no validador", () => {
    const msgs = aberturaAdaptativa(PERSONAS.diego, {
      nomeCliente: "Jeferson",
      primeiraMensagemDoLead: DO_ANUNCIO,
      quando: utc("2026-12-03T23:00:00Z"),
    });
    expect(resumirReprovas(validar(msgs).reprovas)).toBe("ok");
  });

  it("volta ao molde da Carolini quando não há sinal de anúncio", () => {
    const msgs = aberturaAdaptativa(PERSONAS.diego, {
      nomeCliente: "Jeferson",
      primeiraMensagemDoLead: "Oi, queria saber sobre os terrenos",
      quando: utc("2026-12-03T23:00:00Z"),
    });
    expect(msgs.join(" ")).toMatch(/chegou até nós através de um anúncio/);
  });

  it("toda persona passa no validador também na versão com anúncio", () => {
    for (const chave of Object.keys(PERSONAS)) {
      const msgs = aberturaAdaptativa(PERSONAS[chave], {
        nomeCliente: "Maria",
        primeiraMensagemDoLead: DO_ANUNCIO,
      });
      expect(`${chave}: ${resumirReprovas(validar(msgs).reprovas)}`).toBe(`${chave}: ok`);
    }
  });

  it("mapeia a caixa do Chatwoot para a persona certa", () => {
    expect(personaDaInbox(11)?.nome).toBe("Diego");
    expect(personaDaInbox(17)?.nome).toBe("Luciane");
    expect(personaDaInbox(15)?.nome).toBe("Bernardo");
  });

  it("quem saiu do time não tem persona", () => {
    // Elen, 03/12/2026: Tuane (16) e Andreice (14) não fazem mais parte do time.
    // Caixa sem persona = o bot não responde por ela.
    expect(personaDaInbox(14)).toBeUndefined();
    expect(personaDaInbox(16)).toBeUndefined();
    expect(PERSONAS.andreice).toBeUndefined();
    expect(PERSONAS.tuane).toBeUndefined();
  });

  it("número desconectado não tem persona", () => {
    // Carolini (12): sem mensagem nenhuma desde 19/11. O molde de abertura
    // continua sendo o dela, mas o bot não fala pelo número dela.
    expect(personaDaInbox(12)).toBeUndefined();
    expect(PERSONAS.carolini).toBeUndefined();
    expect(MOLDE_CAROLINI.nome).toBe("Carolini");
  });

  it("caixa que NÃO é de vendas não tem persona", () => {
    for (const inbox of [6, 7, 8, 9, 10, 13]) {
      expect(`inbox ${inbox}: ${personaDaInbox(inbox)?.nome}`).toBe(
        `inbox ${inbox}: undefined`,
      );
    }
  });

  it("toda caixa mapeada aponta para uma persona que existe", () => {
    for (const [inbox, chave] of Object.entries(PERSONA_POR_INBOX)) {
      expect(`${inbox}->${chave}: ${PERSONAS[chave] ? "ok" : "FALTA"}`).toBe(
        `${inbox}->${chave}: ok`,
      );
    }
  });

  it("a Caroline Bortoluzzi não tem persona (WhatsApp desconectado)", () => {
    expect(Object.keys(PERSONAS)).not.toContain("caroline");
    expect(Object.keys(PERSONAS)).not.toContain("bortoluzzi");
  });
});

describe("frases aprovadas de financiamento", () => {
  it("todas passam no validador, em TODA hora em que o bot fala", () => {
    // As frases guardam marcadores ({QUANDO}). O que vai para o cliente é o
    // texto já resolvido — e é ele que tem de passar, inclusive na trava de
    // dia errado que existe desde 08/12/2026.
    for (const situacao of SITUACOES_DO_RELOGIO) {
      const quando = new Date(QUANDO_DA_SITUACAO[situacao]);
      for (const [chave, modelo] of Object.entries(FRASES)) {
        const texto = renderizar(modelo, situacao);
        const r = validar([texto], quando);
        expect(`${situacao}/${chave}: ${resumirReprovas(r.reprovas)}`).toBe(
          `${situacao}/${chave}: ok`,
        );
      }
    }
  });

  it("nenhum marcador sobra no texto que vai para o cliente", () => {
    for (const situacao of SITUACOES_DO_RELOGIO) {
      for (const [chave, modelo] of Object.entries(FRASES)) {
        const texto = renderizar(modelo, situacao);
        expect(`${chave}: ${texto}`).not.toContain("{QUANDO");
      }
    }
  });

  it("a frase da burocracia sai exatamente como a Elen escreveu", () => {
    expect(frase("modalidade_sem_burocracia")).toBe(
      "Sobre o nosso financiamento, por ser realizado direto com a empresa, não há burocracia: você não precisa passar por análise de crédito ou comprovação de renda.",
    );
  });

  it("a pergunta de modalidade serve de gancho", () => {
    expect(frase("modalidade_pergunta")).toBe(
      "Você já conhece nossa modalidade de financiamento direto com a incorporadora?",
    );
    expect(FRASES_DE_MODALIDADE).toContain("modalidade_pergunta");
  });

  it("reconhece frase aprovada e rejeita paráfrase", () => {
    expect(ehFraseAprovada(frase("modalidade_boleto"))).toBe(true);
    expect(ehFraseAprovada("Um financiamento pago por boleto, sem burocracia")).toBe(false);
  });
});

describe("modalidade pode; modalidade com número não", () => {
  it("deixa falar da modalidade sem número", () => {
    const r = validar(["É um financiamento direto com a incorporadora, sem burocracia."]);
    expect(resumirReprovas(r.reprovas)).toBe("ok");
  });

  it("deixa falar de boleto", () => {
    expect(validar(["O pagamento é feito através de boleto."]).ok).toBe(true);
  });

  it("barra financiamento com número", () => {
    const r = validar(["O financiamento pode ser feito em até 180 vezes."]);
    expect(r.ok).toBe(false);
    expect(r.reprovas.map((x) => x.motivo)).toContain("dinheiro");
  });

  it("barra financiamento com valor", () => {
    const r = validar(["O financiamento começa com entrada de 2 mil."]);
    expect(r.reprovas.map((x) => x.motivo)).toContain("dinheiro");
  });

  it("horário continua livre, porque não fala de financiamento", () => {
    expect(validar(["Perfeito! Então fica quinta às 10h, combinado?"]).ok).toBe(true);
  });
});
