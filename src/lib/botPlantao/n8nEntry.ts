/**
 * Motor do Bot de Plantão — porta de entrada para o n8n.
 *
 * ✅ Elen (03/12/2026): o bot roda no **n8n**, não em edge function.
 *
 * Este arquivo é compilado pelo `scripts/build-n8n-bot.mjs` num ÚNICO bloco de
 * JavaScript sem dependências, para colar dentro de Code nodes.
 *
 * Regra que vem do estrago de 01/09/2026 no bot do financeiro: **não criar nó
 * novo num fluxo que já roda**. Bloco colado dentro de nó existente se desfaz
 * apagando o bloco.
 *
 * ⚠️ A fonte da verdade é o TypeScript deste diretório, com os testes do
 * vitest. Nunca editar o bloco direto no n8n: mexe aqui, roda `npm test`,
 * gera de novo e cola. (Mesma regra do `build-escada.js`.)
 *
 * O trabalho é feito em DUAS ETAPAS, que é como encaixa no fluxo:
 *
 *   Code node 1 ──> BotPlantao.preparar(entrada)
 *        │            "calar" | "responder" (pronto, sem IA) | "perguntar_ia"
 *        ├─ calar/responder: segue direto
 *        └─ perguntar_ia: HTTP para o modelo
 *   Code node 2 ──> BotPlantao.concluir(entrada, respostaDaIA)
 *                    valida, trata a visita e devolve o que enviar
 */

import { validar, resumirReprovas, ALVO_CHARS, MAX_CHARS } from "./estilo";
import {
  botPodeFalar,
  motivoDaJanela,
  avaliarVisita,
  atrasoDeRespostaSeg,
  atrasoEntreMensagensSeg,
  emBRT,
} from "./janela";
import {
  PERSONAS,
  PERSONA_POR_INBOX,
  personaDaInbox,
  aberturaAdaptativa,
  veioDeAnuncio,
  podeIniciarConversa,
  type Persona,
} from "./abertura";
import { FRASES, frase, ehFraseAprovada, type ChaveFrase } from "./frases";
import {
  promptDeSistema,
  promptDeConversa,
  lerRespostaDaIA,
  type ContextoDaConversa,
} from "./prompt";
import { agendar, porExtenso, type Email, type VisitaExtraida } from "./agendamento";
import { podeChamarLead, faixaDe, MINUTOS_AINDA_QUENTE } from "./outbound";
import {
  devoMandarBomDia,
  naJanelaDoBomDia,
  mensagensDeBomDia,
  INTERVALO_MIN_MINUTOS,
  type EstadoDoFollowUp,
} from "./followup";

/** Teto de mensagens do bot por conversa, por plantão. */
export const LIMITE_MENSAGENS_POR_CONVERSA = 6;

export interface EntradaDoBot {
  /** Chave da persona (ex.: "diego"). */
  consultora: string;
  telefone?: string;
  nomeCliente?: string;
  /** Última mensagem do lead. */
  mensagemDoLead?: string;
  /** `contextInfo.externalAdReply` do payload da Evolution. */
  referralDoMeta?: boolean;
  /** A consultora já respondeu este telefone alguma vez? Se sim, o bot cala. */
  consultoraJaRespondeu?: boolean;
  /** Quantas mensagens o bot já mandou nesta conversa. */
  mensagensJaEnviadas?: number;
  /** Conversa até agora, mais antiga primeiro. */
  historico?: Array<{ de: "cliente" | "consultor"; texto: string }>;
  /** ⚠️ true = NÃO envia nada, só grava o que teria mandado. */
  modoSombra?: boolean;
  /**
   * Para quem vai o aviso de visita. Em branco, usa o e-mail da persona —
   * que é o caso normal: um fluxo só, e cada consultor recebe o seu.
   */
  emailConsultor?: string;
  linkConversa?: string;
  /**
   * Só para outbound: há quantos minutos a negociação foi criada no funil.
   * Lead recém-cadastrado pode ser chamado a qualquer hora da janela; lead da
   * fila, só em hora civilizada. Ausente = trata como lead antigo.
   */
  minutosDesdeCadastro?: number;
  /** Instante de referência (ISO). Default: agora. */
  agoraISO?: string;
}

export type Preparo =
  | { etapa: "calar"; motivo: string }
  | { etapa: "responder"; decisao: Decisao }
  | { etapa: "perguntar_ia"; promptSistema: string; promptConversa: string };

