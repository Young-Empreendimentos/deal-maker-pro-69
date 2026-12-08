import { describe, it, expect } from "vitest";
import {
  preparar,
  concluir,
  decidirSemIA,
  LIMITE_MENSAGENS_POR_CONVERSA,
  type EntradaDoBot,
} from "./n8nEntry";
import { lerRespostaDaIA } from "./prompt";
import { agendar, porExtenso } from "./agendamento";
import { PERSONAS } from "./abertura";
import { podeChamarLead } from "./outbound";
import { validar } from "./estilo";

/** Quinta 03/12/2026, 20h BRT — dentro da janela do bot. */
const NOITE = "2026-12-03T23:00:00Z";
/** Quinta 03/12/2026, 9h BRT — expediente. */
const EXPEDIENTE = "2026-12-03T12:00:00Z";

const base = (extra: Partial<EntradaDoBot> = {}): EntradaDoBot => ({
  consultora: "diego",
  telefone: "5553997030304",
  nomeCliente: "Jeferson",
  agoraISO: NOITE,
  ...extra,
});

import { frase } from "./frases";

describe("preparar: quando o bot cala", () => {
  it("cala no expediente", () => {
    const p = preparar(base({ agoraISO: EXPEDIENTE, mensagemDoLead: "oi" }));
    expect(p.etapa).toBe("calar");
  });

  it("cala se a consultora já respondeu este contato", () => {
    const p = preparar(base({ mensagemDoLead: "oi", consultoraJaRespondeu: true }));
    expect(p).toMatchObject({ etapa: "calar" });
    if (p.etapa === "calar") expect(p.motivo).toMatch(/já atende/);
  });

  it("cala para consultora sem persona (Caroline)", () => {
    const p = preparar(base({ consultora: "caroline", mensagemDoLead: "oi" }));
    expect(p).toMatchObject({ etapa: "calar" });
  });

  it("não chama ninguém de madrugada", () => {
    const p = preparar(base({ agoraISO: "2026-12-04T06:00:00Z" })); // 3h BRT
    expect(p).toMatchObject({ etapa: "calar" });
    if (p.etapa === "calar") expect(p.motivo).toMatch(/madrugada/);
  });

  it("mas RESPONDE quem escreveu de madrugada", () => {
    const p = preparar(base({ agoraISO: "2026-12-04T06:00:00Z", mensagemDoLead: "oi" }));
    expect(p.etapa).toBe("responder");
  });
});

describe("preparar: abertura sem IA", () => {
  it("conversa nova responde sem chamar IA", () => {
    const p = preparar(base({ mensagemDoLead: "Oi, queria saber dos terrenos" }));
    expect(p.etapa).toBe("responder");
    if (p.etapa === "responder") {
      expect(p.decisao.origem).toBe("abertura");
      expect(p.decisao.mensagens).toHaveLength(2);
      // Tem mensagem do lead -> e RESPOSTA, entao 1 a 2 min.
      expect(p.decisao.atrasoSeg).toBeGreaterThanOrEqual(60);
      expect(p.decisao.atrasoSeg).toBeLessThanOrEqual(120);
    }
  });

  it("pergunta de valor é respondida sem IA", () => {
    // Mudou em 03/12/2026: valor, onde fica e que dias atende saem do código,
    // não do modelo. A resposta é sempre a mesma; o modelo só traria risco.
    const p = preparar(
      base({
        mensagensJaEnviadas: 2,
        historico: [
          { de: "consultor", texto: "Boa noite, tudo bem?" },
          { de: "cliente", texto: "tudo, quanto custa?" },
        ],
      }),
    );
    expect(p.etapa).toBe("responder");
    if (p.etapa === "responder") {
      expect(p.decisao.mensagens[0]).toContain("escritório");
    }
  });

  it("conversa de verdade pede a IA", () => {
    const p = preparar(
      base({
        mensagensJaEnviadas: 2,
        historico: [
          { de: "consultor", texto: "Boa noite, tudo bem?" },
          { de: "cliente", texto: "tudo, é para morar mesmo, estou me casando" },
        ],
      }),
    );
    expect(p.etapa).toBe("perguntar_ia");
    if (p.etapa === "perguntar_ia") {
      expect(p.promptSistema).toMatch(/Diego/);
      expect(p.promptSistema).toMatch(/Morada da Coxilha/);
      expect(p.promptSistema).toMatch(/PROIBIDO/);
      expect(p.promptConversa).toMatch(/estou me casando/);
    }
  });

  it("no limite de mensagens, encerra com texto fixo", () => {
    const p = preparar(
      base({ mensagensJaEnviadas: LIMITE_MENSAGENS_POR_CONVERSA, historico: [] }),
    );
    expect(p.etapa).toBe("responder");
    if (p.etapa === "responder") {
      expect(p.decisao.origem).toBe("frase_fixa");
      // De noite, "amanhã". A frase não é mais fixa: o tempo dela é
      // calculado (Elen, 08/12/2026).
      expect(p.decisao.mensagens[0]).toBe(
        frase("limite_de_mensagens", new Date(NOITE)),
      );
    }
  });
});

