/**
 * Confere os fluxos gerados ANTES de alguém importar no n8n.
 *
 *   node scripts/validar-n8n.mjs
 *
 * Por que existe: em 01/09/2026 um Code node com parâmetro inválido derrubou o
 * ramo inteiro do bot do financeiro, em silêncio — "Could not get parameter
 * jsCode". O nó estourava antes da primeira linha. Este script pega isso aqui,
 * não lá.
 *
 * Confere:
 *  1. o JSON abre;
 *  2. todo Code node tem `jsCode` e NÃO tem `mode` (o `mode` inválido foi a
 *     causa raiz do incidente);
 *  3. todo `jsCode` COMPILA;
 *  4. toda ligação aponta para um nó que existe, e não há nome repetido;
 *  5. o "Normalizar entrada" roda com um payload real do Chatwoot e acerta;
 *  6. o modo sombra está ligado.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";

const RAIZ = path.resolve(import.meta.dirname, "..");

/**
 * Quem está no ar, lido do BLOCO GERADO — não escrito à mão aqui.
 *
 * Antes isto era `const NO_AR = ["diego"]` cravado no validador. No dia em
 * que a lista mudou (10/12/2026) o sensor acusou cinco falhas que não eram
 * falhas: ele estava guardando a lista velha, não o fluxo. Sensor que repete
 * o valor em vez de ler a fonte vira alarme falso.
 */
const NO_AR = await (async () => {
  const bloco = await readFile(path.join(RAIZ, "dist-n8n/bot-plantao.js"), "utf8");
  const ctx = vm.createContext({ console });
  vm.runInContext(bloco, ctx);
  return ctx.BotPlantao.NO_AR;
})();

const ARQUIVOS = [
  "workflow-fase1-sem-ia.json",
  "workflow-fase2-com-ia.json",
  "workflow-outbound-lead-novo.json",
  "workflow-followup-manha.json",
];

/** Uma linha de crm.bot_plantao_leads_novos(). */
// Quem o bot atendeu durante o plantao e nao respondeu (follow-up da manha).
const PENDENTE = {
  telefone: "5553999887766",
  consultora: "diego",
  nome_cliente: "Marcos Silva",
  conversation_id: 4321,
  minutos_desde_ultima_do_bot: 600,
  lead_respondeu: false,
  ja_mandou_bom_dia: false,
};
const LEAD_DA_FILA = {
  deal_id: "11111111-2222-3333-4444-555555555555",
  telefone: "5553999112233",
  nome_cliente: "Jeferson",
  inbox_id: 11, // Diego
  empreendimento: "Morada",
  minutos_desde_cadastro: 4,
};

let falhas = 0;
const erro = (m) => { console.error(`   ✗ ${m}`); falhas++; };
const ok = (m) => console.log(`   ✓ ${m}`);

/** Payload de verdade do webhook do Chatwoot (message_created). */
const PAYLOAD_CHATWOOT = {
  event: "message_created",
  message_type: "incoming",
  content:
    "Olá, vi seu anúncio sobre a entrada e parcela, como funciona?\n\nTerrenos à venda\n🏡Terrenos disponíveis no Morada!\nhttps://fb.me/baJzvQa2V",
  private: false,
  conversation: { id: 1877 },
  inbox: { id: 11 }, // Diego
  sender: { name: "Jeferson", phone_number: "+5553999112233" },
  content_attributes: { external_ad_reply: { title: "Terrenos à venda" } },
};

const CASOS_IGNORAR = [
  ["nota interna", { ...PAYLOAD_CHATWOOT, private: true }],
  ["mensagem de saída", { ...PAYLOAD_CHATWOOT, message_type: "outgoing" }],
  ["caixa do Financeiro", { ...PAYLOAD_CHATWOOT, inbox: { id: 6 } }],
  ["caixa do Licenciamento", { ...PAYLOAD_CHATWOOT, inbox: { id: 7 } }],
  ["mensagem vazia", { ...PAYLOAD_CHATWOOT, content: "   " }],
  // 🤖 Remetentes de sistema, vistos de verdade nas caixas de vendas em
  // 10/12/2026. O EvolutionAPI cai na caixa 17, da Luciane; o aviso do
  // Young Marketing na 3 e na 5; o do Financeiro cai na 11, a do DIEGO.
  [
    "robô da Evolution",
    { ...PAYLOAD_CHATWOOT, content: "🚀 Conectado com sucesso!",
      sender: { ...PAYLOAD_CHATWOOT.sender, name: "EvolutionAPI" } },
  ],
  [
    "aviso do Young Marketing",
    { ...PAYLOAD_CHATWOOT, content: "🔔 Novo lead — Erico Verissimo",
      sender: { ...PAYLOAD_CHATWOOT.sender, name: "Young Marketing" } },
  ],
  [
    "cobrança do Financeiro na caixa do Diego",
    { ...PAYLOAD_CHATWOOT, content: "Olá! 👋 Valores em atraso: Lote 257",
      sender: { ...PAYLOAD_CHATWOOT.sender, name: "Financeiro - Young Empreendimentos" } },
  ],
  [
    "outra linha da Young escrevendo na caixa",
    { ...PAYLOAD_CHATWOOT, content: "apagou porque?",
      sender: { ...PAYLOAD_CHATWOOT.sender, name: "Comercial Livramento" } },
  ],
  [
    "robô que trocou de nome, mas o texto entrega",
    { ...PAYLOAD_CHATWOOT, content: "🚀 Conectado com sucesso!",
      sender: { ...PAYLOAD_CHATWOOT.sender, name: "Instancia 4" } },
  ],
];

/**
 * Roda um jsCode como o n8n roda, com $json / $ / $env fingidos.
 *
 * `agora` congela o relógio: o bot só fala fora do expediente, então rodar
 * esta conferência às 9h da manhã daria "calar" e pareceria defeito.
 */
/* ------------------------------------------------------------------ *
 * ⚠️ O SANDBOX DO n8n NÃO É O NODE.
 *
 * Conferido ao vivo no n8n dela em 08/12/2026, rodando um nó de
 * diagnóstico: `Object.defineProperty` existe, é `function`, **não faz
 * nada e não reclama**:
 *
 *   Object.defineProperty({}, 'x', { value: 1 })  ->  {}   sem erro
 *
 * O esbuild monta os `export` de um módulo ESM inteiramente com ela
 * (__export / __toCommonJS). Resultado: o bloco do bot carregava, o
 * `typeof BotPlantao` dava 'object', e TODA propriedade era undefined.
 * O erro que apareceu foi `Cannot read properties of undefined` — mil
 * linhas depois da causa.
 *
 * Esta conferência rodava num vm limpo do Node e passava. Por isso ela
 * agora capa a `defineProperty` igual: o que passa aqui, passa lá.
 * ------------------------------------------------------------------ */
function objetoDoN8n() {
  const falso = Object.create(Object);
  // as únicas que o n8n capa; o resto fica igual
  falso.defineProperty = (alvo) => alvo;
  falso.defineProperties = (alvo) => alvo;
  return falso;
}

/** Le "modoSombra: true" / "ensaio: false" sem regex. */
function valorDe(linha, chave) {
  const i = linha.indexOf(chave);
  if (i < 0) return null;
  const resto = linha.slice(i + chave.length).trim();
  if (resto.indexOf("true") === 0) return "true";
  if (resto.indexOf("false") === 0) return "false";
  return null;
}

function rodarCodeNode(jsCode, { json, itens, porNo = {}, env = {}, agora }) {
  const RelogioReal = Date;
  const Congelado = agora
    ? new Proxy(RelogioReal, {
        construct: (alvo, args) =>
          args.length === 0 ? new alvo(agora) : new alvo(...args),
        get: (alvo, prop) =>
          prop === "now" ? () => new RelogioReal(agora).getTime() : alvo[prop],
      })
    : RelogioReal;

  const ctx = vm.createContext({
    console,
    Object: objetoDoN8n(),
    Date: Congelado,
    $json: json,
    $env: env,
    // O $input e o que entrega a RODADA INTEIRA ao no. Sem ele aqui,
    // um no que percorre $input.all() passava na conferencia sem nunca
    // ter visto mais de um item — que e justamente o caso que quebrava.
    $input: (() => {
      const entrada = itens ?? [{ json }];
      return {
        all: () => entrada,
        first: () => entrada[0],
        last: () => entrada[entrada.length - 1],
        item: entrada[0],
      };
    })(),
    // Um no pode pedir a RODADA INTEIRA de outro no ($('X').all()), e nao
    // so a primeira linha: e o que a trava de ultima hora faz para casar
    // cada resposta do banco com a sua mensagem. Entao porNo aceita tanto
    // um json solto (vira um item) quanto uma lista de itens pronta.
    $: (nome) => {
      const v = porNo[nome];
      const lista = Array.isArray(v) ? v : [{ json: v ?? {} }];
      return { first: () => lista[0], all: () => lista, item: lista[0] };
    },
  });
  return vm.runInContext(`(function(){\n${jsCode}\n})()`, ctx, { timeout: 5000 });
}

/** Quinta, 03/12/2026, 20h BRT — dentro da janela do bot. */
const NOITE = "2026-12-03T23:00:00Z";

