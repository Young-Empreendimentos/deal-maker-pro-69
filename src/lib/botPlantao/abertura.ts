/**
 * Abertura de conversa do Bot de Plantão.
 *
 * ✅ Decisão da Elen (03/12/2026): usar o padrão da **Carolini e da Luciane**,
 * que são as que mais vendem, para TODAS as consultoras — em vez de um estilo
 * por pessoa. Menos variação, e é o padrão que comprovadamente converte.
 *
 * O molde abaixo não foi inventado: é a abertura real da Carolini, repetida
 * **88 vezes** no histórico (crm.crm_atendimento_mensagens), em duas mensagens:
 *
 *   1) "Oi, tudo bem?\nVocê chegou até nós através de um anúncio? 😃"
 *   2) "Eu sou a Carolini, recebi o seu cadastro de interesse nos terrenos do
 *       loteamento Aurora, para darmos andamento em seu atendimento. Gostaria
 *       de saber se já visitou o loteamento ou se conhece a localização?😊"
 *
 * Três coisas que fazem esse padrão funcionar, e que o bot tem que preservar:
 *  - abre com pergunta FÁCIL de sim/não, que não custa nada responder;
 *  - só se apresenta na segunda mensagem, depois de já ter a atenção;
 *  - **não** pede visita de cara — pergunta se já conhece o local. A visita
 *    vem como consequência, não como cobrança.
 *
 * A saudação segue a hora de Brasília (ver `saudacao`), a pedido da Elen:
 * cumprimento de hora parece mais humano que um "Oi" genérico.
 */

import { emBRT, ehAlmoco } from "./janela";
import type { Idioma } from "./frases";
import { primeiroNome } from "./nome";
import {
  saudacaoES,
  primeiraMensagemES,
  segundaMensagemES,
  segundaMensagemComAnuncioES,
  ONDE_FICA_ES,
  METRAGEM_ES,
} from "./espanhol";

export interface Persona {
  /** Como a pessoa se apresenta ao cliente. Nome curto, não o do crachá. */
  nome: string;
  /** Artigo de "Eu sou __ Fulano". O time tem homens e mulheres. */
  artigo: "a" | "o";
  /** Como o empreendimento é falado na conversa. */
  empreendimento: string;
  /** "loteamento" | "bairro planejado" | "condomínio" */
  tipo: string;
  /** Instância na Evolution, para quando o bot PUXA conversa (outbound). */
  instancia: string;
  /**
   * Resposta para "onde fica?", que é a 3ª pergunta mais comum de lead novo
   * (50 das 1.279 primeiras mensagens em 90 dias) — e a que o bot mais
   * precisava saber, já que ele próprio pergunta "sabe onde ficamos?".
   *
   * ⚠️ Não foi inventado: é o que os consultores respondem, tirado das
   * mensagens reais. Morada vem de Bernardo, Diego e Luciane; Érico Veríssimo
   * vem da Andreza, que repete essa frase palavra por palavra.
   *
   * Termina em pergunta de propósito: é o gancho de volta para a visita.
   * Sem isto cadastrado, o bot não fala de localização — não inventa endereço.
   */
  ondeFica?: string;
  /**
   * Resposta para "qual a metragem?" — a 7ª pergunta mais comum de lead novo
   * (18 das 1.279 primeiras mensagens em 90 dias).
   *
   * ✅ Elen (09/12/2026): *"tem uma mensagem do Diego sobre metragem, a partir
   * de quanto lá no Morada, dá uma olhada, podemos incluir no bot isso para
   * não precisar passar para IA."*
   *
   * ⚠️ Não foi inventado, e foi conferido **duas vezes**:
   *
   *  1. é o que o Diego escreve, repetido: *"Nossos terrenos partem de 200m²"*,
   *     *"Tenho terrenos a partir de 200m²"*, *"200m² é 10m de frente por 20m
   *     de comprimento"*;
   *  2. bate com o cadastro (`comercial.comercial_lotes_detalhes`): Morada da
   *     Coxilha tem **272 lotes, o menor de 200,00 m²**, nenhum abaixo disso,
   *     e 200 m² é 65,8% deles (235 m² = 10x23,5 é outros 11%). Érico
   *     Veríssimo: 416 lotes, o menor de 250,00 m².
   *
   * Por que isto PODE ser frase fixa, sendo que valor não pode: o **mínimo**
   * do loteamento não depende de qual lote é. "Quanto custa" depende; "a
   * partir de quantos metros" não. Pergunta que mistura os dois cai em
   * dinheiro (vem antes no classificador) e ganha a desculpa do escritório.
   *
   * Termina em pergunta, igual ao `ondeFica`: é o gancho de volta.
   * Sem isto cadastrado, o bot não fala de metragem — vai para a IA.
   */
  metragem?: string;
  /**
   * Para onde vai o aviso de visita marcada.
   *
   * ✅ Elen (03/12/2026): *"pega os e-mails de cada consultor para enviar
   * certinho a cada consultor."* Conferidos no banco em 03/12/2026:
   *
   * ```sql
   * select i.inbox_id, i.nome, u.email
   * from crm.crm_atendimento_inbox i
   * join auth.users u on u.id = i.user_id
   * order by i.inbox_id;
   * ```
   *
   * Mudou o e-mail de alguém? Mexe aqui, `npm run bot:check`, reimporta.
   */
  email: string;
}

