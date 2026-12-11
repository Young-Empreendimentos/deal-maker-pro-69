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
import { ehRemetenteDeSistema, NOMES_DE_SISTEMA } from "./remetente";
import { perguntouSeEhRobo, MOTIVO_ROBO } from "./robo";
import { tirarRepetidas } from "./repeticao";
import { primeiroNome } from "./nome";
import {
  pareceEspanhol,
  conversaEmEspanhol,
} from "./idioma";
import {
  botPodeFalar,
  motivoDaJanela,
  ehAlmoco,
  avaliarVisita,
  atrasoDeRespostaSeg,
  atrasoDeChamadaSeg,
  atrasoEntreMensagensSeg,
  emBRT,
} from "./janela";
import {
  PERSONAS,
  PERSONA_POR_INBOX,
  NO_AR,
  estaNoAr,
  personaDaInbox,
  aberturaAdaptativa,
  veioDeAnuncio,
  podeIniciarConversa,
  ondeFicaNoIdioma,
  metragemNoIdioma,
  type Persona,
} from "./abertura";
import {
  FRASES,
  frase,
  ehFraseAprovada,
  type ChaveFrase,
  type Idioma,
} from "./frases";
import {
  promptDeSistema,
  promptDeConversa,
  lerRespostaDaIA,
  type ContextoDaConversa,
} from "./prompt";
import { agendar, porExtenso, type Email, type VisitaExtraida } from "./agendamento";
import { podeChamarLead, faixaDe, MINUTOS_AINDA_QUENTE } from "./outbound";
import { classificarPergunta, type TipoDePergunta } from "./pergunta";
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
  /**
   * O bot já calou nesta conversa porque perguntaram se ele é robô?
   * Vem de `crm.bot_plantao_estado().calou_por_robo`. Ver `robo.ts`.
   */
  calouPorRobo?: boolean;
  /** Quantas mensagens o bot já mandou nesta conversa. */
  mensagensJaEnviadas?: number;
  /**
   * A conversa até agora, mais antiga primeiro. Vem de
   * `crm.bot_plantao_estado().historico` (últimas 12h, no máximo 16 linhas).
   *
   * ⚠️ Até 11/12/2026 produção mandava SEMPRE uma linha só — a última
   * mensagem do lead — e a IA respondia sem enxergar nada do que ela mesma
   * já tinha dito. Era a causa de ela repetir pergunta já respondida.
   */
  historico?: Array<{ de: "cliente" | "consultor"; texto: string }>;
  /** ⚠️ true = NÃO envia nada, só grava o que teria mandado. */
  modoSombra?: boolean;
  /**
   * ⚠️ ENSAIO: decide IGNORANDO o relógio, para dar para ver de dia o que
   * ele faria de noite.
   *
   * ✅ Elen (08/12/2026): *"vamos ativar essa sombra que faz isso, sem o
   * horário, assim conseguimos controlar hj o dia todo, ver o que ela
   * faria e ativar a noite."*
   *
   * Duas travas, porque isto é a única coisa no bot que afrouxa uma regra:
   *  - só vale junto com `modoSombra` (ver `ensaiando`);
   *  - e, valendo ou não, `ensaio: true` já força `enviar: false`.
   *
   * Ou seja: não existe combinação de flags em que o ensaio mande
   * mensagem. Soltar o bot é tirar o ensaio, nunca o contrário.
   */
  ensaio?: boolean;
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

/**
 * O motivo que vai para o log quando o consultor ainda não foi solto.
 * Fica explícito de propósito: lendo o log dá para saber que o bot calou
 * porque é piloto, não porque deu errado.
 */
/**
 * Estamos em ensaio? Só se a sombra estiver ligada junto.
 *
 * `ensaio` sozinho NÃO vale: quem esquecer a sombra não afrouxa o relógio,
 * ele só perde o ensaio. O erro cai para o lado seguro.
 */
export function ensaiando(e: { ensaio?: boolean; modoSombra?: boolean }): boolean {
  return e.ensaio === true && e.modoSombra === true;
}

/**
 * A língua desta conversa, decidida num lugar só.
 *
 * `preparar`, `respostaDireta`, `recuar` e `concluir` precisam da mesma
 * resposta: se cada um decidisse por conta, bastava um esquecer para o bot
 * abrir em espanhol e recuar em português na mesma conversa.
 */
export function idiomaDa(e: {
  mensagemDoLead?: string;
  historico?: Array<{ de: "cliente" | "consultor"; texto: string }>;
}): Idioma {
  return conversaEmEspanhol(e.mensagemDoLead, e.historico) ? "es" : "pt";
}

