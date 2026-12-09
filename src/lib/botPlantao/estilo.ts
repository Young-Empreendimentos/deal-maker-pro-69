/**
 * Validador de estilo do Bot de Plantão.
 *
 * A IA escreve; ESTE arquivo decide se a mensagem pode sair.
 * É código determinístico: não usa modelo, não chama rede, não alucina.
 * Se a mensagem reprovar, ela NÃO é enviada — o bot cai num texto fixo aprovado.
 *
 * Os limites abaixo saíram das 20.633 mensagens reais das consultoras
 * (crm.crm_atendimento_mensagens, ago–dez/2026):
 *   - mediana de 56 caracteres; 68% até 120
 *   - travessão em 0,3% das mensagens
 *   - negrito/lista em 1,6%
 *   - emoji em 15%
 * Uma IA solta escreve 300–500 caracteres com travessão. É esse o rastro que
 * o cliente percebe, e é exatamente isso que aqui é barrado.
 */

import { ehFraseAprovada } from "./frases";

/**
 * Limite duro por mensagem. Acima disso não sai.
 * Calibrado para a abertura real mais longa das consultoras (~210 caracteres,
 * a apresentação da Andreza) passar; o alvo que o prompt pede é bem menor.
 */
import { situacaoDoRelogio, type SituacaoDoRelogio } from "./janela";

export const MAX_CHARS = 220;
/** Alvo que o prompt pede à IA (bem abaixo do limite duro). */
export const ALVO_CHARS = 120;
/** No máximo 2 mensagens na mesma rajada (32,8% das reais vêm em rajada). */
export const MAX_MENSAGENS = 2;
/** Soma das mensagens da rajada. */
export const MAX_CHARS_RAJADA = 320;
/** Frases por mensagem (a abertura real tem 4 orações curtas). */
export const MAX_FRASES = 4;
/** Emojis por mensagem. */
export const MAX_EMOJIS = 1;

export type MotivoReprova =
  | "vazia"
  | "longa_demais"
  | "rajada_longa_demais"
  | "mensagens_demais"
  | "travessao"
  | "marcacao"
  | "dinheiro"
  | "assunto_proibido"
  | "frase_de_ia"
  | "emoji_demais"
  | "link"
  | "frases_demais"
  | "dia_errado"
  | "placeholder";

export interface Reprova {
  motivo: MotivoReprova;
  detalhe: string;
  indice: number; // qual mensagem da rajada
}

export interface Resultado {
  ok: boolean;
  mensagens: string[]; // já normalizadas (cosméticos corrigidos)
  reprovas: Reprova[];
}

/* ------------------------------------------------------------------ *
 * Listas de bloqueio
 * ------------------------------------------------------------------ */

/** Dinheiro em qualquer forma. O bot nunca fala valor (decisão da Elen). */
const DINHEIRO: RegExp[] = [
  /R\$/i,
  /\b\d{1,3}(\.\d{3})+(,\d{2})?\b/, // 2.000  /  180.000,00
  /\b\d+,\d{2}\b/, // 400,00
  /\b\d+\s*(mil|reais)\b/i,
  /\b\d+\s*%/,
  /\b\d+\s*x\b/i, // 180x
  /\b(entrada|parcela|parcelas|prestaç|desconto|juros|sinal|price|sac)\b/i,
  /\bsimula(r|ç|cao|ção)/i,
  /\bvalor(es)?\b/i,
  /\bpreç/i,
  /\bcusta\b/i,
  /\bquanto\s+(fica|sai|custa)\b/i,

  /* --- As mesmas proibições, em espanhol ---------------------------- *
   *
   * ⚠️ Estas linhas são a razão de o bot poder falar espanhol. Sem elas a
   * trava ficava CEGA justamente para o uruguaio: em 08/12/2026, doze frases
   * proibidas escritas em espanhol passaram TODAS por `validar()` — "El
   * precio del terreno es muy bueno", "Tenemos un descuento especial para
   * ti", "Te puedo hacer una simulación ahora mismo". Nenhuma batia em nada,
   * porque a lista acima é de palavras portuguesas: "precio"≠"preço",
   * "descuento"≠"desconto", e "simulación" não casa com `simula(r|ç|cao|ção)`.
   *
   * Ficam SEMPRE ligadas, nos dois idiomas. Mensagem em português não contém
   * "descuento", então não custa nada — e assim ninguém precisa lembrar de
   * passar o idioma até aqui para a rede existir. */
  /\bprecio(s)?\b/i,
  /\bcuesta\b/i,
  /\bcuota(s)?\b/i,
  /\bcu[áa]nto\b/i,
  /\bdescuento(s)?\b/i,
  /\bintereses\b/i,
  /\bse[ñn]a\b/i, // "seña" = sinal
  /\banticipo\b/i,
  /\bentrega\s+inicial\b/i,
  /\bsimulaci[óo]n\b/i,
  /\bpresupuesto\b/i,
  /\bmensualidad(es)?\b/i,
  /\bplan\s+de\s+pago\b/i,
  /\bpagar[ée]s\b/i,
];