/**
 * As personas saem de crm_atendimento_inbox + do empreendimento que cada uma
 * atende. Os nomes aqui são os de CONVERSA (a Helen se apresenta como "Helen",
 * não como "H. Cardoso", que é o que está no Chatwoot hoje e precisa ser
 * corrigido antes de ligar o bot).
 */
/**
 * Seis personas. Quem NÃO entra, e por quê (Elen, 03/12/2026):
 *
 *  | Quem | Caixa | Por quê |
 *  |---|---|---|
 *  | Carolini | 12 | WhatsApp desconectado da Evolution |
 *  | Caroline Bortoluzzi | — | WhatsApp desconectado da Evolution |
 *  | Andreice | 14 | não faz mais parte do time |
 *  | Tuane | 16 | não faz mais parte do time |
 *
 * Caixa sem persona aqui o bot simplesmente ignora: é a mesma trava que
 * impede ele de responder no Financeiro ou no Marketing. Quem sai do time, ou
 * perde o número, sai daqui — não do Chatwoot.
 *
 * ℹ️ **Aurora e Montecarlo ficam fora do plantão automático.** Quem atende os
 * dois é a Carolini, que não vai usar a automação (Elen, 03/12/2026). Não é
 * buraco: é escolha. Lead desses dois fora do horário segue como era antes do
 * bot, esperando o consultor de manhã.
 *
 * ⚙️ Como conferir se um número está vivo, antes de cadastrar persona (a
 * consulta que pegou as três desligadas):
 *
 * ```sql
 * select i.inbox_id, i.nome,
 *        count(*) filter (where m.msg_em >= now() - interval '7 days'
 *                           and m.direcao = 'out') as saiu_7d,
 *        max(m.msg_em) filter (where m.direcao = 'out') as ultima_saida
 * from crm.crm_atendimento_inbox i
 * left join crm.crm_deals d on d.responsavel_id = i.user_id
 * left join crm.crm_atendimento_mensagens m on m.deal_id = d.id
 * group by i.inbox_id, i.nome
 * order by saiu_7d desc;
 * ```
 *
 * **`saiu_7d = 0` é número morto.** Não cadastrar persona para ele.
 *
 * 🎯 Piloto: **Diego** (Morada da Coxilha).
 */
/**
 * A persona da Carolini, que é de onde o molde de abertura veio (88 repetições
 * no histórico). Ela **não está em `PERSONAS`**: o WhatsApp dela está
 * desconectado da Evolution (Elen, 03/12/2026), então o bot não fala por ela.
 *
 * Fica aqui porque é a prova de onde o texto saiu — e os testes comparam o que
 * o bot escreve com o que ela escrevia de verdade.
 */
export const MOLDE_CAROLINI: Persona = {
  nome: "Carolini",
  artigo: "a",
  empreendimento: "Aurora",
  tipo: "loteamento",
  instancia: "Carolini",
  email: "carolini@youngempreendimentos.com.br",
};

/**
 * A metragem de cada loteamento, uma constante por empreendimento.
 *
 * Fica fora do `PERSONAS` para que mudar o número seja UM lugar só: três
 * personas dividem cada loteamento, e o jeito de errar isto é mudar numa e
 * esquecer das outras duas.
 *
 * ⚠️ Nenhum dos dois textos fala de valor, nem promete lote disponível — as
 * duas coisas que a trava de `estilo.ts` barra. O teste prova isso.
 */
const METRAGEM_MORADA =
  "Nossos terrenos partem de 200m², que é 10m de frente por 20m de comprimento. " +
  "Tem alguns maiores também, de 10x23,5m e de esquina. " +
  "Esse tamanho te atende ou tu procura um maior?";

