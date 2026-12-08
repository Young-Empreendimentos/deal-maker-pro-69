import { describe, it, expect, beforeAll, afterAll } from "vitest";
import {
  naJanelaDoBomDia,
  devoMandarBomDia,
  mensagensDeBomDia,
  BOM_DIA_MINUTO_INICIO,
  INTERVALO_MIN_MINUTOS,
} from "./followup";
import { validar } from "./estilo";
import { botPodeFalar } from "./janela";
import { decidirBomDia, concluir } from "./n8nEntry";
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

/** BRT = UTC-3. 7h45 de quinta, 03/12/2026. */
const SETE_E_QUARENTA_E_CINCO = new Date("2026-12-03T10:45:00Z");
const SETE_E_MEIA = new Date("2026-12-03T10:30:00Z");
const OITO_E_CINCO = new Date("2026-12-03T11:05:00Z");
const DOMINGO_7H45 = new Date("2026-12-06T10:45:00Z");

const PENDENTE = {
  minutosDesdeUltimaDoBot: 600,
  leadRespondeu: false,
  jaMandouBomDia: false,
};

describe("janela do bom dia", () => {
  it("abre às 7h45", () => {
    expect(naJanelaDoBomDia(SETE_E_QUARENTA_E_CINCO)).toBe(true);
  });

  it("às 7h30 ainda não", () => {
    expect(naJanelaDoBomDia(SETE_E_MEIA)).toBe(false);
  });

  it("às 8h05 já passou: quem fala é a consultora", () => {
    expect(naJanelaDoBomDia(OITO_E_CINCO)).toBe(false);
  });

  it("domingo não, porque o escritório não abre", () => {
    expect(naJanelaDoBomDia(DOMINGO_7H45)).toBe(false);
  });

  it("cai dentro da janela do bot, não depois dela", () => {
    // Se a janela do bom dia vazasse para depois das 8h, o bot falaria por
    // cima da consultora. Esta é a trava que garante que não.
    expect(botPodeFalar(SETE_E_QUARENTA_E_CINCO)).toBe(true);
    expect(botPodeFalar(OITO_E_CINCO)).toBe(false);
  });

  it("começa em 7h40 para só a batida das 7h45 passar", () => {
    // O agendador do n8n bate de 15 em 15 min: :00 :15 :30 :45.
    // Com o início em 7h40, a única batida dentro da janela é 7h45.
    expect(BOM_DIA_MINUTO_INICIO).toBeGreaterThan(30);
    expect(BOM_DIA_MINUTO_INICIO).toBeLessThanOrEqual(45);
  });
});

describe("devoMandarBomDia", () => {
  it("manda para quem não respondeu o plantão todo", () => {
    const r = devoMandarBomDia(PENDENTE, SETE_E_QUARENTA_E_CINCO);
    expect(r.deve).toBe(true);
  });

  it("cala se o cliente respondeu", () => {
    const r = devoMandarBomDia(
      { ...PENDENTE, leadRespondeu: true },
      SETE_E_QUARENTA_E_CINCO,
    );
    expect(r.deve).toBe(false);
    expect(r.motivo).toMatch(/respondeu/);
  });

  it("nunca manda dois bons dias para o mesmo contato", () => {
    const r = devoMandarBomDia(
      { ...PENDENTE, jaMandouBomDia: true },
      SETE_E_QUARENTA_E_CINCO,
    );
    expect(r.deve).toBe(false);
  });

  it("cala se o bot acabou de falar", () => {
    const r = devoMandarBomDia(
      { ...PENDENTE, minutosDesdeUltimaDoBot: INTERVALO_MIN_MINUTOS - 1 },
      SETE_E_QUARENTA_E_CINCO,
    );
    expect(r.deve).toBe(false);
    expect(r.motivo).toMatch(/cedo demais/);
  });

  it("fora da janela não manda, por mais pendente que esteja", () => {
    expect(devoMandarBomDia(PENDENTE, SETE_E_MEIA).deve).toBe(false);
    expect(devoMandarBomDia(PENDENTE, OITO_E_CINCO).deve).toBe(false);
    expect(devoMandarBomDia(PENDENTE, DOMINGO_7H45).deve).toBe(false);
  });
});