/**
 * Modalidade de financiamento — ✅ liberada pela Elen em 03/12/2026.
 *
 * Falar que o financiamento é direto com a incorporadora, pago por boleto e sem
 * análise de crédito NÃO é negociar: não tem número nenhum. É característica do
 * produto, e serve de gancho de conversa.
 *
 * A trava é esta: **modalidade pode, número não pode**. Se a mensagem fala de
 * financiamento E traz qualquer algarismo, é porque virou proposta — e aí barra.
 * (Horário continua livre: "às 10h" não cita financiamento.)
 */
const MODALIDADE = /\b(financiament\w*|financiad\w*|boleto|an[áa]lise\s+de\s+cr[ée]dito|comprova[çc][ãa]o\s+de\s+renda|incorporadora)\b/i;
const TEM_ALGARISMO = /\d/;

/** Assuntos que são do consultor, não do bot. */
const ASSUNTO_PROIBIDO: RegExp[] = [
  // "reservo" entrou junto: vale nas duas línguas, e era o furo de
  // "Te reservo el terreno hasta mañana", que passava limpo.
  /\breserv(a|ar|ado|amos|o|aremos)\b/i,
  /\bdisponibilidade\s+de\s+lote/i,
  /\blote\s*\d/i, // "lote 14"
  /\bquadra\s*\d/i,
  /\bescritura/i,
  /\bcontrato/i,
  /\bjur[ií]dic/i,
  /\bcart[óo]rio/i,
  /\bprazo\s+(da|de)\s+obra/i,
  /\bentrega\s+da\s+obra/i,
  /\bmatr[íi]cula/i,
  /\bfinanciar\b/i,

  /* --- Em espanhol. "escritura", "contrato", "jurídic", "matrícula" e
   * "financiar" são a mesma palavra e já estão cobertos acima. --------- */
  /\bdisponibilidad\s+de\s+(lote|terreno)/i,
  /\bmanzana\s*\d/i, // quadra
  /\bnotar[ií]a\b/i, // cartório
  /\bplazo\s+de\s+(la\s+)?obra/i,
  /\bentrega\s+de\s+(la\s+)?obra/i,
  /\bpartida\s+de\s+nacimiento\b/i, // documentação de estrangeiro: é do consultor
  /\bacta\s+de\s+nacimiento\b/i,
];

/**
 * Frases que denunciam texto de IA em português.
 * Conferidas contra os dados: nenhuma dessas aparece nas mensagens reais.
 * (Atenção: "fico à disposição" NÃO entra aqui — elas usam de verdade.)
 */
const FRASE_DE_IA: RegExp[] = [
  /\bentendo\s+(perfeitamente|completamente)\b/i,
  /\bcompreendo\s+perfeitamente\b/i,
  /\bn[ãa]o\s+hesite\b/i,
  /\bestou\s+(aqui\s+)?(para|à\s+disposiç[ãa]o)\s+(te\s+)?(ajudar|auxiliar)\b/i,
  /\bcomo\s+posso\s+(te\s+)?(ajudar|auxiliar)/i,
  /\bem\s+que\s+posso\s+(te\s+)?(ajudar|auxiliar)/i,
  /\b(vale|important[e])\s+(ressaltar|lembrar|destacar|mencionar)\b/i,
  /\bespero\s+ter\s+ajudado\b/i,
  /\bsinta-se\s+[àa]\s+vontade\b/i,
  /\batenciosamente\b/i,
  /\bcordialmente\b/i,
  /\bprimeiramente\b/i,
  /\bademais\b/i,
  /\bportanto,/i,
  /\bress?alto\s+que\b/i,
  /\b[óo]tima\s+pergunta\b/i,
  /\bfico\s+feliz\s+em\s+saber\b/i,
  /\bagrade[çc]o\s+imensamente\b/i,
  /\bprezad[oa]\b/i,
  /\bserei\s+breve\b/i,
  /\bem\s+resumo\b/i,
  /\bpor\s+fim,/i,
  /\bvamos\s+l[áa]!/i,
  /\bconte\s+comigo\b/i,

  /* --- O mesmo rastro de IA, em espanhol ---------------------------- *
   * O Diego escreve espanhol de fronteira, curto e informal. Nada disto
   * aparece nas mensagens reais dele — é tudo tradução de atendimento. */
  /\bno\s+dude(s)?\s+en\b/i,
  /\bestoy\s+(aqu[íi]\s+)?para\s+ayudar(te|le)\b/i,
  /\b(en\s+qu[ée]|c[óo]mo)\s+puedo\s+ayudar(te|le)\b/i,
  /\b(comprendo|entiendo)\s+(perfectamente|completamente)\b/i,
  /\bcabe\s+(destacar|mencionar|se[ñn]alar)\b/i,
  /\bes\s+importante\s+(destacar|mencionar|resaltar)\b/i,
  /\bquedo\s+a\s+(su|tu)\s+disposici[óo]n\b/i,
  /\batentamente\b/i,
  /\bestimad[oa]\b/i,
  /\ben\s+resumen\b/i,
  /\bpor\s+[úu]ltimo,/i,
  /\bexcelente\s+pregunta\b/i,
  /\bespero\s+haber\s+ayudado\b/i,
  /\bcuenta\s+conmigo\b/i,
  /\bprimeramente\b/i,
  /\bsi[ée]ntete\s+libre\s+de\b/i,
];

