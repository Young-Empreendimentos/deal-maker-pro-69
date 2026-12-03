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
 * Janela do BOT — quando ele pode falar
 * Decisão da Elen: 18h -> 8h, todos os dias, e 12h-13h.
 * Domingo não há expediente, então o bot cobre o dia inteiro.
 * ------------------------------------------------------------------ */

export function botPodeFalar(quando: Date = new Date()): boolean {
  const { hora, diaSemana } = emBRT(quando);
  if (diaSemana === 7) return true; // domingo: sem expediente o dia todo
  if (hora >= 18 || hora < 8) return true; // noite e madrugada
  if (hora === 12) return true; // almoço
  return false;
}

/** Explicação legível, para o log e para a tela do modo sombra. */
export function motivoDaJanela(quando: Date = new Date()): string {
  const { hora, diaSemana } = emBRT(quando);
  if (diaSemana === 7) return "domingo, sem expediente";
  if (hora >= 18 || hora < 8) return "fora do expediente (18h-8h)";
  if (hora === 12) return "horário de almoço (12h-13h)";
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
 * Ritmo — o bot não pode responder na hora
 * ------------------------------------------------------------------ */

/** Média real das consultoras: 570 s (9,5 min). Ficamos um pouco abaixo. */
export const ATRASO_MIN_SEG = 120; // 2 min
export const ATRASO_MAX_SEG = 480; // 8 min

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
 * Entre as duas mensagens da rajada o intervalo é curto, como quem digita.
 * Proporcional ao tamanho do texto, com teto.
 */
export function atrasoEntreMensagensSeg(texto: string): number {
  const porCaractere = 0.08; // ~750 caracteres por minuto
  return Math.min(25, Math.max(4, Math.round(texto.length * porCaractere)));
}
