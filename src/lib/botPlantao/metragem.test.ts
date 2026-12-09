import { describe, it, expect } from "vitest";
import { classificarPergunta } from "./pergunta";
import { validar } from "./estilo";
import { PERSONAS, metragemNoIdioma } from "./abertura";
import { preparar } from "./n8nEntry";
import { SITUACOES_DO_RELOGIO } from "./frases";
import { situacaoDoRelogio } from "./janela";

/**
 * A METRAGEM — a quarta pergunta que o bot responde sem IA.
 *
 * ✅ Elen (09/12/2026): *"tem uma mensagem do Diego sobre metragem, a partir
 * de quanto lá no Morada, dá uma olhada, podemos incluir no bot isso para não
 * precisar passar para IA."*
 *
 * As frases dos clientes aqui **não foram inventadas**: são mensagens reais de
 * lead dos últimos 120 dias. O número também não: bate com o cadastro
 * (`comercial.comercial_lotes_detalhes`, Morada da Coxilha, menor lote
 * 200,00 m² em 272) e com o que o Diego escreve.
 *
 * O que este arquivo protege é a FRONTEIRA: metragem pode ser frase fixa,
 * valor não pode. Quem perguntar as duas coisas na mesma linha tem que cair em
 * dinheiro e ganhar a desculpa do escritório.
 */

const NOITE = new Date("2026-12-09T02:00:00Z"); // terça, 23h BRT
const MANHA_CEDO = new Date("2026-12-09T10:00:00Z"); // quarta, 7h BRT
const ALMOCO = new Date("2026-12-09T15:30:00Z"); // quarta, 12h30 BRT

describe("⚙️ o cliente perguntando o tamanho (mensagens reais)", () => {
  const METRAGEM = [
    "Qual a metragem dos terrenos",
    "Qual o tamanho do terreno?",
    "As medidas?",
    "Bom dia , qual a medida do terreno ?",
    "Gostaria de saber qual a medida",
    "E qual são as medidas ? Do terreno.",
    "E OS TERRENOS TEM QUAL AS MEDIDAS",
    "Esse é q tamanho",
    "E mais a metragem do terreno",
    "E qual o tamanho",
    "Bom dia Como funciona essa questão dos terrenos Q tamanho é",
    // espanhol, dos uruguaios do Diego
    "Cuál es la medida de los terrenos",
    "Que medidas",
    "El de la esquina es más de 200 m2?",
  ];
  for (const t of METRAGEM) {
    it(`metragem: ${t.slice(0, 44)}`, () => {
      expect(classificarPergunta(t)).toBe("metragem");
    });
  }
});

describe("⚙️ a fronteira com dinheiro: valor junto -> é dinheiro", () => {
  // Todas reais. O bot NUNCA fala de valor, então a mistura cai para o lado
  // seguro: a desculpa do escritório, não a metragem.
  const MISTURADAS = [
    "E o valor e tamanho do terreno",
    "Localização, tamanho do terreno, valor e condições retorno assim que possível.",
    "Esse de 2 mil de entrada e 400 reais as parcelas. Qual a metragem deles",
    "Custaria quanto no total e quais as condições e tamanho",
    "Eu gostaria de saber a metragem dos terrenos e o valor",
    "Estou buscando informações do tamanho dos terrenos valores",
  ];
  for (const t of MISTURADAS) {
    it(`dinheiro: ${t.slice(0, 44)}`, () => {
      expect(classificarPergunta(t)).toBe("dinheiro");
    });
  }
});

describe("⚙️ 'na medida que' é idioma, não pergunta", () => {
  // ⚠️ Mensagem real de lead. A primeira versão da trava barrava pelo artigo
  // de trás (`(?<!a\s)medida`), e isso matava "qual a medida do terreno"
  // junto — que também é real. Quem separa os dois é o "que" DEPOIS.
  it("não vira metragem", () => {
    expect(classificarPergunta("Mas na medida que eu conseguir eu entro em contato"))
      .not.toBe("metragem");
    expect(classificarPergunta("Vou ver à medida que der")).not.toBe("metragem");
  });

  it("mas a pergunta de verdade com o mesmo 'a medida' continua valendo", () => {
    expect(classificarPergunta("Bom dia , qual a medida do terreno ?")).toBe("metragem");
  });
});

