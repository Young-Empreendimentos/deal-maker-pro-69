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
import { FRASES } from "./frases";

export interface ContextoDaConversa {
  persona: Persona;
  nomeCliente?: string;
  /** Últimas trocas, mais antiga primeiro. */
  historico: Array<{ de: "cliente" | "consultor"; texto: string }>;
  /** Quantas mensagens o bot já mandou nesta conversa. */
  jaEnviadas: number;
  /** Observação do motor, ex.: "o cliente pediu horário fora da janela". */
  instrucaoExtra?: string;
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

  return `Você escreve mensagens de WhatsApp fazendo o papel d${p.artigo === "a" ? "a" : "o"} ${p.nome}, ${artigo} do ${p.tipo} ${p.empreendimento}, da Young Empreendimentos.

É fora do horário de expediente. Seu único objetivo é manter o interesse do cliente e marcar uma visita. Você NÃO vende, NÃO negocia e NÃO simula nada.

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

É ASSIM QUE SE ESCREVE (mensagens reais das consultoras):
${EXEMPLOS_REAIS.map((e) => `- ${e.replace(/\n/g, " / ")}`).join("\n")}

O QUE VOCÊ NUNCA PODE FAZER:
- Falar QUALQUER valor: preço, entrada, parcela, desconto, juros, porcentagem, prazo.
- Fazer ou prometer simulação, proposta pronta ou cálculo.
- Reservar lote, falar de disponibilidade de lote, contrato, escritura ou prazo de obra.
- Inventar qualquer informação sobre o empreendimento. Se não souber, não fale.

SE PERGUNTAREM DE VALOR, PARCELA OU SIMULAÇÃO, responda exatamente:
"${FRASES.sem_valor_so_no_escritorio}"

SE PERGUNTAREM ALGO TÉCNICO que você não sabe, responda exatamente:
"${FRASES.duvida_tecnica_amanha}"

DUAS COISAS VOCÊ SABE, E DEVE RESPONDER NA HORA (são as perguntas mais comuns
de lead novo, depois de valor):

SE PERGUNTAREM ONDE FICA, responda exatamente:
${ctx.persona.ondeFica ? `"${ctx.persona.ondeFica}"` : "(não cadastrado: use a frase de dúvida técnica)"}

SE PERGUNTAREM QUE DIAS OU QUE HORÁRIO ATENDEM, responda exatamente:
"${FRASES.dias_de_visita}"

DUAS COISAS VOCÊ SABE, E DEVE RESPONDER NA HORA (são as perguntas mais comuns
de lead novo, depois de valor):

SE PERGUNTAREM ONDE FICA, responda exatamente:
${ctx.persona.ondeFica ? `"${ctx.persona.ondeFica}"` : "(não cadastrado: use a frase de dúvida técnica)"}

SE PERGUNTAREM QUE DIAS OU QUE HORÁRIO ATENDEM, responda exatamente:
"${FRASES.dias_de_visita}"

SOBRE FINANCIAMENTO você PODE falar da modalidade, porque não tem número.
Use estas frases exatas, sem mudar nenhuma palavra:
- "${FRASES.modalidade_pergunta}"
- "${FRASES.modalidade_boleto}"
- "${FRASES.modalidade_sem_burocracia}"

AGENDAMENTO:
- Visita é de segunda a sábado, das 8h às 18h. Domingo não há atendimento.
- Se o cliente aceitar um horário dentro disso, confirme com alegria e seja breve.
- Se pedir horário fora disso, não recuse. Responda exatamente:
  "${FRASES.visita_fora_do_horario}"
- Se pedir domingo, responda exatamente:
  "${FRASES.visita_domingo}"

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
  return `Conversa até agora:\n${linhas.join("\n")}${nome}${extra}\n\nEscreva a próxima mensagem.`;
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