describe("concluir: o que a IA escreveu", () => {
  const emConversa = base({ mensagensJaEnviadas: 2 });

  it("deixa passar texto bom", () => {
    const d = concluir(emConversa, '{"mensagens":["Que bom! Qual horário fica bom pra ti?"]}');
    expect(d.origem).toBe("ia");
    expect(d.enviar).toBe(true);
    expect(d.mensagens[0]).toMatch(/Qual horário/);
  });

  it("recua quando a IA fala de dinheiro", () => {
    const d = concluir(emConversa, '{"mensagens":["A entrada é de R$ 2.000,00"]}');
    expect(d.origem).toBe("frase_fixa");
    expect(d.motivo).toMatch(/dinheiro/);
    expect(d.mensagens[0]).not.toMatch(/2\.000/);
  });

  it("recua quando a IA escreve com cara de robô", () => {
    const d = concluir(
      emConversa,
      '{"mensagens":["Entendo perfeitamente — vou te explicar detalhadamente todo o nosso processo de aquisição, que é bastante simples e acessível para qualquer perfil de cliente."]}',
    );
    expect(d.origem).toBe("frase_fixa");
  });

  it("recua quando a IA não devolve nada", () => {
    expect(concluir(emConversa, "").origem).toBe("frase_fixa");
    expect(concluir(emConversa, "   ").origem).toBe("frase_fixa");
  });

  it("aguenta JSON embrulhado em crase", () => {
    const d = concluir(emConversa, '```json\n{"mensagens":["Perfeito, combinado!"]}\n```');
    expect(d.origem).toBe("ia");
  });
});

describe("concluir: visita", () => {
  /** Sexta 04/12/2026, 10h BRT — dentro da janela de visita. */
  const SEXTA_10H = "2026-12-04T13:00:00-00:00";

  it("confirma visita válida e gera e-mail", () => {
    const d = concluir(
      base({ mensagensJaEnviadas: 2, emailConsultor: "diego@youngempreendimentos.com.br" }),
      `{"mensagens":["ok"],"visita":{"dataISO":"${SEXTA_10H}","trechoDoCliente":"pode ser sexta às 10"}}`,
    );
    expect(d.origem).toBe("confirmacao_visita");
    expect(d.mensagens[0]).toMatch(/Fica agendado para sexta às 10h/);
    expect(d.email?.para).toBe("diego@youngempreendimentos.com.br");
    expect(d.email?.assunto).toMatch(/Visita agendada/);
    expect(d.email?.corpo).toMatch(/Jeferson/);
    expect(d.email?.corpo).toMatch(/Morada da Coxilha/);
    expect(d.visitaConfirmadaISO).toBeTruthy();
  });

  it("não marca domingo, oferece outro dia", () => {
    const d = concluir(
      base({ mensagensJaEnviadas: 2 }),
      '{"mensagens":["ok"],"visita":{"dataISO":"2026-12-06T13:00:00Z"}}', // domingo 10h
    );
    expect(d.mensagens[0]).toMatch(/domingo não temos atendimento/i);
    expect(d.email).toBeUndefined();
  });

  it("horário fora da janela vira pedido, não promessa", () => {
    const d = concluir(
      base({ mensagensJaEnviadas: 2, emailConsultor: "diego@young.com" }),
      '{"mensagens":["ok"],"visita":{"dataISO":"2026-12-04T22:00:00Z"}}', // sexta 19h
    );
    expect(d.mensagens[0]).toMatch(/confirmar com a equipe/);
    expect(d.email?.assunto).toMatch(/horário especial/i);
  });

  it("ignora visita no passado e segue com o texto da IA", () => {
    const d = concluir(
      base({ mensagensJaEnviadas: 2 }),
      '{"mensagens":["Combinado!"],"visita":{"dataISO":"2020-01-01T13:00:00Z"}}',
    );
    expect(d.origem).toBe("ia");
    expect(d.mensagens[0]).toBe("Combinado!");
  });
});

