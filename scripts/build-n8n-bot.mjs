/**
 * Gera o bloco único de JavaScript do Bot de Plantão para colar num Code node
 * do n8n.
 *
 * Por que existe (regra R8, fonte única e reprodutível): o que roda em produção
 * é GERADO a partir do TypeScript versionado e testado em src/lib/botPlantao/.
 * Nunca se edita o bloco direto no n8n — mexe no TS, roda `npm test`, gera de
 * novo e cola. É a mesma regra do build-escada.js do bot do financeiro.
 *
 *   node scripts/build-n8n-bot.mjs
 *
 * Saída: dist-n8n/bot-plantao.js
 */

import { build } from "esbuild";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";

const RAIZ = path.resolve(import.meta.dirname, "..");
const ENTRADA = path.join(RAIZ, "src/lib/botPlantao/n8nGlobal.ts");
const SAIDA_DIR = path.join(RAIZ, "dist-n8n");
const SAIDA = path.join(SAIDA_DIR, "bot-plantao.js");

const CABECALHO = `/* ============================================================
 * BOT DE PLANTÃO — bloco gerado. NÃO EDITAR AQUI.
 *
 * Fonte: src/lib/botPlantao/  (TypeScript, com testes no vitest)
 * Gerado por: node scripts/build-n8n-bot.mjs
 * Gerado em: __DATA__
 *
 * Como usar no n8n: cole este bloco no TOPO de um Code node que JÁ EXISTE.
 * Não criar nó novo (ver incidente 01/09/2026 no bot do financeiro).
 * Depois do bloco, use:
 *
 *   const d = BotPlantao.decidir({
 *     consultora: "diego",
 *     mensagemDoLead: $json.mensagem,
 *     nomeCliente: $json.nome,
 *     consultoraJaRespondeu: $json.ja_respondeu,
 *     mensagensJaEnviadas: $json.enviadas || 0,
 *   });
 *   return [{ json: d }];
 *
 * d.acao = "calar" | "enviar"
 * d.mensagens  -> array de textos já validados
 * d.atrasoSeg  -> quanto esperar antes de enviar (2 a 8 min)
 * ============================================================ */
`;

await mkdir(SAIDA_DIR, { recursive: true });

await build({
  entryPoints: [ENTRADA],
  bundle: true,
  format: "iife",
  // ⛔ SEM globalName, e a entrada (n8nGlobal.ts) não exporta nada.
  //
  // Com export, o esbuild monta a saída com `Object.defineProperty`
  // (__export / __toCommonJS). E no sandbox do Code node do n8n essa
  // função NÃO FAZ NADA e não reclama — conferido ao vivo em 08/12/2026.
  // Resultado: o bloco carregava, `typeof BotPlantao` dava 'object', e
  // todas as propriedades eram undefined. O bot nunca teria funcionado.
  //
  // Sem export, o esbuild só concatena e a entrada pendura o objeto no
  // globalThis com uma atribuição comum, que funciona lá dentro.
  platform: "neutral",
  target: "es2020",
  legalComments: "none",
  outfile: SAIDA,
  // A trava: se o bloco não carregar, o nó MORRE na hora, com nome. Esta
  // falha já foi silenciosa uma vez; não vai ser de novo.
  footer: {
    js: [
      "var BotPlantao = globalThis.BotPlantao;",
      "if (!BotPlantao || !BotPlantao.PERSONA_POR_INBOX) {",
      "  throw new Error('BOT DE PLANTAO: o bloco gerado nao carregou " +
        "(BotPlantao vazio). Gere de novo com npm run bot:build.');",
      "}",
    ].join("\n"),
  },
});

const corpo = await readFile(SAIDA, "utf8");
const data = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
await writeFile(SAIDA, CABECALHO.replace("__DATA__", `${data} (BRT)`) + corpo, "utf8");

const linhas = corpo.split("\n").length;
console.log(`bloco gerado: ${path.relative(RAIZ, SAIDA)}`);
console.log(`${(corpo.length / 1024).toFixed(1)} KB, ${linhas} linhas`);
console.log("cole no TOPO de um Code node que já existe. Não criar nó novo.");
