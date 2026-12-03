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
const ENTRADA = path.join(RAIZ, "src/lib/botPlantao/n8nEntry.ts");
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
  globalName: "BotPlantao",
  platform: "neutral",
  target: "es2020",
  legalComments: "none",
  outfile: SAIDA,
  // Sem isto o global vira o NAMESPACE do módulo, e o objeto cheio fica em
  // BotPlantao.BotPlantao — ou seja, BotPlantao.PERSONAS some. Achado pelo
  // scripts/validar-n8n.mjs antes de ir para o n8n.
  footer: { js: "BotPlantao = BotPlantao.BotPlantao || BotPlantao;" },
});

const corpo = await readFile(SAIDA, "utf8");
const data = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
await writeFile(SAIDA, CABECALHO.replace("__DATA__", `${data} (BRT)`) + corpo, "utf8");

const linhas = corpo.split("\n").length;
console.log(`bloco gerado: ${path.relative(RAIZ, SAIDA)}`);
console.log(`${(corpo.length / 1024).toFixed(1)} KB, ${linhas} linhas`);
console.log("cole no TOPO de um Code node que já existe. Não criar nó novo.");