export interface Decisao {
  acao: "enviar" | "calar";
  /** ⚠️ false em modo sombra: tem mensagem, mas NÃO manda. */
  enviar: boolean;
  mensagens: string[];
  atrasoSeg: number;
  atrasosEntreSeg: number[];
  origem: "abertura" | "ia" | "frase_fixa" | "confirmacao_visita" | "bom_dia";
  motivo?: string;
  email?: Email & { para?: string };
  visitaConfirmadaISO?: string;
  /** Linha única para o log/modo sombra. */
  log: string;
}

/* ------------------------------------------------------------------ *
 * Etapa 1 — preparar
 * ------------------------------------------------------------------ */

export function preparar(e: EntradaDoBot): Preparo {
  const agora = e.agoraISO ? new Date(e.agoraISO) : new Date();

  if (!botPodeFalar(agora)) {
    return { etapa: "calar", motivo: motivoDaJanela(agora) };
  }
  if (e.consultoraJaRespondeu) {
    return { etapa: "calar", motivo: "a consultora já atende este contato" };
  }
  const persona = PERSONAS[e.consultora];
  if (!persona) {
    return { etapa: "calar", motivo: `sem persona para "${e.consultora}"` };
  }

  const jaEnviadas = e.mensagensJaEnviadas ?? 0;
  if (jaEnviadas >= LIMITE_MENSAGENS_POR_CONVERSA) {
    return {
      etapa: "responder",
      decisao: montar(e, [frase("limite_de_mensagens")], "frase_fixa"),
    };
  }

  // Conversa nova: abertura determinística, SEM IA.
  if (jaEnviadas === 0) {
    // Sem mensagem do lead = o bot está PUXANDO conversa (outbound).
    if (!e.mensagemDoLead) {
      const av = podeChamarLead(e.minutosDesdeCadastro ?? Infinity, agora);
      if (!av.pode) return { etapa: "calar", motivo: av.motivo };
    }
    const mensagens = aberturaAdaptativa(persona, {
      nomeCliente: e.nomeCliente,
      primeiraMensagemDoLead: e.mensagemDoLead,
      referralDoMeta: e.referralDoMeta,
      quando: agora,
    });
    return { etapa: "responder", decisao: montar(e, mensagens, "abertura") };
  }

  // Daqui em diante é conversa de verdade: precisa da IA.
  const ctx: ContextoDaConversa = {
    persona,
    nomeCliente: e.nomeCliente,
    historico: e.historico ?? [],
    jaEnviadas,
  };
  return {
    etapa: "perguntar_ia",
    promptSistema: promptDeSistema(ctx),
    promptConversa: promptDeConversa(ctx),
  };
}

/* ------------------------------------------------------------------ *
 * Etapa 2 — concluir, com o que a IA respondeu
 * ------------------------------------------------------------------ */

export function concluir(e: EntradaDoBot, brutoDaIA: string): Decisao {
  const persona = PERSONAS[e.consultora];
  if (!persona) {
    return calar(e, `sem persona para "${e.consultora}"`);
  }

  const { mensagens, visita } = lerRespostaDaIA(brutoDaIA);

  // 1) A visita manda no resto: se o cliente marcou, quem decide é o código.
  if (visita) {
    const r = agendar(visita, {
      persona,
      nomeCliente: e.nomeCliente,
      telefone: e.telefone,
      linkConversa: e.linkConversa,
      agoraMs: e.agoraISO ? new Date(e.agoraISO).getTime() : undefined,
    });

    if (r.situacao === "confirmada") {
      const d = montar(e, [r.mensagem], "confirmacao_visita");
      d.email = { ...r.email, para: e.emailConsultor ?? persona.email };
      d.visitaConfirmadaISO = r.quandoISO;
      d.log = `${d.log} | visita ${porExtenso(r.quandoISO)}`;
      return d;
    }
    if (r.situacao === "encaminhada") {
      const d = montar(e, [r.mensagem], "frase_fixa");
      d.email = { ...r.email, para: e.emailConsultor ?? persona.email };
      d.log = `${d.log} | horário fora da janela, encaminhado`;
      return d;
    }
    if (r.situacao === "domingo") {
      return montar(e, [r.mensagem], "frase_fixa");
    }
    // invalida: ignora a visita e segue com o texto da IA
  }

  // 2) Texto livre da IA: só sai se passar no validador.
  const texto = mensagens.filter(Boolean);
  if (texto.length === 0) {
    return recuar(e, "a IA não produziu texto");
  }
  const r = validar(texto);
  if (!r.ok) {
    return recuar(e, `reprovado: ${resumirReprovas(r.reprovas)}`);
  }
  return montar(e, r.mensagens, "ia");
}