const METRAGEM_ERICO =
  "Nossos terrenos partem de 250m². " +
  "Tem opções maiores também, de esquina e com mais fundos. " +
  "Esse tamanho te atende ou tu procura um maior?";

export const PERSONAS: Record<string, Persona> = {
  luciane: { nome: "Luciane", artigo: "a", empreendimento: "Morada da Coxilha", tipo: "loteamento", instancia: "Luciane", email: "luciane@youngempreendimentos.com.br", ondeFica: "Fica próximo ao bairro Passo das Pedras, na Avenida Astrogildo Amaral. O escritório fica no próprio loteamento, conhece a região?", metragem: METRAGEM_MORADA },
  helen: { nome: "Helen", artigo: "a", empreendimento: "Érico Veríssimo", tipo: "bairro", instancia: "Helen", email: "helen@youngempreendimentos.com.br", ondeFica: "Estamos localizados na BR-158, entre a Valtra e a Redemaq. Conhece essa região?", metragem: METRAGEM_ERICO },
  joana: { nome: "Joana", artigo: "a", empreendimento: "Érico Veríssimo", tipo: "bairro", instancia: "Joana", email: "joana@youngempreendimentos.com.br", ondeFica: "Estamos localizados na BR-158, entre a Valtra e a Redemaq. Conhece essa região?", metragem: METRAGEM_ERICO },
  andreza: { nome: "Andreza", artigo: "a", empreendimento: "Érico Veríssimo", tipo: "bairro", instancia: "Comercial Erico", email: "andreza@youngempreendimentos.com.br", ondeFica: "Estamos localizados na BR-158, entre a Valtra e a Redemaq. Conhece essa região?", metragem: METRAGEM_ERICO },
  diego: { nome: "Diego", artigo: "o", empreendimento: "Morada da Coxilha", tipo: "loteamento", instancia: "Diego", email: "diego@youngempreendimentos.com.br", ondeFica: "Fica próximo ao bairro Passo das Pedras, na Avenida Astrogildo Amaral. O escritório fica no próprio loteamento, conhece a região?", metragem: METRAGEM_MORADA },
  bernardo: { nome: "Bernardo", artigo: "o", empreendimento: "Morada da Coxilha", tipo: "loteamento", instancia: "Bernardo", email: "bernardo@youngempreendimentos.com.br", ondeFica: "Fica próximo ao bairro Passo das Pedras, na Avenida Astrogildo Amaral. O escritório fica no próprio loteamento, conhece a região?", metragem: METRAGEM_MORADA },
};

/**
 * QUEM ESTÁ NO AR.
 *
 * Ter persona cadastrada não basta: o consultor precisa estar NESTA lista.
 * Para todos os outros o bot cala, em todos os três fluxos, e grava o
 * motivo no log — dá para ler o que ele TERIA feito sem mandar nada.
 *
 * Começamos só com o Diego (decisão da Elen, 07/12/2026): um consultor
 * de cada vez, para a primeira mensagem errada atingir uma conversa e
 * não seis. Para soltar mais gente, acrescente a chave aqui — é a única
 * linha que muda, e o n8n não precisa ser tocado.
 *
 * ✅ Elen (10/12/2026): *"Sim, alarga"* — e, no mesmo dia, *"vamos deixar
 * hoje o diego, o bernardo e a luciane"*. **Os três do Morada da Coxilha.**
 *
 * O motivo de alargar foi o contrário do esperado: em duas noites no ar a
 * caixa do Diego recebeu **um** lead novo fora do horário. O bot não estava
 * errado, estava faminto — esperar "uma noite limpa" só com ele levaria
 * semanas. No mesmo período caíram leads fora do horário nas caixas do
 * Bernardo e da Joana, que estavam caladas.
 *
 * O recorte em três é o mesmo cuidado de antes, numa escala maior: a noite
 * de hoje é a primeira com mais de uma pessoa, e os três falam do MESMO
 * empreendimento. Se sair alguma coisa torta, sai num texto só, não em dois.
 * O Érico Veríssimo (helen, joana, andreza) entra depois.
 *
 * Alargar sozinho seria temerário, porque quem escreve nas caixas nem
 * sempre é cliente. Entra junto a trava de [[remetente.ts]]: robô e linha
 * interna da Young não ganham "boa noite, tudo bem?".
 */
export const NO_AR: string[] = ["diego", "bernardo", "luciane"];

/** O bot pode falar no nome dessa pessoa? */
export function estaNoAr(chave: string): boolean {
  return NO_AR.includes(chave);
}