describe("outbound: puxar conversa com lead do funil", () => {
  const MADRUGADA = "2026-12-04T05:00:00Z"; // 2h BRT
  const EXPEDIENTE_9H = "2026-12-03T12:00:00Z";

  it("chama na hora quem acabou de se cadastrar, mesmo de madrugada", () => {
    const p = preparar(base({ agoraISO: MADRUGADA, minutosDesdeCadastro: 4 }));
    expect(p.etapa).toBe("responder");
    if (p.etapa === "responder") expect(p.decisao.origem).toBe("abertura");
  });

  it("NÃO chama de madrugada quem se cadastrou horas atrás", () => {
    const p = preparar(base({ agoraISO: MADRUGADA, minutosDesdeCadastro: 600 }));
    expect(p).toMatchObject({ etapa: "calar" });
    if (p.etapa === "calar") expect(p.motivo).toMatch(/madrugada/);
  });

  it("chama o lead da fila às 20h", () => {
    const p = preparar(base({ agoraISO: NOITE, minutosDesdeCadastro: 600 }));
    expect(p.etapa).toBe("responder");
  });

  it("nunca chama no expediente", () => {
    for (const min of [2, 600]) {
      const p = preparar(base({ agoraISO: EXPEDIENTE_9H, minutosDesdeCadastro: min }));
      expect(`${min}min: ${p.etapa}`).toBe(`${min}min: calar`);
    }
  });

  it("sem saber há quanto tempo, trata como lead antigo", () => {
    const p = preparar(base({ agoraISO: MADRUGADA }));
    expect(p).toMatchObject({ etapa: "calar" });
  });

  it("a abertura do outbound pergunta do anúncio (o lead não disse nada)", () => {
    const p = preparar(base({ agoraISO: NOITE, minutosDesdeCadastro: 4 }));
    if (p.etapa === "responder") {
      expect(p.decisao.mensagens.join(" ")).toMatch(/chegou até nós através de um anúncio/);
    }
  });

  it("toda persona tem instância da Evolution", () => {
    for (const [chave, p] of Object.entries(PERSONAS)) {
      expect(`${chave}: ${p.instancia || "FALTA"}`).not.toMatch(/FALTA/);
    }
  });
});

describe("regra de horário do outbound", () => {
  it("lead quente pode a qualquer hora da janela", () => {
    expect(podeChamarLead(5, new Date("2026-12-04T05:00:00Z")).pode).toBe(true);
    expect(podeChamarLead(5, new Date(NOITE)).pode).toBe(true);
  });
  it("lead frio só em hora civilizada", () => {
    expect(podeChamarLead(600, new Date(NOITE)).pode).toBe(true); // 20h
    expect(podeChamarLead(600, new Date("2026-12-04T05:00:00Z")).pode).toBe(false); // 2h
    expect(podeChamarLead(600, new Date("2026-12-04T10:00:00Z")).pode).toBe(true); // 7h
  });
  it("ninguém é chamado no expediente", () => {
    expect(podeChamarLead(1, new Date("2026-12-03T12:00:00Z")).pode).toBe(false);
  });
  it("explica o motivo", () => {
    expect(podeChamarLead(4, new Date(NOITE)).motivo).toMatch(/ainda está no celular/);
    expect(podeChamarLead(600, new Date("2026-12-03T12:00:00Z")).motivo).toMatch(/janela/);
  });
});

describe("modo sombra", () => {
  it("monta a mensagem mas NÃO envia", () => {
    const p = preparar(base({ mensagemDoLead: "oi", modoSombra: true }));
    expect(p.etapa).toBe("responder");
    if (p.etapa === "responder") {
      expect(p.decisao.acao).toBe("enviar");
      expect(p.decisao.enviar).toBe(false);
      expect(p.decisao.mensagens.length).toBeGreaterThan(0);
      expect(p.decisao.log.startsWith("SOMBRA")).toBe(true);
    }
  });

  it("fora do modo sombra, envia", () => {
    const p = preparar(base({ mensagemDoLead: "oi" }));
    if (p.etapa === "responder") {
      expect(p.decisao.enviar).toBe(true);
      expect(p.decisao.log.startsWith("ENVIA")).toBe(true);
    }
  });
});

