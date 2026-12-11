/**
 * O bot não repete o que já disse.
 *
 * ✅ Elen (11/12/2026): *"não gostei da forma que falou com a cliente,
 * duplicado, dava para ver que era um robô"*.
 *
 * Na primeira conversa de verdade (10/12) ele repetiu duas vezes:
 *
 *  - 20h13 *"Vou te responder certinho amanhã, combinado?"* → a cliente
 *    respondeu "Ok." → 20h15 **a mesma frase, palavra por palavra**;
 *  - 20h06 *"já visitou o loteamento ou conhece a localização?"* → ela
 *    respondeu "Ainda ñ" → 20h08 *"Já conhece o Morada da Coxilha?"*.
 *
 * Gente não faz isso. É o jeito mais rápido de entregar que do outro lado
 * tem máquina — e entregar isso é o único defeito que o bot não pode ter.
 *
 * ## Duas correções, não uma
 *
 * A **causa** era cegueira: produção mandava para a IA uma linha só, a
 * última mensagem do lead. Ela não lembrava de nada porque não enxergava
 * nada. Isso se conserta no banco (`bot_plantao_estado` agora devolve a
 * conversa) e no prompt.
 *
 * Este arquivo é a **trava** depois disso: mesmo enxergando, a IA pode
 * repetir, e aí a repetição não sai. Guia ✨ reduz; sensor ⚙️ garante.
 *
 * ## O que esta trava pega, e o que não pega
 *
 * Pega **texto parecido**: igual, quase igual, ou dizendo a mesma coisa com
 * outras palavras. Mede por palavras em comum, sem IA e sem adivinhação.
 *
 * **Não** pega a segunda repetição do caso real — "já visitou o loteamento
 * ou conhece a localização?" e "Já conhece o Morada da Coxilha?" quase não
 * têm palavra em comum. Essa é do histórico e do prompt, não daqui. Fingir
 * que esta trava resolve as duas seria mentir sobre o que ela faz.
 */

/** Palavras curtas e de ligação não contam para a semelhança. */
const VAZIAS = new Set([
  "a", "o", "as", "os", "um", "uma", "de", "da", "do", "das", "dos", "em",
  "no", "na", "nos", "nas", "e", "ou", "que", "se", "por", "para", "pra",
  "com", "sem", "ao", "aos", "the", "voce", "vc", "tu", "eu", "me", "te",
  "ja", "mais", "muito", "bem", "ta", "la", "ai", "pro", "pela", "pelo",
]);

function palavras(texto: string): Set<string> {
  const limpo = texto
    .normalize("NFD")
    // \p{M} = marca de acento, escrito assim de propósito: ver `remetente.ts`.
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ");
  const fora = new Set<string>();
  for (const p of limpo.split(/\s+/)) {
    if (p.length > 2 && !VAZIAS.has(p)) fora.add(p);
  }
  return fora;
}

/**
 * Quanto duas frases se parecem, de 0 a 1 (palavras em comum sobre o total).
 *
 * Duas frases sem nenhuma palavra de conteúdo dão 1 se o texto cru for
 * idêntico — senão "Ok." e "Sim." pareceriam diferentes por não terem
 * palavra nenhuma que conte.
 */
export function semelhanca(a: string, b: string): number {
  const na = a.trim().toLowerCase();
  const nb = b.trim().toLowerCase();
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const pa = palavras(a);
  const pb = palavras(b);
  if (pa.size === 0 || pb.size === 0) return 0;
  let comuns = 0;
  for (const p of pa) if (pb.has(p)) comuns++;
  return comuns / (pa.size + pb.size - comuns);
}

/**
 * Acima disto é repetição. 0.6 = a maioria das palavras de conteúdo é a
 * mesma; abaixo disso são frases diferentes que por acaso dividem um termo
 * ("loteamento", "visita") — e essas têm que poder sair.
 */
export const LIMITE_SEMELHANCA = 0.6;

export interface LinhaDaConversa {
  de: "cliente" | "consultor";
  texto: string;
}

/**
 * Tira do que a IA escreveu tudo que repete algo que o bot já disse nesta
 * conversa — ou que repete outra mensagem do próprio lote.
 *
 * Só o que SAIU conta como "já disse": o que o cliente escreveu pode (e
 * muitas vezes deve) ser repetido de volta.
 */
export function tirarRepetidas(
  candidatas: string[],
  historico: LinhaDaConversa[] = [],
): { mensagens: string[]; cortadas: string[] } {
  const jaDitas = historico.filter((h) => h.de === "consultor").map((h) => h.texto);
  const mensagens: string[] = [];
  const cortadas: string[] = [];
  for (const c of candidatas) {
    const contra = [...jaDitas, ...mensagens];
    const repete = contra.some((anterior) => semelhanca(c, anterior) >= LIMITE_SEMELHANCA);
    if (repete) cortadas.push(c);
    else mensagens.push(c);
  }
  return { mensagens, cortadas };
}