/** Reprovou ou falhou: manda texto fixo em vez de coisa estranha. */
function recuar(e: EntradaDoBot, motivo: string): Decisao {
  const d = montar(e, [frase("duvida_tecnica_amanha")], "frase_fixa");
  d.motivo = motivo;
  d.log = `${d.log} | recuou (${motivo})`;
  return d;
}

function calar(e: EntradaDoBot, motivo: string): Decisao {
  return {
    acao: "calar",
    enviar: false,
    mensagens: [],
    atrasoSeg: 0,
    atrasosEntreSeg: [],
    origem: "frase_fixa",
    motivo,
    log: `CALA: ${motivo}`,
  };
}

function montar(
  e: EntradaDoBot,
  mensagens: string[],
  origem: Decisao["origem"],
): Decisao {
  const atrasoSeg = atrasoDeRespostaSeg();
  const sombra = e.modoSombra === true;
  return {
    acao: "enviar",
    enviar: !sombra,
    mensagens,
    atrasoSeg,
    atrasosEntreSeg: mensagens.slice(0, -1).map(atrasoEntreMensagensSeg),
    origem,
    log:
      `${sombra ? "SOMBRA" : "ENVIA"} (${origem}) ` +
      `apos ${Math.round(atrasoSeg / 60)}min: ` +
      mensagens.map((m) => m.replace(/\n/g, " / ")).join(" >> "),
  };
}

/* ------------------------------------------------------------------ *
 * Follow-up da manhã — o "bom dia" das 7h45
 * ------------------------------------------------------------------ */

export interface EntradaDoBomDia extends EstadoDoFollowUp {
  consultora: string;
  telefone?: string;
  nomeCliente?: string;
  modoSombra?: boolean;
  agoraISO?: string;
}

/**
 * ✅ Elen (03/12/2026): quem o bot atendeu no plantão e não respondeu recebe
 * um bom dia antes das 8h, oferecendo a simulação ou a proposta à vista.
 *
 * Não passa pela IA. O texto é fixo e aprovado; quem decide é só
 * `devoMandarBomDia`. É a única mensagem do bot sem gatilho do cliente —
 * por isso as travas estão todas do lado de cá.
 */
export function decidirBomDia(e: EntradaDoBomDia): Decisao {
  const agora = e.agoraISO ? new Date(e.agoraISO) : new Date();
  const persona = PERSONAS[e.consultora];
  if (!persona) return calar(e, 'sem persona para "' + e.consultora + '"');

  const av = devoMandarBomDia(e, agora);
  if (!av.deve) return calar(e, av.motivo);

  const d = montar(e, mensagensDeBomDia(e.nomeCliente), "bom_dia");
  d.motivo = av.motivo;
  return d;
}
/* ------------------------------------------------------------------ *
 * Atalho de uma chamada só, para quem não usa IA (Fase 1)
 * ------------------------------------------------------------------ */

/**
 * Só a abertura, sem IA nenhuma. É o caminho recomendado para ligar primeiro:
 * risco de alucinação zero, e já cobre o lead novo fora do horário.
 */
export function decidirSemIA(e: EntradaDoBot): Decisao {
  const p = preparar(e);
  if (p.etapa === "calar") return calar(e, p.motivo);
  if (p.etapa === "responder") return p.decisao;
  return calar(e, "conversa em andamento: sem IA, o consultor assume de manhã");
}

/** Tudo que o n8n precisa, num objeto só. */
export const BotPlantao = {
  preparar,
  concluir,
  decidirSemIA,
  validar,
  resumirReprovas,
  botPodeFalar,
  motivoDaJanela,
  avaliarVisita,
  agendar,
  porExtenso,
  veioDeAnuncio,
  podeIniciarConversa,
  podeChamarLead,
  faixaDe,
  decidirBomDia,
  devoMandarBomDia,
  naJanelaDoBomDia,
  mensagensDeBomDia,
  INTERVALO_MIN_MINUTOS,
  MINUTOS_AINDA_QUENTE,
  atrasoDeRespostaSeg,
  emBRT,
  frase,
  ehFraseAprovada,
  lerRespostaDaIA,
  FRASES,
  PERSONAS,
  PERSONA_POR_INBOX,
  personaDaInbox,
  ALVO_CHARS,
  MAX_CHARS,
  LIMITE_MENSAGENS_POR_CONVERSA,
};

export type { Persona, ChaveFrase, Email, VisitaExtraida };