/** Placeholder que escapou do prompt. */
const PLACEHOLDER = /\[[^\]]{2,30}\]|\{\{?[^}]{2,30}\}?\}|<[a-z_]{3,20}>/i;

const LINK = /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|br|net|org)\b/i;

const TRAVESSAO = /[—–]/;

/** Negrito/itálico/lista — marcação que consultora não usa. */
const MARCACAO = /(\*\*|__|^\s*[-•*]\s+|\n\s*[-•*]\s+|^\s*\d+[.)]\s+|\n\s*\d+[.)]\s+)/;

/* ------------------------------------------------------------------ *
 * Normalização (só cosmético, nunca muda sentido)
 * ------------------------------------------------------------------ */

export function normalizar(texto: string): string {
  return texto
    .replace(/\r/g, "")
    .replace(/[""]/g, '"')
    .replace(/['']/g, "'")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .trim();
}

function contarEmojis(texto: string): number {
  const m = texto.match(/\p{Extended_Pictographic}/gu);
  return m ? m.length : 0;
}

function contarFrases(texto: string): number {
  const partes = texto
    .split(/[.!?]+(?=\s|$)|\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 2);
  return Math.max(1, partes.length);
}

/* ------------------------------------------------------------------ *
 * Validação
 * ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * Palavra de tempo que briga com o relógio
 *
 * ✅ Elen (08/12/2026): *"quando for falar de manhã, tem q cuidar, nao
 * pode falar amanha no escitorio ne, tem q ter o sentido q dia vai ser."*
 *
 * As frases fixas já saem certas (o marcador {QUANDO} é calculado). Isto
 * aqui é para o TEXTO LIVRE da IA, que não tem relógio: às 7h da manhã
 * "amanhã" é daqui a 25 horas, e num sábado à noite "amanhã" é domingo,
 * quando não tem ninguém no escritório. ⚙️ em vez de pedir por favor no
 * prompt — o prompt também pede, mas quem garante é esta trava.
 * ------------------------------------------------------------------ */
/**
 * ⚠️ EM ESPANHOL "mañana" É AS DUAS COISAS: *amanhã* e *manhã*.
 *
 * Por isso aqui entra regex, e não só pedaço de texto. "Hoy por la mañana"
 * está CERTO às 7h e ERRADO às 23h; "mañana" sozinho é o contrário. O que
 * separa os dois é o "la" na frente — daí o `(?<!la\s)`.
 *
 * Errar para o lado de barrar não é de graça: a mensagem reprovada cai no
 * texto fixo. Mas dizer o dia errado para o cliente é pior.
 */
const PALAVRA_FORA_DE_HORA: Record<SituacaoDoRelogio, Array<string | RegExp>> = {
  // Ela volta do almoço hoje à tarde: nem "amanhã", nem "de manhã".
  // Em espanhol as duas são "mañana", então barrar a palavra inteira acerta.
  no_almoco: ["amanhã", "amanha", "hoje de manhã", "hoje de manha", /ma[ñn]ana/i],
  // O escritório abre HOJE, daqui a pouco. "Por la mañana" pode; "mañana" não.
  hoje_cedo: ["amanhã", "amanha", /(?<!la\s)ma[ñn]ana/i],
  // Noite (ou domingo): a manhã de hoje já passou.
  amanha_cedo: [
    "hoje de manhã",
    "hoje de manha",
    "hoje cedo",
    /hoy\s+(por\s+la\s+)?(ma[ñn]ana|temprano)/i,
    /esta\s+ma[ñn]ana/i,
  ],
  // Sábado à noite: amanhã é domingo, e domingo não abre.
  na_segunda: ["amanhã", "amanha", /(?<!la\s)ma[ñn]ana/i],
};

