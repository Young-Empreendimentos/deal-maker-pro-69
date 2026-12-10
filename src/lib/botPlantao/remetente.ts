/**
 * Quem está do outro lado NÃO é sempre um cliente.
 *
 * ⛔ Achado em 10/12/2026, olhando a noite de 09→10/12 antes de alargar o bot
 * para as outras consultoras. Nas caixas de vendas escrevem, além dos leads:
 *
 *   | quem                              | caixa      | o que manda                     |
 *   |-----------------------------------|------------|---------------------------------|
 *   | EvolutionAPI                      | 17         | "🚀 Conectado com sucesso!"      |
 *   | Young Marketing                   | 3 e 5      | "🔔 Novo lead — Erico Verissimo" |
 *   | Financeiro - Young Empreendimentos| **11**     | "Valores em atraso: Lote 257…"  |
 *   | Comercial Livramento / Cruz / Bagé| 3, 11, 15  | conversa entre as lojas         |
 *
 * Repara na terceira linha: a caixa 11 é a do **Diego**, que já está no ar. Na
 * noite de 09→10/12 o bot ficou quieto com todos eles, mas pelo motivo ERRADO
 * — "a consultora já atende este contato", que é acidente: esses números têm
 * muita conversa antiga. Num número interno novo o acidente não segura, e o
 * bot responderia "boa noite, tudo bem?" para um aviso de sistema.
 *
 * ⚖️ Esta trava **falha calando**, nunca falando. Se ela errar, o preço é um
 * lead sem resposta automática — que é o que já acontecia ontem. O preço do
 * contrário é o bot cumprimentando um robô na frente da consultora.
 */

/** Tira acento e caixa, para comparar nome escrito de qualquer jeito. */
function simples(texto: string): string {
  return texto
    .normalize("NFD")
    // \p{M} = marca de acento. Escrito assim, e não como intervalo
    // ̀-ͯ: um \u escrito por heredoc vira o caractere invisível de
    // verdade dentro do arquivo, e ninguém mais enxerga o que está ali.
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

/**
 * Nomes de remetente que NÃO são cliente, vistos de verdade nas caixas de
 * vendas (consulta de 30 dias em 10/12/2026). Comparados por "contém",
 * já sem acento e em minúscula.
 */
export const NOMES_DE_SISTEMA = [
  "evolutionapi",
  "young marketing",
  "young empreendimentos",
  "financeiro - young",
];

/**
 * Começo de nome das linhas da própria Young ("Comercial Livramento",
 * "Comercial Cruz", "Comercial Young Bagé"). Nenhum lead se chama assim.
 */
const COMECOS_DE_SISTEMA = ["comercial "];

/**
 * Marcas no texto das mensagens automáticas. Servem de rede: se amanhã o
 * robô trocar de nome, o texto continua entregando.
 */
const TEXTOS_DE_SISTEMA = [
  /^\s*🚀/u,
  /^\s*🔔/u,
  /\bconectado com sucesso\b/i,
  /\bnovo lead\b\s*[—-]/i,
  /\bvalores em atraso\b/i,
];

/**
 * Verdadeiro quando quem escreveu é robô ou linha interna da Young, e não um
 * cliente. Decide pelo NOME e, como rede, pelo TEXTO.
 */
export function ehRemetenteDeSistema(
  nome?: string | null,
  texto?: string | null,
): boolean {
  const n = simples(String(nome || ""));
  if (n) {
    if (NOMES_DE_SISTEMA.some((alvo) => n.includes(alvo))) return true;
    if (COMECOS_DE_SISTEMA.some((alvo) => n.startsWith(alvo))) return true;
    // "Fulana Young", "Young Bagé": Young como palavra no nome. As linhas
    // internas da casa se cadastram assim no WhatsApp; lead nenhum.
    if (/(^|\s)young(\s|$)/.test(n)) return true;
  }
  const t = String(texto || "");
  if (t && TEXTOS_DE_SISTEMA.some((re) => re.test(t))) return true;
  return false;
}
