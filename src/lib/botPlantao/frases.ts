/**
 * Frases aprovadas do Bot de Plantão.
 *
 * ⚠️ Estas frases são AFIRMAÇÕES COMERCIAIS sobre o produto ("não precisa de
 * análise de crédito"). Se a IA parafrasear, vira promessa errada — por isso
 * elas saem VERBATIM. A IA escolhe QUANDO usar; nunca COMO escrever.
 *
 * Texto aprovado pela Elen em 03/12/2026.
 *
 * ⚠️ {QUANDO} e {QUANDO_CEDO} não são enfeite: são a hora certa, calculada.
 *
 * ✅ Elen (08/12/2026): *"quando for falar de manhã, tem q cuidar, nao pode
 * falar amanha no escitorio ne, tem q ter o sentido q dia vai ser, se e
 * noite ou de manha, se e dia de atendimento e etc, atendimento de segunda
 * a sabado."*
 *
 * O bot fala de madrugada, de manhã cedo, no almoço, de noite e no domingo.
 * "Amanhã" só está certo numa parte disso. Quem resolve é o relógio, em
 * `situacaoDoRelogio` — nunca a IA, nunca um texto fixo.
 */

import { situacaoDoRelogio, type SituacaoDoRelogio } from "./janela";
import { FRASES_ES, JEITO_DE_DIZER_ES } from "./espanhol";

/**
 * A língua em que o bot está falando NESTA conversa.
 *
 * Quem decide é `idioma.ts`, olhando o que o CLIENTE escreveu — nunca o DDI,
 * nunca a IA. O default é sempre "pt": quem esquecer de passar o idioma
 * continua falando português, que é o comportamento de antes.
 */
export type Idioma = "pt" | "es";

export const IDIOMAS: Idioma[] = ["pt", "es"];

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

/**
 * Como cada momento é dito, em palavras de gente.
 *
 * `normal` entra no meio da frase ("te explico direitinho {QUANDO}").
 * `cedo` é quando a frase promete a primeira hora ("{QUANDO_CEDO} eu te
 * mando algumas propostas").
 */
export const JEITO_DE_DIZER: Record<
  SituacaoDoRelogio,
  { normal: string; cedo: string }
> = {
  // 12h-13h30: ela está almoçando e volta daqui a pouco, hoje mesmo.
  no_almoco: {
    normal: "assim que eu voltar do almoço",
    cedo: "assim que eu voltar do almoço",
  },
  // 0h-8h: o escritório abre HOJE. Era aqui que o bot dizia "amanhã".
  hoje_cedo: { normal: "hoje de manhã", cedo: "hoje de manhã" },
  // Noite comum, e o domingo inteiro: amanhã tem atendimento.
  amanha_cedo: { normal: "amanhã", cedo: "amanhã cedo" },
  // Sábado depois das 18h: amanhã é domingo, e domingo não abre.
  na_segunda: { normal: "na segunda", cedo: "na segunda de manhã" },
};

export const SITUACOES_DO_RELOGIO: SituacaoDoRelogio[] = [
  "no_almoco",
  "hoje_cedo",
  "amanha_cedo",
  "na_segunda",
];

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
    "A simulação certinha eu só consigo rodar no sistema do escritório. {QUANDO_CEDO} eu te mando algumas propostas, que horas fica bom pra ti?",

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
    "Boa pergunta! Te explico direitinho {QUANDO}. Você já conhece o empreendimento, sabe onde ficamos?",

  limite_de_mensagens: "Vou te responder certinho {QUANDO}, combinado?",

  visita_fora_do_horario:
    "Consigo verificar um horário especial pra ti. Deixa eu confirmar com a equipe e te retorno {QUANDO_CEDO} pra fechar, pode ser?",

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

const MAIUSCULA = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Troca um marcador pelo texto, com maiúscula se ele abre a frase.
 *
 * Sem regex de propósito: contrabarra em texto gerado já se perdeu no
 * caminho duas vezes num dia só. Procurar e cortar é mais burro e não mente.
 */
function trocarMarcador(modelo: string, marcador: string, texto: string): string {
  let s = modelo;
  for (;;) {
    const i = s.indexOf(marcador);
    if (i < 0) return s;
    const antes = s.slice(0, i).trimEnd();
    const abreFrase = antes === "" || ".!?".includes(antes.slice(-1));
    s =
      s.slice(0, i) +
      (abreFrase ? MAIUSCULA(texto) : texto) +
      s.slice(i + marcador.length);
  }
}

/** O modelo com os marcadores já resolvidos para um momento. */
export function renderizar(
  modelo: string,
  situacao: SituacaoDoRelogio,
  idioma: Idioma = "pt",
): string {
  const jeito = (idioma === "es" ? JEITO_DE_DIZER_ES : JEITO_DE_DIZER)[situacao];
  return trocarMarcador(
    trocarMarcador(modelo, "{QUANDO_CEDO}", jeito.cedo),
    "{QUANDO}",
    jeito.normal,
  );
}

/**
 * Texto exato de uma frase aprovada, com o tempo certo para o momento.
 *
 * `quando` é obrigatório na prática: quem não passar pega o relógio da
 * máquina, e em teste isso vira bomba-relógio.
 */
export function frase(
  chave: ChaveFrase,
  quando: Date = new Date(),
  idioma: Idioma = "pt",
): string {
  const tabela = idioma === "es" ? FRASES_ES : FRASES;
  return renderizar(tabela[chave], situacaoDoRelogio(quando), idioma);
}

/**
 * A mensagem é exatamente uma frase aprovada?
 * Usado pelo validador para liberar textos que, soltos, cairiam numa regra
 * (a frase da burocracia fala de "financiamento", por exemplo).
 *
 * Confere contra TODAS as versões de tempo: a mensagem foi escrita num
 * momento e pode ser conferida em outro.
 */
export function ehFraseAprovada(texto: string): boolean {
  const t = texto.trim();
  // Os DOIS idiomas. Uma frase espanhola aprovada não pode cair nas regras de
  // conteúdo: a da burocracia fala de "financiación", e a de valor fala de
  // "simulación" — as duas levariam reprova de dinheiro, igual as gêmeas em
  // português levariam se não estivessem nesta lista.
  return IDIOMAS.some((idioma) => {
    const tabela = idioma === "es" ? FRASES_ES : FRASES;
    return Object.values(tabela).some((f) =>
      SITUACOES_DO_RELOGIO.some((s) => renderizar(f, s, idioma).trim() === t),
    );
  });
}
