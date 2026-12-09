/**
 * O MESMO BOT, EM ESPANHOL.
 *
 * ✅ Elen (08/12/2026): *"mas é só traduzir o que a IA fala em português,
 * falar em espanhol se for cliente."*
 *
 * Isto é a tradução **frase por frase** do que ele já diz — nenhuma ideia
 * nova, nenhuma promessa nova. Cada chave aqui tem a gêmea exata em
 * `frases.ts` / `abertura.ts`, e as travas continuam as mesmas: nenhum
 * valor, nenhuma simulação, nenhum prazo de obra.
 *
 * ⚠️ ISTO É TEXTO QUE VAI PARA O CLIENTE, NO NOME DO CONSULTOR.
 * Precisa de olho humano antes de entrar no ar, igual as frases em
 * português precisaram. Enquanto não entrar, a trava de `idioma.ts` cala —
 * que é o estado seguro.
 *
 * O registro é o do Diego nas conversas reais dele: informal, "tú" (te, tu),
 * sem "usted". Vocabulário da fronteira: **loteo** (não "loteamiento"),
 * **barrio**, **boleto**.
 */

import type { ChaveFrase } from "./frases";
import type { SituacaoDoRelogio } from "./janela";

/** Gêmeo de `JEITO_DE_DIZER`: como o bot se refere a "quando". */
export const JEITO_DE_DIZER_ES: Record<
  SituacaoDoRelogio,
  { normal: string; cedo: string }
> = {
  no_almoco: {
    normal: "apenas vuelva del almuerzo",
    cedo: "apenas vuelva del almuerzo",
  },
  hoje_cedo: { normal: "hoy por la mañana", cedo: "hoy por la mañana" },
  amanha_cedo: { normal: "mañana", cedo: "mañana temprano" },
  na_segunda: { normal: "el lunes", cedo: "el lunes por la mañana" },
};

/** Gêmeo de `FRASES`. Mesma chave, mesma promessa, outra língua. */
export const FRASES_ES: Record<ChaveFrase, string> = {
  modalidade_pergunta:
    "¿Ya conoces nuestra modalidad de financiación directa con la empresa?",

  modalidade_boleto: "Una financiación que se paga mediante boleto bancario",

  modalidade_sem_burocracia:
    // Sem travessão, igual a gêmea em português: travessão aparece em 0,3% das
    // 20.633 mensagens reais das consultoras, e é justamente o rastro de IA que
    // `estilo.ts` barra. A tradução tinha trazido um — a sonda pegou.
    "Sobre nuestra financiación, por ser directa con la empresa, no hay burocracia: no necesitas pasar por análisis de crédito ni comprobación de ingresos.",

  sem_valor_so_no_escritorio:
    "La simulación exacta solo la puedo hacer en el sistema de la oficina. {QUANDO_CEDO} te mando algunas propuestas, ¿a qué hora te queda bien?",

  duvida_tecnica_amanha:
    "¡Buena pregunta! Te lo explico con calma {QUANDO}. ¿Ya conoces el emprendimiento, sabes dónde estamos?",

  limite_de_mensagens: "Te respondo todo bien {QUANDO}, ¿te parece?",

  visita_fora_do_horario:
    "Puedo ver un horario especial para ti. Déjame confirmar con el equipo y te respondo {QUANDO_CEDO} para cerrarlo, ¿te parece?",

  visita_domingo:
    "Los domingos no hay atención. Puedo recibirte el sábado o el lunes, ¿cuál te queda mejor?",

  dias_de_visita:
    "Atendemos de lunes a sábado, de 8h a 18h. ¿Qué día te queda mejor?",

  almoco_volto_logo:
    "Estoy en el almuerzo ahora, apenas vuelva a la oficina conversamos con calma 😊",

  bom_dia_retomada:
    "En un rato llego a la oficina. ¿Quieres que te haga una simulación de la financiación, o prefieres una propuesta al contado?",
};

/**
 * Gêmeo de `saudacao`. "Buen día" é o que se usa na fronteira — não
 * "buenos días", que soa de telejornal.
 */