/**
 * Caixa do Chatwoot → persona. É o que o webhook do Chatwoot entrega
 * (`inbox.id`), e é por onde o bot sabe quem ele está sendo.
 *
 * Só caixas de VENDAS entram. Financeiro (6), Licenciamento (7), Novos
 * Negócios (8), Marketing (9), ADM (10) e Engenharia (13) NÃO são vendas e
 * nunca podem cair aqui.
 */
export const PERSONA_POR_INBOX: Record<number, string> = {
  3: "helen",
  4: "joana",
  5: "andreza", // caixa "Comercial Erico"
  11: "diego",
  15: "bernardo",
  17: "luciane",
};

/** Persona da caixa, ou undefined se a caixa não for de vendas. */
export function personaDaInbox(inboxId: number): Persona | undefined {
  const chave = PERSONA_POR_INBOX[inboxId];
  return chave ? PERSONAS[chave] : undefined;
}

/**
 * Saudação pela hora de Brasília.
 *
 * ✅ Elen (03/12/2026): *"nós estamos no horário de São Paulo, então depois das
 * 18h pode colocar boa noite, para parecer mais humano, e se for meio dia às
 * 13h pode iniciar com bom dia."*
 *
 * Por isso a faixa do almoço (12h-13h), que é janela do bot, cumprimenta com
 * **bom dia**, e a noite inteira — inclusive a madrugada — com **boa noite**,
 * que é como se fala de verdade em português.
 */
export function saudacao(
  quando: Date = new Date(),
  idioma: Idioma = "pt",
): string {
  const { hora } = emBRT(quando);
  if (idioma === "es") return saudacaoES(hora);
  if (hora >= 18 || hora < 5) return "Boa noite";
  if (hora < 13) return "Bom dia"; // inclui a janela do almoço
  return "Boa tarde";
}

/**
 * Primeira mensagem: pergunta fácil, sem apresentação.
 * `nome` é o do cliente, quando se sabe.
 */
export function primeiraMensagem(
  nomeCliente?: string,
  quando: Date = new Date(),
  idioma: Idioma = "pt",
): string {
  if (idioma === "es")
    return primeiraMensagemES(emBRT(quando).hora, primeiroNome(nomeCliente));
  const s = saudacao(quando);
  // Primeiro nome, nunca o nome cru do WhatsApp. Ver `nome.ts`.
  const nome = primeiroNome(nomeCliente);
  const cumprimento = nome ? `${s} ${nome}, tudo bem?` : `${s}, tudo bem?`;
  return `${cumprimento}\nVocê chegou até nós através de um anúncio? 😃`;
}

/**
 * Segunda mensagem: apresentação + motivo + pergunta de qualificação.
 * Molde literal da Carolini, com nome e empreendimento trocados.
 */
export function segundaMensagem(p: Persona, idioma: Idioma = "pt"): string {
  if (idioma === "es") return segundaMensagemES(p);
  return (
    `Eu sou ${p.artigo} ${p.nome}, recebi o seu cadastro de interesse nos terrenos do ` +
    `${p.tipo} ${p.empreendimento}, para darmos andamento em seu atendimento. ` +
    `Gostaria de saber se já visitou o ${p.tipo} ou se conhece a localização?😊`
  );
}

/** A abertura completa, nas duas mensagens da rajada. */
export function abertura(
  p: Persona,
  nomeCliente?: string,
  quando: Date = new Date(),
  idioma: Idioma = "pt",
): string[] {
  return [
    primeiraMensagem(nomeCliente, quando, idioma),
    segundaMensagem(p, idioma),
  ];
}

/**
 * O "onde fica" da persona, na língua da conversa.
 *
 * ⚠️ Se a tradução não estiver cadastrada, devolve `undefined` — e o bot
 * NÃO fala de localização, igual persona sem `ondeFica`. Endereço traduzido
 * no susto vira endereço errado, e o cliente vai até lá.
 */
export function ondeFicaNoIdioma(
  p: Persona,
  idioma: Idioma = "pt",
): string | undefined {
  if (!p.ondeFica) return undefined;
  if (idioma !== "es") return p.ondeFica;
  return ONDE_FICA_ES[p.ondeFica];
}

/**
 * A metragem da persona, na língua da conversa.
 *
 * Mesma regra do `ondeFicaNoIdioma`: sem tradução cadastrada devolve
 * `undefined`, e aí a pergunta vai para a IA em vez de sair número traduzido
 * no susto. Metragem errada manda o cliente para o lote errado.
 */
export function metragemNoIdioma(
  p: Persona,
  idioma: Idioma = "pt",
): string | undefined {
  if (!p.metragem) return undefined;
  if (idioma !== "es") return p.metragem;
  return METRAGEM_ES[p.metragem];
}

