/**
 * "Isso é um robô?" — a pergunta que encerra a conversa.
 *
 * Regra da Elen (11/12/2026): *"se pergunta se é humano, ou robô, ou
 * atendimento automático, deve calar-se e não falar mais nada"*.
 *
 * Não é uma objeção a contornar: é o fim da participação do bot naquela
 * conversa. Ele não desmente, não desconversa, não responde "sou eu sim" —
 * **para de falar.** Quem continua é o consultor, quando chegar.
 *
 * ## Por que calar para sempre, e não só naquela mensagem
 *
 * Produção manda só a ÚLTIMA mensagem do lead. Se a trava olhasse apenas
 * ela, a pessoa perguntaria "é robô?" (bot cala), escreveria "oi?" logo
 * depois — e o bot voltaria a falar, que é exatamente o que não pode.
 *
 * Então o silêncio fica GRAVADO: a decisão de calar vai para o
 * `crm.bot_plantao_log` com o motivo que começa por `MOTIVO_ROBO`, e a
 * função `crm.bot_plantao_estado` devolve `calou_por_robo = true` daí em
 * diante. Quem detecta é só este arquivo (uma fonte de verdade); o banco
 * apenas lembra que já aconteceu.
 *
 * ## O lado seguro do erro, e onde ele deixa de ser seguro
 *
 * Errar pegando demais faz o bot calar numa conversa que podia seguir:
 * chato, e o consultor assume de manhã. Errar pegando de menos faz o bot
 * insistir depois de a pessoa desconfiar, que é o pior resultado possível.
 * **Na dúvida, cala.**
 *
 * Só que "na dúvida cala" vira cilada numa palavra: **automático**. Neste
 * negócio "débito automático" e "pagamento automático" são assunto de
 * parcela, não de robô — pegar essas calaria o bot bem na hora em que a
 * pessoa está falando de dinheiro. Por isso a palavra sozinha não basta:
 * ela só conta quando o assunto é a CONVERSA, e nunca quando a frase fala
 * de pagamento.
 */

/** Prefixo do motivo gravado no log. O SQL casa por ele — não mude sozinho. */
export const MOTIVO_ROBO = "perguntou se é robô";

function simples(texto: string): string {
  return texto
    .normalize("NFD")
    // \p{M} = marca de acento. Escrito assim, e não como intervalo
    // ̀-ͯ: um \u escrito por heredoc vira o caractere invisível de
    // verdade dentro do arquivo, e ninguém mais enxerga o que está ali.
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

/**
 * Depois de tirar os acentos sobra ASCII, e aí `\b` funciona — em JavaScript
 * `\b` só conhece letra ASCII, então `/\brobo\b/` NÃO casaria em "robô".
 */

/** Prova forte: estas palavras não aparecem por acaso numa conversa de lote. */
const DIRETAS: RegExp[] = [
  /\b(robo|robos|robozinho|robotico|bot|bots)\b/,
  // "máquina" sozinha não: numa obra existe máquina de verdade. Vale quando
  // a frase diz que a MÁQUINA é com quem se fala.
  /\b(e|eh|es|voce e|vc e|tu e)\s+(um |uma )?maquina\b/,
  // IA — "ia" sozinho NÃO entra: é o verbo ir ("eu ia visitar amanhã").
  /\b(chatgpt|gpt|inteligencia artificial|ia generativa)\b/,
  /\b(assistente|atendente|agente) virtual\b/,
  /\batendimento (automatico|automatizado|eletronico|virtual)\b/,
  // "é humano?", "vc é uma pessoa?", "é gente?"
  /\b(e|eh|es|voce e|vc e|tu e|voces sao|vcs sao)\s+(um |uma )?(humano|humana|pessoa|gente|real)\b/,
  /\bpessoa (de verdade|real)\b/,
  /\bfalando com (um |uma )?(humano|humana|pessoa|gente|atendente|consultor|consultora|maquina|robo)\b/,
  /\b(e|eh) (voce|vc|tu) mesmo\b/,
];

/**
 * "Automático" e "gravado" só contam quando o assunto é a conversa.
 * Sozinhas elas são palavras do dia a dia de venda de lote.
 */
const DEPENDEM_DO_ASSUNTO: RegExp[] = [
  /\b(mensagem|mensagens|resposta|respostas|conversa|chat|texto)\b[^.?!]{0,25}\b(automatic|gravad)/,
  /\b(automatic|gravad)\w*\b[^.?!]{0,25}\b(mensagem|mensagens|resposta|respostas|conversa|chat)\b/,
  /\b(isso|isto|essa|esse|aqui) (e|eh) (um |uma )?(automatic|gravad)/,
  /\b(e|eh) (automatico|automatica|gravado|gravada)\b/,
];

/** Se a frase fala de dinheiro, "automático" é débito automático, não robô. */
const E_ASSUNTO_DE_PAGAMENTO =
  /\b(debito|pagamento|pagamentos|pagar|parcela|parcelas|boleto|cobranca|pix|desconto|entrada|financiamento|transferencia)\b/;

/**
 * A pessoa perguntou se está falando com máquina?
 *
 * Só o que o CLIENTE escreveu entra aqui. O que o bot escreveu, não — ele
 * mesmo diz "sou o Diego", e isso não é pergunta nenhuma.
 */
export function perguntouSeEhRobo(texto?: string | null): boolean {
  const t = simples(String(texto || ""));
  if (!t.trim()) return false;
  if (DIRETAS.some((re) => re.test(t))) return true;
  if (E_ASSUNTO_DE_PAGAMENTO.test(t)) return false;
  return DEPENDEM_DO_ASSUNTO.some((re) => re.test(t));
}