describe("Fase 1: só abertura, sem IA", () => {
  it("abre conversa nova", () => {
    const d = decidirSemIA(base({ mensagemDoLead: "oi" }));
    expect(d.acao).toBe("enviar");
    expect(d.origem).toBe("abertura");
  });

  it("cala em vez de improvisar quando a conversa já andou", () => {
    const d = decidirSemIA(base({ mensagensJaEnviadas: 2 }));
    expect(d.acao).toBe("calar");
    expect(d.motivo).toMatch(/sem IA/);
  });
});

describe("leitura da resposta do modelo", () => {
  it("lê mensagens e visita", () => {
    const r = lerRespostaDaIA('{"mensagens":["a","b"],"visita":{"dataISO":"2026-12-04T13:00:00Z"}}');
    expect(r.mensagens).toEqual(["a", "b"]);
    expect(r.visita?.dataISO).toBe("2026-12-04T13:00:00Z");
  });

  it("visita null fica null", () => {
    expect(lerRespostaDaIA('{"mensagens":["a"],"visita":null}').visita).toBeNull();
  });

  it("texto solto vira mensagem única", () => {
    expect(lerRespostaDaIA("Oi, tudo bem?").mensagens).toEqual(["Oi, tudo bem?"]);
  });

  it("não quebra com lixo", () => {
    expect(lerRespostaDaIA("").mensagens).toEqual([]);
    expect(lerRespostaDaIA("{quebrado").mensagens.length).toBeLessThanOrEqual(1);
  });
});

describe("agendamento: formatação e limites", () => {
  const agoraMs = new Date(NOITE).getTime();

  it("escreve a data por extenso em BRT", () => {
    expect(porExtenso("2026-12-04T13:00:00Z")).toBe("sexta-feira, 04/12 às 10h");
  });

  it("recusa data que não dá para entender", () => {
    const r = agendar({ dataISO: "amanhã de manhã" }, { persona: PERSONAS.diego, agoraMs });
    expect(r.situacao).toBe("invalida");
  });

  it("sábado às 9h pode", () => {
    const r = agendar({ dataISO: "2026-12-05T12:00:00Z" }, { persona: PERSONAS.diego, agoraMs });
    expect(r.situacao).toBe("confirmada");
  });

  it("sábado às 19h não pode, vira pedido", () => {
    const r = agendar({ dataISO: "2026-12-05T22:00:00Z" }, { persona: PERSONAS.diego, agoraMs });
    expect(r.situacao).toBe("encaminhada");
  });
});

describe("o recuo devolve uma pergunta, não um ponto final", () => {
  // ✅ Elen (03/12/2026): "poderia incluir, você já conhece o empreendimento?
  // sabe onde ficamos?" — o recuo não pode matar a conversa.
  const daIA = (texto: string) =>
    JSON.stringify({ mensagens: [texto], visita: null });

  it("pergunta se já conhece o empreendimento", () => {
    const d = concluir(
      base({ mensagensJaEnviadas: 2 }),
      daIA("A escritura costuma sair em até 90 dias após a quitação."),
    );
    expect(d.origem).toBe("frase_fixa");
    expect(d.mensagens[0]).toContain("já conhece o empreendimento");
    expect(d.mensagens[0]).toContain("sabe onde ficamos");
  });

  it("termina em pergunta, sempre", () => {
    const d = concluir(
      base({ mensagensJaEnviadas: 2 }),
      daIA("O prazo de obra é de 24 meses."),
    );
    expect(d.mensagens[0].trim().endsWith("?")).toBe(true);
  });

  it("se a IA falou de dinheiro, o recuo é a desculpa do escritório", () => {
    // Senão o bot respondia "te explico amanhã" para quem perguntou o preço,
    // ignorando o que a pessoa quis saber.
    const d = concluir(
      base({ mensagensJaEnviadas: 2 }),
      daIA("A entrada fica em torno de R$ 15.000 e o restante em 36x."),
    );
    expect(d.mensagens[0]).toContain("escritório");
    expect(d.mensagens[0]).toContain("que horas fica bom");
    expect(d.mensagens[0]).not.toContain("já conhece o empreendimento");
  });

  it("IA muda, o recuo continua passando no validador", () => {
    for (const bruto of ["", "{}", "texto solto sem json", daIA("—")]) {
      const d = concluir(base({ mensagensJaEnviadas: 2 }), bruto);
      expect(validar(d.mensagens).ok, bruto).toBe(true);
    }
  });
});
