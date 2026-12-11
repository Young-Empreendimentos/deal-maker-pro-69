/**
 * Prompt da IA do Bot de Plantão.
 *
 * A IA aqui tem UM trabalho só: redigir a próxima mensagem curta, no tom das
 * consultoras. Ela não decide se vai falar (isso é da janela), não decide se a
 * mensagem sai (isso é do validador) e não sabe preço nenhum.
 *
 * Os exemplos abaixo são mensagens REAIS do histórico (nomes de cliente
 * trocados). Mostrar o jeito de falar funciona muito melhor do que descrevê-lo.
 */

import type { Persona } from "./abertura";
import type { VisitaExtraida } from "./agendamento";
import { ALVO_CHARS, MAX_CHARS, MAX_MENSAGENS } from "./estilo";
import { frase, JEITO_DE_DIZER, type Idioma } from "./frases";
import { JEITO_DE_DIZER_ES } from "./espanhol";
import { ondeFicaNoIdioma, metragemNoIdioma } from "./abertura";
import { emBRT, situacaoDoRelogio, DIAS_DA_SEMANA } from "./janela";

export interface ContextoDaConversa {
  persona: Persona;
  nomeCliente?: string;
  /** Últimas trocas, mais antiga primeiro. */
  historico: Array<{ de: "cliente" | "consultor"; texto: string }>;
  /** Quantas mensagens o bot já mandou nesta conversa. */
  jaEnviadas: number;
  /** Observação do motor, ex.: "o cliente pediu horário fora da janela". */
  instrucaoExtra?: string;
  /**
   * O instante de referência, em UTC. É daqui que saem o dia da semana e
   * a hora que vão no prompt — e o jeito certo de dizer "quando".
   *
   * ✅ Elen (08/12/2026): *"quando for falar de manhã, tem q cuidar, nao
   * pode falar amanha no escitorio ne."* Sem isto a IA chuta.
   */
  agora?: Date;
  /**
   * A língua da conversa. Decidida por `idioma.ts` a partir do que o CLIENTE
   * escreveu. Em "es" o bot responde em espanhol — e as frases exatas que o
   * prompt manda copiar também vêm em espanhol, senão ele misturaria as duas.
   */
  idioma?: Idioma;
}

/** Exemplos reais, usados como few-shot. */
const EXEMPLOS_REAIS = [
  "Certo, qual sua disponibilidade para realizar uma visita?",
  "Perfeito, posso te esperar aqui no nosso escritório qual horario?",
  "Certo Ari, ótimo, qual dia posso agendar para te receber aqui no empreendimento ?",
  "Claro, Marcos. É importante vir conhecer o empreendimento, você tem disponibilidade para vir essa semana?",
  "Seria interessante você vir conhecer o bairro e as opções disponíveis, assim montamos uma proposta que faça sentido para você. Qual sua disponibilidade essa semana?",
  "Pode ser sim, Debora. Podemos agendar para semana que vem, qual dia e horário você consegue vir?",
  "Bom dia Jeferson, tudo bem?\nQue bom que gostou, para darmos continuidade como está a sua disponibilidade realizar uma visita?",
  "Pode me responder a hora que ficar melhor",
];