function foraDoPiloto(consultora: string): string {
  return `${consultora} ainda não está no ar (no ar: ${NO_AR.join(", ")})`;
}

export function preparar(e: EntradaDoBot): Preparo {
  const agora = e.agoraISO ? new Date(e.agoraISO) : new Date();
  const ensaio = ensaiando(e);

  // Regra da Elen (11/12/2026): perguntou se é robô, humano ou atendimento
  // automático, o bot CALA e não fala mais nada nesta conversa. Vem antes de
  // tudo, inclusive do relógio: o ensaio também respeita. Ver `robo.ts`.
  //
  // `calouPorRobo` é a memória disso (o banco lembra); `perguntouSeEhRobo` é
  // a pergunta chegando agora. A primeira vez cai na segunda metade do ou,
  // e o motivo gravado no log é o que faz a primeira valer daí em diante.
  if (e.calouPorRobo || perguntouSeEhRobo(e.mensagemDoLead)) {
    return { etapa: "calar", motivo: `${MOTIVO_ROBO}: não falo mais nesta conversa` };
  }

  // O ensaio pula SÓ o relógio. Piloto, persona, limite e o resto
  // continuam valendo iguais — senão não seria ensaio, seria outro bot.
  if (!ensaio && !botPodeFalar(agora)) {
    return { etapa: "calar", motivo: motivoDaJanela(agora) };
  }
  if (e.consultoraJaRespondeu) {
    return { etapa: "calar", motivo: "a consultora já atende este contato" };
  }
  const persona = PERSONAS[e.consultora];
  if (!persona) {
    return { etapa: "calar", motivo: `sem persona para "${e.consultora}"` };
  }
  // O ensaio enxerga TODO MUNDO que tem persona, nao so quem esta no ar.
  //
  // ✅ Elen (08/12/2026): *"essa sombra pode olhar os contato de todo mundo,
  // assim teria controle melhor, conseguiria entender melhor."*
  //
  // Isto NAO solta ninguem: passar daqui fora do piloto exige `ensaio`, e
  // `ensaio` forca `enviar: false` no montar(). O invariante que vale e
  // "enviar === true implica estaNoAr(consultora)" — e tem teste exaustivo.
  if (!estaNoAr(e.consultora) && !ensaio) {
    return { etapa: "calar", motivo: foraDoPiloto(e.consultora) };
  }

  // ESPANHOL: o bot RESPONDE, em espanhol.
  //
  // ✅ Elen (08/12/2026), primeiro *"trava e cala"*, depois, no mesmo dia:
  // *"mas é só traduzir o que a IA fala em português, falar em espanhol se
  // for cliente"* — e, vendo que a rede de proteção não enxergava espanhol,
  // *"ligar hoje"*.
  //
  // Calar era o estado seguro enquanto a trava de conteúdo de `estilo.ts` só
  // conhecia palavra portuguesa. Hoje ela conhece as duas (DINHEIRO,
  // ASSUNTO_PROIBIDO, FRASE_DE_IA e a palavra de dia), as frases aprovadas
  // têm gêmea em espanhol, e o prompt manda escrever em espanhol. Por isso
  // aqui vira ESCOLHA DE LÍNGUA, e não mais silêncio.
  //
  // Quem decide é o que o CLIENTE escreveu, nunca o DDI: tem uruguaio que
  // escreve em português e brasileiro que escreve em espanhol. Ver
  // `idioma.ts`, inclusive a assimetria (na dúvida, português).
  const idioma = idiomaDa(e);

  const jaEnviadas = e.mensagensJaEnviadas ?? 0;

  // No teto o bot se despede UMA vez e para. Antes daqui era `>=`, e a
  // despedida saía de novo a cada mensagem nova da pessoa: na noite de
  // 10/12/2026 a cliente recebeu "Vou te responder certinho amanhã,
  // combinado?" às 20h13, respondeu "Ok." e levou a MESMA frase às 20h15.
  // Despedir-se duas vezes é pior do que não se despedir.
  if (jaEnviadas > LIMITE_MENSAGENS_POR_CONVERSA) {
    return { etapa: "calar", motivo: "já me despedi nesta conversa: não insisto" };
  }
  if (jaEnviadas === LIMITE_MENSAGENS_POR_CONVERSA) {
    return {
      etapa: "responder",
      decisao: montar(e, [frase("limite_de_mensagens", agora, idioma)], "frase_fixa"),
    };
  }

  // Conversa nova: abertura determinística, SEM IA.
  if (jaEnviadas === 0) {
    // Sem mensagem do lead = o bot está PUXANDO conversa (outbound).
    if (!e.mensagemDoLead) {
      const av = podeChamarLead(e.minutosDesdeCadastro ?? Infinity, agora);
      if (!av.pode && !ensaio) return { etapa: "calar", motivo: av.motivo };
    }
    const mensagens = aberturaAdaptativa(persona, {
      nomeCliente: e.nomeCliente,
      primeiraMensagemDoLead: e.mensagemDoLead,
      referralDoMeta: e.referralDoMeta,
      quando: agora,
      idioma,
    });
    return { etapa: "responder", decisao: montar(e, mensagens, "abertura") };
  }

  // Antes de chamar a IA: três perguntas o código responde sozinho, e
  // responde melhor. São as mais comuns depois da abertura, a resposta é
  // sempre a mesma, e passar isso por um modelo só adiciona risco.
  // ⚙️ em vez de ✨ — e, de quebra, a fase 1 (sem IA) passa a responder.
  const resposta = respostaDireta(e, persona);
  if (resposta) {
    return { etapa: "responder", decisao: resposta };
  }

  // Daqui em diante é conversa de verdade: precisa da IA.
  const ctx: ContextoDaConversa = {
    persona,
    nomeCliente: e.nomeCliente,
    historico: e.historico ?? [],
    jaEnviadas,
    // Sem isto a IA escreve "amanhã" às 7h da manhã e num sábado à
    // noite. Ela não tem relógio: quem dá a hora é o motor.
    agora,
    idioma,
  };
  return {
    etapa: "perguntar_ia",
    promptSistema: promptDeSistema(ctx),
    promptConversa: promptDeConversa(ctx),
  };
}