/* ------------------------------------------------------------------ *
 * Quando o cliente JÁ disse que veio do anúncio
 * ------------------------------------------------------------------ */

/**
 * O lead chegou por anúncio de forma evidente?
 *
 * ✅ Elen (03/12/2026): *"se a pessoa manda assim é óbvio que ela veio de
 * anúncio né, se perguntar de novo seria muita sacanagem."*
 *
 * O clique em anúncio do Meta chega assim no WhatsApp:
 *
 *   "Olá, vi seu anúncio sobre a entrada e parcela, como funciona?
 *    Terrenos à venda
 *    🏡Terrenos disponíveis no Morada!
 *    Fale com um consultor e garanta seu terre…
 *    https://fb.me/baJzvQa2V"
 *
 * Perguntar "você chegou até nós através de um anúncio?" depois disso entrega
 * na hora que ninguém leu a mensagem — que é exatamente o que denuncia um bot.
 */
const SINAIS_DE_ANUNCIO: RegExp[] = [
  /\ban[úu]ncio\b/i,
  /\bfb\.me\b|facebook\.com|l\.facebook|instagram\.com/i,
  /\b(vi|achei|encontrei)\s+(no|pelo|na)\s+(face|facebook|insta|instagram)\b/i,
  /\bpatrocinad/i,
  /\bfale\s+com\s+um\s+consultor\b/i, // texto do card do anúncio
];

/**
 * `referralDoMeta` vem do payload da Evolution/Chatwoot
 * (`contextInfo.externalAdReply`) — é o sinal mais confiável, quando existe.
 */
export function veioDeAnuncio(
  primeiraMensagemDoLead: string,
  referralDoMeta = false,
): boolean {
  if (referralDoMeta) return true;
  return SINAIS_DE_ANUNCIO.some((re) => re.test(primeiraMensagemDoLead));
}

/** Apresentação para quem já deixou claro que veio do anúncio. */
export function segundaMensagemComAnuncio(
  p: Persona,
  idioma: Idioma = "pt",
): string {
  if (idioma === "es") return segundaMensagemComAnuncioES(p);
  return (
    `Eu sou ${p.artigo} ${p.nome}, do ${p.tipo} ${p.empreendimento}, que bom que você ` +
    `chegou pelo nosso anúncio! Gostaria de saber se já visitou o ${p.tipo} ` +
    `ou se conhece a localização?😊`
  );
}

/**
 * A abertura certa para o caso.
 *
 * - Lead que escreveu e já mostrou que veio do anúncio: NÃO pergunta de novo.
 * - Lead que escreveu sem dizer de onde veio, ou lead do funil que o bot está
 *   chamando: usa o molde da Carolini com a pergunta do anúncio.
 */
export function aberturaAdaptativa(
  p: Persona,
  opcoes: {
    nomeCliente?: string;
    primeiraMensagemDoLead?: string;
    referralDoMeta?: boolean;
    quando?: Date;
    idioma?: Idioma;
  } = {},
): string[] {
  const { nomeCliente, primeiraMensagemDoLead, referralDoMeta, quando } = opcoes;
  const agora = quando ?? new Date();
  const idioma: Idioma = opcoes.idioma ?? "pt";

  if (
    primeiraMensagemDoLead &&
    veioDeAnuncio(primeiraMensagemDoLead, referralDoMeta)
  ) {
    const s = saudacao(agora, idioma);
    const comoVai = idioma === "es" ? "¿cómo estás?" : "tudo bem?";
    const nome = primeiroNome(nomeCliente);
    const cumprimento = nome ? `${s} ${nome}, ${comoVai}` : `${s}, ${comoVai}`;
    return [cumprimento, segundaMensagemComAnuncio(p, idioma)];
  }

  return abertura(p, nomeCliente, agora, idioma);
}

/**
 * O bot pode INICIAR conversa agora?
 *
 * Responder quem escreveu pode a qualquer hora da janela — quem escreveu às
 * 2h está acordado. Mas CHAMAR alguém de madrugada é outra coisa: incomoda e
 * queima o lead. Então o outbound fica nas bordas civilizadas da janela.
 */
export function podeIniciarConversa(quando: Date = new Date()): boolean {
  const { hora } = emBRT(quando);
  if (hora >= 18 && hora < 22) return true; // começo da noite
  if (hora === 7) return true; // antes do expediente
  if (ehAlmoco(quando)) return true; // almoço (12h-13h30)
  return false;
}
