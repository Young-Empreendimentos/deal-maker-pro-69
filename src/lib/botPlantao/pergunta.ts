/**
 * Que tipo de pergunta o cliente fez.
 *
 * ✅ Elen (03/12/2026): *"se perguntar sobre localização, que dias pode visitar,
 * coisas assim, pode até ver as dúvidas dos leads assim que entram para ficarmos
 * mais preparados."*
 *
 * Fui olhar: **1.279 primeiras mensagens** de lead nos últimos 90 dias.
 * O que eles perguntam de cara, em ordem:
 *
 * | O que perguntam | Quantos | O bot pode responder? |
 * |---|---|---|
 * | veio de anúncio / "quero informações" | ~275 | ✅ a abertura já trata |
 * | valor, entrada, parcela | 187 | ❌ só no escritório |
 * | **onde fica** | 50 | ✅ **agora sim** |
 * | infraestrutura (água, luz, asfalto) | 27 | ❌ fica para o consultor |
 * | **que dia dá para visitar** | 19 | ✅ **agora sim** |
 * | **como funciona o financiamento** | — | ✅ **agora sim** (frase aprovada) |
 * | **tamanho do lote** | 18 | ✅ **agora sim** (09/12/2026) |
 * | construção | 17 | ❌ |
 * | prazo de obra | 8 | ❌ |
 * | escritura / documentação | 1 | ❌ |
 *
 * Quatro delas o bot **sabe** responder sem inventar nada: onde fica, que dias
 * atende, como funciona o financiamento e **a partir de quantos metros** é o
 * lote. Antes ele respondia "te explico amanhã" até para isso — o que é burro,
 * porque a resposta está na boca de todo consultor o dia inteiro.
 *
 * A metragem parece que tem número e por isso ficaria de fora, mas não: o
 * **mínimo do loteamento** não depende de qual lote é, e está no cadastro
 * (`comercial.comercial_lotes_detalhes`). Quanto CUSTA depende; a partir de
 * quantos metros, não. Quem pergunta as duas coisas juntas cai em dinheiro,
 * que vem primeiro, e ganha a desculpa do escritório.
 *
 * ⚙️ Isto aqui é classificação por palavra, não IA. Errar não é grave: toda
 * saída possível é uma frase aprovada. O pior caso é responder "te explico
 * amanhã" para quem perguntou o endereço — que é exatamente o que ele fazia
 * antes.
 *
 * ⚠️ AS LISTAS SÃO BILÍNGUES (08/12/2026).
 * Quando o bot passou a falar espanhol, o teste de ponta a ponta mostrou que
 * *"¿Cuánto cuesta el terreno?"* caía em `outra` e ia para a IA, em vez de
 * bater na desculpa do escritório. Era o MESMO defeito da trava de estilo:
 * lista de palavra portuguesa, cliente escrevendo espanhol. As palavras das
 * duas línguas ficam juntas aqui porque não se cruzam — ninguém escreve
 * "cuánto" em português — e assim não existe jeito de esquecer de ligar.
 */

export type TipoDePergunta =
  | "dinheiro"
  | "financiamento"
  | "localizacao"
  | "dias_de_visita"
  | "metragem"
  | "outra";

/** Dinheiro vem primeiro: "quanto custa o terreno lá no bairro" é dinheiro. */
const DINHEIRO =
  /\b(valor(es)?|pre[çc]o|quanto|entrada|parcela\w*|presta[çc]\w+|or[çc]amento|simula\w*|desconto|barato|caro)\b/i;

/**
 * ✅ Elen (03/12/2026): *"acho que reforçar aquela parte que não pedimos
 * comprovante de renda e que o financiamento é direto conosco é muito bom."*
 *
 * Vem DEPOIS de dinheiro de propósito: *"qual o valor do financiamento"* é
 * pergunta de valor, e aí a resposta é o escritório. Só *"como funciona o
 * financiamento"*, sem número no meio, é que ganha a frase da modalidade.
 */
const FINANCIAMENTO =
  /\b(financia\S*|boleto|comprova\S*\s+de\s+renda|an[áa]lise\s+de\s+cr[ée]dito|score|serasa|spc|nome\s+(est[áa]\s+|t[áa]\s+)?(sujo|limpo)|restri[çc]\S*\s+no\s+nome|banco|caixa\s+econ[õô]mica)\b/i;

const LOCALIZACAO =
  /\b(onde|localiza\w*|endere[çc]\w*|qual\s+(o\s+)?bairro|que\s+bairro|como\s+chego|como\s+fa[çc]o\s+para\s+chegar|fica\s+(onde|perto|pr[óo]ximo)|regi[ãa]o|em\s+qual\s+cidade|que\s+cidade)\b/i;

const DIAS_DE_VISITA =
  /\b(que\s+dias?|quais?\s+dias?|qual\s+(o\s+)?hor[áa]rio|que\s+hor[áa]rio|atendem?\s+(s[áa]bado|domingo|fim\s+de\s+semana)|abre\w*\s+(s[áa]bado|domingo)|funciona\s+(s[áa]bado|domingo|aos)|posso\s+(ir|visitar)\s+(que|qual|quando)|quando\s+posso\s+(ir|visitar|conhecer))\b/i;

