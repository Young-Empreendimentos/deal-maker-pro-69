/**
 * Janela de atuação do Bot de Plantão e ritmo de resposta.
 *
 * ⚠️ FUSO: esta instalação tem três relógios diferentes (Supabase/Chatwoot em UTC,
 * n8n em -04:00, cliente em Brasília). Misturar já gerou dois diagnósticos falsos
 * num único dia. Aqui o horário de Brasília é lido pelo Intl com timeZone
 * explícito — nunca por offset fixo, que quebra no horário de verão.
 */

export const TZ = "America/Sao_Paulo";

export interface MomentoBRT {
  hora: number; // 0-23
  minuto: number;
  /** 1 = segunda ... 7 = domingo (ISO) */
  diaSemana: number;
  data: string; // YYYY-MM-DD em BRT
}

/** Converte um instante para a hora de Brasília, sem offset na mão. */
export function emBRT(quando: Date = new Date()): MomentoBRT {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    weekday: "short",
  });
  const p = Object.fromEntries(
    fmt.formatToParts(quando).map((x) => [x.type, x.value]),
  ) as Record<string, string>;

  const mapa: Record<string, number> = {
    Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7,
  };

  return {
    hora: Number(p.hour) % 24,
    minuto: Number(p.minute),
    diaSemana: mapa[p.weekday] ?? 1,
    data: `${p.year}-${p.month}-${p.day}`,
  };
}

/* ------------------------------------------------------------------ *
 * Almoço
 *
 * ✅ Elen (03/12/2026): *"se for das 12h as 13:30, que é o período de almoço,
 * pode falar algo: estou no almoço, assim que voltar pro escritório podemos
 * conversar."* Antes ia só até as 13h.
 *
 * A meia hora a mais importa: 13h00-13h30 é justamente quando o cliente
 * manda mensagem achando que já tem gente de volta.
 * ------------------------------------------------------------------ */

export const ALMOCO_FIM_HORA = 13;
export const ALMOCO_FIM_MINUTO = 30;

export function ehAlmoco(quando: Date = new Date()): boolean {
  const { hora, minuto, diaSemana } = emBRT(quando);
  if (diaSemana === 7) return false; // domingo o dia todo é do bot
  if (hora === 12) return true;
  return hora === ALMOCO_FIM_HORA && minuto < ALMOCO_FIM_MINUTO;
}

/* ------------------------------------------------------------------ *
 * Janela do BOT — quando ele pode falar
 * Decisão da Elen: 18h -> 8h, todos os dias, e 12h-13h.
 * Domingo não há expediente, então o bot cobre o dia inteiro.
 * ------------------------------------------------------------------ */

export function botPodeFalar(quando: Date = new Date()): boolean {
  const { hora, diaSemana } = emBRT(quando);
  if (diaSemana === 7) return true; // domingo: sem expediente o dia todo
  if (hora >= 18 || hora < 8) return true; // noite e madrugada
  if (ehAlmoco(quando)) return true;
  return false;
}

/** Explicação legível, para o log e para a tela do modo sombra. */
export function motivoDaJanela(quando: Date = new Date()): string {
  const { hora, diaSemana } = emBRT(quando);
  if (diaSemana === 7) return "domingo, sem expediente";
  if (hora >= 18 || hora < 8) return "fora do expediente (18h-8h)";
  if (ehAlmoco(quando)) return "horário de almoço (12h-13h30)";
  return "expediente: o consultor atende";
}

/* ------------------------------------------------------------------ *
 * Janela da VISITA — quando o bot pode confirmar
 * Decisão da Elen: segunda a sábado, 8h-18h. Domingo não tem.
 * Fora disso ele não recusa: encaminha para a consultora confirmar.
 * ------------------------------------------------------------------ */

export const VISITA_HORA_INICIO = 8;
export const VISITA_HORA_FIM = 18;

export type AvaliacaoVisita =
  | { tipo: "confirma" }
  | { tipo: "encaminha"; motivo: "fora_do_horario" }
  | { tipo: "oferece_outro_dia"; motivo: "domingo" };

/**
 * O bot pode confirmar esta visita direto?
 * - seg a sáb, 8h-18h  -> confirma
 * - domingo            -> oferece sábado ou segunda
 * - fora do horário    -> "deixa eu confirmar com a equipe e te retorno amanhã"
 */
export function avaliarVisita(quandoVisita: Date): AvaliacaoVisita {
  const { hora, diaSemana } = emBRT(quandoVisita);
  if (diaSemana === 7) return { tipo: "oferece_outro_dia", motivo: "domingo" };
  if (hora < VISITA_HORA_INICIO || hora >= VISITA_HORA_FIM) {
    return { tipo: "encaminha", motivo: "fora_do_horario" };
  }
  return { tipo: "confirma" };
}

