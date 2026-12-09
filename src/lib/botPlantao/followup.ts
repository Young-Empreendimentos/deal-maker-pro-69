/**
 * Follow-up da manhã — o "bom dia" das 7h45.
 *
 * ✅ Elen (03/12/2026): *"se tu responder a pessoa sei lá os minutos depois que
 * se cadastrou ou mandou mensagem e ela não responder, antes das 8h da manhã de
 * São Paulo, umas 7:45 você tem obrigação de mandar um bom dia para as pessoas,
 * perguntando se gostaria de continuar com uma simulação de financiamento ou de
 * alguma proposta à vista."*
 *
 * Por que isto é um fluxo separado, e não mais uma resposta do bot:
 * ele não reage a nada. Ele acorda sozinho, olha quem o bot falou durante o
 * plantão e **não respondeu**, e manda a última mensagem antes de o escritório
 * abrir. É a única mensagem do bot que não tem gatilho do cliente.
 *
 * Três travas, porque mensagem não pedida é a que mais queima lead:
 *  1. **uma só, por telefone** — `jaMandouBomDia` vem do log;
 *  2. **só quem não respondeu** — se o cliente escreveu, a consultora assume;
 *  3. **nada de domingo** — o texto promete o escritório, e domingo não abre.
 *
 * O horário também é trava: 7h40-7h59 BRT. O agendador do n8n bate de 15 em
 * 15 minutos, então na prática a mensagem sai às **7h45** — e só uma vez, porque
 * a batida seguinte já é 8h, quando a janela do bot fecha (`botPodeFalar`) e
 * quem fala é a consultora. A conta de hora é feita em BRT pelo próprio motor,
 * não pelo fuso do n8n (que roda em -04:00).
 */

import { emBRT } from "./janela";
import { frase, type Idioma } from "./frases";

/** Começo da janela do bom dia (BRT). */
export const BOM_DIA_HORA = 7;
export const BOM_DIA_MINUTO_INICIO = 40;

/**
 * Quanto tempo precisa ter passado desde a última mensagem do bot.
 * Se ele falou às 7h10, mandar bom dia às 7h45 é atropelar o cliente.
 */
export const INTERVALO_MIN_MINUTOS = 60;

export interface EstadoDoFollowUp {
  /**
   * A última coisa que o CLIENTE escreveu nesta conversa.
   *
   * Só serve para saber a língua. O bom dia é a única mensagem do bot que
   * sai de outro fluxo, horas depois — sem isto ele falaria espanhol a noite
   * inteira e "Bom dia!" às 7h45, que é pior do que nunca ter falado
   * espanhol. Vem da `crm.bot_plantao_followup_manha()`.
   */
  ultimaDoCliente?: string;
  /** O bot já mandou o bom dia para este telefone neste plantão? */
  jaMandouBomDia?: boolean;
  /** O cliente respondeu alguma coisa depois que o bot falou? */
  leadRespondeu?: boolean;
  /** Há quantos minutos foi a última mensagem do bot. */
  minutosDesdeUltimaDoBot: number;
}

export interface AvaliacaoFollowUp {
  deve: boolean;
  motivo: string;
}

/** Estamos na janela do bom dia? */
export function naJanelaDoBomDia(quando: Date = new Date()): boolean {
  const { hora, minuto, diaSemana } = emBRT(quando);
  if (diaSemana === 7) return false; // domingo o escritório não abre
  return hora === BOM_DIA_HORA && minuto >= BOM_DIA_MINUTO_INICIO;
}

/** O bot deve mandar o bom dia para este lead agora? */
export function devoMandarBomDia(
  e: EstadoDoFollowUp,
  quando: Date = new Date(),
): AvaliacaoFollowUp {
  if (!naJanelaDoBomDia(quando)) {
    const { diaSemana } = emBRT(quando);
    if (diaSemana === 7) return { deve: false, motivo: "domingo: o escritório não abre" };
    return { deve: false, motivo: "fora da janela do bom dia (7h40-8h)" };
  }
  if (e.jaMandouBomDia) {
    return { deve: false, motivo: "já mandei o bom dia para este contato" };
  }
  if (e.leadRespondeu) {
    return { deve: false, motivo: "o cliente respondeu: a consultora assume" };
  }
  if (e.minutosDesdeUltimaDoBot < INTERVALO_MIN_MINUTOS) {
    return {
      deve: false,
      motivo: `falei há ${Math.round(e.minutosDesdeUltimaDoBot)} min: cedo demais para insistir`,
    };
  }
  return { deve: true, motivo: "falou no plantão, não respondeu, e o dia começou" };
}

/**
 * As duas mensagens do bom dia. Texto fixo, nunca da IA:
 * ela não precisa escrever nada aqui, e é a mensagem mais delicada do bot.
 */
export function mensagensDeBomDia(
  nomeCliente?: string,
  idioma: Idioma = "pt",
  quando: Date = new Date(),
): string[] {
  const nome = primeiroNome(nomeCliente);
  if (idioma === "es") {
    return [
      nome ? `¡Buen día, ${nome}! 😃` : "¡Buen día! 😃",
      frase("bom_dia_retomada", quando, "es"),
    ];
  }
  return [
    nome ? `Bom dia, ${nome}! 😃` : "Bom dia! 😃",
    frase("bom_dia_retomada", quando),
  ];
}

function primeiroNome(nome?: string): string | undefined {
  if (!nome) return undefined;
  const p = nome.trim().split(/\s+/)[0];
  if (!p || p.length < 2 || /\d/.test(p)) return undefined;
  return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
}
