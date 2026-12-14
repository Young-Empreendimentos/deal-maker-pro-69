/**
 * ESPANHOL: em que língua esta conversa acontece.
 *
 * ✅ Elen (08/12/2026), três decisões no mesmo dia: *"trava e cala"*,
 * depois *"mas é só traduzir o que a IA fala em português, falar em espanhol
 * se for cliente"*, e por fim, vendo que a rede de proteção não enxergava
 * espanhol, *"ligar hoje"*.
 *
 * Este arquivo é o mesmo desde a primeira versão: ele só responde *"isto
 * está em espanhol?"*. O que MUDOU foi o que o motor faz com a resposta —
 * antes calava, agora troca de língua. Ver `idiomaDa()` em `n8nEntry.ts`.
 *
 * Por que isto existe
 * -------------------
 * O Diego é o consultor do piloto e é o único que recebe uruguaio: nos dois
 * dias de sombra, 9 das 38 decisões dele foram para número +598 — nenhum
 * outro consultor teve um. Em 30 dias foram 76 contatos do Uruguai, e entre
 * o que eles escrevem palavra espanhola aparece 2,4x mais que portuguesa.
 *
 * E o Diego **responde em espanhol**, fluente. O bot não: o prompt é em
 * português e TODA frase aprovada é em português. Ou seja, sem esta trava o
 * bot responderia em português a quem escreveu em espanhol — que é
 * exatamente o tipo de coisa que entrega que não é o Diego falando.
 *
 * Pior que isso: `"Hola, cuánto cuesta?"` **não** casava com a trava de
 * dinheiro (`\bquanto\b` não pega "cuánto"), então a pergunta que o bot
 * nunca pode responder caía na IA em vez de bater na frase fixa. Calar
 * resolve os dois de uma vez, porque nem chega na IA.
 *
 * Para que lado isto erra
 * -----------------------
 * Os dois erros possíveis NÃO custam igual:
 *
 *  · calar um lead que escrevia em português = lead largado até de manhã.
 *    Caro. É o erro que a Elen mais odeia.
 *  · falar com um lead que escrevia em espanhol = o bot responde na língua
 *    errada. Chato, mas o consultor assume de manhã do mesmo jeito.
 *
 * Por isso a regra é ASSIMÉTRICA e exigente: só cala com **sinal espanhol e
 * nenhum sinal português**. Na dúvida, fala. O portunhol da fronteira
 * ("Ti sabe me dizer que data irão entregar os terrenos?", mensagem real de
 * um número +598) tem marca portuguesa e portanto NÃO cala — e está certo:
 * o Diego respondeu essa em português.
 *
 * ⚙️ Isto é classificação por palavra, não IA — determinístico e testável.
 * O DDI não entra na conta de propósito: tem uruguaio que escreve em
 * português e brasileiro que escreve em espanhol. Vale o que a pessoa
 * escreveu, não o número dela.
 *
 * ⚠️ A ARMADILHA QUE CUSTOU A PRIMEIRA VERSÃO DISTO
 * -------------------------------------------------
 * `/\bvocê\b/` **não casa com "você,"**. O `\b` do JavaScript é ASCII: para
 * ele "ê" não é letra, então depois de "você" vem não-letra seguida de
 * não-letra (a vírgula) e a borda não existe. Palavra que TERMINA em acento
 * — `você`, `aqui` não, mas `sí`, `aquí`, `información` sim — perde o `\b`
 * final em silêncio, e o teste passa a dizer que português é espanhol.
 *
 * O conserto é não depender de acento nenhum: as palavras são comparadas com
 * o texto **sem acento** (`semAcento`), e os sinais que SÓ existem por causa
 * do acento (`¿ ¡ ñ ã õ ç`) são olhados no texto original, antes da limpeza.
 */

/** "coração" -> "coracao". Também come o ñ, por isso ele é olhado antes. */
function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Só existe em espanhol, e some se a gente tirar o acento: olhar antes. */
const ESPANHOL_NO_ORIGINAL = /[¿¡ñ]/;

/** Só existe em português, e some se a gente tirar o acento: olhar antes. */
const PORTUGUES_NO_ORIGINAL = /[ãõç]/;

/**
 * Palavras espanholas, já sem acento — comparadas contra o texto sem acento.
 *
 * Nada que as duas línguas dividam. "cuanto"≠"quanto", "precio"≠"preço",
 * "donde"≠"onde" (e `\bonde\b` não casa dentro de "donde", porque o "d" é
 * letra). Fora `aqui`, que depois de tirar o acento vira a mesma palavra dos
 * dois lados — por isso não está aqui.
 */
const SINAIS_ESPANHOL: RegExp[] = [
  /\bhola\b/i,
  /\bbuenas?\b/i,
  /\bbuen(os)?\s+dias?\b/i,
  /\bgracias\b/i,
  /\bcuanto\b/i,
  /\bcuesta\b/i,
  /\bprecio\b/i,
  /\bdonde\b/i,
  /\bqu(iero|isiera)\b/i,
  /\bpuedo\b/i,
  /\busted(es)?\b/i,
  /\bsenor(a|es)?\b/i,
  /\bdiscul(pa|pe)\b/i,
  /\bperdon\b/i,
  /\btambien\b/i,
  /\binformacion\b/i,
  /\bcomo\s+estas?\b/i,
  /\bque\s+tal\b/i,
  /\bme\s+interesa\b/i,
  // ⛔ "por favor" ESTEVE AQUI e custou uma conversa inteira (13/12/2026).
  //
  // Uma lead da região pediu o mapa assim: "...dos terrenos por favor?".
  // Nada ali tem marca portuguesa: sem til, sem ç, sem "você", sem "não".
  // Então bastou o "por favor" para a conta dar ESPANHOL -- e, como
  // `conversaEmEspanhol` olha o histórico inteiro, a conversa ficou em
  // espanhol até o fim: ela seguiu escrevendo em português e recebendo
  // "¿conoces la zona?" no nome do consultor.
  //
  // "Por favor" é exatamente a mesma coisa nas duas línguas. A regra no topo
  // deste arquivo já dizia "nada que as duas línguas dividam" -- esta linha
  // era a única que desobedecia. NÃO RECOLOCAR.
  /\bmanana\b/i,
  /\bentrega\s+inicial\b/i,
  /\bvoy\b/i,
  /\bmuy\b/i,
  /\bmis\b/i,
  /\bhay\b/i,
  /\bpero\b/i,
  /\btiene\b/i,
  /\bhacer\b/i,
  /\bestoy\b/i,
  /\blo\b/i,
  // artigo espanhol seguido de palavra: "la calle", "un terreno", "una foto"
  /\b(el|la|los|las|un|una|unos|unas)\s+[a-z]{3,}/i,
];