for (const arquivo of ARQUIVOS) {
  console.log(`\n== ${arquivo}`);
  const caminho = path.join(RAIZ, "dist-n8n", arquivo);

  let wf;
  try {
    wf = JSON.parse(await readFile(caminho, "utf8"));
    ok(`JSON abre (${wf.nodes.length} nós)`);
  } catch (e) {
    erro(`JSON não abre: ${e.message}`);
    continue;
  }

  // nomes únicos
  const nomes = wf.nodes.map((n) => n.name);
  const repetidos = nomes.filter((n, i) => nomes.indexOf(n) !== i);
  if (repetidos.length) erro(`nome de nó repetido: ${[...new Set(repetidos)].join(", ")}`);
  else ok("nenhum nome de nó repetido");

  // ligações apontam para nós que existem
  let ligacoesRuins = 0;
  for (const [de, saidas] of Object.entries(wf.connections)) {
    if (!nomes.includes(de)) { erro(`ligação sai de nó inexistente: ${de}`); ligacoesRuins++; }
    for (const grupo of saidas.main ?? []) {
      for (const l of grupo) {
        if (!nomes.includes(l.node)) { erro(`ligação vai para nó inexistente: ${l.node}`); ligacoesRuins++; }
      }
    }
  }
  if (!ligacoesRuins) ok("todas as ligações apontam para nós existentes");

  const estados = { sombra: new Set(), ensaio: new Set() };
  /* ------------------------------------------------------------------ *
   * ⚠️ NENHUM NÓ PODE CRAVAR O INTERRUPTOR.
   *
   * Pego em 08/12/2026, na hora de soltar o bot: o nó "Decidir bom dia"
   * tinha `modoSombra: true` escrito à mão, enquanto os outros três liam
   * a constante do gerador. Desligar a sombra não o alcançava: ele
   * decidiria, gravaria "sombra" no log e NÃO MANDARIA NADA — para
   * sempre, com o fluxo verde. Nunca apareceu porque o bom dia nunca
   * rodou numa manhã de verdade.
   *
   * A sombra e o ensaio têm UMA fonte só: as constantes do build.
   * ------------------------------------------------------------------ */
  for (const n of wf.nodes.filter((x) => typeof x.parameters?.jsCode === "string")) {
    const js = n.parameters.jsCode;
    // Sem contrabarra de proposito: ela ja se perdeu tres vezes hoje no
    // caminho ate o disco, e um regex quebrado aqui derruba a conferencia.
    const QUEBRA = String.fromCharCode(10);
    const linhas = js.split(QUEBRA).filter((l) => l.indexOf("modoSombra:") >= 0 || l.indexOf("ensaio:") >= 0);
    // Depois do build as duas formas viram literais, entao nao da para
    // distinguir pelo texto. O que da para exigir e COERENCIA: todos os
    // nos do mesmo fluxo tem que dizer a mesma coisa.
    for (const l of linhas) {
      const sombra = valorDe(l, "modoSombra:");
      const ens = valorDe(l, "ensaio:");
      if (sombra) estados.sombra.add(sombra + " @ " + n.name);
      if (ens) estados.ensaio.add(ens + " @ " + n.name);
    }
  }
  {
    const valores = (set) => new Set([...set].map((x) => x.split(" @ ")[0]));
    const vs = valores(estados.sombra);
    const ve = valores(estados.ensaio);
    (vs.size <= 1 ? ok : erro)(
      "a sombra é a mesma em todos os nós: " + [...estados.sombra].join(" | "),
    );
    (ve.size <= 1 ? ok : erro)(
      "o ensaio é o mesmo em todos os nós: " + [...estados.ensaio].join(" | "),
    );
  }

  // nós alcançáveis a partir do webhook
  const inicio = wf.nodes.find(
    (n) =>
      n.type === "n8n-nodes-base.webhook" ||
      n.type === "n8n-nodes-base.scheduleTrigger",
  );
  if (!inicio) erro("não achei nó de gatilho (webhook ou agendador)");
  else {
    const vistos = new Set([inicio.name]);
    const fila = [inicio.name];
    while (fila.length) {
      const atual = fila.shift();
      for (const grupo of wf.connections[atual]?.main ?? []) {
        for (const l of grupo) if (!vistos.has(l.node)) { vistos.add(l.node); fila.push(l.node); }
      }
    }
    const soltos = nomes.filter((n) => !vistos.has(n));
    if (soltos.length) erro(`nó solto, nunca executa: ${soltos.join(", ")}`);
    else ok(`todos os nós são alcançáveis a partir de "${inicio.name}"`);
  }

  // --- o laço de 1 em 1 no caminho do envio --------------------------
  // Com a decisão atendendo TODOS os leads da rodada (✅ Elen, 08/12/2026:
  // *"todos"*), o nó Wait viraria RAJADA: ele dorme UMA vez para o lote
  // inteiro, lendo a expressão do primeiro item. Quem segura é o
  // splitInBatches de 1. Se ele sumir, ou se o envio não voltar para ele,
  // o bot manda tudo no mesmo segundo — a cara de robô que ele existe
  // para não ter.
  const noEnvio = wf.nodes.find((n) => n.name.startsWith("Enviar pel"));
  const laco = wf.nodes.find((n) => n.type === "n8n-nodes-base.splitInBatches");
  if (!noEnvio) erro("não achei o nó de envio");
  else if (!laco) erro("caminho do envio sem laço de 1 em 1 — vira rajada");
  else {
    (laco.parameters?.batchSize === 1 ? ok : erro)(
      `laço "${laco.name}": 1 por vez (batchSize ${laco.parameters?.batchSize})`,
    );
    const porLoop = ((wf.connections[laco.name]?.main ?? [])[1] ?? []).map((l) => l.node);
    (porLoop.length === 1 ? ok : erro)(
      `laço sai pela saída "loop" para: ${porLoop.join(", ") || "NINGUÉM"}`,
    );
    const volta = ((wf.connections[noEnvio.name]?.main ?? [])[0] ?? []).map((l) => l.node);
    (volta.includes(laco.name) ? ok : erro)(
      `depois de enviar volta para o laço (foi para: ${volta.join(", ") || "ninguém"})`,
    );
  }

  // --- o log sai da DECISÃO, nunca do envio --------------------------
  // Depois do envio o item em mãos é a RESPOSTA da API, não a decisão: a
  // linha ia quase toda nula e `enviou` sempre false. E duas fontes no
  // mesmo nó gravam a mesma decisão duas vezes.
  if (wf.nodes.some((n) => n.name === "Montar registro")) {
    const fontes = Object.entries(wf.connections)
      .filter(([, s]) =>
        (s.main ?? []).some((g) => g.some((l) => l.node === "Montar registro")),
      )
      .map(([de]) => de);
    const peloEnvio = fontes.filter((n) => n.startsWith("Enviar pel"));
    (peloEnvio.length === 0 ? ok : erro)(
      peloEnvio.length
        ? `log alimentado pelo envio (${peloEnvio.join(", ")}) — isso entrega a resposta da API`
        : `log alimentado pela decisão: ${fontes.join(", ")}`,
    );
    (fontes.length === 1 ? ok : erro)(
      `log tem uma fonte só (são ${fontes.length}) — senão a decisão grava repetido`,
    );
  }

  // Code nodes: sem `mode`, e compilam
  const codeNodes = wf.nodes.filter((n) => n.type === "n8n-nodes-base.code");
  for (const n of codeNodes) {
    if ("mode" in (n.parameters ?? {})) {
      erro(`"${n.name}" tem a chave 'mode' — foi isso que quebrou o bot em 01/09`);
    }
    if (typeof n.parameters?.jsCode !== "string" || !n.parameters.jsCode.trim()) {
      erro(`"${n.name}" está sem jsCode`);
      continue;
    }
    try {
      new vm.Script(`(function(){\n${n.parameters.jsCode}\n})`);
    } catch (e) {
      erro(`"${n.name}" NÃO COMPILA: ${e.message}`);
    }
  }
  ok(`${codeNodes.length} Code nodes compilam, nenhum com 'mode'`);

  // ⚠️ O $env está BLOQUEADO na instância dela ("access to env vars
  // denied") e Variables é plano pago. Se voltar $env para o JSON, o
  // fluxo inteiro morre no primeiro nó. Quem guarda segredo é a
  // credencial do n8n — e ela precisa estar apontada em TODO nó HTTP.
  {
    const cru = JSON.stringify(wf);
    (!cru.includes("$env") ? ok : erro)(
      "nenhum $env no fluxo (a instância dela bloqueia)",
    );
    const https = wf.nodes.filter((n) => n.type === "n8n-nodes-base.httpRequest");
    for (const n of https) {
      const c = Object.values(n.credentials || {})[0];
      const tipo = n.parameters?.nodeCredentialType || n.parameters?.genericAuthType;
      (c && c.id && c.name && tipo ? ok : erro)(
        `${n.name}: credencial ${c ? `${c.name} (${tipo})` : "FALTANDO"}`,
      );
    }
    // ⚠️ As funções e a tabela do bot vivem no schema `crm`, NÃO no
    // `public`. Sem o Content-Profile o PostgREST devolve PGRST202, o
    // fluxo lê como "ninguém na fila" e termina VERDE sem falar com
    // ninguém — calado e errado. Pego ao vivo no n8n dela em 08/12/2026.
    for (const n of https.filter((n) => /supabase.co/.test(String(n.parameters?.url || "")))) {
      const cab = n.parameters?.headerParameters?.parameters || [];
        const perfil = cab.find((p) => p.name === "Content-Profile");
        (perfil?.value === "crm" ? ok : erro)(
          `${n.name}: Content-Profile ${perfil ? perfil.value : "FALTANDO (vai cair no schema public)"}`,
      );
    }

    // ⚠️ Gravar no log NAO pode engolir erro. Ele e o ultimo no: se o
    // INSERT for recusado (ex.: not-null), a execucao TEM que ficar
    // vermelha. Com neverError o fluxo terminava verde e o log vazio.
    for (const n of https.filter((n) => n.name === "Gravar no log")) {
      const engole = JSON.stringify(n.parameters?.options || {}).includes("neverError");
      (!engole ? ok : erro)(
        engole
          ? `${n.name}: neverError LIGADO — falha de gravacao fica invisivel`
          : `${n.name}: falha de gravacao aparece`,
      );
    }

    // E segredo nenhum pode ter vazado para dentro do JSON.
    const vazou = cru.match(/sb_secret_[A-Za-z0-9_-]+|AIza[A-Za-z0-9_-]{10,}/);
    (!vazou ? ok : erro)(
      vazou ? "SEGREDO DENTRO DO JSON GERADO" : "nenhum segredo no JSON gerado",
    );
  }


  // --- os dois fluxos de horário: banco ruim não pode virar envio ---
  // Aqui a guarda é o .filter(l => l && l.telefone && ...): resposta de erro do
  // PostgREST não tem telefone, então vira ZERO item e nada é enviado. Isto
  // prova que continua assim.
  const escolher = codeNodes.find(
    (n) => n.name === "Escolher pendente" || n.name === "Escolher lead",
  );
  if (escolher) {
    const respostasRuins = [
      ["erro do PostgREST", { code: "PGRST202", message: "not found" }],
      ["corpo vazio", {}],
      ["array vazio", []],
      ["texto solto", "Internal Server Error"],
      ["linha sem telefone", [{ consultora: "diego", inbox_id: 11 }]],
    ];
    for (const [nome, resposta] of respostasRuins) {
      try {
        const r = rodarCodeNode(escolher.parameters.jsCode, { json: resposta });
        const qtd = Array.isArray(r) ? r.length : 1;
        (qtd === 0 ? ok : erro)(
          `banco devolveu ${nome} -> ${qtd === 0 ? "ninguém na fila" : `${qtd} ITEM(S) (falha aberta!)`}`,
        );
      } catch (e) {
        ok(`banco devolveu ${nome} -> nó estourou, nada enviado`);
      }
    }

    // ⚠️ E o contrário: a fila inteira tem de passar. O nó HTTP entrega UM
    // ITEM POR LINHA quando o banco devolve um array — lendo `$json` este nó
    // via só o PRIMEIRO, e os outros sumiam calados. Era AQUI que os leads
    // da rodada morriam, um nó antes de qualquer decisão.
    const fila = [1, 2, 3, 4, 5].map((i) => ({
      ...LEAD_DA_FILA,
      ...PENDENTE,
      telefone: "555399900000" + i,
    }));
    for (const [forma, itens] of [
      ["um item por linha (o jeito do nó HTTP)", fila.map((l) => ({ json: l }))],
      ["tudo num item só", [{ json: fila }]],
      ["embrulhado em .leads", [{ json: { leads: fila } }]],
    ]) {
      try {
        const r = rodarCodeNode(escolher.parameters.jsCode, { itens });
        (r.length === 5 ? ok : erro)(
          `fila de 5, ${forma} -> ${r.length} itens`,
        );
      } catch (e) {
        erro(`fila de 5, ${forma} -> estourou: ${e.message}`);
      }
    }
  }

  // --- SENSOR: nó que recebe a rodada não pode perder item ----------
  // ✅ Elen (08/12/2026): *"todos"*. Estes nós rodam em "Run Once for All
  // Items": quem lê `$json` enxerga só o PRIMEIRO item e os outros somem
  // calados, sem log e sem erro — fluxo verde. Aqui entram VÁRIOS itens
  // de propósito, e o que sai tem de bater.
  const DECISAO = (extra) => ({
    telefone: "5553999000000", consultora: "diego", acao: "enviar",
    enviar: false, origem: "abertura", modoSombra: true, atrasoSeg: 300,
    instancia: "Diego", mensagens: ["oi", "tudo bem?"], atrasosEntreSeg: [7],
    ...extra,
  });
  const registro = codeNodes.find((n) => n.name === "Montar registro");
  if (registro) {
    const entra = [1, 2, 3].map((i) => ({ json: DECISAO({ telefone: "555399900000" + i }) }));
    try {
      const sai = rodarCodeNode(registro.parameters.jsCode, { itens: entra });
      (sai.length === 3 ? ok : erro)(`"Montar registro": 3 decisões -> ${sai.length} linhas`);
      const fones = sai.map((i) => i.json.telefone);
      (new Set(fones).size === 3 ? ok : erro)(`  uma linha por lead: ${fones.join(", ")}`);
      (sai.every((i) => i.json.modo_sombra === true) ? ok : erro)(
        "  todas as linhas marcam a sombra",
      );
    } catch (e) {
      erro(`"Montar registro" estourou com 3 itens: ${e.message}`);
    }
  }
  const separar = codeNodes.find((n) => n.name === "Separar mensagens");
  if (separar) {
    const entra = [
      { json: DECISAO({ telefone: "5553999000001", conversationId: 77 }) },
      { json: DECISAO({ telefone: "5553999000002", conversationId: 88 }) },
    ];
    try {
      const sai = rodarCodeNode(separar.parameters.jsCode, { itens: entra });
      (sai.length === 4 ? ok : erro)(`"Separar mensagens": 2 leads x 2 msgs -> ${sai.length} itens`);
      // O nó de envio monta a URL com estes dois. Sem eles a URL da
      // Evolution sai com "undefined" no lugar da instância. O caminho do
      // envio nunca tinha rodado de verdade, então ninguém tinha visto.
      const faltando = sai.filter((i) => !i.json.telefone || !i.json.instancia);
      (faltando.length === 0 ? ok : erro)(
        `  cada mensagem leva telefone e instância (${faltando.length} sem)`,
      );
      // A MARCA INVISIVEL que diz 'quem falou aqui foi o bot'.
      //
      // Quem a le e a chatwoot-webhook, para NAO criar a tarefa
      // "Atendimento WhatsApp" no nome do consultor. O atributo
      // content_attributes.bot_plantao so existe no caminho do Chatwoot;
      // a abertura e o bom dia saem pela Evolution e chegam sem atributo
      // nenhum. Sem a marca, toda abertura vira tarefa falsa.
      //
      // Conferido aqui, e nao no motor, de proposito: quem monta o 'texto'
      // que sai no ar e este no, nao o motor.
      const MARCA = String.fromCharCode(8203);
      const semMarca = sai.filter((i) => String(i.json.texto).slice(-1) !== MARCA);
      (semMarca.length === 0 ? ok : erro)(
        `  toda mensagem sai assinada como do bot (${semMarca.length} sem a marca)`,
      );
      const vazia = sai.filter((i) => String(i.json.texto).replace(MARCA, "").trim() === "");
      (vazia.length === 0 ? ok : erro)(
        `  e a marca nao e o texto inteiro (${vazia.length} mensagem so com a marca)`,
      );

      const esperas = sai.map((i) => i.json.esperaSeg);
      (esperas.every((s) => typeof s === "number" && s >= 0) ? ok : erro)(
        `  cada mensagem tem a sua espera: ${esperas.join(", ")}s`,
      );
      (esperas[0] > 60 ? ok : erro)(
        `  a primeira de cada lead carrega o atraso humano (${esperas[0]}s)`,
      );
    } catch (e) {
      erro(`"Separar mensagens" estourou com 2 leads: ${e.message}`);
    }
  }

  /* ---------------------------------------------------------------- *
   * A TRAVA DE ULTIMA HORA (13/12/2026)
   *
   * Duas decisoes simultaneas mandaram a MESMA despedida com 60 s de
   * intervalo. Nenhum teste do motor pega isso: cada execucao estava certa
   * sozinha. Quem desempata e o banco, e o que se confere aqui e que o
   * fluxo REALMENTE pergunta antes de falar -- e que, se o banco nao
   * responder, ele fala assim mesmo.
   * ---------------------------------------------------------------- */
  const perguntaAntes = (wf.nodes || []).find((n) => n.name === "Posso dizer?");
  const saiDeSeparar = (((wf.connections || {})["Separar mensagens"] || {}).main || [])
    .flat().map((x) => x.node);
  (perguntaAntes ? ok : erro)("existe o no \"Posso dizer?\" (trava de ultima hora)");
  (saiDeSeparar.includes("Posso dizer?") ? ok : erro)(
    `  "Separar mensagens" passa pela trava antes da fila (vai para: ${saiDeSeparar.join(", ") || "ninguem"})`,
  );
  if (perguntaAntes) {
    const url = String((perguntaAntes.parameters || {}).url || "");
    (url.includes("rpc/bot_plantao_posso_dizer") ? ok : erro)(
      "  pergunta para crm.bot_plantao_posso_dizer()",
    );
    const resp = (((perguntaAntes.parameters || {}).options || {}).response || {}).response || {};
    (resp.neverError === true ? ok : erro)(
      "  banco fora do ar NAO cala o bot (neverError)",
    );
    (resp.responseFormat === "json" ? ok : erro)(
      "  formato cravado em json (senao vem { data: \"...\" } e a trava nao le)",
    );
  }

  const filtro = codeNodes.find((n) => n.name === "So o que e novo");
  if (!filtro) {
    erro("falta o no \"So o que e novo\" (quem corta a frase repetida)");
  } else {
    const tres = ["primeira", "repetida", "terceira"].map((t) => ({
      json: { texto: t + String.fromCharCode(8203), telefone: "5553999000001" },
    }));
    const rodar = (respostas) =>
      rodarCodeNode(filtro.parameters.jsCode, {
        itens: respostas,
        porNo: { "Separar mensagens": tres },
      });
    try {
      // o banco disse: pode, JA FOI DITA, pode
      const sai = rodar([{ json: true }, { json: false }, { json: true }]);
      (sai.length === 2 ? ok : erro)(`"So o que e novo": 3 mensagens, 1 repetida -> ${sai.length} saem`);
      const textos = sai.map((i) => String(i.json.texto).replace(/\u200b/g, ""));
      (textos.join(",") === "primeira,terceira" ? ok : erro)(
        `  corta a CERTA, nao a vizinha (sairam: ${textos.join(", ")})`,
      );
      // o n8n as vezes embrulha a resposta
      const emb = rodar([{ json: { data: false } }, { json: { data: true } }, { json: { data: true } }]);
      (emb.length === 2 ? ok : erro)(`  entende a resposta embrulhada em {data:...} -> ${emb.length} saem`);
      // ⚠️ o teste que importa: banco mudo nao pode calar o bot
      const mudo = rodar([{ json: null }, { json: undefined }, {}]);
      (mudo.length === 3 ? ok : erro)(
        `  banco mudo: as 3 mensagens SAEM (falha aberta) -> ${mudo.length}`,
      );
      const vazio = rodarCodeNode(filtro.parameters.jsCode, {
        itens: [],
        porNo: { "Separar mensagens": tres },
      });
      (vazio.length === 3 ? ok : erro)(
        `  banco nao respondeu nada: as 3 SAEM -> ${vazio.length}`,
      );
    } catch (e) {
      erro(`"So o que e novo" estourou: ${e.message}`);
    }
  }

  // --- fluxo do bom dia das 7h45: confere o seu próprio caminho ---
  const decidirBd = codeNodes.find((n) => n.name === "Decidir bom dia");
  if (decidirBd) {
    // O bom dia tem as MESMAS chaves que os outros nos, e ja nasceu uma vez
    // com "modoSombra: true" cravado na mao enquanto o resto estava desligado.
    // Entao a conferencia le o estado do proprio codigo, em vez de exigir sombra.
    const codigoBd = decidirBd.parameters.jsCode;
    const ENSAIO_BD = codigoBd.includes("ensaio: true");
    const SOMBRA_BD = codigoBd.includes("modoSombra: true");
    console.log(
      `   · ensaio ${ENSAIO_BD ? "LIGADO" : "desligado"}, ` +
        `sombra ${SOMBRA_BD ? "LIGADA" : "DESLIGADA"}`,
    );
    (!ENSAIO_BD || SOMBRA_BD ? ok : erro)(
      "  ensaio sem sombra seria o bot falando de verdade com gente de fora",
    );
    const MANHA = "2026-12-03T10:45:00Z"; // 7h45 BRT, quinta
    const casos = [
      ["não respondeu o plantão todo, 7h45", { ...PENDENTE }, MANHA, true],
      ["o cliente respondeu", { ...PENDENTE, lead_respondeu: true }, MANHA, false],
      ["já recebeu o bom dia", { ...PENDENTE, ja_mandou_bom_dia: true }, MANHA, false],
      ["o bot falou há 10 min", { ...PENDENTE, minutos_desde_ultima_do_bot: 10 }, MANHA, false],
      ["7h30: cedo demais", { ...PENDENTE }, "2026-12-03T10:30:00Z", false],
      ["8h05: a consultora já chegou", { ...PENDENTE }, "2026-12-03T11:05:00Z", false],
      ["domingo", { ...PENDENTE }, "2026-12-06T10:45:00Z", false],
    ];
    for (const [nome, linha, agora, deveFalar] of casos) {
      try {
        const j = rodarCodeNode(decidirBd.parameters.jsCode, { json: linha, agora })[0].json;
        const falou = Array.isArray(j.mensagens) && j.mensagens.length > 0;
        (falou === deveFalar ? ok : erro)(
          `${nome} -> ${falou ? "fala" : "cala"}${falou === deveFalar ? "" : " (ERRADO)"}` +
            (falou ? "" : ` [${j.motivo || ""}]`),
        );
        if (falou && deveFalar) {
          (j.modoSombra === SOMBRA_BD ? ok : erro)(
            "  a decisão diz a verdade sobre a sombra: " + j.modoSombra,
          );
          const deveSairBd = !SOMBRA_BD && !ENSAIO_BD;
          (j.enviar === deveSairBd ? ok : erro)(
            "  enviar = " + j.enviar + (deveSairBd ? " (SAI DE VERDADE)" : " (preso)"),
          );
          (j.origem === "bom_dia" ? ok : erro)(`  origem gravada: ${j.origem}`);
          (j.instancia === "Diego" ? ok : erro)(`  instância Evolution: ${j.instancia}`);
          console.log(`     > ${j.mensagens.join("\n     > ")}`);
        }
      } catch (e) {
        erro(`${nome} estourou: ${e.message}`);
      }
    }
    continue;
  }
  // --- fluxo outbound: confere o seu próprio caminho ---
  const decidirOut = codeNodes.find((n) => n.name === "Decidir outbound");
  if (decidirOut) {
    /* ------------------------------------------------------------------ *
     * ⚠️ NÃO QUEIMAR O LEAD.
     *
     * A fila (crm.bot_plantao_leads_novos) tira da frente todo telefone que
     * o bot já atendeu. Se o fluxo DECIDISSE de dia — "calar: expediente" —
     * gravaria a linha e o lead sumiria da fila da NOITE, que é a hora dele.
     * Com a rodada de 1 em 1 minuto isso esvaziaria o funil em silêncio,
     * com o n8n todo verde.
     *
     * ✅ Elen (08/12/2026): *"quando os leads entrarem no funil, ele deve
     * chamar na hr"* — foi essa mudança que tornou o buraco mortal.
     * ------------------------------------------------------------------ */
    {
      const DIA = "2026-12-03T12:00:00Z"; // quinta, 9h BRT: expediente
      const js = decidirOut.parameters.jsCode;
      const temTrava = js.includes("BotPlantao.botPodeFalar(new Date())");
      (temTrava ? ok : erro)("outbound tem a trava de janela antes de decidir");

      // A trava vive atrás do ENSAIO, que hoje está ligado. Para conferir o
      // comportamento REAL de amanhã, desliga o ensaio só nesta cópia.
      const semEnsaio = js.replace(
        "if (!true && !BotPlantao.botPodeFalar",
        "if (!false && !BotPlantao.botPodeFalar",
      );
      const fila = [
        { json: { telefone: "5553997030304", inbox_id: 11, nome_cliente: "Ana", minutos_desde_cadastro: 3 } },
        { json: { telefone: "5553997030305", inbox_id: 11, nome_cliente: "Bia", minutos_desde_cadastro: 9 } },
      ];
      try {
        const deDia = rodarCodeNode(semEnsaio, { itens: fila, json: fila[0].json, agora: DIA });
        (deDia.length === 0 ? ok : erro)(
          `no expediente, sem ensaio, a rodada não decide nada -> ${deDia.length} decisões`,
        );
      } catch (e) {
        erro(`trava de janela estourou: ${e.message}`);
      }
      try {
        const deNoite = rodarCodeNode(semEnsaio, { itens: fila, json: fila[0].json, agora: NOITE });
        (deNoite.length === fila.length ? ok : erro)(
          `de noite a rodada decide os ${fila.length} leads -> ${deNoite.length}`,
        );
      } catch (e) {
        erro(`rodada da noite estourou: ${e.message}`);
      }
      // E com o ensaio ligado ela continua rodando de dia: é para isso que ele existe.
      try {
        const ensaioDeDia = rodarCodeNode(js, { itens: fila, json: fila[0].json, agora: DIA });
        const esperado = js.includes("if (!true &&") ? fila.length : 0;
        (ensaioDeDia.length === esperado ? ok : erro)(
          `com ensaio, de dia, a sombra continua decidindo -> ${ensaioDeDia.length}`,
        );
      } catch (e) {
        erro(`ensaio de dia estourou: ${e.message}`);
      }
    }

    /* ------------------------------------------------------------------ *
     * OS DOIS RITMOS, no código que vai mesmo rodar no n8n.
     *
     * ✅ Elen (08/12/2026): *"quando os leads entrarem no funil, ele deve
     * chamar na hr, so para responder que pode leva um dois minutos, para
     * nao verem q e ia."*
     *
     * O teste unitário já cobre isso na fonte. Aqui é no BLOCO GERADO, que
     * é outra coisa: se um dia o build embutir uma versão velha do motor,
     * é aqui que aparece.
     * ------------------------------------------------------------------ */
    {
      const fila = [{ json: { telefone: "5553997030304", inbox_id: 11,
                              nome_cliente: "Ana", minutos_desde_cadastro: 3 } }];
      try {
        const d = rodarCodeNode(decidirOut.parameters.jsCode,
          { itens: fila, json: fila[0].json, agora: NOITE })[0].json;
        const rapido = d.atrasoSeg > 0 && d.atrasoSeg <= 20;
        (rapido ? ok : erro)(
          `chamar lead novo sai na hora (${d.atrasoSeg}s, tem que ser 1-20)`,
        );
      } catch (e) {
        erro(`ritmo da chamada estourou: ${e.message}`);
      }
    }

    /* A rodada tem que ser de 1 minuto: é o que faz "chamar na hora" existir. */
    {
      const gatilho = wf.nodes.find((n) => n.type === "n8n-nodes-base.scheduleTrigger");
      const min = gatilho?.parameters?.rule?.interval?.[0]?.minutesInterval;
      (min === 1 ? ok : erro)(`a rodada do outbound é de 1 em 1 minuto (achei: ${min})`);
    }

    /* ------------------------------------------------------------------ *
     * ⚠️ O ENSAIO. É a única coisa no bot que afrouxa uma regra — a do
     * relógio —, então é a que mais precisa de sensor aqui.
     *
     * Ligado, ele mostra DE DIA o que o bot faria DE NOITE, com lead de
     * verdade e sem mandar nada. O perigo é alguém tirar a sombra e
     * esquecer o ensaio: aí o bot falaria por cima do consultor, no meio
     * do expediente. Estes três checks existem para isso não passar.
     * ------------------------------------------------------------------ */
    const codigo = decidirOut.parameters.jsCode;
    const ENSAIO_LIGADO = codigo.includes("ensaio: true");
    const SOMBRA_LIGADA = codigo.includes("modoSombra: true");
    console.log(
      `   · ensaio ${ENSAIO_LIGADO ? "LIGADO" : "desligado"}, ` +
        `sombra ${SOMBRA_LIGADA ? "LIGADA" : "DESLIGADA"}`,
    );
    (!ENSAIO_LIGADO || SOMBRA_LIGADA ? ok : erro)(
      "ensaio só existe com a sombra ligada",
    );

    const casos = [
      ["lead cadastrado há 4 min, 2h da manhã", { ...LEAD_DA_FILA }, "2026-12-04T05:00:00Z", true],
      ["lead da fila (10h atrás), 2h da manhã", { ...LEAD_DA_FILA, minutos_desde_cadastro: 600 }, "2026-12-04T05:00:00Z", ENSAIO_LIGADO],
      ["lead da fila (10h atrás), 20h", { ...LEAD_DA_FILA, minutos_desde_cadastro: 600 }, NOITE, true],
      ["qualquer lead no expediente (9h)", { ...LEAD_DA_FILA }, "2026-12-03T12:00:00Z", ENSAIO_LIGADO],
      ["caixa do Financeiro", { ...LEAD_DA_FILA, inbox_id: 6 }, NOITE, false],
    ];
    for (const [nome, lead, agora, deveFalar] of casos) {
      try {
        const saida = rodarCodeNode(decidirOut.parameters.jsCode, { json: lead, agora });
        // A trava de janela devolve ZERO itens. Nao decidir e a forma mais
        // forte de calar: nem linha de log ela gera — e e isso que impede
        // o lead de ser queimado durante o expediente.
        if (saida.length === 0) {
          (deveFalar === false ? ok : erro)(
            nome + " -> a rodada nem decide (trava de janela)" +
              (deveFalar ? " (ERRADO)" : ""),
          );
          continue;
        }
        const j = saida[0].json;
        const falou = Array.isArray(j.mensagens) && j.mensagens.length > 0;
        (falou === deveFalar ? ok : erro)(
          `${nome} -> ${falou ? "fala" : "cala"}${falou === deveFalar ? "" : " (ERRADO)"}` +
            (falou ? "" : ` [${j.motivo || ""}]`),
        );
        // A linha do log precisa dizer a VERDADE sobre a sombra, inclusive
        // quando cala. Se mentir, a Elen le sombra como envio de verdade —
        // ou envio de verdade como sombra. As duas leituras sao ruins.
        (j.modoSombra === SOMBRA_LIGADA ? ok : erro)(
          "  " + nome + ": o log diz a verdade sobre a sombra (" + j.modoSombra + ")",
        );
        // Falando ou calando, em ensaio nada pode sair. Nem de dia.
        if (ENSAIO_LIGADO && j.enviar !== false) {
          erro(`${nome}: ENSAIO com enviar=${j.enviar} — ia mandar de verdade!`);
        }
        if (falou && deveFalar) {
          // 🔴 Com sombra e ensaio DESLIGADOS isto sai de verdade. O certo
          // deixou de ser "enviar = false" e passou a ser "enviar reflete
          // os interruptores".
          const deveSair = !SOMBRA_LIGADA && !ENSAIO_LIGADO;
          (j.enviar === deveSair ? ok : erro)(
            "  enviar = " + j.enviar + (deveSair ? " (SAI DE VERDADE)" : " (preso)"),
          );
          (j.instancia === "Diego" ? ok : erro)(`  instância Evolution: ${j.instancia}`);
          console.log(`     > ${j.mensagens.join("\n     > ")}`);
        }
      } catch (e) {
        erro(`${nome} estourou: ${e.message}`);
      }
    }

    /* --- a rodada cheia: ninguém pode sumir, ninguém pode receber --- */
    // ✅ Elen (08/12/2026): *"todos"* e *"essa sombra pode olhar os contato
    // de todo mundo, assim teria controle melhor, conseguiria entender
    // melhor."* As duas coisas juntas moram aqui.
    const rodada = [
      { ...LEAD_DA_FILA, telefone: "5553999000001" },
      { ...LEAD_DA_FILA, telefone: "5553999000002", minutos_desde_cadastro: 600 },
      { ...LEAD_DA_FILA, telefone: "5553999000003", inbox_id: 12 }, // sem persona
      { ...LEAD_DA_FILA, telefone: "5553999000004", inbox_id: 3 }, // Helen
      // Robô no funil: o outbound PUXA conversa, então mandar aqui é pior
      // ainda do que responder — ninguém pediu nada. Ver remetente.ts.
      { ...LEAD_DA_FILA, telefone: "5553999000005", nome_cliente: "EvolutionAPI" },
      { ...LEAD_DA_FILA, telefone: "5553999000006", nome_cliente: "Young Marketing" },
    ];
    try {
      const sai = rodarCodeNode(decidirOut.parameters.jsCode, {
        itens: rodada.map((json) => ({ json })),
        agora: NOITE,
      });
      (sai.length === rodada.length ? ok : erro)(
        `rodada com ${rodada.length} leads -> ${sai.length} decisões`,
      );
      const fones = sai.map((i) => i.json.telefone);
      (rodada.every((l) => fones.includes(l.telefone)) ? ok : erro)(
        `  nenhum lead some pelo caminho (${fones.join(", ")})`,
      );
      (sai.every((i) => i.json.modoSombra === SOMBRA_LIGADA) ? ok : erro)(
        "  toda decisão da rodada diz a verdade sobre a sombra (" + SOMBRA_LIGADA + ")",
      );
      const iaEnviar = sai.filter((i) => i.json.enviar === true);
      if (ENSAIO_LIGADO) {
        (iaEnviar.length === 0 ? ok : erro)(
          `  em ensaio nada sai da rodada (${iaEnviar.length} iam sair!)`,
        );
      }
      // A TRAVA que torna seguro a sombra enxergar todo mundo: para sair de
      // verdade é preciso estar no ar (NO_AR vem do bloco gerado, lá em cima).
      const foraDoAr = iaEnviar.filter((i) => !NO_AR.includes(i.json.consultora));
      (foraDoAr.length === 0 ? ok : erro)(
        foraDoAr.length
          ? `  ia MANDAR no nome de quem não está no ar: ${foraDoAr.map((i) => i.json.consultora).join(", ")}`
          : "  só quem está no ar pode receber",
      );
      const helen = sai.find((i) => Number(i.json.inbox_id) === 3)?.json;
      const semPersona = sai.find((i) => Number(i.json.inbox_id) === 12)?.json;
      if (!ENSAIO_LIGADO && NO_AR.includes("helen")) {
        ((helen?.mensagens?.length ?? 0) > 0 ? ok : erro)(
          `  a Helen está no ar e puxa conversa [${helen?.motivo || ""}]`,
        );
      }
      // 🤖 A trava de remetente: robô não recebe "boa noite, tudo bem?".
      for (const robo of ["EvolutionAPI", "Young Marketing"]) {
        const r = sai.find((i) => i.json.nome_cliente === robo)?.json;
        const calou = !(Array.isArray(r?.mensagens) && r.mensagens.length > 0);
        (calou && r?.enviar !== true ? ok : erro)(
          `  ${robo} no funil -> ${calou ? `cala [${r?.motivo}]` : "IA PUXAR CONVERSA (errado!)"}`,
        );
      }
      // Caixa sem persona continua calada: o bot não tem voz para imitar.
      ((semPersona?.mensagens?.length ?? 0) === 0 ? ok : erro)(
        `  caixa sem persona segue calada [${semPersona?.motivo || ""}]`,
      );
    } catch (e) {
      erro(`rodada com vários leads estourou: ${e.message}`);
    }
    /* ------------------------------------------------------------------ *
 * A regra do robô e o teto de mensagens, provados NO BLOCO GERADO
 *
 * Os testes de unidade provam o TypeScript. Isto prova o que de fato vai
 * para o n8n: o bundle, rodado de verdade, com o relógio preso às 20h.
 * ------------------------------------------------------------------ */
{
  console.log("");
  console.log("== a regra do robô, no bloco que vai para o n8n ==");
  const blocoJs = await readFile(path.join(RAIZ, "dist-n8n/bot-plantao.js"), "utf8");
  const FIXO = new Date("2026-12-15T23:00:00Z"); // 20h BRT, terça
  class DataPresa extends Date {
    constructor(...a) {
      if (!a.length) super(FIXO.getTime());
      else super(...a);
    }
    static now() {
      return FIXO.getTime();
    }
  }
  const ctxRobo = vm.createContext({ console, Date: DataPresa });
  vm.runInContext(blocoJs, ctxRobo);
  const B = ctxRobo.BotPlantao;
  const base = {
    consultora: NO_AR[0],
    telefone: "5553999887700",
    nomeCliente: "Teste",
    mensagensJaEnviadas: 2,
  };

  for (const texto of [
    "isso é um robô?",
    "é bot?",
    "estou falando com uma pessoa?",
    "é atendimento automático?",
  ]) {
    const d = B.decidirSemIA({ ...base, mensagemDoLead: texto });
    const calou = d.acao === "calar" && String(d.motivo || "").includes(B.MOTIVO_ROBO);
    (calou ? ok : erro)(`"${texto}" -> ${calou ? "CALA" : "NÃO CALOU (" + d.motivo + ")"}`);
  }

  // o outro lado: falar de dinheiro não pode calar o bot
  for (const texto of ["a parcela é débito automático?", "eu ia visitar amanhã"]) {
    const pegou = B.perguntouSeEhRobo(texto);
    (!pegou ? ok : erro)(`"${texto}" -> ${pegou ? "CALOU SEM MOTIVO" : "segue a conversa"}`);
  }

  const depois = B.decidirSemIA({ ...base, mensagemDoLead: "oi? me responde", calouPorRobo: true });
  const seguiu = depois.acao === "calar" && String(depois.motivo || "").includes(B.MOTIVO_ROBO);
  (seguiu ? ok : erro)(`já perguntou, agora "oi? me responde" -> ${seguiu ? "SEGUE CALADO" : "VOLTOU A FALAR"}`);

  const teto = B.LIMITE_MENSAGENS_POR_CONVERSA;
  const noTeto = B.decidirSemIA({ ...base, mensagemDoLead: "e os valores?", mensagensJaEnviadas: teto });
  (noTeto.acao === "enviar" ? ok : erro)(
    `no teto (${teto}) -> ${noTeto.acao === "enviar" ? "se despede: " + noTeto.mensagens.join(" ") : "NÃO se despediu"}`,
  );
  const passado = B.decidirSemIA({ ...base, mensagemDoLead: "Ok.", mensagensJaEnviadas: teto + 1 });
  (passado.acao === "calar" ? ok : erro)(
    `passado o teto -> ${passado.acao === "calar" ? "CALA (não repete a despedida)" : "REPETIU A DESPEDIDA"}`,
  );

  // O nome pela ABERTURA de verdade, que é o caminho que roda em produção.
  const ab = B.decidirSemIA({
    ...base,
    nomeCliente: "Nanda Boeira 😎🌹🌞🌛",
    mensagemDoLead: "Olá, vi seu anúncio",
    mensagensJaEnviadas: 0,
  });
  const texto = (ab.mensagens || []).join(" ");
  const limpo =
    ab.acao === "enviar" &&
    texto.includes("Nanda") &&
    !texto.includes("Boeira") &&
    !texto.includes("😎");
  (limpo ? ok : erro)(
    `nome do WhatsApp na abertura -> ${limpo ? "só o primeiro nome" : "SAIU CRU: " + texto.slice(0, 60)}`,
  );
}

console.log(falhas === 0 ? "" : "");
    continue;
  }

  // o normalizador faz o que promete
  const normalizar = codeNodes.find((n) => n.name === "Normalizar entrada");
  try {
    const r = rodarCodeNode(normalizar.parameters.jsCode, { json: { body: PAYLOAD_CHATWOOT } });
    const j = r[0].json;
    const confere = [
      [j.ignorar === false, "não ignora lead legítimo"],
      [j.consultora === "diego", `mapeia inbox 11 -> diego (veio "${j.consultora}")`],
      [j.telefone === "5553999112233", `extrai o telefone (veio "${j.telefone}")`],
      [j.nomeCliente === "Jeferson", "pega o nome do cliente"],
      [j.conversationId === 1877, "pega o conversation_id do Chatwoot"],
      [j.referralDoMeta === true, "detecta o referral do anúncio"],
      // O campo precisa EXISTIR e ser booleano: e ele que a Elen le no log
      // para saber se aquilo saiu de verdade. Se vier undefined, a linha
      // grava false e sombra vira "envio" aos olhos de quem le.
      [typeof j.modoSombra === "boolean", "o log carrega o estado da sombra (" + j.modoSombra + ")"],
      [typeof j.ensaio === "boolean", "o log carrega o estado do ensaio (" + j.ensaio + ")"],
    ];
    for (const [passou, msg] of confere) (passou ? ok : erro)(msg);
  } catch (e) {
    erro(`"Normalizar entrada" estourou: ${e.message}`);
  }

  // e ignora o que tem que ignorar
  for (const [nome, payload] of CASOS_IGNORAR) {
    try {
      const r = rodarCodeNode(normalizar.parameters.jsCode, { json: { body: payload } });
      const j = r[0].json;
      (j.ignorar === true ? ok : erro)(`ignora: ${nome}${j.ignorar ? "" : " (NÃO IGNOROU)"}`);
    } catch (e) {
      erro(`ignorar "${nome}" estourou: ${e.message}`);
    }
  }

  // o decisor roda de ponta a ponta
  const decisor = codeNodes.find((n) => /Decidir|Preparar e decidir/.test(n.name));
  try {
    const entrada = rodarCodeNode(normalizar.parameters.jsCode, {
      json: { body: PAYLOAD_CHATWOOT },
    })[0].json;

    // O ensaio agora vale também para os fluxos do webhook (08/12/2026):
    // sem ele a fase 2 cala de dia ANTES de chamar a IA, e não dá para ver
    // de dia o que ela responderia de noite. As mesmas duas travas valem.
    const ENSAIO_AQUI = entrada.ensaio === true;
    const SOMBRA_AQUI = entrada.modoSombra === true;
    console.log(
      `   · ensaio ${ENSAIO_AQUI ? "LIGADO" : "desligado"}, ` +
        `sombra ${SOMBRA_AQUI ? "LIGADA" : "DESLIGADA"}`,
    );
    (!ENSAIO_AQUI || SOMBRA_AQUI ? ok : erro)(
      "ensaio só existe com a sombra ligada",
    );
    const r = rodarCodeNode(decisor.parameters.jsCode, {
      json: { ja_respondeu: false, ja_enviadas: 0 },
      porNo: { "Normalizar entrada": entrada },
      agora: NOITE,
    });
    const j = r[0].json;
    const temMensagem = Array.isArray(j.mensagens) && j.mensagens.length > 0;
    (temMensagem ? ok : erro)(`"${decisor.name}" produz mensagem`);
    if (temMensagem) {
      // 🔴 Diego, de noite, com os dois interruptores desligados: ISTO SAI.
      // A conferencia deixou de exigir silencio e passou a exigir que o
      // envio case com os interruptores — nem mudo demais, nem solto demais.
      const deveSair = !SOMBRA_AQUI && !ENSAIO_AQUI;
      (j.enviar === deveSair ? ok : erro)(
        "diego de noite: enviar = " + j.enviar + (deveSair ? " (SAI DE VERDADE)" : " (preso)"),
      );
      const semPerguntaRepetida = !j.mensagens.join(" ").includes("chegou até nós através");
      (semPerguntaRepetida ? ok : erro)("não repete a pergunta do anúncio");
      console.log(`     > ${j.mensagens.join("\n     > ")}`);
    }
    // consultora já respondeu -> cala
    const r2 = rodarCodeNode(decisor.parameters.jsCode, {
      json: { ja_respondeu: true, ja_enviadas: 0 },
      porNo: { "Normalizar entrada": entrada },
      agora: NOITE,
    });

    // ⚠️ FALHA FECHADA: banco fora do ar não pode virar bot falante.
    // Este é o caso que termina VERDE no n8n e erra em silêncio.
    const respostasRuins = [
      ["erro do PostgREST", { code: "PGRST202", message: "not found" }],
      ["corpo vazio", {}],
      ["array vazio", []],
      ["texto solto", "Internal Server Error"],
      ["null", null],
      // O embrulho do n8n com lixo dentro: continua sendo calar.
      ["{ data: lixo }", { data: "Internal Server Error" }],
      ["{ data: json sem ja_respondeu }", { data: '{"erro":"nao achei"}' }],
    ];
    for (const [nome, resposta] of respostasRuins) {
      try {
        const r = rodarCodeNode(decisor.parameters.jsCode, {
          json: resposta,
          porNo: { "Normalizar entrada": entrada },
          agora: NOITE,
        });
        const j = r[0].json;
        const calou = !(Array.isArray(j.mensagens) && j.mensagens.length > 0);
        (calou ? ok : erro)(
          `banco devolveu ${nome} -> ${calou ? "cala" : "FALOU (falha aberta!)"}`,
        );
      } catch (e) {
        // Estourar também é falha fechada: o fluxo fica vermelho e nada sai.
        ok(`banco devolveu ${nome} -> nó estourou, nada enviado`);
      }
    }

    /* ------------------------------------------------------------------ *
     * ⚠️ O CORPO CRU EMBRULHADO EM { data }.
     *
     * Pego ao vivo em 08/12/2026, execução 161403: o PostgREST respondia com
     * Content-Type "application/vnd.pgrst.object+json", o n8n não tratava
     * aquilo como JSON e entregava o corpo CRU dentro de { data: "..." }.
     * A falha fechada disparava e a fase 2 calava em TODA conversa — sem
     * erro, sem log vermelho, fluxo verde.
     *
     * Aqui o certo é o OPOSTO dos casos de cima: o bot TEM que ler e falar.
     * ------------------------------------------------------------------ */
    for (const [nome, resposta] of [
      ["objeto direto", { ja_respondeu: false, ja_enviadas: 0 }],
      ["embrulhado em { data }", { data: '{"ja_respondeu":false,"ja_enviadas":0}' }],
      ["texto JSON solto", '{"ja_respondeu":false,"ja_enviadas":0}'],
    ]) {
      try {
        const j = rodarCodeNode(decisor.parameters.jsCode, {
          json: resposta,
          porNo: { "Normalizar entrada": entrada },
          agora: NOITE,
        })[0].json;
        const leu = Array.isArray(j.mensagens) && j.mensagens.length > 0;
        (leu ? ok : erro)(
          `estado ${nome} -> ${leu ? "lido, o bot fala" : "MUDO (o verde que mente!)"}`,
        );
      } catch (e) {
        erro(`estado ${nome} -> nó estourou: ${e.message}`);
      }
    }

    /* Responder tem o ritmo OPOSTO: 1 a 2 min, para não entregar o robô. */
    {
      const d = rodarCodeNode(decisor.parameters.jsCode, {
        json: { ja_respondeu: false, ja_enviadas: 0 },
        porNo: { "Normalizar entrada": entrada },
        agora: NOITE,
      })[0].json;
      const humano = d.atrasoSeg >= 60 && d.atrasoSeg <= 120;
      (humano ? ok : erro)(
        `responder espera 1 a 2 min (${d.atrasoSeg}s)`,
      );
    }

    // a marca que permite ao chatwoot-webhook pular a tarefa falsa
    const envio = wf.nodes.find((n) => n.name === "Enviar pelo Chatwoot");
    if (envio) {
      const corpo = envio.parameters?.jsonBody ?? "";
      (corpo.includes("bot_plantao: true") ? ok : erro)(
        "mensagem do bot vai marcada (content_attributes.bot_plantao)",
      );
    }

    // ⚠️ O PILOTO. Ter persona não basta: só quem está em NO_AR fala.
    // Quem está no ar tem que falar — e falar do empreendimento CERTO, que
    // é o erro caro aqui (trocar o Morada pelo Érico numa caixa). Quem está
    // fora tem que calar dizendo por quê.
    //
    // Quem é quem vem de NO_AR, lido do bloco gerado: a lista mudou duas
    // vezes em 10/12/2026 e este bloco não pode ser mais um lugar onde ela
    // está escrita à mão.
    {
      const CAIXA = { helen: 3, joana: 4, andreza: 5, diego: 11, bernardo: 15, luciane: 17 };
      const CASA = {
        helen: "Érico Veríssimo", joana: "Érico Veríssimo", andreza: "Érico Veríssimo",
        diego: "Morada da Coxilha", bernardo: "Morada da Coxilha", luciane: "Morada da Coxilha",
      };
      for (const consultora of Object.keys(CAIXA)) {
        try {
          const j = rodarCodeNode(decisor.parameters.jsCode, {
            json: { ja_respondeu: false, ja_enviadas: 0 },
            // O nó tira o consultor da CAIXA, não deste campo — por isso a
            // caixa vai junto, senão o teste conferia o Diego cinco vezes.
            porNo: {
              "Normalizar entrada": { ...entrada, consultora, inbox_id: CAIXA[consultora] },
            },
            agora: NOITE,
          })[0].json;
          const calou = !(Array.isArray(j.mensagens) && j.mensagens.length > 0);
          if (ENSAIO_AQUI) {
            // Em ensaio a sombra MOSTRA o que diria por quem não está no
            // ar — e é a trava do enviar que segura, não a do piloto.
            (!calou ? ok : erro)(
              `${consultora} fora do piloto -> o ensaio mostra o que diria`,
            );
            (j.enviar === false ? ok : erro)(
              `  e mesmo assim não envia (enviar = ${j.enviar})`,
            );
          } else if (NO_AR.includes(consultora)) {
            const dito = (j.mensagens || []).join(" ");
            (!calou ? ok : erro)(
              `${consultora} está no ar -> ${calou ? `CALOU (errado! ${j.motivo})` : "fala"}`,
            );
            const certa = CASA[consultora];
            const errada = certa === "Morada da Coxilha" ? "Érico Veríssimo" : "Morada da Coxilha";
            (dito.includes(certa) && !dito.includes(errada) ? ok : erro)(
              `  e fala do ${certa}${dito.includes(errada) ? ` — MAS CITOU O ${errada}!` : ""}`,
            );
          } else {
            (calou ? ok : erro)(
              `${consultora} NÃO está no ar -> ${calou ? "cala" : "FALOU (errado!)"}`,
            );
            (String(j.motivo || "").includes("ainda não está no ar") ? ok : erro)(
              `  e o log diz por quê [${j.motivo}]`,
            );
          }
        } catch (e) {
          erro(`piloto (${consultora}) estourou: ${e.message}`);
        }
      }
    }

    // e no expediente tem que calar, mesmo com tudo certo
    const r3 = rodarCodeNode(decisor.parameters.jsCode, {
      json: { ja_respondeu: false, ja_enviadas: 0 },
      porNo: { "Normalizar entrada": entrada },
      agora: "2026-12-03T12:00:00Z", // 9h BRT
    });
    const noExpediente = r3[0].json;
    const calouNoExpediente =
      noExpediente.acao === "calar" || noExpediente.etapa === "calar";
    if (ENSAIO_AQUI) {
      (!calouNoExpediente ? ok : erro)(
        "no expediente o ensaio mostra o que ele diria de noite",
      );
      (noExpediente.enviar === false ? ok : erro)(
        `  e no expediente nada sai (enviar = ${noExpediente.enviar})`,
      );
    } else {
      (calouNoExpediente ? ok : erro)("cala no expediente");
    }
    ((r2[0].json.acao === "calar" || r2[0].json.etapa === "calar") ? ok : erro)(
      "cala quando a consultora já respondeu",
    );

    // ESPANHOL: o bot RESPONDE, em espanhol.
    //
    // ✅ Elen (08/12/2026): primeiro "trava e cala", depois "é só traduzir o
    // que a IA fala em português" e, vendo que a rede não enxergava espanhol,
    // "ligar hoje".
    //
    // Conferido no NÓ GERADO, não só no motor: o que vai para o n8n é este
    // bloco, e já aconteceu de o motor estar certo e o bloco não.
    //
    // A prova de cada caso é uma PALAVRA que só existe numa das versões da
    // frase aprovada — "oficina" na espanhola, "escritório" na portuguesa.
    // Comparar palavra é burro e não mente.
    const idiomaNaSaida = [
      // [o que o lead escreveu, ja_enviadas, trecho que TEM que sair, trecho PROIBIDO]
      ["Hola, cuánto cuesta el terreno?", 1, "oficina", "escritório"],
      ["¿Cuál es el precio?", 1, "oficina", "escritório"],
      ["Quanto custa o terreno?", 1, "escritório", "oficina"],
      // Portunhol de fronteira: tem marca portuguesa, então fala português.
      // O payload de teste vem de anúncio, então a abertura é a do anúncio:
      // "tudo bem?" + "Eu sou o Diego" de um lado, "¿cómo estás?" + "Soy
      // Diego" do outro.
      ["Ti sabe me dizer que data irão entregar os terrenos?", 0, "Eu sou o Diego", "Soy Diego"],
      ["Hola, me interesa el terreno", 0, "Soy Diego", "Eu sou o Diego"],
      ["Oi não conheço", 0, "Eu sou o Diego", "Soy Diego"],
    ];
    for (const [texto, jaEnviadas, temQueTer, proibido] of idiomaNaSaida) {
      try {
        const ent = rodarCodeNode(normalizar.parameters.jsCode, {
          json: { body: { ...PAYLOAD_CHATWOOT, content: texto } },
        })[0].json;
        const rr = rodarCodeNode(decisor.parameters.jsCode, {
          json: { ja_respondeu: false, ja_enviadas: jaEnviadas },
          porNo: { "Normalizar entrada": ent },
          agora: "2026-12-03T23:00:00Z", // 20h BRT, dentro da janela
        })[0].json;
        const dito = (rr.mensagens || []).join(" ");
        const certo = dito.includes(temQueTer) && !dito.includes(proibido);
        (certo ? ok : erro)(
          `idioma: ${JSON.stringify(texto.slice(0, 34))} -> espera "${temQueTer}"` +
            `${certo ? "" : ' (ERRADO: disse "' + dito.slice(0, 70) + '" | motivo=' + rr.motivo + ")"}`,
        );
      } catch (e) {
        erro(`idioma (${texto.slice(0, 20)}) estourou: ${e.message}`);
      }
    }

    // E a trava velha não pode ter sobrado em lugar nenhum: se ela voltar,
    // o bot volta a calar para uruguaio sem ninguém perceber.
    (!decisor.parameters.jsCode.includes("quem responde é o consultor")
      ? ok
      : erro)("  a trava velha de calar em espanhol saiu do bloco");

    // METRAGEM — a pergunta sai respondida pelo NÓ, sem passar pela IA.
    //
    // ✅ Elen (09/12/2026): "podemos incluir no bot isso para não precisar
    // passar para IA." Então o que este bloco mede é se a pergunta PAROU
    // aqui: `etapa === 'perguntar_ia'` é o que ela não quer.
    //
    // ⚠️ Não dá para exigir `etapa === 'responder'`: a fase 1 (sem IA) nem
    // põe `etapa` na saída, e exigir isso reprovava um nó que estava certo.
    const metragemNaSaida = [
      // [o que o lead escreveu, trecho que TEM que sair]
      ["E mais a metragem do terreno", "200m²"],
      ["Qual o tamanho do terreno?", "10m de frente"],
      ["Cuál es la medida de los terrenos", "200 m²"],
      // mistura com valor: continua sendo a desculpa do escritório
      ["E o valor e tamanho do terreno", "escritório"],
    ];
    for (const [texto, temQueTer] of metragemNaSaida) {
      try {
        const ent = rodarCodeNode(normalizar.parameters.jsCode, {
          json: { body: { ...PAYLOAD_CHATWOOT, content: texto } },
        })[0].json;
        const rr = rodarCodeNode(decisor.parameters.jsCode, {
          json: { ja_respondeu: false, ja_enviadas: 2 },
          porNo: { "Normalizar entrada": ent },
          agora: "2026-12-03T23:00:00Z", // 20h BRT, dentro da janela
        })[0].json;
        const dito = (rr.mensagens || []).join(" ");
        const certo = rr.etapa !== "perguntar_ia" && dito.includes(temQueTer);
        (certo ? ok : erro)(
          `metragem sem IA: ${JSON.stringify(texto.slice(0, 30))} -> "${temQueTer}"` +
            `${certo ? "" : ` (ERRADO: etapa=${rr.etapa}, disse "${dito.slice(0, 70)}")`}`,
        );
      } catch (e) {
        erro(`metragem (${texto.slice(0, 20)}) estourou: ${e.message}`);
      }
    }
  } catch (e) {
    erro(`"${decisor?.name}" estourou: ${e.message}`);
  }

  // --- aviso de visita: vai para o e-mail do consultor certo ---
  const avisar = wf.nodes.find((n) => n.name === "Avisar o consultor");
  const concluir = codeNodes.find((n) => n.name === "Concluir com validação");
  if (avisar && concluir) {
    const cred = avisar.credentials?.gmailOAuth2;
    (cred?.id ? ok : erro)(
      `credencial de e-mail: ${cred?.name || "FALTANDO"}`,
    );
    (avisar.onError === "continueRegularOutput" ? ok : erro)(
      "e-mail que falha não derruba o envio do WhatsApp",
    );

    // o cliente marcou quinta às 10h; a IA devolve a visita no JSON
    const respostaDaIA = {
      candidates: [
        {
          finishReason: "STOP",
          content: {
            parts: [
              {
                text: JSON.stringify({
                  mensagens: ["Fechado! Te espero lá 😊"],
                  visita: {
                    dataISO: "2026-12-04T10:00:00-03:00",
                    trechoDoCliente: "pode ser sexta às 10",
                  },
                }),
              },
            ],
          },
        },
      ],
    };
    // ⚠️ O Gemini devolve o texto em candidates[].content.parts[], com os
    // pedaços de raciocínio MISTURADOS, marcados thought: true. Se o nó
    // voltar a pegar o parts[0], a IA morre em silêncio: cai sempre na
    // frase aprovada, ninguém percebe, e a chamada é paga do mesmo jeito.
    {
      const falaDaIA = JSON.stringify({ mensagens: ["Perfeito! Te espero 😊"] });
      const candidato = (partes, finishReason) => ({
        candidates: [{ finishReason, content: { parts: partes } }],
      });
      const respostas = [
        ["resposta normal", candidato([{ text: falaDaIA }], "STOP"), true],
        ["raciocínio antes do texto", candidato([{ text: "o cliente falou em sexta", thought: true }, { text: falaDaIA }], "STOP"), true],
        ["cortada no MAX_TOKENS", candidato([{ text: falaDaIA }], "MAX_TOKENS"), false],
        ["só raciocínio, sem texto", candidato([{ text: "pensando...", thought: true }], "STOP"), false],
        ["barrada pela segurança", { candidates: [{ finishReason: "SAFETY", content: {} }] }, false],
        ["erro da API", { error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "quota" } }, false],
        ["corpo vazio", {}, false],
      ];
      const ctxIA = {
        entrada: {
          consultora: "diego",
          telefone: "5553999112233",
          nomeCliente: "Jeferson",
          mensagensJaEnviadas: 1,
          agoraISO: NOITE,
          modoSombra: true,
        },
      };
      for (const [nome, resposta, usouAIA] of respostas) {
        try {
          const j = rodarCodeNode(concluir.parameters.jsCode, {
            json: resposta,
            porNo: { "Preparar e decidir": ctxIA },
            agora: NOITE,
          })[0].json;
          const pegou = (j.brutoDaIA || '').length > 0;
          (pegou === usouAIA ? ok : erro)(
            `${nome} -> ${pegou ? 'usou o texto da IA' : 'caiu na frase aprovada'}` +
              (pegou === usouAIA ? '' : ' (ERRADO)'),
          );
          const falou = Array.isArray(j.mensagens) && j.mensagens.length > 0;
          (falou ? ok : erro)(`  ${nome}: sempre sobra mensagem para mandar`);
        } catch (e) {
          erro(`${nome} estourou: ${e.message}`);
        }
      }
    }

    // No gemini-3.5-flash-lite o raciocínio NÃO desliga de todo: 'minimal'
    // é o mínimo, e ele come o maxOutputTokens. Por isso o teto é folgado —
    // quem segura o tamanho da mensagem é o validador de estilo.
    const noIA = wf.nodes.find((n) => n.name === "Chamar IA");
    if (noIA) {
      const corpo = noIA.parameters?.jsonBody ?? "";
      const url = noIA.parameters?.url ?? "";
      const cab = JSON.stringify(noIA.parameters?.headerParameters ?? {});
      (url.includes("gemini-3.5-flash-lite:generateContent") ? ok : erro)(
        `modelo: ${url.split('/').pop() || url}`,
      );
      // A credencial googlePalmApi do n8n manda a chave como ?key= na URL.
      // Se alguém voltar a pôr x-goog-api-key na mão, vão as duas e o
      // Google recusa — então o cabeçalho tem que estar LIMPO.
      (!cab.includes("goog-api-key") ? ok : erro)(
        "a chave do Gemini não está no cabeçalho na mão",
      );
      (corpo.includes("thinkingLevel: 'minimal'") ? ok : erro)(
        "raciocínio no mínimo",
      );
      const teto = Number((corpo.match(/maxOutputTokens:\s*(\d+)/) || [])[1] || 0);
      (teto >= 1024 ? ok : erro)(
        `maxOutputTokens ${teto} — precisa de folga, o raciocínio come daqui`,
      );
    }

    // Os seis estão no ar desde 10/12/2026, e o aviso de visita tem que ir
    // para a caixa de e-mail CERTA. Mandar a visita do Érico para o Diego é
    // o erro que ninguém vê no log — só o consultor que não recebeu.
    // Só quem está no ar chega até aqui: quem está fora cala antes do
    // e-mail. A lista sai de NO_AR, para não virar mais um lugar com a
    // lista escrita à mão.
    const porConsultor = NO_AR.map((c) => [c, `${c}@youngempreendimentos.com.br`]);
    for (const [consultora, esperado] of porConsultor) {
      try {
        const ctx = {
          entrada: {
            consultora,
            telefone: "5553999112233",
            nomeCliente: "Jeferson",
            mensagensJaEnviadas: 1,
            agoraISO: NOITE,
            modoSombra: true,
          },
        };
        const j = rodarCodeNode(concluir.parameters.jsCode, {
          json: respostaDaIA,
          porNo: { "Preparar e decidir": ctx },
          agora: NOITE,
        })[0].json;
        (j.email?.para === esperado ? ok : erro)(
          `${consultora} -> ${j.email?.para || "SEM E-MAIL"}`,
        );
        if (consultora === "diego" && j.email) {
          console.log(`     assunto: ${j.email.assunto}`);
          console.log(`     ${j.email.corpo.split("\n").join("\n     ")}`);
        }
      } catch (e) {
        erro(`aviso de visita (${consultora}) estourou: ${e.message}`);
      }
    }
  }
}

console.log(falhas === 0 ? "\n✅ fluxos íntegros" : `\n❌ ${falhas} problema(s)`);
process.exit(falhas === 0 ? 0 : 1);
