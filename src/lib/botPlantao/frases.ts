/**
 * Frases aprovadas do Bot de Plantão.
 *
 * ⚠️ Estas frases são AFIRMAÇÕES COMERCIAIS sobre o produto ("não precisa de
 * análise de crédito"). Se a IA parafrasear, vira promessa errada — por isso
 * elas saem VERBATIM. A IA escolhe QUANDO usar; nunca COMO escrever.
 *
 * Texto aprovado pela Elen em 03/12/2026.
 */

export type ChaveFrase =
  | "modalidade_pergunta"
  | "modalidade_boleto"
  | "modalidade_sem_burocracia"
  | "sem_valor_so_no_escritorio"
  | "duvida_tecnica_amanha"
  | "limite_de_mensagens"
  | "visita_fora_do_horario"
  | "visita_domingo"
  | "dias_de_visita"
  | "almoco_volto_logo"
  | "bom_dia_retomada";

export const FRASES: Record<ChaveFrase, string> = {
  /* --- Modalidade de financiamento: pode falar, porque não tem número --- */

  /** Gancho de conversa. Pode ser usado sem o cliente ter perguntado. */
  modalidade_pergunta:
    "Você já conhece nossa modalidade de financiamento direto com a incorporadora?",

  modalidade_boleto: "Um financiamento onde é pago através de boleto",

  modalidade_sem_burocracia:
    "Sobre o nosso financiamento, por ser realizado direto com a empresa, não há burocracia: você não precisa passar por análise de crédito ou comprovação de renda.",

  /* --- Saídas padrão --- */

  /** Qualquer pergunta de preço, parcela, desconto ou simulação. */
  sem_valor_so_no_escritorio:
    "A simulação certinha eu só consigo rodar no sistema do escritório. Amanhã cedo eu te mando algumas propostas, que horas fica bom pra ti?",

  /**
   * ✅ Elen (03/12/2026): a frase não pode morrer em "te explico amanhã" —
   * tem que devolver uma pergunta: *"poderia incluir, você já conhece o
   * empreendimento? sabe onde ficamos?"*
   *
   * É o mesmo movimento da abertura da Carolini: sai de um assunto que o bot
   * não pode tratar e volta para o único que interessa de noite — se a pessoa
   * conhece o lugar. De quebra, é a deixa natural para a visita.
   */
  duvida_tecnica_amanha:
    "Boa pergunta! Te explico direitinho amanhã. Você já conhece o empreendimento, sabe onde ficamos?",

  limite_de_mensagens:
    "Vou te responder certinho logo cedo, combinado?",

  visita_fora_do_horario:
    "Consigo verificar um horário especial pra ti. Deixa eu confirmar com a equipe e te retorno amanhã cedo pra fechar, pode ser?",

  visita_domingo:
    "No domingo não temos atendimento. Consigo te receber no sábado ou na segunda, qual fica melhor?",

  /**
   * ✅ Elen (03/12/2026): *"se perguntar sobre localização, que dias pode
   * visitar, coisas assim"*. 19 leads abriram a conversa perguntando isso em
   * 90 dias. O bot sabe a resposta — é a mesma janela de visita que ele já
   * usa para confirmar — então não tem por que empurrar para amanhã.
   */
  dias_de_visita:
    "Atendemos de segunda a sábado, das 8h às 18h. Qual dia fica melhor pra ti?",

  /**
   * ✅ Elen (03/12/2026): *"se for das 12h as 13:30, que é o período de
   * almoço, pode falar algo: estou no almoço, assim que voltar pro escritório
   * podemos conversar."*
   *
   * É a frase mais honesta do bot: nessa hora a consultora está mesmo
   * almoçando. Vem acompanhada do gancho da modalidade, que é o que a Elen
   * quer reforçar — a conversa não morre esperando as 13h30.
   */
  almoco_volto_logo:
    "Estou no almoço agora, assim que eu voltar pro escritório a gente conversa direitinho 😊",

  /* --- Follow-up da manhã (7h45), para quem não respondeu no plantão --- */

  /**
   * ✅ Elen (03/12/2026). É a única frase do bot que OFERECE simulação, e por
   * isso ela é fixa: quem roda a simulação é a consultora, no escritório. O bot
   * só abre a porta. Nenhum número sai daqui.
   */
  bom_dia_retomada:
    "Daqui a pouco chego no escritório. Quer que eu faça uma simulação do financiamento pra ti, ou prefere uma proposta à vista?",
};

/**
 * As frases de modalidade. A IA pode pedir uma destas quando o cliente
 * perguntar sobre financiamento — ou, no caso da pergunta, para puxar assunto.
 */
export const FRASES_DE_MODALIDADE: ChaveFrase[] = [
  "modalidade_pergunta",
  "modalidade_boleto",
  "modalidade_sem_burocracia",
];

/** Texto exato de uma frase aprovada. */
export function frase(chave: ChaveFrase): string {
  return FRASES[chave];
}

/**
 * A mensagem é exatamente uma frase aprovada?
 * Usado pelo validador para liberar textos que, soltos, cairiam numa regra
 * (a frase da burocracia fala de "financiamento", por exemplo).
 */
export function ehFraseAprovada(texto: string): boolean {
  const t = texto.trim();
  return Object.values(FRASES).some((f) => f.trim() === t);
}