export function saudacaoES(hora: number): string {
  if (hora >= 18 || hora < 5) return "Buenas noches";
  if (hora < 13) return "Buen día";
  return "Buenas tardes";
}

/**
 * Como se diz o tipo do empreendimento.
 * "loteamento" vira **loteo**, que é a palavra do Uruguai — "loteamiento"
 * ninguém fala.
 */
export function tipoES(tipo: string): string {
  if (/loteamento/i.test(tipo)) return "loteo";
  if (/bairro/i.test(tipo)) return "barrio";
  return tipo;
}

/** Gêmeo de `primeiraMensagem`. */
export function primeiraMensagemES(hora: number, nomeCliente?: string): string {
  const s = saudacaoES(hora);
  const cumprimento = nomeCliente
    ? `${s} ${nomeCliente}, ¿cómo estás?`
    : `${s}, ¿cómo estás?`;
  return `${cumprimento}\n¿Llegaste a nosotros a través de un anuncio? 😃`;
}

/** Gêmeo de `segundaMensagem`. Em espanhol não existe o artigo do nome. */
export function segundaMensagemES(p: {
  nome: string;
  tipo: string;
  empreendimento: string;
}): string {
  const t = tipoES(p.tipo);
  return (
    `Soy ${p.nome}, recibí tu registro de interés en los terrenos del ` +
    `${t} ${p.empreendimento}, para darle seguimiento a tu atención. ` +
    `¿Ya visitaste el ${t} o conoces la ubicación?😊`
  );
}

/** Gêmeo de `segundaMensagemComAnuncio`. */
export function segundaMensagemComAnuncioES(p: {
  nome: string;
  tipo: string;
  empreendimento: string;
}): string {
  const t = tipoES(p.tipo);
  return (
    `Soy ${p.nome}, del ${t} ${p.empreendimento}, ¡qué bueno que llegaste ` +
    `por nuestro anuncio! ¿Ya visitaste el ${t} o conoces la ubicación?😊`
  );
}

/**
 * Gêmeo do `ondeFica` de cada persona — é informação de rua, então a
 * tradução é literal e os nomes próprios não mudam.
 */
export const ONDE_FICA_ES: Record<string, string> = {
  "Fica próximo ao bairro Passo das Pedras, na Avenida Astrogildo Amaral. O escritório fica no próprio loteamento, conhece a região?":
    "Queda cerca del barrio Passo das Pedras, en la Avenida Astrogildo Amaral. La oficina está dentro del propio loteo, ¿conoces la zona?",
  "Estamos localizados na BR-158, entre a Valtra e a Redemaq. Conhece essa região?":
    "Estamos sobre la BR-158, entre la Valtra y la Redemaq. ¿Conoces esa zona?",
};

/**
 * A METRAGEM, EM ESPANHOL.
 *
 * O jeito de dizer é o do próprio Diego com os uruguaios dele: *"Tengo 10 m
 * de frente por 20 m de largo; en total, una superficie de 200 m²"*,
 * *"Perfecto, será de 200 m²; tiene 10 m de frente por 20 m de largo"*
 * (mensagens reais, 25 e 30/11/2026). Por isso "de frente por … de largo" e
 * "superficie", e não uma tradução ao pé da letra do português.
 *
 * A chave é o texto em português, igual ao `ONDE_FICA_ES`: persona sem
 * tradução aqui simplesmente não fala de metragem em espanhol.
 */
export const METRAGEM_ES: Record<string, string> = {
  "Nossos terrenos partem de 200m², que é 10m de frente por 20m de comprimento. Tem alguns maiores também, de 10x23,5m e de esquina. Esse tamanho te atende ou tu procura um maior?":
    "Nuestros terrenos son desde 200 m², que es 10 m de frente por 20 m de largo. También hay algunos más grandes, de 10x23,5 m y de esquina. ¿Ese tamaño te sirve o buscas uno más grande?",
  "Nossos terrenos partem de 250m². Tem opções maiores também, de esquina e com mais fundos. Esse tamanho te atende ou tu procura um maior?":
    "Nuestros terrenos son desde 250 m². También hay opciones más grandes, de esquina y con más fondo. ¿Ese tamaño te sirve o buscas uno más grande?",
};