/**
 * Palavras portuguesas, já sem acento.
 *
 * Basta UMA para o bot falar: na dúvida ele fala, porque calar um lead
 * brasileiro custa mais do que responder um uruguaio em português.
 */
const SINAIS_PORTUGUES: RegExp[] = [
  /\bvoces?\b/i,
  /\bobrigad[oa]\b/i,
  /\bnao\b/i,
  /\be\b/i, // "é" e o "e" de ligação; em espanhol seria "es" e "y"
  /\bboa\s+(tarde|noite)\b/i,
  /\bbom\s+dia\b/i,
  /\bquanto\b/i,
  /\bpreco\b/i,
  /\bonde\b/i,
  /\bgostaria\b/i,
  /\bvcs?\b/i,
  /\bpra\b/i,
  /\bmuito\b/i,
  /\bja\b/i,
  /\bate\b/i,
  /\bestou\b/i,
  /\btenho\b/i,
  /\bfazer\b/i,
  /\bqueria\b/i,
  /\boi\b/i,
  /\bola\b/i,
  /\bsim\b/i,
  /\bentao\b/i,
];

const algum = (texto: string, lista: RegExp[]) =>
  lista.some((re) => re.test(texto));

/**
 * ⚠️ O FORMULÁRIO DO META É EM PORTUGUÊS — MESMO QUANDO O LEAD É URUGUAIO.
 *
 * O lead que clica no anúncio chega assim:
 *
 *   ¡Hola! Completé el formulario y me gustaría obtener más información…
 *   (linha em branco)
 *   Qual é a sua renda familiar mensal aproximada?: 5 a 10 mil reais
 *   Full name: María Exemplo
 *   Quanto você pode pagar de entrada hoje?: Sem entrada
 *
 * A primeira linha é da pessoa. O resto é formulário, escrito pela Young, em
 * português — e tem "qual", "quanto", "você". Sem cortar isso fora, a conta
 * de sinais dá PORTUGUÊS e o bot responde em português a quem escreveu
 * "¡Hola!".
 *
 * Não é caso raro: **42 das 146 primeiras mensagens de número +598 em 90
 * dias** são formulário do Meta, e **40 dessas 42 trazem "hola"**. É quase um
 * terço do público uruguaio, logo na mensagem em que o bot abre a conversa.
 *
 * Então aqui fica só o que a PESSOA escreveu. O corte é conservador: só
 * acontece quando há marca de formulário, e só se sobrar texto de verdade.
 */
const MARCA_DE_FORMULARIO = /(^|\n)\s*(full name|phone number|email)\s*:|\?\s*:/i;

export function soOQueAPessoaEscreveu(texto: string): string {
  if (!MARCA_DE_FORMULARIO.test(texto)) return texto;
  const emBranco = texto.indexOf("\n\n");
  const corte = emBranco > 0 ? emBranco : texto.indexOf("\n");
  if (corte <= 0) return texto;
  const cabeca = texto.slice(0, corte).trim();
  // Se a pessoa não escreveu nada antes do formulário, vale o texto inteiro:
  // é melhor decidir com o formulário do que decidir com nada.
  return cabeca.length >= 3 ? cabeca : texto;
}

/**
 * A mensagem foi escrita em espanhol?
 *
 * Só devolve `true` com pelo menos uma marca espanhola e NENHUMA portuguesa.
 * Texto vazio, emoji solto ou "ok" devolvem `false` — não há sinal, e sem
 * sinal o bot fala.
 */
export function pareceEspanhol(texto?: string | null): boolean {
  const original = soOQueAPessoaEscreveu((texto ?? "").trim()).trim();
  if (original.length < 3) return false;
  if (PORTUGUES_NO_ORIGINAL.test(original)) return false;
  const limpo = semAcento(original);
  if (algum(limpo, SINAIS_PORTUGUES)) return false;
  return ESPANHOL_NO_ORIGINAL.test(original) || algum(limpo, SINAIS_ESPANHOL);
}

/**
 * A conversa inteira, não só a última mensagem.
 *
 * Se o lead escreveu em espanhol em QUALQUER momento, a conversa é do
 * consultor. Senão o bot entraria no meio de uma conversa em espanhol só
 * porque a última linha foi "ok".
 */
export function conversaEmEspanhol(
  mensagemAtual?: string | null,
  historico: Array<{ de: "cliente" | "consultor"; texto: string }> = [],
): boolean {
  if (pareceEspanhol(mensagemAtual)) return true;
  // Só o que o CLIENTE escreveu conta. O consultor responder em espanhol é
  // justamente o que a gente quer imitar — não é sinal de nada.
  return historico.some((m) => m.de === "cliente" && pareceEspanhol(m.texto));
}

