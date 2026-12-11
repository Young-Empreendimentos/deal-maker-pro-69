/**
 * O nome pelo qual o bot chama o cliente.
 *
 * O nome que chega do WhatsApp é o que a PESSOA escolheu pôr no perfil, não
 * um cadastro. Vem com sobrenome, emoji, enfeite, caixa alta, apelido.
 *
 * Na noite de 10/12/2026 o bot abriu assim, de verdade:
 *
 *     Bom dia Nanda Boeira 😎🌹🌞🌛, tudo bem?
 *
 * Nenhum consultor escreve isso. Ele escreve "Bom dia Nanda". O nome cru é um
 * dos jeitos mais baratos de entregar que do outro lado tem máquina — e
 * entregar isso é o único defeito que o bot não pode ter.
 *
 * Esta função já existia, mas só dentro do `followup.ts`: o bom dia saía
 * certo e a abertura saía errada. Agora é uma fonte só, para os dois.
 */

/**
 * Primeiro nome apresentável, ou `undefined` quando não dá para confiar —
 * e aí o bot cumprimenta sem nome, que é melhor do que cumprimentar errado.
 *
 * Tira emoji e enfeite, pula pedaço que não serve (número, letra solta,
 * pontuação) e devolve o primeiro que presta, com a inicial maiúscula.
 */
export function primeiroNome(nome?: string | null): string | undefined {
  if (!nome) return undefined;
  // Fora tudo que não é letra, espaço, hífen ou apóstrofo: emoji, número,
  // pontuação e enfeite caem aqui. \p{L} precisa da flag u.
  const limpo = String(nome)
    .replace(/[^\p{L}\s'-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!limpo) return undefined;

  for (const pedaco of limpo.split(" ")) {
    const p = pedaco.replace(/^['-]+/, "").replace(/['-]+$/, "");
    // Letra solta não é nome. "Ed" e "Jô" são, então o corte é em 2.
    if (p.length < 2) continue;
    if (/^(sr|sra|dr|dra|seu|dona)$/i.test(p)) continue;
    return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
  }
  return undefined;
}