/**
 * ⚠️ AS PALAVRAS DE DIA, EM ESPANHOL.
 *
 * A trava que impede o bot de dizer "amanhã" às 7h da manhã é uma lista de
 * palavras — e ela só conhecia português. Falando espanhol sem isto, o bot
 * diria *"mañana te mando"* às 7h, quando o escritório abre HOJE. A trava
 * existe porque isso já aconteceu.
 */
export const PALAVRA_DE_DIA_ES: Record<SituacaoDoRelogio, string[]> = {
  // Meio-dia: ela volta hoje. Dizer "mañana" seria empurrar um dia à toa.
  no_almoco: ["mañana", "el lunes"],
  // Madrugada: o escritório abre HOJE.
  hoje_cedo: ["mañana", "el lunes"],
  // Noite comum: amanhã tem atendimento. Só "el lunes" seria errado.
  amanha_cedo: ["el lunes"],
  // Sábado à noite: amanhã é domingo, e domingo não abre.
  na_segunda: ["mañana"],
};

/**
 * ⛔ O QUE AINDA IMPEDE DE LIGAR ISTO — medido, não suposto (08/12/2026).
 *
 * A trava de conteúdo de `estilo.ts` é CEGA para espanhol. Doze frases que o
 * bot nunca pode dizer, escritas em espanhol, passaram todas por `validar()`:
 *
 *   "El precio del terreno es muy bueno"        passou
 *   "La cuota mensual queda baja"               passou
 *   "Te puedo hacer una simulación ahora"       passou
 *   "Tenemos un descuento especial para ti"     passou
 *   "Te reservo el terreno hasta mañana"        passou
 *   "El plazo de la obra es corto"              passou
 *   "No dudes en preguntarme lo que quieras"    passou
 *
 * Em português cada uma dessas bate numa lista (`DINHEIRO`,
 * `ASSUNTO_PROIBIDO`, `FRASE_DE_IA`). Em espanhol nenhuma bate, porque as
 * listas são de palavras portuguesas: "precio"≠"preço", "descuento"≠"desconto",
 * "simulación" não casa com `/\bsimula(r|ç|cao|ção)/`, e `reserv(a|ar|ado|amos)`
 * não pega "reservo".
 *
 * É o mesmo defeito de sempre: **falha calada com o fluxo terminando verde**.
 * Pôr o bot para falar espanhol sem traduzir estas listas não é traduzir o
 * bot — é tirar a rede de baixo dele só para o uruguaio.
 *
 * Então, para ligar, falta:
 *   1. traduzir `DINHEIRO`, `ASSUNTO_PROIBIDO` e `FRASE_DE_IA` em `estilo.ts`;
 *   2. `PALAVRA_FORA_DE_HORA` usar `PALAVRA_DE_DIA_ES` quando for espanhol;
 *   3. `ehFraseAprovada()` reconhecer também `FRASES_ES`;
 *   4. passar o idioma por `frase()` e pelo prompt da IA (20 pontos de chamada);
 *   5. ✋ a Elen aprovar os textos — eles vão para o cliente no nome do Diego.
 *
 * Enquanto não estiver tudo isso feito, `idioma.ts` cala e o consultor assume.
 * Esse é o estado seguro, e é o que está no ar.
 */

/** Dias da semana, na ordem do `emBRT` (1 = segunda). */
export const DIAS_ES = [
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
  "domingo",
];

/**
 * Gêmeo de `mensagemDeConfirmacao`. É a mensagem mais importante do bot:
 * é a única que marca compromisso com hora.
 *
 * "Te espero" em vez de "voy a esperarte": é o que o Diego escreve.
 */
export function mensagemDeConfirmacaoES(p: {
  tipo: string;
  nomeCliente?: string;
  dia: string;
  hhmm: string;
}): string {
  const nome = p.nomeCliente ? ` ${p.nomeCliente}` : "";
  const onde = /bairro/i.test(p.tipo) ? "en el barrio" : "en el loteo";
  return `¡Perfecto${nome}! Queda agendado para el ${p.dia} a las ${p.hhmm}, te espero ${onde} 😊`;
}
