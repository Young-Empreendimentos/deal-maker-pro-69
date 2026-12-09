/**
 * Entrada do pacote que vai para o Code node do n8n.
 *
 * ⚠️ Este arquivo existe por causa de um defeito do sandbox do n8n, achado
 * rodando de verdade em 08/12/2026:
 *
 *   **`Object.defineProperty` não faz nada ali dentro — e não reclama.**
 *
 *   Object.defineProperty({}, 'x', { value: 1 })  ->  {}   (sem erro)
 *
 * O esbuild monta os `export` de um módulo ESM INTEIRAMENTE com
 * `Object.defineProperty` (`__export`, `__toCommonJS`, `__copyProps`). Num
 * Code node isso vira um objeto **vazio**, em silêncio. O bloco carregava, o
 * `typeof BotPlantao` dava `"object"`, e toda propriedade era `undefined`.
 *
 * A saída é não ter export nenhum: este arquivo importa o objeto já montado e
 * o pendura no `globalThis` com uma atribuição comum, que funciona. Assim o
 * esbuild não precisa gerar nada de `defineProperty` para expor o pacote.
 *
 * O sensor que prova isso é o `scripts/validar-n8n.mjs`, que passou a rodar os
 * Code nodes num sandbox com `Object.defineProperty` capada igual à do n8n.
 */

import { BotPlantao } from "./n8nEntry";

(globalThis as unknown as Record<string, unknown>).BotPlantao = BotPlantao;