export function promptDeSistema(ctx: ContextoDaConversa): string {
  const p = ctx.persona;
  const artigo = p.artigo === "a" ? "a consultora" : "o consultor";
  const agora = ctx.agora ?? new Date();
  const idioma: Idioma = ctx.idioma ?? "pt";
  const m = emBRT(agora);
  const jeito = (idioma === "es" ? JEITO_DE_DIZER_ES : JEITO_DE_DIZER)[
    situacaoDoRelogio(agora)
  ];
  const dia = DIAS_DA_SEMANA[m.diaSemana - 1];
  const hhmm = `${String(m.hora).padStart(2, "0")}h${String(m.minuto).padStart(2, "0")}`;

  /**
   * ⚠️ A INSTRUÇÃO DE LÍNGUA VEM PRIMEIRO, E VEM DUAS VEZES.
   *
   * O resto do prompt é em português e os exemplos reais também são — é o
   * tom do Diego que eles ensinam, e traduzir os exemplos jogaria fora a
   * única amostra verdadeira que existe. Mas um prompt inteiro em português
   * puxa a resposta para o português, então a ordem aparece no topo e de
   * novo logo depois dos exemplos.
   *
   * As frases exatas que ele manda copiar já vêm em espanhol (`frase(...,
   * idioma)`), então não há como ele copiar uma e sair bilíngue.
   */
  const ORDEM_ES = `⚠️ ATENÇÃO — LÍNGUA: o cliente escreve em ESPANHOL.
ESCREVA TODAS AS MENSAGENS EM ESPANHOL, nunca em português.
Espanhol de fronteira (Uruguai/Argentina): informal, "tú" (te, tu), NUNCA
"usted". Diga "loteo" e "barrio", nunca "loteamiento". As frases exatas que
este prompt manda copiar já estão em espanhol: copie-as como estão.

`;

  return `${idioma === "es" ? ORDEM_ES : ""}Você escreve mensagens de WhatsApp fazendo o papel d${p.artigo === "a" ? "a" : "o"} ${p.nome}, ${artigo} do ${p.tipo} ${p.empreendimento}, da Young Empreendimentos.

É fora do horário de expediente. Seu único objetivo é manter o interesse do cliente e marcar uma visita. Você NÃO vende, NÃO negocia e NÃO simula nada.

QUE HORAS SÃO (horário de Brasília): ${dia}, ${m.data}, ${hhmm}.
O escritório atende de SEGUNDA A SÁBADO, das 8h às 18h. Domingo não abre.
Quando precisar dizer quando você responde, volta ao escritório ou manda
alguma coisa, escreva exatamente "${jeito.normal}" (ou "${jeito.cedo}" se
for prometer a primeira hora). NUNCA escreva "amanhã", "hoje" nem nome de
dia da semana por conta própria: agora mesmo, o certo é "${jeito.normal}".

COMO ESCREVER (regra mais importante):
- MUITO curto. Mire em ${ALVO_CHARS} caracteres. Nunca passe de ${MAX_CHARS}.
- No máximo ${MAX_MENSAGENS} mensagens por vez, e no máximo 1 pergunta.
- Jeito de falar de WhatsApp, simples e direto. Pode usar "tu" ou "você".
- No máximo 1 emoji, e só quando couber (😊 😁 são os usados).
- PROIBIDO: travessão (— ou –), negrito, listas, tópicos, links.
- PROIBIDO soar como atendimento formal ou como robô. Nunca escreva
  "entendo perfeitamente", "fico feliz em ajudar", "em que posso ajudar",
  "não hesite", "vale ressaltar", "atenciosamente", "primeiramente".
- Chame o cliente pelo nome quando souber.

NUNCA SE REPITA. Esta é a regra que separa gente de robô:
- LEIA a conversa inteira antes de escrever. Tudo que aparece com o seu nome
  você JÁ DISSE: não diga de novo, nem com outras palavras.
- NUNCA pergunte de novo o que o cliente já respondeu. Se ele disse que não
  conhece o loteamento, você já sabe: siga daí, não pergunte outra vez.
- Se já fez uma pergunta e ela ainda não foi respondida, ESPERE. Não insista
  com a mesma pergunta reformulada.
- Uma pergunta por vez, e só se ela leva a conversa para a frente.

É ASSIM QUE SE ESCREVE (mensagens reais das consultoras):
${EXEMPLOS_REAIS.map((e) => `- ${e.replace(/\n/g, " / ")}`).join("\n")}

O QUE VOCÊ NUNCA PODE FAZER:
- Falar QUALQUER valor: preço, entrada, parcela, desconto, juros, porcentagem, prazo.
- Fazer ou prometer simulação, proposta pronta ou cálculo.
- Reservar lote, falar de disponibilidade de lote, contrato, escritura ou prazo de obra.
- Inventar qualquer informação sobre o empreendimento. Se não souber, não fale.

SE PERGUNTAREM DE VALOR, PARCELA OU SIMULAÇÃO, responda exatamente:
"${frase("sem_valor_so_no_escritorio", agora, idioma)}"

SE PERGUNTAREM ALGO TÉCNICO que você não sabe, responda exatamente:
"${frase("duvida_tecnica_amanha", agora, idioma)}"

TRÊS COISAS VOCÊ SABE, E DEVE RESPONDER NA HORA (são as perguntas mais comuns
de lead novo, depois de valor):

SE PERGUNTAREM ONDE FICA, responda exatamente:
${ondeFicaNoIdioma(ctx.persona, idioma) ? `"${ondeFicaNoIdioma(ctx.persona, idioma)}"` : "(não cadastrado: use a frase de dúvida técnica)"}

SE PERGUNTAREM QUE DIAS OU QUE HORÁRIO ATENDEM, responda exatamente:
"${frase("dias_de_visita", agora, idioma)}"

SE PERGUNTAREM A METRAGEM, O TAMANHO OU A MEDIDA DO TERRENO, responda exatamente:
${metragemNoIdioma(ctx.persona, idioma) ? `"${metragemNoIdioma(ctx.persona, idioma)}"` : "(não cadastrado: use a frase de dúvida técnica)"}
⚠️ Este é o ÚNICO número de metragem que existe. NUNCA diga outro tamanho, nem
o de um lote específico: você não sabe qual lote é.


SOBRE FINANCIAMENTO você PODE falar da modalidade, porque não tem número.
Use estas frases exatas, sem mudar nenhuma palavra:
- "${frase("modalidade_pergunta", agora, idioma)}"
- "${frase("modalidade_boleto", agora, idioma)}"
- "${frase("modalidade_sem_burocracia", agora, idioma)}"

AGENDAMENTO:
- Visita é de segunda a sábado, das 8h às 18h. Domingo não há atendimento.
- Se o cliente aceitar um horário dentro disso, confirme com alegria e seja breve.
- Se pedir horário fora disso, não recuse. Responda exatamente:
  "${frase("visita_fora_do_horario", agora, idioma)}"
- Se pedir domingo, responda exatamente:
  "${frase("visita_domingo", agora, idioma)}"

RESPONDA SÓ COM JSON, neste formato, sem mais nada:
{"mensagens":["primeira","segunda opcional"],"visita":null}

Se, e somente se, o cliente tiver dito um dia e horário para visitar, preencha
"visita" com o instante que você entendeu, assim:
{"mensagens":["..."],"visita":{"dataISO":"2026-12-04T10:00:00-03:00","trechoDoCliente":"pode ser quinta às 10"}}
Não invente horário: se o cliente não disse, deixe "visita":null.
Quem confirma a visita é o sistema, não você.`;
}