/** A última coisa que o cliente escreveu nesta conversa. */
function ultimaDoCliente(e: EntradaDoBot): string | undefined {
  const h = e.historico ?? [];
  for (let i = h.length - 1; i >= 0; i--) {
    if (h[i].de === "cliente") return h[i].texto;
  }
  return e.mensagemDoLead;
}
/**
 * O cliente perguntou algo que o código sabe responder palavra por palavra?
 *
 * ✅ Elen (03/12/2026): *"se perguntar sobre localização, que dias pode
 * visitar, coisas assim"*.
 *
 * Nas 1.279 primeiras mensagens de lead dos últimos 90 dias, **onde fica**
 * aparece 50 vezes e **que dias atende** 19 — e as duas têm resposta fixa, sem
 * número e sem compromisso. Valor aparece 187 vezes e tem resposta fixa também,
 * que é a desculpa do escritório.
 *
 * Nenhuma delas precisa de IA. Devolver `undefined` é dizer "isto aqui é
 * conversa, chama o modelo".
 */
function respostaDireta(e: EntradaDoBot, persona: Persona): Decisao | undefined {
  const pergunta = classificarPergunta(ultimaDoCliente(e));
  const agora = e.agoraISO ? new Date(e.agoraISO) : new Date();
  const idioma = idiomaDa(e);
  const onde = ondeFicaNoIdioma(persona, idioma);

  if (pergunta === "localizacao" && onde) {
    const d = montar(e, [onde], "frase_fixa");
    d.motivo = "perguntou onde fica";
    d.log = `${d.log} | respondeu onde fica, sem IA`;
    return d;
  }
  if (pergunta === "dias_de_visita") {
    const d = montar(e, [frase("dias_de_visita", agora, idioma)], "frase_fixa");
    d.motivo = "perguntou que dias atendemos";
    d.log = `${d.log} | respondeu os dias, sem IA`;
    return d;
  }
  // ✅ Elen (09/12/2026): *"podemos incluir no bot isso para não precisar
  // passar para IA."* O mínimo do loteamento não depende de qual lote é —
  // por isso cabe frase fixa, ao contrário do valor.
  if (pergunta === "metragem") {
    const quanto = metragemNoIdioma(persona, idioma);
    if (quanto) {
      const d = montar(e, [quanto], "frase_fixa");
      d.motivo = "perguntou a metragem";
      d.log = `${d.log} | respondeu a metragem, sem IA`;
      return d;
    }
  }
  if (pergunta === "financiamento") {
    // Elen: reforçar que é direto com a incorporadora e sem comprovação de
    // renda. É o diferencial que mais segura o lead, e não tem número nenhum.
    const d = montar(e, [frase("modalidade_sem_burocracia", agora, idioma)], "frase_fixa");
    d.motivo = "perguntou do financiamento";
    d.log = `${d.log} | explicou a modalidade, sem IA`;
    return d;
  }
  if (pergunta === "dinheiro") {
    const d = montar(e, [frase("sem_valor_so_no_escritorio", agora, idioma)], "frase_fixa");
    d.motivo = "perguntou de valor";
    d.log = `${d.log} | desconversou do valor, sem IA`;
    return d;
  }

  // Almoço: a consultora está mesmo almoçando. Avisa e deixa o gancho da
  // modalidade no ar, para a conversa não morrer esperando as 13h30.
  if (ehAlmoco(agora)) {
    const d = montar(
      e,
      [frase("almoco_volto_logo", agora, idioma), frase("modalidade_pergunta", agora, idioma)],
      "frase_fixa",
    );
    d.motivo = "almoço: volta às 13h30";
    d.log = `${d.log} | almoço`;
    return d;
  }
  return undefined;
}