describe("texto do bom dia", () => {
  it("usa o primeiro nome do cliente", () => {
    const m = mensagensDeBomDia("marcos antônio silva");
    expect(m[0]).toBe("Bom dia, Marcos! 😃");
  });

  it("sem nome, cumprimenta assim mesmo", () => {
    expect(mensagensDeBomDia()[0]).toBe("Bom dia! 😃");
    expect(mensagensDeBomDia("  ")[0]).toBe("Bom dia! 😃");
  });

  it("oferece a simulação e a proposta à vista, que é o pedido da Elen", () => {
    const m = mensagensDeBomDia("Ana");
    expect(m[1]).toMatch(/simulação do financiamento/);
    expect(m[1]).toMatch(/à vista/);
  });

  it("não solta número nenhum", () => {
    for (const texto of mensagensDeBomDia("Ana")) {
      expect(texto).not.toMatch(/\d/);
    }
  });

  it("passa no validador de estilo", () => {
    // Guarda contra quem for mexer no texto depois: se virar um parágrafo de
    // IA, o teste cai aqui e não no WhatsApp do cliente.
    const r = validar(mensagensDeBomDia("Ana"));
    expect(r.ok, JSON.stringify(r.reprovas)).toBe(true);
  });
});

describe("decidirBomDia (o que o n8n chama)", () => {
  const base = {
    consultora: "diego",
    telefone: "5553999887766",
    nomeCliente: "Marcos Silva",
    agoraISO: SETE_E_QUARENTA_E_CINCO.toISOString(),
    ...PENDENTE,
  };

  it("monta a rajada com atraso e marca a origem", () => {
    const d = decidirBomDia(base);
    expect(d.acao).toBe("enviar");
    expect(d.origem).toBe("bom_dia");
    expect(d.mensagens).toHaveLength(2);
    // O bom dia usa o ritmo de RESPOSTA: e mensagem dentro de uma conversa
    // que ja existe, nao uma primeira abordagem.
    expect(d.atrasoSeg).toBeGreaterThanOrEqual(60);
  });

  it("modo sombra decide mas não envia", () => {
    const d = decidirBomDia({ ...base, modoSombra: true });
    expect(d.mensagens).toHaveLength(2);
    expect(d.enviar).toBe(false);
    expect(d.log).toMatch(/^SOMBRA/);
  });

  it("consultora fora do mapa cala (Caroline, WhatsApp desconectado)", () => {
    const d = decidirBomDia({ ...base, consultora: "caroline" });
    expect(d.acao).toBe("calar");
    expect(d.motivo).toMatch(/sem persona/);
  });

  it("cliente que respondeu não recebe nada", () => {
    const d = decidirBomDia({ ...base, leadRespondeu: true });
    expect(d.acao).toBe("calar");
    expect(d.mensagens).toHaveLength(0);
  });
});

describe("aviso de visita vai para o consultor certo", () => {
  // ✅ Elen (03/12/2026): "pega os e-mails de cada consultor para enviar
  // certinho a cada consultor". É UM fluxo só: o e-mail sai da persona.
  const RESPOSTA_COM_VISITA = JSON.stringify({
    mensagens: ["Fechado! Te espero lá 😊"],
    visita: { dataISO: "2026-12-04T10:00:00-03:00", trechoDoCliente: "sexta às 10" },
  });

  const base = {
    telefone: "5553999112233",
    nomeCliente: "Jeferson",
    mensagensJaEnviadas: 1,
    agoraISO: "2026-12-03T23:00:00Z",
  };

  it("todo mundo tem e-mail cadastrado", () => {
    for (const [chave, p] of Object.entries(PERSONAS)) {
      expect(p.email, chave).toMatch(/^[a-z]+@youngempreendimentos\.com\.br$/);
    }
  });

  it("cada consultor recebe o seu", () => {
    for (const [chave, p] of Object.entries(PERSONAS)) {
      const d = concluir({ ...base, consultora: chave }, RESPOSTA_COM_VISITA);
      expect(d.email?.para, chave).toBe(p.email);
    }
  });

  it("e-mail passado na entrada manda mais que a persona", () => {
    // Serve para teste: dá para desviar tudo para uma caixa só.
    const d = concluir(
      { ...base, consultora: "diego", emailConsultor: "elen@youngempreendimentos.com.br" },
      RESPOSTA_COM_VISITA,
    );
    expect(d.email?.para).toBe("elen@youngempreendimentos.com.br");
  });

  it("o corpo traz o que o consultor precisa saber", () => {
    const d = concluir({ ...base, consultora: "diego" }, RESPOSTA_COM_VISITA);
    expect(d.email?.corpo).toContain("Jeferson");
    expect(d.email?.corpo).toContain("5553999112233");
    expect(d.email?.corpo).toContain("Morada da Coxilha");
    expect(d.email?.assunto).toContain("Morada da Coxilha");
  });

  it("sem visita, não monta e-mail nenhum", () => {
    const d = concluir(
      { ...base, consultora: "diego" },
      JSON.stringify({ mensagens: ["Que horas fica bom pra ti?"], visita: null }),
    );
    expect(d.email).toBeUndefined();
  });
});
