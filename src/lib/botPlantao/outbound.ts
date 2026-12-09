/**
 * Outbound — o bot PUXA conversa com lead que entrou no funil e nunca escreveu.
 *
 * ✅ Elen (03/12/2026): *"quero que se entre algum lead, o bot consiga chamar,
 * se criou no funil uma negociação nova, ele não chamou no whats, mas se
 * cadastrou para mais informações."*
 *
 * Nos últimos 60 dias foram **361 leads (24%)** que entraram no funil e nunca
 * receberam mensagem nenhuma no WhatsApp.
 *
 * ✅ Elen (03/12/2026), sobre respeitar o `melhor_horario_contato` que o lead
 * preencheu: *"podem sim, não tem problema, o importante é chamar logo em
 * seguida que se cadastram."* Então essa preferência **não trava** o bot.
 * Velocidade vale mais.
 *
 * Mas isso cria uma pergunta: e o lead que se cadastra às 2h da manhã?
 * A resposta vem da própria frase dela. Quem **acabou** de preencher o
 * formulário está com o celular na mão — responder na hora é natural, não é
 * incômodo. Quem se cadastrou faz horas é outra coisa: aí é ligação fria, e
 * de madrugada queima o lead. Daí a regra abaixo.
 */

import { emBRT, botPodeFalar, ehAlmoco } from "./janela";

/** Até aqui o lead ainda está no site/celular: pode chamar a qualquer hora. */
export const MINUTOS_AINDA_QUENTE = 30;

export type Faixa = "manha" | "almoco" | "tarde" | "noite";

export function faixaDe(quando: Date = new Date()): Faixa {
  const { hora } = emBRT(quando);
  if (hora >= 18 || hora < 5) return "noite";
  if (hora < 12) return "manha";
  if (hora === 12) return "almoco";
  return "tarde";
}

/** Horas em que faz sentido abordar um lead que já esfriou. */
function horaCivilizada(quando: Date): boolean {
  const { hora } = emBRT(quando);
  return (hora >= 18 && hora < 22) || hora === 7 || ehAlmoco(quando);
}

export interface AvaliacaoOutbound {
  pode: boolean;
  motivo: string;
}

/**
 * O bot pode puxar conversa com este lead agora?
 *
 * @param minutosDesdeCadastro quanto tempo faz que a negociação foi criada.
 */
export function podeChamarLead(
  minutosDesdeCadastro: number,
  quando: Date = new Date(),
): AvaliacaoOutbound {
  if (!botPodeFalar(quando)) {
    return { pode: false, motivo: "fora da janela do bot" };
  }
  if (minutosDesdeCadastro <= MINUTOS_AINDA_QUENTE) {
    return {
      pode: true,
      motivo: `cadastrou há ${Math.max(0, Math.round(minutosDesdeCadastro))} min, ainda está no celular`,
    };
  }
  if (horaCivilizada(quando)) {
    return { pode: true, motivo: "lead da fila, em hora de abordar" };
  }
  return {
    pode: false,
    motivo: `cadastrou há ${Math.round(minutosDesdeCadastro)} min e agora é madrugada: espera as 7h`,
  };
}