/* ------------------------------------------------------------------ *
 * Etapa 2 — concluir, com o que a IA respondeu
 * ------------------------------------------------------------------ */

export function concluir(e: EntradaDoBot, brutoDaIA: string): Decisao {
  const persona = PERSONAS[e.consultora];
  if (!persona) {
    return calar(e, `sem persona para "${e.consultora}"`);
  }
  // Mesma regra do preparar(): em ensaio a sombra enxerga todo mundo que
  // tem persona, e o montar() continua forçando enviar: false.
  if (!estaNoAr(e.consultora) && !ensaiando(e)) {
    return calar(e, foraDoPiloto(e.consultora));
  }
  const agora = e.agoraISO ? new Date(e.agoraISO) : new Date();
  const idioma = idiomaDa(e);

  const { mensagens, visita } = lerRespostaDaIA(brutoDaIA);

  // 1) A visita manda no resto: se o cliente marcou, quem decide é o código.
  if (visita) {
    const r = agendar(visita, {
      persona,
      nomeCliente: e.nomeCliente,
      telefone: e.telefone,
      linkConversa: e.linkConversa,
      agoraMs: e.agoraISO ? new Date(e.agoraISO).getTime() : undefined,
      idioma,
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
  const r = validar(texto, agora);
  if (!r.ok) {
    return recuar(e, `reprovado: ${resumirReprovas(r.reprovas)}`, r.reprovas);
  }

  // 3) E não repete o que já foi dito. O histórico e o prompt fazem a IA
  // repetir pouco; isto garante que, quando ela repetir, não sai. Ver
  // `repeticao.ts` e a conversa de 10/12 que motivou as duas coisas.
  const semRepetir = tirarRepetidas(r.mensagens, e.historico);
  if (semRepetir.mensagens.length === 0) {
    return recuar(e, "a IA só repetiu o que já foi dito");
  }
  const d = montar(e, semRepetir.mensagens, "ia");
  if (semRepetir.cortadas.length > 0) {
    d.log = `${d.log} | cortei ${semRepetir.cortadas.length} repetida(s)`;
  }
  return d;
}


/**
 * Reprovou ou falhou: manda texto fixo em vez de coisa estranha.
 *
 * Mas texto fixo não quer dizer texto burro. Quem decide QUAL frase sai é a
 * pergunta do cliente, não o defeito da IA:
 *
 *  - perguntou **onde fica** → responde, com o texto do próprio consultor;
 *  - perguntou **que dias atende** → responde, é a janela de visita que ele
 *    já usa para confirmar;
 *  - perguntou **de dinheiro** → a desculpa do escritório, que trata o
 *    assunto em vez de fingir que não ouviu;
 *  - qualquer outra coisa → "te explico amanhã" + o gancho da visita.
 *
 * Antes era sempre a última. Respondiam "te explico direitinho amanhã" para
 * quem só queria o endereço — sendo que todo consultor responde isso o dia
 * inteiro. Toda saída aqui continua sendo texto aprovado: errar a
 * classificação não produz mensagem errada, produz mensagem genérica.
 */
function recuar(
  e: EntradaDoBot,
  motivo: string,
  reprovas: Array<{ motivo: string }> = [],
): Decisao {
  const persona = PERSONAS[e.consultora];
  const pergunta: TipoDePergunta = classificarPergunta(ultimaDoCliente(e));
  const barradoPorDinheiro = reprovas.some((r) => r.motivo === "dinheiro");
  const agora = e.agoraISO ? new Date(e.agoraISO) : new Date();
  const idioma = idiomaDa(e);
  const onde = persona ? ondeFicaNoIdioma(persona, idioma) : undefined;

  let texto: string;
  let porque: string;
  const quanto = persona ? metragemNoIdioma(persona, idioma) : undefined;

  if (pergunta === "localizacao" && onde) {
    texto = onde;
    porque = "perguntou onde fica";
  } else if (pergunta === "metragem" && quanto && !barradoPorDinheiro) {
    // Barrado por dinheiro? Então ele tentou falar de valor, e o recuo é a
    // desculpa do escritório — não a metragem, que soaria como fuga.
    texto = quanto;
    porque = "perguntou a metragem";
  } else if (pergunta === "dias_de_visita") {
    texto = frase("dias_de_visita", agora, idioma);
    porque = "perguntou que dias atendemos";
  } else if (pergunta === "financiamento") {
    texto = frase("modalidade_sem_burocracia", agora, idioma);
    porque = "perguntou do financiamento";
  } else if (pergunta === "dinheiro" || barradoPorDinheiro) {
    texto = frase("sem_valor_so_no_escritorio", agora, idioma);
    porque = "assunto de valor";
  } else {
    texto = frase("duvida_tecnica_amanha", agora, idioma);
    porque = "assunto do consultor";
  }

  const d = montar(e, [texto], "frase_fixa");
  d.motivo = motivo;
  d.log = `${d.log} | recuou (${motivo}) -> ${porque}`;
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
  // ✅ Elen (08/12/2026): *"quando os leads entrarem no funil, ele deve
  // chamar na hr, so para responder que pode leva um dois minutos, para nao
  // verem q e ia."*
  //
  // São dois ritmos, por motivos OPOSTOS:
  //  - PUXAR conversa (nada escrito pelo lead): na hora. Quem preencheu o
  //    formulário está com o celular na mão, e não existe "rápido demais" —
  //    ninguém escreveu, então não há com o que comparar.
  //  - RESPONDER quem escreveu: 1 a 2 min, senão a pessoa percebe o robô.
  //
  // O "bom dia" das 7h45 cai no ritmo de resposta de propósito: é mensagem
  // dentro de uma conversa que já existe, não uma primeira abordagem.
  const puxandoConversa = origem === "abertura" && !e.mensagemDoLead;
  const atrasoSeg = puxandoConversa ? atrasoDeChamadaSeg() : atrasoDeRespostaSeg();
  const sombra = e.modoSombra === true;
  // Marca no log quem so entrou no ensaio: lendo a linha da para saber que
  // essa pessoa NAO esta no ar, e que aquilo ali nunca sairia hoje.
  const foraDoAr = !estaNoAr(e.consultora);
  // Cinto E suspensório: `ensaio` segura o envio mesmo sem a sombra.
  const ensaio = e.ensaio === true;
  const mudo = sombra || ensaio;
  return {
    acao: "enviar",
    enviar: !mudo,
    mensagens,
    atrasoSeg,
    atrasosEntreSeg: mensagens.slice(0, -1).map(atrasoEntreMensagensSeg),
    origem,
    log:
      `${
        ensaio
          ? foraDoAr
            ? "ENSAIO fora-do-piloto"
            : "ENSAIO"
          : sombra
            ? "SOMBRA"
            : "ENVIA"
      } (${origem}) ` +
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
  ensaio?: boolean;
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
  if (!estaNoAr(e.consultora)) return calar(e, foraDoPiloto(e.consultora));

  const av = devoMandarBomDia(e, agora);
  if (!av.deve) return calar(e, av.motivo);

  // A língua vem do que o CLIENTE escreveu lá atrás, no plantão. O bom dia
  // sai de outro fluxo, horas depois, e sem isto ele quebraria o espanhol
  // justo na mensagem de retomada.
  const idioma: Idioma = pareceEspanhol(e.ultimaDoCliente) ? "es" : "pt";
  const d = montar(e, mensagensDeBomDia(e.nomeCliente, idioma, agora), "bom_dia");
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
  ensaiando,
  faixaDe,
  classificarPergunta,
  pareceEspanhol,
  conversaEmEspanhol,
  idiomaDa,
  decidirBomDia,
  devoMandarBomDia,
  naJanelaDoBomDia,
  mensagensDeBomDia,
  INTERVALO_MIN_MINUTOS,
  MINUTOS_AINDA_QUENTE,
  atrasoDeRespostaSeg,
  atrasoDeChamadaSeg,
  emBRT,
  frase,
  ehFraseAprovada,
  lerRespostaDaIA,
  FRASES,
  PERSONAS,
  PERSONA_POR_INBOX,
  NO_AR,
  estaNoAr,
  personaDaInbox,
  ehRemetenteDeSistema,
  NOMES_DE_SISTEMA,
  perguntouSeEhRobo,
  MOTIVO_ROBO,
  tirarRepetidas,
  primeiroNome,
  ALVO_CHARS,
  MAX_CHARS,
  LIMITE_MENSAGENS_POR_CONVERSA,
};

export type { Persona, ChaveFrase, Email, VisitaExtraida };
