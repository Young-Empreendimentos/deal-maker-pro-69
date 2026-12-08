/**
 * Agendamento da visita.
 *
 * ✅ Elen (03/12/2026): o bot confirma a visita de verdade e manda e-mail para
 * o consultor. Visita é de segunda a sábado, 8h-18h; domingo não tem; horário
 * fora disso ele tenta ("confirmo contigo amanhã") em vez de recusar.
 *
 * Divisão de trabalho (✨ x ⚙️):
 *  - ✨ a IA EXTRAI o dia e a hora do que o cliente escreveu ("pode ser quinta
 *    de manhã") — interpretar linguagem é trabalho dela;
 *  - ⚙️ este arquivo VALIDA contra a janela de visita e monta a confirmação.
 *    Se dependesse da IA, uma hora ela marcaria visita no domingo.
 */

import { avaliarVisita, emBRT } from "./janela";
import { frase, type Idioma } from "./frases";
import { DIAS_ES, mensagemDeConfirmacaoES } from "./espanhol";
import type { Persona } from "./abertura";

export interface VisitaExtraida {
  /** Instante da visita em ISO, como a IA entendeu. */
  dataISO: string;
  /** O texto do cliente que gerou isso, para a conferência humana. */
  trechoDoCliente?: string;
}

export type ResultadoAgendamento =
  | { situacao: "confirmada"; quandoISO: string; mensagem: string; email: Email }
  | { situacao: "encaminhada"; mensagem: string; email: Email }
  | { situacao: "domingo"; mensagem: string }
  | { situacao: "invalida"; motivo: string };

export interface Email {
  assunto: string;
  corpo: string;
}

const DIAS = [
  "segunda-feira", "terça-feira", "quarta-feira",
  "quinta-feira", "sexta-feira", "sábado", "domingo",
];

/** "quinta-feira, 04/12 às 10h" */
export function porExtenso(quandoISO: string): string {
  const d = new Date(quandoISO);
  const { hora, minuto, diaSemana, data } = emBRT(d);
  const [, mes, dia] = data.split("-");
  const hhmm = minuto === 0 ? `${hora}h` : `${hora}h${String(minuto).padStart(2, "0")}`;
  return `${DIAS[diaSemana - 1]}, ${dia}/${mes} às ${hhmm}`;
}

/**
 * Decide o que fazer com a visita que a IA extraiu.
 * `telefone` e `empreendimento` entram só no e-mail.
 */
export function agendar(
  visita: VisitaExtraida,
  dados: {
    persona: Persona;
    nomeCliente?: string;
    telefone?: string;
    linkConversa?: string;
    /** Instante de referência, para o teste não virar bomba-relógio. */
    agoraMs?: number;
    /** A língua da conversa. O e-mail NÃO muda: ele é para o consultor. */
    idioma?: Idioma;
  },
): ResultadoAgendamento {
  const quando = new Date(visita.dataISO);
  if (Number.isNaN(quando.getTime())) {
    return { situacao: "invalida", motivo: `data não entendida: ${visita.dataISO}` };
  }
  const agoraMs = dados.agoraMs ?? Date.now();
  const idioma: Idioma = dados.idioma ?? "pt";
  if (quando.getTime() < agoraMs - 60 * 60 * 1000) {
    return { situacao: "invalida", motivo: "data no passado" };
  }

  const avaliacao = avaliarVisita(quando);
  const quem = dados.nomeCliente ?? "o cliente";
  const extenso = porExtenso(visita.dataISO);

  if (avaliacao.tipo === "oferece_outro_dia") {
    return { situacao: "domingo", mensagem: frase("visita_domingo", new Date(agoraMs), idioma) };
  }

  if (avaliacao.tipo === "encaminha") {
    return {
      situacao: "encaminhada",
      mensagem: frase("visita_fora_do_horario", new Date(agoraMs), idioma),
      email: montarEmail({
        ...dados,
        titulo: "Pedido de horário especial",
        linha: `${quem} pediu visita ${extenso}, fora do horário de atendimento.`,
        acao: "Precisa da sua confirmação. O bot disse que você retorna de manhã.",
        visita,
      }),
    };
  }

  return {
    situacao: "confirmada",
    quandoISO: visita.dataISO,
    mensagem: mensagemDeConfirmacao(dados.persona, dados.nomeCliente, quando, idioma),
    email: montarEmail({
      ...dados,
      titulo: "Visita agendada pelo plantão",
      linha: `${quem} confirmou visita ${extenso}.`,
      acao: "Já está confirmado com o cliente. Confira sua agenda.",
      visita,
    }),
  };
}

/** Confirmação curta, no tom delas. */
export function mensagemDeConfirmacao(
  p: Persona,
  nomeCliente: string | undefined,
  quando: Date,
  idioma: Idioma = "pt",
): string {
  const { hora, minuto, diaSemana } = emBRT(quando);
  const hhmm = minuto === 0 ? `${hora}h` : `${hora}h${String(minuto).padStart(2, "0")}`;
  if (idioma === "es") {
    return mensagemDeConfirmacaoES({
      tipo: p.tipo,
      nomeCliente,
      dia: DIAS_ES[diaSemana - 1],
      // Em espanhol a hora se diz "10:00", não "10h".
      hhmm: minuto === 0 ? `${hora}:00` : `${hora}:${String(minuto).padStart(2, "0")}`,
    });
  }
  const dia = DIAS[diaSemana - 1].replace("-feira", "");
  const nome = nomeCliente ? ` ${nomeCliente}` : "";
  const onde = p.tipo === "bairro" ? "no bairro" : "no loteamento";
  return `Perfeito${nome}! Fica agendado para ${dia} às ${hhmm}, vou te esperar ${onde} 😊`;
}

function montarEmail(d: {
  persona: Persona;
  nomeCliente?: string;
  telefone?: string;
  linkConversa?: string;
  titulo: string;
  linha: string;
  acao: string;
  visita: VisitaExtraida;
}): Email {
  const quem = d.nomeCliente ?? "(nome não informado)";
  const linhas = [
    d.linha,
    "",
    `Cliente: ${quem}`,
    `Telefone: ${d.telefone ?? "(não informado)"}`,
    `Empreendimento: ${d.persona.empreendimento}`,
    `Horário: ${porExtenso(d.visita.dataISO)}`,
  ];
  if (d.visita.trechoDoCliente) {
    linhas.push(`O cliente disse: "${d.visita.trechoDoCliente}"`);
  }
  if (d.linkConversa) linhas.push(`Conversa: ${d.linkConversa}`);
  linhas.push("", d.acao, "", "— Plantão automático do comercial");

  return {
    assunto: `[Plantão] ${d.titulo} — ${quem} (${d.persona.empreendimento})`,
    corpo: linhas.join("\n"),
  };
}
