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
 * ✅ Elen (10/12/2026): *"Sim, alarga"*, e no mesmo dia *"vamos deixar hoje
 * o diego, o bernardo e a luciane"* — os três do Morada da Coxilha.
 * O motivo de alargar foi o contrário do esperado: em duas noites no ar a
 * caixa do Diego recebeu UM lead novo fora do horário. O bot não estava
 * errado, estava faminto.
 *
 * Este arquivo é o sensor da lista: pega chave escrita errado (que calaria o
 * bot sem ninguém notar), prova que quem está no ar fala e quem está fora
 * cala, e que a trava funciona para quem for tirado.
 *
 * ⚠️ Os casos são DERIVADOS de NO_AR, não repetidos à mão. A lista mudou
 * duas vezes no mesmo dia; na primeira, três arquivos guardavam a lista
 * velha e acusaram falha que não era falha. Só a primeira asserção abaixo
 * é escrita à mão, e é ela que obriga a mudança a ser uma decisão.
 */

/** 22h de quinta, 03/12/2026 (BRT = UTC-3). Fora do expediente. */
const NOITE = "2026-12-04T01:00:00Z";
/** 7h45 de quinta — a janela do bom dia. */
const MANHA = "2026-12-03T10:45:00Z";

/** A única lista escrita à mão: muda quando a Elen decide, não antes. */
const ESPERADO_NO_AR = ["bernardo", "diego", "luciane"];

/** Quem está no ar e quem não está — derivado, nunca repetido. */
const NO_AR_HOJE = [...NO_AR];
const FORA_HOJE = Object.keys(PERSONAS).filter((c) => !NO_AR.includes(c));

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

/** Tira alguém do ar só durante o teste, e devolve depois. */
function foraDoAr<T>(chave: string, corpo: () => T): T {
  const i = NO_AR.indexOf(chave);
  if (i >= 0) NO_AR.splice(i, 1);
  try {
    return corpo();
  } finally {
    if (i >= 0) NO_AR.splice(i, 0, chave);
  }
}

describe("o piloto: só quem está no ar fala", () => {
  it("hoje estão no ar os três do Morada da Coxilha", () => {
    // Se este teste quebrar, alguém mexeu na lista. Pode ser de propósito
    // — mas é para ser uma decisão, não um descuido.
    expect([...NO_AR].sort()).toEqual(ESPERADO_NO_AR);
  });

  it("quem está no ar hoje fala do mesmo empreendimento", () => {
    // O recorte de 10/12 não foi por acaso: os três são do Morada. Se
    // alguém do Érico entrar sem a Elen pedir, isto acusa.
    const casas = new Set(NO_AR_HOJE.map((c) => PERSONAS[c].empreendimento));
    expect([...casas]).toEqual(["Morada da Coxilha"]);
  });

  it("todo mundo em NO_AR tem persona cadastrada", () => {
    // Pega erro de digitação na lista, que calaria o bot sem ninguém notar.
    for (const chave of NO_AR) {
      expect(PERSONAS[chave], `"${chave}" não tem persona`).toBeDefined();
    }
  });

  it("quem está fora tem persona pronta, só não foi solto ainda", () => {
    // Estar fora é decisão, não falta de cadastro. Se um dia a Elen soltar,
    // é uma linha — e este teste garante que não falta mais nada.
    for (const chave of FORA_HOJE) {
      expect(PERSONAS[chave], `"${chave}" nem persona tem`).toBeDefined();
      expect(PERSONAS[chave].email).toMatch(/@youngempreendimentos\.com\.br$/);
    }
  });

  it.each(NO_AR_HOJE)("%s fala quando o lead escreve de noite", (consultora) => {
    expect(falou(decidirSemIA(leadNovo(consultora)))).toBe(true);
  });

  it.each(FORA_HOJE)("%s não está no ar hoje, e cala", (consultora) => {
    const d = decidirSemIA(leadNovo(consultora));
    expect(falou(d)).toBe(false);
    expect(d.motivo).toContain("ainda não está no ar");
  });

  it.each(NO_AR_HOJE)("%s cala na hora em que sai do ar", (consultora) => {
    // A trava não some por estar todo mundo solto: é ela que segura o dia
    // em que a Elen quiser tirar uma pessoa.
    foraDoAr(consultora, () => {
      const d = decidirSemIA(leadNovo(consultora));
      expect(falou(d)).toBe(false);
      expect(d.motivo).toContain("ainda não está no ar");
    });
  });

  it("o motivo do log diz que é piloto, não que deu errado", () => {
    foraDoAr("helen", () => {
      const d = decidirSemIA(leadNovo("helen"));
      // Lendo o log tem que dar para saber POR QUE calou, e quem está solto.
      expect(d.motivo).toMatch(/helen/);
      expect(d.motivo).toMatch(/diego/);
    });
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
    expect(falou(decidirBomDia(pendente("luciane")))).toBe(true);
    foraDoAr("luciane", () => {
      const fora = decidirBomDia(pendente("luciane"));
      expect(falou(fora)).toBe(false);
      expect(fora.motivo).toContain("ainda não está no ar");
    });
  });

  it("nem a resposta da IA passa por cima do piloto", () => {
    // O caminho da fase 2: mesmo com texto bom da IA, quem está fora cala.
    const bom = JSON.stringify({ mensagens: ["Perfeito, te espero 😊"] });
    foraDoAr("bernardo", () => {
      const d = concluir(leadNovo("bernardo"), bom);
      expect(falou(d)).toBe(false);
      expect(d.motivo).toContain("ainda não está no ar");
    });
  });

  it("quem está fora nem chega a montar prompt para a IA", () => {
    // Importa pelo custo: sem esta trava, o fluxo pagaria a chamada do
    // modelo para depois jogar a resposta fora.
    foraDoAr("andreza", () => {
      expect(preparar(leadNovo("andreza")).etapa).toBe("calar");
    });
  });

  it("estaNoAr não se confunde com nome parecido ou caixa alta", () => {
    expect(estaNoAr("diego")).toBe(true);
    expect(estaNoAr("Diego")).toBe(false);
    expect(estaNoAr("diegos")).toBe(false);
    expect(estaNoAr("")).toBe(false);
    expect(estaNoAr("caroline")).toBe(false);
  });
});