function validarUma(
  texto: string,
  indice: number,
  situacao: SituacaoDoRelogio,
): Reprova[] {
  const r: Reprova[] = [];
  const push = (motivo: MotivoReprova, detalhe: string) =>
    r.push({ motivo, detalhe, indice });

  if (!texto || texto.trim().length === 0) {
    push("vazia", "mensagem vazia");
    return r;
  }
  if (texto.length > MAX_CHARS) {
    push("longa_demais", `${texto.length} caracteres (limite ${MAX_CHARS})`);
  }
  if (TRAVESSAO.test(texto)) {
    push("travessao", "usou travessão (— ou –)");
  }
  if (MARCACAO.test(texto)) {
    push("marcacao", "usou negrito, lista ou numeração");
  }
  if (LINK.test(texto)) {
    push("link", "mensagem contém link");
  }
  if (PLACEHOLDER.test(texto)) {
    push("placeholder", "sobrou placeholder do prompt");
  }
  const baixo = texto.toLowerCase();
  for (const palavra of PALAVRA_FORA_DE_HORA[situacao]) {
    const bateu =
      typeof palavra === "string" ? baixo.includes(palavra) : palavra.test(baixo);
    if (bateu) {
      const como = typeof palavra === "string" ? palavra : palavra.source;
      push("dia_errado", `disse "${como}" e agora é ${situacao}`);
    }
  }
  const emojis = contarEmojis(texto);
  if (emojis > MAX_EMOJIS) {
    push("emoji_demais", `${emojis} emojis (limite ${MAX_EMOJIS})`);
  }
  const frases = contarFrases(texto);
  if (frases > MAX_FRASES) {
    push("frases_demais", `${frases} frases (limite ${MAX_FRASES})`);
  }
  // Frase aprovada sai verbatim: as regras de CONTEÚDO abaixo não se aplicam
  // (a frase da burocracia fala de "financiamento" de propósito). As regras de
  // FORMA acima continuam valendo para todo mundo.
  if (ehFraseAprovada(texto)) return r;

  for (const re of DINHEIRO) {
    if (re.test(texto)) {
      push("dinheiro", `falou de dinheiro: ${re.source}`);
      break;
    }
  }
  // Modalidade pode; modalidade com número vira proposta e não pode.
  if (MODALIDADE.test(texto) && TEM_ALGARISMO.test(texto)) {
    push("dinheiro", "falou de financiamento com número");
  }
  for (const re of ASSUNTO_PROIBIDO) {
    if (re.test(texto)) {
      push("assunto_proibido", `assunto do consultor: ${re.source}`);
      break;
    }
  }
  for (const re of FRASE_DE_IA) {
    if (re.test(texto)) {
      push("frase_de_ia", `frase de IA: ${re.source}`);
      break;
    }
  }
  return r;
}

/**
 * Valida a rajada inteira que o bot quer mandar.
 * `mensagens` é o que a IA produziu, já separado por mensagem.
 */
export function validar(
  mensagens: string[],
  quando: Date = new Date(),
): Resultado {
  const situacao = situacaoDoRelogio(quando);
  const norm = mensagens.map(normalizar).filter((m) => m.length > 0);
  const reprovas: Reprova[] = [];

  if (norm.length === 0) {
    return {
      ok: false,
      mensagens: norm,
      reprovas: [{ motivo: "vazia", detalhe: "nada para enviar", indice: 0 }],
    };
  }
  if (norm.length > MAX_MENSAGENS) {
    reprovas.push({
      motivo: "mensagens_demais",
      detalhe: `${norm.length} mensagens (limite ${MAX_MENSAGENS})`,
      indice: 0,
    });
  }
  const total = norm.reduce((s, m) => s + m.length, 0);
  if (total > MAX_CHARS_RAJADA) {
    reprovas.push({
      motivo: "rajada_longa_demais",
      detalhe: `${total} caracteres somados (limite ${MAX_CHARS_RAJADA})`,
      indice: 0,
    });
  }
  norm.forEach((m, i) => reprovas.push(...validarUma(m, i, situacao)));

  return { ok: reprovas.length === 0, mensagens: norm, reprovas };
}

/** Resumo de uma linha, para o log do modo sombra. */
export function resumirReprovas(reprovas: Reprova[]): string {
  if (reprovas.length === 0) return "ok";
  return reprovas.map((r) => `#${r.indice} ${r.motivo}: ${r.detalhe}`).join(" | ");
}