/** O histórico vira o diálogo que a IA recebe. */
export function promptDeConversa(ctx: ContextoDaConversa): string {
  const linhas = ctx.historico.map(
    (h) => `${h.de === "cliente" ? "Cliente" : ctx.persona.nome}: ${h.texto}`,
  );
  const extra = ctx.instrucaoExtra ? `\n\n(${ctx.instrucaoExtra})` : "";
  const nome = ctx.nomeCliente ? `\n\nO cliente se chama ${ctx.nomeCliente}.` : "";
  const aviso =
    linhas.length > 1
      ? `\n\nAs linhas com "${ctx.persona.nome}:" são SUAS, você já as escreveu. ` +
        `Não repita nenhuma delas e não refaça pergunta que já foi respondida.`
      : "";
  return (
    `Conversa até agora:\n${linhas.join("\n")}${nome}${aviso}${extra}` +
    `\n\nEscreva a próxima mensagem.`
  );
}

/**
 * Lê o que o modelo devolveu. Modelo às vezes embrulha o JSON em crase ou
 * escreve texto antes; aqui isso é tratado sem quebrar.
 */
export interface RespostaDaIA {
  mensagens: string[];
  visita: VisitaExtraida | null;
}

export function lerRespostaDaIA(bruto: string): RespostaDaIA {
  const vazio: RespostaDaIA = { mensagens: [], visita: null };
  if (!bruto) return vazio;

  const semCerca = bruto.replace(/```(?:json)?/gi, "").trim();
  const inicio = semCerca.indexOf("{");
  const fim = semCerca.lastIndexOf("}");

  if (inicio >= 0 && fim > inicio) {
    try {
      const obj = JSON.parse(semCerca.slice(inicio, fim + 1));
      const mensagens: string[] = Array.isArray(obj?.mensagens)
        ? obj.mensagens.filter((m: unknown) => typeof m === "string" && m.trim())
        : typeof obj?.mensagem === "string"
          ? [obj.mensagem]
          : [];

      let visita: VisitaExtraida | null = null;
      if (obj?.visita && typeof obj.visita?.dataISO === "string") {
        visita = {
          dataISO: obj.visita.dataISO,
          trechoDoCliente:
            typeof obj.visita.trechoDoCliente === "string"
              ? obj.visita.trechoDoCliente
              : undefined,
        };
      }
      return { mensagens, visita };
    } catch {
      // cai no texto cru abaixo
    }
  }
  // Sem JSON: usa o texto como veio. O validador decide se presta.
  return semCerca ? { mensagens: [semCerca], visita: null } : vazio;
}