describe("⚙️ o texto da metragem passa no validador", () => {
  const MOMENTO: Record<string, Date> = {
    hoje_cedo: MANHA_CEDO,
    no_almoco: ALMOCO,
    amanha_cedo: NOITE,
  };

  for (const chave of ["diego", "bernardo", "luciane", "helen", "joana", "andreza"]) {
    for (const idioma of ["pt", "es"] as const) {
      it(`${chave}/${idioma}: aprovado em todo momento do relógio`, () => {
        const texto = metragemNoIdioma(PERSONAS[chave], idioma);
        expect(texto, `${chave}/${idioma} sem metragem cadastrada`).toBeTruthy();
        for (const s of SITUACOES_DO_RELOGIO) {
          const quando = MOMENTO[s];
          if (!quando || situacaoDoRelogio(quando) !== s) continue;
          const r = validar([texto as string], quando);
          expect(r.ok, `${chave}/${idioma}/${s}: ${JSON.stringify(r.reprovas)}`).toBe(true);
        }
      });
    }
  }

  it("não escapa valor nenhum no texto", () => {
    for (const chave of Object.keys(PERSONAS)) {
      for (const idioma of ["pt", "es"] as const) {
        const t = metragemNoIdioma(PERSONAS[chave], idioma) ?? "";
        expect(t, `${chave}/${idioma}`).not.toMatch(
          /R\$|\d+\s*mil|valor|pre[çc]o|entrada|parcela|precio|cuota/i,
        );
      }
    }
  });

  it("cada loteamento tem o SEU número, não o do vizinho", () => {
    // Morada começa em 200 m² (272 lotes, menor 200,00); Érico Veríssimo em
    // 250 m² (416 lotes, menor 250,00). Trocar isso manda o cliente embora.
    expect(metragemNoIdioma(PERSONAS.diego)).toContain("200m²");
    expect(metragemNoIdioma(PERSONAS.bernardo)).toContain("200m²");
    expect(metragemNoIdioma(PERSONAS.luciane)).toContain("200m²");
    expect(metragemNoIdioma(PERSONAS.helen)).toContain("250m²");
    expect(metragemNoIdioma(PERSONAS.joana)).toContain("250m²");
    expect(metragemNoIdioma(PERSONAS.andreza)).toContain("250m²");
  });

  it("persona sem metragem cadastrada não inventa — fica sem resposta", () => {
    expect(metragemNoIdioma({ ...PERSONAS.diego, metragem: undefined })).toBeUndefined();
    // E tradução que não existe também não vira tradução no susto.
    expect(
      metragemNoIdioma({ ...PERSONAS.diego, metragem: "Partem de 999m²" }, "es"),
    ).toBeUndefined();
  });
});

describe("✨→⚙️ o motor inteiro: a pergunta não chega na IA", () => {
  const base = {
    consultora: "diego",
    telefone: "5553999112233",
    mensagensJaEnviadas: 2,
    consultoraJaRespondeu: false,
    agoraISO: NOITE.toISOString(),
  };

  function responder(msg: string) {
    const p = preparar({
      ...base,
      mensagemDoLead: msg,
      historico: [{ de: "cliente" as const, texto: msg }],
    });
    expect(p.etapa, `${msg} foi parar em ${p.etapa}`).toBe("responder");
    if (p.etapa !== "responder") throw new Error("inalcançável");
    return p.decisao;
  }

  it("a pergunta real do João, que ontem teria ido para a IA", () => {
    const d = responder("E mais a metragem do terreno");
    expect(d.origem).toBe("frase_fixa");
    expect(d.motivo).toBe("perguntou a metragem");
    expect(d.mensagens[0]).toBe(metragemNoIdioma(PERSONAS.diego, "pt"));
  });

  it("em espanhol sai em espanhol", () => {
    const d = responder("Cuál es la medida de los terrenos");
    expect(d.mensagens[0]).toBe(metragemNoIdioma(PERSONAS.diego, "es"));
    expect(d.mensagens[0]).toContain("¿");
  });

  it("perguntou tamanho E valor: ganha a desculpa do escritório", () => {
    const d = responder("E o valor e tamanho do terreno");
    expect(d.motivo).toBe("perguntou de valor");
  });
});
