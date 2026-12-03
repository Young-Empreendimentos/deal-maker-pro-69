/**
 * Que tipo de pergunta o cliente fez.
 *
 * ✅ Elen (03/12/2026): *"se perguntar sobre localização, que dias pode visitar,
 * coisas assim, pode até ver as dúvidas dos leads assim que entram para ficarmos
 * mais preparados."*
 *
 * Fui olhar: **1.279 primeiras mensagens** de lead nos últimos 90 dias.
 * O que eles perguntam de cara, em ordem:
 *
 * | O que perguntam | Quantos | O bot pode responder? |
 * |---|---|---|
 * | veio de anúncio / "quero informações" | ~275 | ✅ a abertura já trata |
 * | valor, entrada, parcela | 187 | ❌ só no escritório |
 * | **onde fica** | 50 | ✅ **agora sim** |
 * | infraestrutura (água, luz, asfalto) | 27 | ❌ fica para o consultor |
 * | **que dia dá para visitar** | 19 | ✅ **agora sim** |
 * | **como funciona o financiamento** | — | ✅ **agora sim** (frase aprovada) |
 * | tamanho do lote | 18 | ❌ depende do lote |
 * | construção | 17 | ❌ |
 * | prazo de obra | 8 | ❌ |
 * | escritura / documentação | 1 | ❌ |
 *
 * Três delas o bot **sabe** responder sem inventar nada, e são justamente as
 * que não têm número nem compromisso: onde fica, que dias atende e como
 * funciona o financiamento. Antes ele respondia "te explico amanhã" até para
 * isso — o que é burro, porque a resposta está na boca de todo consultor o dia
 * inteiro.
 *
 * ⚙️ Isto aqui é classificação por palavra, não IA. Errar não é grave: toda
 * saída possível é uma frase aprovada. O pior caso é responder "te explico
 * amanhã" para quem perguntou o endereço — que é exatamente o que ele fazia
 * antes.
 */

export type TipoDePergunta =
  | "dinheiro"
  | "financiamento"
  | "localizacao"
  | "dias_de_visita"
  | "outra";

/** Dinheiro vem primeiro: "quanto custa o terreno lá no bairro" é dinheiro. */
const DINHEIRO =
  /\b(valor(es)?|pre[çc]o|quanto|entrada|parcela\w*|presta[çc]\w+|or[çc]amento|simula\w*|desconto|barato|caro)\b/i;

/**
 * ✅ Elen (03/12/2026): *"acho que reforçar aquela parte que não pedimos
 * comprovante de renda e que o financiamento é direto conosco é muito bom."*
 *
 * Vem DEPOIS de dinheiro de propósito: *"qual o valor do financiamento"* é
 * pergunta de valor, e aí a resposta é o escritório. Só *"como funciona o
 * financiamento"*, sem número no meio, é que ganha a frase da modalidade.
 */
const FINANCIAMENTO =
  /\b(financia\S*|boleto|comprova\S*\s+de\s+renda|an[áa]lise\s+de\s+cr[ée]dito|score|serasa|spc|nome\s+(est[áa]\s+|t[áa]\s+)?(sujo|limpo)|restri[çc]\S*\s+no\s+nome|banco|caixa\s+econ[õô]mica)\b/i;

const LOCALIZACAO =
  /\b(onde|localiza\w*|endere[çc]\w*|qual\s+(o\s+)?bairro|que\s+bairro|como\s+chego|como\s+fa[çc]o\s+para\s+chegar|fica\s+(onde|perto|pr[óo]ximo)|regi[ãa]o|em\s+qual\s+cidade|que\s+cidade)\b/i;

const DIAS_DE_VISITA =
  /\b(que\s+dias?|quais?\s+dias?|qual\s+(o\s+)?hor[áa]rio|que\s+hor[áa]rio|atendem?\s+(s[áa]bado|domingo|fim\s+de\s+semana)|abre\w*\s+(s[áa]bado|domingo)|funciona\s+(s[áa]bado|domingo|aos)|posso\s+(ir|visitar)\s+(que|qual|quando)|quando\s+posso\s+(ir|visitar|conhecer))\b/i;

/**
 * Classifica a última mensagem do cliente.
 * Sem texto, ou texto que não encaixa, devolve "outra".
 */
export function classificarPergunta(texto?: string): TipoDePergunta {
  if (!texto || texto.trim().length < 2) return "outra";
  if (DINHEIRO.test(texto)) return "dinheiro";
  if (FINANCIAMENTO.test(texto)) return "financiamento";
  if (DIAS_DE_VISITA.test(texto)) return "dias_de_visita";
  if (LOCALIZACAO.test(texto)) return "localizacao";
  return "outra";
}