/* ------------------------------------------------------------------ *
 * QUANDO o escritório volta a atender
 *
 * ✅ Elen (08/12/2026): *"quando for falar de manhã, tem q cuidar, nao pode
 * falar amanha no escitorio ne, tem q ter o sentido q dia vai ser, se e
 * noite ou de manha, se e dia de atendimento e etc, atendimento de segunda
 * a sabado."*
 *
 * O bot fala em quatro momentos bem diferentes, e "amanhã" só está certo
 * em um deles:
 *
 *   madrugada e manhã (0h-8h) -> o escritório abre HOJE, daqui a pouco
 *   almoço (12h-13h30)        -> a consultora volta HOJE à tarde
 *   sábado depois das 18h     -> amanhã é DOMINGO, que não abre
 *   resto da noite, e domingo -> amanhã mesmo
 *
 * Isto é ⚙️ computacional de propósito. Às 7h da manhã "amanhã" é daqui a
 * 25 horas; num sábado à noite "amanhã" é um dia em que não tem ninguém no
 * escritório. A IA erraria o dia da semana uma hora — e o cliente marcaria
 * a cabeça dele pelo que o bot disse.
 * ------------------------------------------------------------------ */

export type SituacaoDoRelogio =
  | "no_almoco"
  | "hoje_cedo"
  | "amanha_cedo"
  | "na_segunda";

export function situacaoDoRelogio(quando: Date = new Date()): SituacaoDoRelogio {
  const { hora, diaSemana } = emBRT(quando);
  // Domingo: o próximo atendimento é segunda, que é amanhã.
  if (diaSemana === 7) return "amanha_cedo";
  // Almoço: ela volta hoje mesmo, em menos de uma hora e meia.
  if (ehAlmoco(quando)) return "no_almoco";
  // Antes de abrir: o escritório abre HOJE. É aqui que "amanhã" mente.
  if (hora < VISITA_HORA_INICIO) return "hoje_cedo";
  // Sábado à noite: amanhã é domingo, e domingo não tem atendimento.
  if (diaSemana === 6) return "na_segunda";
  return "amanha_cedo";
}

/** Nome do dia em português, para o prompt da IA e para o log. */
export const DIAS_DA_SEMANA = [
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
  "domingo",
];

/* ------------------------------------------------------------------ *
 * Ritmo — são DOIS, e por motivos opostos
 *
 * Responder quem escreveu: devagar o bastante para não entregar o robô.
 * Puxar conversa com quem acabou de se cadastrar: na hora, ou perde o lead.
 * ------------------------------------------------------------------ */

/**
 * RESPONDER quem escreveu: 1 a 2 minutos.
 *
 * ✅ Elen (08/12/2026): *"so para responder que pode leva um dois minutos,
 * para nao verem q e ia."*
 *
 * Antes eram 2 a 8 min, calcados na média real das consultoras (570 s). Ela
 * preferiu mais rápido: o risco que importa é o lead esfriar, e 1-2 min já
 * é tempo de gente. Responder em 2 segundos, esse sim, entrega o robô.
 */
export const ATRASO_MIN_SEG = 60; // 1 min
export const ATRASO_MAX_SEG = 120; // 2 min

/**
 * PUXAR conversa com lead que acabou de entrar no funil: na hora.
 *
 * ✅ Elen (08/12/2026): *"quando os leads entrarem no funil, ele deve chamar
 * na hr."*
 *
 * Aqui não existe o risco de "respondeu rápido demais": ninguém escreveu
 * para o bot, então não há com o que comparar. O risco é o oposto — quem
 * preencheu o formulário está com o celular na mão AGORA.
 *
 * Não é zero cravado por dois motivos práticos: um nó de espera com 0 não
 * tem comportamento garantido, e numa rodada com vários leads o sorteio
 * evita que todos saiam no mesmo segundo.
 */
export const ATRASO_CHAMADA_MIN_SEG = 5;
export const ATRASO_CHAMADA_MAX_SEG = 20;

/**
 * Sorteia quanto tempo esperar antes de enviar.
 * Responder em 2 segundos é o jeito mais rápido de o cliente perceber o bot.
 * `aleatorio` é injetável para o teste ser determinístico.
 */
export function atrasoDeRespostaSeg(aleatorio: () => number = Math.random): number {
  const faixa = ATRASO_MAX_SEG - ATRASO_MIN_SEG;
  return Math.round(ATRASO_MIN_SEG + aleatorio() * faixa);
}

/**
 * Sorteia a espera de quando o BOT puxa conversa (lead novo no funil).
 * É a mesma mecânica, outra faixa — ver ATRASO_CHAMADA_MIN_SEG.
 */
export function atrasoDeChamadaSeg(aleatorio: () => number = Math.random): number {
  const faixa = ATRASO_CHAMADA_MAX_SEG - ATRASO_CHAMADA_MIN_SEG;
  return Math.round(ATRASO_CHAMADA_MIN_SEG + aleatorio() * faixa);
}

/**
 * Entre as duas mensagens da rajada o intervalo é curto, como quem digita.
 * Proporcional ao tamanho do texto, com teto.
 */
export function atrasoEntreMensagensSeg(texto: string): number {
  const porCaractere = 0.08; // ~750 caracteres por minuto
  return Math.min(25, Math.max(4, Math.round(texto.length * porCaractere)));
}