/**
 * ✅ Elen (09/12/2026): *"podemos incluir no bot isso para não precisar passar
 * para IA."*
 *
 * As palavras saíram das mensagens reais dos leads: **metragem, tamanho,
 * medida(s), metros, m², dimensões**. ("Esse é q tamanho", "E qual a
 * metragem", "E OS TERRENOS TEM QUAL AS MEDIDAS".)
 *
 * O `\b` do JavaScript é ASCII, então `metragem`/`tamanho`/`medida` dão certo
 * — mas **m²** termina em caractere que para ele não é letra, e por isso não
 * leva `\b` no fim.
 */
const METRAGEM =
  /\b(metragem|tamanho|dimens[õo]es|quantos?\s+metros|metros\s+quadrados)\b|\d\s*m[²2]\b|\bm²/i;

/* ------------------------------------------------------------------ *
 * As MESMAS perguntas, em espanhol.
 *
 * Listas separadas de propósito: as portuguesas acima são calibradas contra
 * 1.279 mensagens reais e não se mexe nelas sem olhar os dados de novo.
 * Estas aqui são a tradução, e a ordem de consulta é a mesma — dinheiro
 * primeiro, porque *"¿cuánto sale la financiación?"* é pergunta de valor.
 * ------------------------------------------------------------------ */

const DINHEIRO_ES =
  /\b(cu[áa]nto|precio|cuesta|cuota|cuotas|se[ñn]a|anticipo|presupuesto|simulaci[óo]n|descuento|mensualidad|mensualidades|entrega\s+inicial|al\s+contado)\b/i;

const FINANCIAMENTO_ES =
  /\b(financiaci[óo]n|financiado|comprobaci[óo]n\s+de\s+ingresos|an[áa]lisis\s+de\s+cr[ée]dito|ingresos)\b/i;

const LOCALIZACAO_ES =
  /\b(d[óo]nde|ubicaci[óo]n|direcci[óo]n|qu[ée]\s+barrio|c[óo]mo\s+llego|c[óo]mo\s+hago\s+para\s+llegar|queda\s+(cerca|donde)|en\s+qu[ée]\s+ciudad|qu[ée]\s+ciudad|zona)\b/i;

const DIAS_DE_VISITA_ES =
  /\b(qu[ée]\s+d[ií]as?|cu[áa]les?\s+d[ií]as?|qu[ée]\s+horario|a\s+qu[ée]\s+hora|atienden?\s+(el\s+)?(s[áa]bado|domingo|fin\s+de\s+semana)|abren?\s+(el\s+)?(s[áa]bado|domingo)|cu[áa]ndo\s+puedo\s+(ir|visitar|conocer))\b/i;

/** Dos uruguaios do Diego: *"Cuál es la medida de los terrenos"*, *"Que medidas"*. */
const METRAGEM_ES_PERGUNTA =
  /\b(tama[ñn]o|superficie|dimensiones|cu[áa]ntos\s+metros|metros\s+cuadrados)\b|\d\s*m[²2]\b|\bm²/i;

/**
 * ⚠️ `medida` fica FORA das duas listas, num teste só, porque é a mesma
 * palavra nas duas línguas — e porque ela tem uma armadilha.
 *
 * *"na medida que"*, *"à medida que"* e o espanhol *"a medida que"* são
 * idioma, não pergunta: *"Mas na medida que eu conseguir eu entro em
 * contato"* é mensagem real de lead. **Quem separa os dois é o `que` depois**,
 * não o artigo antes — porque *"qual a medida do terreno?"*, também real,
 * tem o mesmo "a medida" na frente e é pergunta de verdade.
 *
 * Esta foi a primeira versão errada: eu tinha barrado pelo artigo
 * (`(?<!a\s)medidas?`), o que matava *"qual a medida do terreno"* junto. E a
 * lista espanhola ficou com um `medidas?` solto, sem trava nenhuma — era por
 * ela que o idioma passava.
 */
const MEDIDA = /\bmedidas?\b(?!\s+(em\s+)?que\b)/i;

/**
 * Classifica a última mensagem do cliente.
 * Sem texto, ou texto que não encaixa, devolve "outra".
 */
export function classificarPergunta(texto?: string): TipoDePergunta {
  if (!texto || texto.trim().length < 2) return "outra";
  if (DINHEIRO.test(texto) || DINHEIRO_ES.test(texto)) return "dinheiro";
  if (FINANCIAMENTO.test(texto) || FINANCIAMENTO_ES.test(texto)) {
    return "financiamento";
  }
  if (DIAS_DE_VISITA.test(texto) || DIAS_DE_VISITA_ES.test(texto)) {
    return "dias_de_visita";
  }
  if (LOCALIZACAO.test(texto) || LOCALIZACAO_ES.test(texto)) return "localizacao";
  // Metragem vem por último das que o bot sabe responder: quem pergunta
  // "o valor e o tamanho" na mesma linha já foi para dinheiro lá em cima,
  // e é lá que tem que ficar.
  if (
    METRAGEM.test(texto) ||
    METRAGEM_ES_PERGUNTA.test(texto) ||
    MEDIDA.test(texto)
  ) {
    return "metragem";
  }
  return "outra";
}
