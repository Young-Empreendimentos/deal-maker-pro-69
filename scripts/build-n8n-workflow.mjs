/**
 * Gera o fluxo do n8n do Bot de Plantão, com o bloco de decisão já embutido
 * nos Code nodes.
 *
 *   node scripts/build-n8n-workflow.mjs
 *
 * Saída:
 *   dist-n8n/workflow-fase1-sem-ia.json   (abertura só, determinístico)
 *   dist-n8n/workflow-fase2-com-ia.json   (fase 1 + resposta livre com IA)
 *
 * ⚠️ Importe como fluxo NOVO. Não cole nada dentro de um fluxo que já roda.
 * Depois de importar, rode no botão "Execute workflow" ANTES de ativar.
 */

import { readFile, writeFile, mkdir, stat, readdir } from "node:fs/promises";
import path from "node:path";

const RAIZ = path.resolve(import.meta.dirname, "..");
const SAIDA_DIR = path.join(RAIZ, "dist-n8n");

/* ------------------------------------------------------------------ *
 * ⚠️ O bloco tem que ser MAIS NOVO que a fonte.
 *
 * Este script NÃO compila nada: ele só embrulha `dist-n8n/bot-plantao.js`
 * nos nós do n8n. Rodado sozinho depois de mexer no TypeScript, ele
 * embrulha o bloco ANTIGO, grava os JSONs e termina dizendo que deu tudo
 * certo — e o validador, que lê o mesmo bloco, concorda. Os dois ficam
 * verdes sobre código que ninguém mais tem.
 *
 * 11/12/2026: aconteceu. Gerei os fluxos com um bloco de um dia antes e
 * só descobri porque uma função nova "não existia" no validador.
 *
 * Quem compila é `build-n8n-bot.mjs`. O comando certo é `npm run bot:check`.
 * ------------------------------------------------------------------ */
{
  const FONTE = path.join(RAIZ, "src/lib/botPlantao");
  const bloco = await stat(path.join(SAIDA_DIR, "bot-plantao.js"));
  let maisNova = null;
  for (const nome of await readdir(FONTE)) {
    if (!nome.endsWith(".ts") || nome.endsWith(".test.ts")) continue;
    const st = await stat(path.join(FONTE, nome));
    if (!maisNova || st.mtimeMs > maisNova.quando) maisNova = { nome, quando: st.mtimeMs };
  }
  if (maisNova && maisNova.quando > bloco.mtimeMs) {
    console.error("");
    console.error("❌ O bloco está VELHO: dist-n8n/bot-plantao.js é anterior a");
    console.error(`   src/lib/botPlantao/${maisNova.nome}.`);
    console.error("   Gerar agora embrulharia código que não é mais o seu.");
    console.error("");
    console.error("   Rode:  npm run bot:check");
    process.exit(1);
  }
}

const BLOCO = await readFile(path.join(SAIDA_DIR, "bot-plantao.js"), "utf8");

let seq = 0;
const id = (p) => `${p}-${String(++seq).padStart(3, "0")}`;

// O seq zera a cada fluxo (os ids de nó ficam legíveis), mas webhookId NÃO pode
// repetir entre fluxos: dois fluxos com o mesmo webhookId brigam pela URL de
// teste, que é justamente a que a gente usa na rodada em sombra.
let seqWh = 0;
const idWebhook = () => `wh-${String(++seqWh).padStart(3, "0")}`;

const no = (nome, type, typeVersion, parameters, [x, y], extra = {}) => ({
  parameters,
  id: id("n"),
  name: nome,
  type,
  typeVersion,
  position: [x, y],
  ...extra,
});

const code = (nome, jsCode, pos) =>
  no(nome, "n8n-nodes-base.code", 2, { jsCode }, pos);

const seEhVerdade = (nome, expressao, pos) =>
  no(
    nome,
    "n8n-nodes-base.if",
    2.2,
    {
      conditions: {
        options: {
          caseSensitive: true,
          leftValue: "",
          typeValidation: "loose",
          version: 2,
        },
        conditions: [
          {
            id: id("c"),
            leftValue: expressao,
            rightValue: "",
            operator: { type: "boolean", operation: "true", singleValue: true },
          },
        ],
        combinator: "and",
      },
      looseTypeValidation: true,
      options: {},
    },
    pos,
  );

/**
 * Laço de 1 em 1.
 *
 * O nó Wait do n8n dorme UMA VEZ para o lote inteiro: ele resolve a
 * expressão do PRIMEIRO item e põe a execução toda para dormir. Com a
 * decisão passando a atender todos os leads da rodada (Elen, 08/12/2026:
 * *"todos"*), sem este laço o resultado seria RAJADA — todas as mensagens
 * de todos os leads no mesmo segundo, que é exatamente a cara de robô que
 * o bot inteiro existe para não ter.
 *
 * Com ele as mensagens saem EM FILA: espera a da vez, manda, volta.
 * Saída 0 = "done" (fim do laço, ninguém ligado). Saída 1 = "loop".
 */
const umPorVez = (nome, pos) =>
  no(nome, "n8n-nodes-base.splitInBatches", 3, { batchSize: 1, options: {} }, pos);

// O __cred vira os campos de autenticação do nó + a credencial do n8n.
// Segredo nenhum passa por aqui: o n8n guarda o valor, o fluxo só aponta.
const http = (nome, parameters, pos) => {
  const { __cred, ...resto } = parameters;
  if (!__cred) throw new Error(`nó HTTP sem credencial: ${nome}`);
  return no(nome, "n8n-nodes-base.httpRequest", 4.2, { ...__cred.auth, ...resto }, pos, {
    credentials: __cred.credenciais,
  });
};

/* ---------------------------------------------------------------- *
 * Corpo dos Code nodes
 * ---------------------------------------------------------------- */

/* ------------------------------------------------------------------ *
 * ⚠️ ENSAIO — a única coisa aqui que afrouxa uma regra.
 *
 * ✅ Elen (08/12/2026): *"vamos ativar essa sombra que faz isso, sem o
 * horário, assim conseguimos controlar hj o dia todo, ver o que ela faria
 * e ativar a noite."*
 *
 * Em true o motor decide IGNORANDO o relógio: de dia dá para ver o que ele
 * faria de noite, com lead de verdade, e nada sai. O motor tem duas travas
 * (ver `ensaiando` e `montar` em n8nEntry.ts): o ensaio só vale junto com a
 * sombra, e sozinho já força `enviar: false`.
 *
 * PARA SOLTAR DE VERDADE: põe false aqui E false no MODO_SOMBRA. Nesta
 * ordem — tirar a sombra sem tirar o ensaio deixaria o bot falando de dia.
 * A conferência trava se isso acontecer.
 * ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ *
 * 🔴 NO AR DE VERDADE — 08/12/2026.
 *
 * ✅ Elen: *"vamos ativar hj de noite para o diego, a partir das 18h."*
 *
 * Os dois interruptores desligados: o bot FALA, no nome do Diego, dentro
 * da janela dele (18h-8h, almoco 12h-13h30, domingo o dia todo). Fora da
 * janela e fora do piloto continua calando — isso nao depende daqui.
 *
 * A ordem importa, e foi respeitada: ENSAIO cai primeiro. O estado
 * proibido e ensaio LIGADO com sombra DESLIGADA, porque ai o bot falaria
 * no meio do expediente, por cima do consultor. A conferencia trava se
 * isso acontecer.
 *
 * PARA CALAR O BOT NA HORA: MODO_SOMBRA = true aqui, rebuild e publicar.
 * ------------------------------------------------------------------ */
const ENSAIO = false;
const MODO_SOMBRA = false;

/* ------------------------------------------------------------------ *
 * ⚠️ LER O ESTADO — a prova de que "verde" nao quer dizer "funcionou".
 *
 * Pego ao vivo em 08/12/2026 (execucao 161403): o PostgREST respondia com
 * Content-Type "application/vnd.pgrst.object+json", o n8n nao reconhecia
 * aquilo como JSON e entregava o corpo CRU dentro de { data: "..." }. Dai
 * `estado.ja_respondeu` era undefined, a falha fechada disparava e a fase 2
 * calava em TODA conversa — sem erro, sem log vermelho, fluxo verde.
 *
 * O no HTTP ja foi consertado. Isto aqui e o cinto: se um dia o content-type
 * mudar de novo, o bot continua lendo em vez de emudecer calado.
 * ------------------------------------------------------------------ */
const LER_ESTADO = `
function lerEstado(bruto) {
  let e = bruto;
  for (let i = 0; i < 3; i++) {
    if (typeof e === 'string') {
      try { e = JSON.parse(e); } catch (err) { return null; }
    } else if (e && typeof e === 'object'
               && typeof e.ja_respondeu === 'undefined'
               && typeof e.data !== 'undefined') {
      e = e.data;
    } else break;
  }
  // A trava continua a mesma: sem ja_respondeu booleano, nao ha estado.
  return (e && typeof e.ja_respondeu === 'boolean') ? e : null;
}`;

const NORMALIZAR = `// Entrada: webhook do Chatwoot (evento message_created).
// Saída: o que o motor do bot precisa saber.
${BLOCO}

const b = $json.body || $json;

// Só mensagem que ENTROU, de conversa de verdade. Nota interna nunca.
const ehEntrada = b.message_type === 'incoming' || b.message_type === 0;
const ehPrivada = b.private === true;
const conteudo  = (b.content || '').trim();
const inboxId   = Number(b.inbox && b.inbox.id);
const persona   = BotPlantao.PERSONA_POR_INBOX[inboxId];

const telefone = String(
  (b.sender && (b.sender.phone_number || b.sender.identifier)) || ''
).replace(/\\D/g, '');

const motivoIgnorar =
  !ehEntrada        ? 'não é mensagem de entrada' :
  ehPrivada         ? 'nota interna' :
  !conteudo         ? 'mensagem sem texto' :
  !persona          ? 'caixa ' + inboxId + ' não é de vendas' :
  !telefone         ? 'sem telefone' :
  b.sender && b.sender.identifier && String(b.sender.identifier).includes('@g.us')
                    ? 'mensagem de grupo' :
  // Robô e linha interna da Young também escrevem nas caixas de vendas.
  // Sem isto o bot cumprimentaria o EvolutionAPI. Ver remetente.ts.
  BotPlantao.ehRemetenteDeSistema(b.sender && b.sender.name, conteudo)
                    ? 'remetente de sistema, não é cliente' : null;

return [{ json: {
  ignorar: !!motivoIgnorar,
  motivoIgnorar,
  telefone,
  consultora: persona || null,
  inboxId,
  conversationId: b.conversation && b.conversation.id,
  nomeCliente: (b.sender && b.sender.name) || null,
  mensagemDoLead: conteudo,
  referralDoMeta: !!(b.content_attributes && b.content_attributes.external_ad_reply),
  // ⚠️ MODO SOMBRA: em true o bot decide mas NÃO envia. Comece assim.
  modoSombra: ${MODO_SOMBRA},
  // ⚠️ ENSAIO: em true decide ignorando o relógio, e nunca envia.
  // Sem isto a fase 2 cala de dia ANTES de chamar a IA, e não dá para
  // ver de dia o que ela responderia de noite.
  ensaio: ${ENSAIO},
}}];`;

const DECIDIR_SEM_IA = `// Decide usando só a abertura determinística (sem IA).
${BLOCO}
${LER_ESTADO}

const e = $('Normalizar entrada').first().json;
if (e.ignorar) {
  return [{ json: { ...e, acao: 'calar', enviar: false, mensagens: [],
                    log: 'IGNORA: ' + e.motivoIgnorar } }];
}
// ⚠️ FALHA FECHADA. A resposta boa do banco é { ja_respondeu, ja_enviadas }.
// Qualquer outra coisa (erro, timeout, corpo vazio, corpo cru embrulhado em
// { data }) e o bot CALA. Sem isto, banco fora do ar vira bot escrevendo
// para contato que a consultora já atende — e ninguém percebe, porque o
// fluxo termina verde.
const estado = lerEstado($json);
if (!estado) {
  return [{ json: { ...e, acao: 'calar', enviar: false, mensagens: [],
                    motivo: 'não consegui ler o estado no banco',
                    log: 'CALA: estado indisponível (falha fechada)' } }];
}

const d = BotPlantao.decidirSemIA({
  consultora: e.consultora,
  telefone: e.telefone,
  nomeCliente: e.nomeCliente,
  mensagemDoLead: e.mensagemDoLead,
  referralDoMeta: e.referralDoMeta,
  consultoraJaRespondeu: estado.ja_respondeu === true,
  mensagensJaEnviadas: Number(estado.ja_enviadas || 0),
  calouPorRobo: estado.calou_por_robo === true,
  modoSombra: e.modoSombra === true,
  ensaio: e.ensaio === true,
});
return [{ json: { ...e, ...d } }];`;

const PREPARAR_IA = `// Decide; se precisar de IA, monta o prompt.
${BLOCO}
${LER_ESTADO}

const e = $('Normalizar entrada').first().json;
if (e.ignorar) {
  return [{ json: { ...e, etapa: 'calar', enviar: false, mensagens: [],
                    log: 'IGNORA: ' + e.motivoIgnorar } }];
}
// ⚠️ FALHA FECHADA. A resposta boa do banco é { ja_respondeu, ja_enviadas }.
// Qualquer outra coisa (erro, timeout, corpo vazio, corpo cru embrulhado em
// { data }) e o bot CALA. Sem isto, banco fora do ar vira bot escrevendo
// para contato que a consultora já atende — e ninguém percebe, porque o
// fluxo termina verde.
const estado = lerEstado($json);
if (!estado) {
  return [{ json: { ...e, etapa: 'calar', acao: 'calar', enviar: false, mensagens: [],
                    motivo: 'não consegui ler o estado no banco',
                    log: 'CALA: estado indisponível (falha fechada)' } }];
}

const entrada = {
  consultora: e.consultora,
  telefone: e.telefone,
  nomeCliente: e.nomeCliente,
  mensagemDoLead: e.mensagemDoLead,
  referralDoMeta: e.referralDoMeta,
  consultoraJaRespondeu: estado.ja_respondeu === true,
  mensagensJaEnviadas: Number(estado.ja_enviadas || 0),
  calouPorRobo: estado.calou_por_robo === true,
  historico: estado.historico || [{ de: 'cliente', texto: e.mensagemDoLead }],
  modoSombra: e.modoSombra === true,
  ensaio: e.ensaio === true,
  emailConsultor: e.emailConsultor,
};
const p = BotPlantao.preparar(entrada);

if (p.etapa === 'calar') {
  return [{ json: { ...e, entrada, etapa: 'calar', enviar: false, mensagens: [],
                    acao: 'calar', motivo: p.motivo, log: 'CALA: ' + p.motivo } }];
}
if (p.etapa === 'responder') {
  return [{ json: { ...e, entrada, etapa: 'responder', ...p.decisao } }];
}
return [{ json: { ...e, entrada, etapa: 'perguntar_ia',
                  promptSistema: p.promptSistema, promptConversa: p.promptConversa } }];`;

const CONCLUIR_IA = `// Valida o que a IA escreveu. Reprovou, não sai.
${BLOCO}

const ctx = $('Preparar e decidir').first().json;
let bruto = '';
try {
  const r = $json;
  // Gemini: o texto vem em candidates[].content.parts[], e os pedaços de
  // raciocínio vêm no meio marcados com thought: true. Pegar o parts[0] é
  // o erro que mata a IA em silêncio.
  const cand = (r.candidates && r.candidates[0]) || null;
  const partes = (cand && cand.content && Array.isArray(cand.content.parts)) ? cand.content.parts : [];
  const doGemini = partes
    .filter((p) => p && p.thought !== true && typeof p.text === 'string')
    .map((p) => p.text)
    .join('');

  // Os outros formatos ficam como rede, caso o modelo mude de novo.
  const blocos = Array.isArray(r.content) ? r.content : [];
  const texto = blocos.find((b) => b && b.type === 'text' && typeof b.text === 'string');
  bruto = doGemini                                                 // Gemini
       || (texto && texto.text)                                    // Anthropic
       || (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content) // OpenAI
       || r.text || '';

  // Resposta cortada no meio da frase não serve: melhor a frase aprovada
  // do que mandar meia ideia para o cliente.
  const cortou = (cand && cand.finishReason === 'MAX_TOKENS') || r.stop_reason === 'max_tokens';
  if (cortou) bruto = '';
} catch (err) { bruto = ''; }

const d = BotPlantao.concluir(ctx.entrada, bruto);
return [{ json: { ...ctx, ...d, brutoDaIA: bruto } }];`;

const SEPARAR_MENSAGENS = `// Uma mensagem por item, na ordem, com a espera que vem ANTES de cada uma.
//
// Percorre TODOS os itens: numa rodada podem vir VARIOS leads.
// Antes isto lia $json, que no modo 'Run Once for All Items' e so o
// PRIMEIRO item — os outros sumiam calados.
//
// 'esperaSeg' e INCREMENTAL de proposito: quem consome isto e o laco
// 'Uma mensagem por vez', que espera e envia uma de cada vez. A primeira
// mensagem de cada lead carrega o atraso humano dele (2-8 min); as
// seguintes, so a pausa de quem digita. Assim os leads saem EM FILA, e
// nunca todos no mesmo segundo.
const saida = [];
for (const item of $input.all()) {
  const d = item.json;
  const msgs = d.mensagens || [];
  for (let i = 0; i < msgs.length; i++) {
    saida.push({ json: {
      // A MARCA INVISIVEL (U+200B) no fim de toda mensagem do bot.
      //
      // Sem ela, cada abertura que o bot manda pela Evolution cria uma
      // tarefa "Atendimento WhatsApp" NO NOME DO CONSULTOR, concluida,
      // como se ele tivesse atendido o lead de madrugada.
      //
      // A trava que ja existia na chatwoot-webhook olha
      // content_attributes.bot_plantao, que SO existe quando a mensagem
      // sai pela API do Chatwoot. O outbound e o bom dia saem pela
      // Evolution: a integracao espelha o texto no Chatwoot sem atributo
      // nenhum, e a trava passava batido. Descoberto no teste de envio de
      // 08/12/2026, horas antes de o bot entrar no ar.
      //
      // O caractere e invisivel no WhatsApp e viaja junto com o texto, o
      // que o torna uma marca sem timing e sem consulta — e o mesmo
      // truque que o bot do financeiro usa desde setembro.
      texto: msgs[i] + String.fromCharCode(8203),
      indice: i,
      esperaSeg: i === 0
        ? Number(d.atrasoSeg) || 0
        : Number((d.atrasosEntreSeg || [])[i - 1]) || 6,
      // o no de envio precisa destes tres. Sem eles a URL da Evolution
      // sai com 'undefined' no lugar da instancia, e o Chatwoot sem a
      // conversa. Nunca tinha rodado de verdade, entao nunca apareceu.
      conversationId: d.conversationId || null,
      telefone: d.telefone,
      instancia: d.instancia,
    } });
  }
}
return saida;`;

const SO_O_QUE_E_NOVO = `// TRAVA DE ULTIMA HORA: nao dizer duas vezes a mesma coisa.
//
// 13/12/2026. Duas mensagens da cliente com 12 segundos de diferenca viraram
// DUAS decisoes. As duas leram o mesmo estado ("ja enviei 6"), as duas
// escolheram a despedida, e as duas mandaram -- com 60 s de intervalo.
//
// A trava do motor (repeticao.ts) nao viu nada, e estava certa: ela compara
// com o historico, e no historico a primeira ainda nao existia. Nenhuma das
// duas execucoes PODIA saber da outra.
//
// Quem sabe e o banco: bot_plantao_posso_dizer() grava e devolve false para
// quem chegou depois. O insert e atomico, entao das duas exatamente uma
// ganha -- nao importa a ordem nem a diferenca de milissegundos.
//
// ⚠️ FALHA ABERTA, DE PROPOSITO. Resposta estranha, vazia ou fora do ar: a
// mensagem SAI. Lead sem resposta custa mais caro do que frase repetida.
const originais = $('Separar mensagens').all();
const respostas = $input.all();
const saida = [];
const cortadas = [];
for (let i = 0; i < originais.length; i++) {
  const r = respostas[i] && respostas[i].json;
  // PostgREST devolve o booleano cru; o n8n as vezes embrulha em {data:...}.
  const resposta = (r && typeof r === 'object' && 'data' in r) ? r.data : r;
  if (resposta === false || resposta === 'false') {
    cortadas.push(String(originais[i].json.texto || '').slice(0, 40));
    continue;
  }
  saida.push(originais[i]);
}
if (cortadas.length) console.log('trava de ultima hora cortou:', cortadas);
return saida;`;

const ESCOLHER_LEAD = `// Um item por lead da fila. Vem de crm.bot_plantao_leads_novos().
//
// ⚠️ ESTE era o nó que comia os leads. O nó HTTP entrega UM ITEM POR
// LINHA quando o banco devolve um array; lendo $json ele via só o
// PRIMEIRO e os outros sumiam, calados, sem log e sem erro.
//
// ✅ Elen (08/12/2026): *"todos"*. Agora percorre $input.all() e ainda
// aguenta a resposta vir embrulhada num item só.
const linhas = [];
for (const item of $input.all()) {
  const j = item.json;
  if (Array.isArray(j)) linhas.push(...j);
  else if (j && Array.isArray(j.leads)) linhas.push(...j.leads);
  else linhas.push(j);
}
return linhas
  .filter(l => l && l.telefone && l.inbox_id)
  .slice(0, 20) // teto por rodada, para não disparar em rajada
  .map(l => ({ json: l }));`;


const DECIDIR_OUTBOUND = `// Decide se puxa conversa com um lead que nunca escreveu.
${BLOCO}

// ⚠️ NAO QUEIMAR O LEAD — a trava mais importante deste no.
//
// A fila (crm.bot_plantao_leads_novos) exclui todo telefone que ja tenha
// linha em bot_plantao_log. Se o bot decidisse "calar: expediente" as 10h
// da manha, gravaria a linha e aquele lead NUNCA mais apareceria — nem a
// noite, que e exatamente a hora dele. Com a rodada de 1 em 1 minuto isso
// queimaria o funil inteiro em silencio, com o fluxo verde.
//
// Fora da janela do bot, a rodada simplesmente nao decide nada.
// No ensaio continua rodando de dia: e para isso que o ensaio existe.
if (!${ENSAIO} && !BotPlantao.botPodeFalar(new Date())) return [];

// ✅ Elen (08/12/2026): *"todos"*. TODO lead da rodada vira uma decisão.
// Antes isto lia $json — que no modo 'Run Once for All Items' é só o
// PRIMEIRO item. Os outros leads da rodada sumiam, calados, sem log.
const saida = [];

for (const item of $input.all()) {
const l = item.json;
const consultora = BotPlantao.PERSONA_POR_INBOX[Number(l.inbox_id)];

if (!consultora) {
  saida.push({ json: { ...l, acao: 'calar', enviar: false, mensagens: [],
                    motivo: 'caixa ' + l.inbox_id + ' não está no bot (sem persona cadastrada)',
                    log: 'CALA: caixa ' + l.inbox_id + ' sem persona',
                    // sem isto a linha do log diria que NÃO estava em sombra
                    modoSombra: ${MODO_SOMBRA}, ensaio: ${ENSAIO} } });
  continue;
}

// O funil também engole robô e linha interna da Young. Puxar conversa com
// um deles é pior do que responder: ninguém pediu nada. Ver remetente.ts.
if (BotPlantao.ehRemetenteDeSistema(l.nome_cliente, null)) {
  saida.push({ json: { ...l, consultora, acao: 'calar', enviar: false, mensagens: [],
                    motivo: 'remetente de sistema, não é cliente',
                    log: 'CALA: remetente de sistema (' + l.nome_cliente + ')',
                    modoSombra: ${MODO_SOMBRA}, ensaio: ${ENSAIO} } });
  continue;
}

const d = BotPlantao.decidirSemIA({
  consultora,
  telefone: l.telefone,
  nomeCliente: l.nome_cliente,
  // sem mensagemDoLead = o bot está PUXANDO conversa
  minutosDesdeCadastro: Number(l.minutos_desde_cadastro),
  consultoraJaRespondeu: false, // a função SQL já garantiu que ninguém falou
  mensagensJaEnviadas: 0,
  // ⚠️ MODO SOMBRA: em true decide mas NÃO envia. Comece assim.
  modoSombra: ${MODO_SOMBRA},
  // ⚠️ ENSAIO: em true decide ignorando o relógio, e nunca envia.
  ensaio: ${ENSAIO},
});

const p = BotPlantao.PERSONAS[consultora];
saida.push({ json: { ...l, consultora, instancia: p.instancia, ...d,
                  modoSombra: ${MODO_SOMBRA}, ensaio: ${ENSAIO} } });
}

return saida;`;

const ESCOLHER_PENDENTE = `// Um item por contato pendente. Vem de crm.bot_plantao_followup_manha().
//
// ⚠️ ESTE era o nó que comia os leads. O nó HTTP entrega UM ITEM POR
// LINHA quando o banco devolve um array; lendo $json ele via só o
// PRIMEIRO e os outros sumiam, calados, sem log e sem erro.
//
// ✅ Elen (08/12/2026): *"todos"*. Agora percorre $input.all() e ainda
// aguenta a resposta vir embrulhada num item só.
const linhas = [];
for (const item of $input.all()) {
  const j = item.json;
  if (Array.isArray(j)) linhas.push(...j);
  else if (j && Array.isArray(j.leads)) linhas.push(...j.leads);
  else linhas.push(j);
}
return linhas
  .filter(l => l && l.telefone && l.consultora)
  .slice(0, 30)
  .map(l => ({ json: l }));`;

const DECIDIR_BOM_DIA = `// O bom dia das 7h45 para quem o bot atendeu e nao respondeu.
${BLOCO}

// Mesma historia do outbound: percorre TODOS os pendentes da rodada.
const saida = [];

for (const item of $input.all()) {
const l = item.json;

// Rede por cima da rede: se um robô escapou das outras duas travas ontem à
// noite, ele não ganha "Bom dia!" às 7h45 por cima. Ver remetente.ts.
if (BotPlantao.ehRemetenteDeSistema(l.nome_cliente, null)) {
  saida.push({ json: { ...l, acao: 'calar', enviar: false, mensagens: [],
                    motivo: 'remetente de sistema, não é cliente',
                    log: 'CALA: remetente de sistema (' + l.nome_cliente + ')',
                    modoSombra: ${MODO_SOMBRA}, ensaio: ${ENSAIO} } });
  continue;
}

const d = BotPlantao.decidirBomDia({
  consultora: l.consultora,
  telefone: l.telefone,
  nomeCliente: l.nome_cliente,
  leadRespondeu: l.lead_respondeu === true,
  jaMandouBomDia: l.ja_mandou_bom_dia === true,
  minutosDesdeUltimaDoBot: Number(l.minutos_desde_ultima_do_bot),
  // A LINGUA da conversa de ontem a noite. Sem isto o bot falaria espanhol
  // o plantao inteiro e "Bom dia!" as 7h45, que e pior do que nunca ter
  // falado espanhol. A coluna veio na funcao crm.bot_plantao_followup_manha
  // em 08/12/2026; quem decide a lingua continua sendo o codigo, nao o DDI.
  ultimaDoCliente: l.ultima_do_cliente,
  // ⚠️ ISTO ESTAVA CRAVADO EM true. Os outros tres fluxos liam o
  // interruptor; este nao. Resultado: o bom dia das 7h45 decidiria,
  // gravaria "sombra" no log e NAO MANDARIA NADA — para sempre, com o
  // fluxo verde. Nunca apareceu porque ele nunca rodou numa manha real.
  modoSombra: ${MODO_SOMBRA},
  ensaio: ${ENSAIO},
});

const p = BotPlantao.PERSONAS[l.consultora] || {};
saida.push({ json: { ...l, instancia: p.instancia, conversationId: l.conversation_id,
                  ...d, modoSombra: ${MODO_SOMBRA}, ensaio: ${ENSAIO} } });
}

return saida;`;
const GRAVAR = `// Monta a linha do registro (vai para crm.bot_plantao_log).
//
// UMA linha por decisão, e ele é alimentado DIRETO pelo nó que decidiu —
// não depois do envio. Depois do envio o item em mãos é a RESPOSTA da API,
// não a decisão: 'enviou' saía sempre false e o resto nulo. A linha diz o
// que o bot DECIDIU; quem conta se a mensagem saiu é a própria conversa.
return $input.all().map(item => {
const d = item.json;
return { json: {
  telefone: d.telefone,
  consultora: d.consultora,
  conversation_id: d.conversationId || null,
  acao: d.acao || 'calar',
  enviou: d.enviar === true,
  origem: d.origem || null,
  mensagens: d.mensagens || [],
  motivo: d.motivo || d.motivoIgnorar || null,
  atraso_seg: d.atrasoSeg || null,
  visita_iso: d.visitaConfirmadaISO || null,
  modo_sombra: d.modoSombra === true,
} };
});`;

/* ---------------------------------------------------------------- *
 * Montagem
 * ---------------------------------------------------------------- */

/**
 * Credencial de e-mail da casa. A mesma `gmailOAuth2` "Chave Comercial"
 * que já envia em 6 fluxos ativos do n8n, remetente comercial@. Não criar
 * credencial nova: esta já foi testada ponta a ponta (01/10/2026).
 */
const GMAIL_COMERCIAL = {
  gmailOAuth2: { id: "rhzl4WyoCwpAXDPM", name: "Chave Comercial" },
};

/* ---------------------------------------------------------------- *
 * ENDEREÇOS E CREDENCIAIS
 *
 * ⛔ Conferido na instância dela em 08/12/2026: `$env` responde
 * "access to env vars denied" (N8N_BLOCK_ENV_ACCESS_IN_NODE ligado) e a
 * aba Variables é de plano pago. Os dois caminhos de variável estão
 * fechados — então o fluxo não pode depender de nenhum dos dois.
 *
 * O que funciona ali, e o que os outros bots dela já usam, é CREDENCIAL
 * do n8n. O endereço (que não é segredo) fica aqui; o segredo fica
 * guardado no n8n e nunca encosta neste arquivo nem no JSON gerado.
 * ---------------------------------------------------------------- */

const SUPA = "https://vvtympzatclvjaqucebr.supabase.co";
// Lido de um fluxo dela que já manda WhatsApp (Bot WhatsApp financeiro).
const EVOLUTION = "https://evolution-api-production-896d.up.railway.app";
const CHATWOOT = "https://chatwoot-production-1787.up.railway.app";
const CHATWOOT_CONTA = 1;

// Já existiam na instância dela, em uso por outros fluxos.
const CRED_SUPABASE = {
  auth: { authentication: "predefinedCredentialType", nodeCredentialType: "supabaseApi" },
  credenciais: { supabaseApi: { id: "sAvkHSE2Xmexrzyh", name: "Supabase account 2" } },
};
// Atenção: a credencial googlePalmApi do n8n manda a chave como ?key= na
// URL, não como cabeçalho. É o padrão dele e o mesmo dos outros fluxos
// Gemini dela — por isso o nó NÃO manda mais x-goog-api-key na mão.
const CRED_GEMINI = {
  auth: { authentication: "predefinedCredentialType", nodeCredentialType: "googlePalmApi" },
  credenciais: { googlePalmApi: { id: "ykiZltvtxuQ7t8xk", name: "Gemini API AI Studio account" } },
};
// Criadas em 08/12/2026, vazias: a Elen cola o valor no n8n.
const CRED_CHATWOOT = {
  auth: { authentication: "genericCredentialType", genericAuthType: "httpHeaderAuth" },
  credenciais: { httpHeaderAuth: { id: "zCWT2OZj9fu56AsM", name: "Chatwoot - Bot de Plantao" } },
};
const CRED_EVOLUTION = {
  auth: { authentication: "genericCredentialType", genericAuthType: "httpHeaderAuth" },
  credenciais: { httpHeaderAuth: { id: "ht0rPUxWazaeso4V", name: "Evolution - Bot de Plantao" } },
};

/**
 * A trava de ultima hora, entre separar as mensagens e a fila de envio.
 *
 * Vai AQUI, e nao depois da espera, de proposito: assim ela roda poucos
 * milissegundos depois da decisao. A janela em que duas decisoes podem se
 * atropelar deixa de ser os 1-2 minutos do atraso humano e passa a ser o
 * tempo de uma chamada HTTP.
 *
 * Nao mexe no laco nem no no de envio: o filtro devolve MENOS itens, e o
 * resto do fluxo continua igual.
 */
function travaDeUltimaHora(nos, liga, x) {
  nos.push(
    http(
      "Posso dizer?",
      {
        __cred: CRED_SUPABASE,
        method: "POST",
        url: `${SUPA}/rest/v1/rpc/bot_plantao_posso_dizer`,
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: "Content-Type", value: "application/json" },
            { name: "Content-Profile", value: "crm" },
          ],
        },
        sendBody: true,
        specifyBody: "json",
        jsonBody:
          "={{ JSON.stringify({ p_telefone: $json.telefone, p_texto: $json.texto }) }}",
        // Mesmo cuidado do "Buscar estado": formato cravado em json, senao o
        // n8n entrega o corpo cru dentro de { data: "..." }. E neverError
        // para que banco fora do ar NAO cale o bot.
        options: {
          response: { response: { neverError: true, responseFormat: "json" } },
        },
      },
      [x, 60],
    ),
  );
  nos.push(code("So o que e novo", SO_O_QUE_E_NOVO, [x, 340]));
  liga("Separar mensagens", "Posso dizer?");
  liga("Posso dizer?", "So o que e novo");
  liga("So o que e novo", "Uma mensagem por vez");
}

function montar(comIA) {
  seq = 0;
  const nos = [];
  const lig = {};
  const liga = (de, para, saida = 0) => {
    lig[de] = lig[de] || { main: [] };
    while (lig[de].main.length <= saida) lig[de].main.push([]);
    lig[de].main[saida].push({ node: para, type: "main", index: 0 });
  };

  nos.push(
    no(
      "Webhook Chatwoot",
      "n8n-nodes-base.webhook",
      2,
      {
        httpMethod: "POST",
        path: comIA ? "bot-plantao" : "bot-plantao-fase1",
        responseMode: "onReceived",
        options: {},
      },
      [0, 300],
      { webhookId: idWebhook() },
    ),
  );
  nos.push(code("Normalizar entrada", NORMALIZAR, [220, 300]));

  nos.push(
    http(
      "Buscar estado",
      {
        __cred: CRED_SUPABASE,
        method: "POST",
        url: `${SUPA}/rest/v1/rpc/bot_plantao_estado`,
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: "Content-Type", value: "application/json" },
            { name: "Content-Profile", value: "crm" },
          ],
        },
        sendBody: true,
        specifyBody: "json",
        jsonBody: '={{ JSON.stringify({ p_telefone: $json.telefone }) }}',
        // ⚠️ Sem o Accept "application/vnd.pgrst.object+json", e com o formato
        // cravado em json. O n8n NAO reconhece aquele content-type como JSON:
        // entrega o corpo cru dentro de { data: "..." }, `ja_respondeu` vira
        // undefined e a falha fechada cala o bot — SEMPRE, com o fluxo verde.
        options: {
          response: { response: { neverError: true, responseFormat: "json" } },
        },
      },
      [440, 300],
    ),
  );

  const nomeDecisor = comIA ? "Preparar e decidir" : "Decidir (sem IA)";
  nos.push(code(nomeDecisor, comIA ? PREPARAR_IA : DECIDIR_SEM_IA, [660, 300]));

  liga("Webhook Chatwoot", "Normalizar entrada");
  liga("Normalizar entrada", "Buscar estado");
  liga("Buscar estado", nomeDecisor);

  let antesDoEnvio = nomeDecisor;

  if (comIA) {
    nos.push(seEhVerdade("Precisa da IA?", "={{ $json.etapa === 'perguntar_ia' }}", [880, 300]));
    nos.push(
      http(
        "Chamar IA",
        {
          __cred: CRED_GEMINI,
          method: "POST",
          url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
          sendHeaders: true,
          headerParameters: {
            parameters: [
              { name: "Content-Type", value: "application/json" },
            ],
          },
          sendBody: true,
          specifyBody: "json",
          jsonBody:
            "={{ JSON.stringify({   contents: [{ role: 'user', parts: [{ text: $json.promptConversa }] }],   systemInstruction: { parts: [{ text: $json.promptSistema }] },   generationConfig: {     maxOutputTokens: 2048,     thinkingConfig: { thinkingLevel: 'minimal' }   } }) }}",
          options: { timeout: 20000, response: { response: { neverError: true } } },
        },
        [1100, 200],
      ),
    );
    nos.push(code("Concluir com validação", CONCLUIR_IA, [1320, 200]));
    nos.push(no("Juntar", "n8n-nodes-base.noOp", 1, {}, [1540, 300]));

    liga(nomeDecisor, "Precisa da IA?");
    liga("Precisa da IA?", "Chamar IA", 0);
    liga("Precisa da IA?", "Juntar", 1);
    liga("Chamar IA", "Concluir com validação");
    liga("Concluir com validação", "Juntar");
    antesDoEnvio = "Juntar";
  }

  nos.push(seEhVerdade("Vai enviar?", "={{ $json.enviar === true }}", [1760, 300]));
  liga(antesDoEnvio, "Vai enviar?");

  nos.push(code("Separar mensagens", SEPARAR_MENSAGENS, [1980, 200]));
  nos.push(umPorVez("Uma mensagem por vez", [2200, 200]));
  nos.push(
    no(
      "Esperar a vez",
      "n8n-nodes-base.wait",
      1.1,
      { amount: "={{ $json.esperaSeg }}", unit: "seconds" },
      [2420, 200],
      { webhookId: idWebhook() },
    ),
  );
  nos.push(
    http(
      "Enviar pelo Chatwoot",
      {
        __cred: CRED_CHATWOOT,
        method: "POST",
        url: `=${CHATWOOT}/api/v1/accounts/${CHATWOOT_CONTA}/conversations/{{ $json.conversationId }}/messages`,
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: "Content-Type", value: "application/json" },
          ],
        },
        sendBody: true,
        specifyBody: "json",
        jsonBody:
          "={{ JSON.stringify({ content: $json.texto, message_type: 'outgoing', content_attributes: { bot_plantao: true } }) }}",
        options: { response: { response: { neverError: true } } },
      },
      [2640, 200],
    ),
  );

  liga("Vai enviar?", "Separar mensagens", 0);
  travaDeUltimaHora(nos, liga, 2090);
  liga("Uma mensagem por vez", "Esperar a vez", 1); // saída "loop"
  liga("Esperar a vez", "Enviar pelo Chatwoot");
  liga("Enviar pelo Chatwoot", "Uma mensagem por vez"); // volta para a próxima

    // --- aviso de visita para o consultor -------------------------------
  // Sai em paralelo com a mensagem do WhatsApp: o e-mail não precisa
  // esperar os 2-8 min de atraso humano. Em modo sombra não sai (enviar=false).
  if (comIA) {
    nos.push(
      seEhVerdade(
        "Marcou visita?",
        "={{ $json.enviar === true && !!$json.email && !!$json.email.para }}",
        [1100, 820],
      ),
    );
    nos.push(
      no(
        "Avisar o consultor",
        "n8n-nodes-base.gmail",
        2.1,
        {
          sendTo: "={{ $json.email.para }}",
          subject: "={{ $json.email.assunto }}",
          emailType: "text",
          message: "={{ $json.email.corpo }}",
          options: { appendAttribution: false },
        },
        [1320, 820],
        { credentials: GMAIL_COMERCIAL, onError: "continueRegularOutput" },
      ),
    );
  }

nos.push(code("Montar registro", GRAVAR, [1980, 420]));
  nos.push(
    http(
      "Gravar no log",
      {
        __cred: CRED_SUPABASE,
        method: "POST",
        url: `${SUPA}/rest/v1/bot_plantao_log`,
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: "Content-Type", value: "application/json" },
            { name: "Content-Profile", value: "crm" },
            { name: "Prefer", value: "return=minimal" },
          ],
        },
        sendBody: true,
        specifyBody: "json",
        jsonBody: "={{ JSON.stringify($json) }}",
        // ⚠️ SEM neverError aqui, de propósito. É o último nó: se a
        // gravação falhar, a execução tem que ficar VERMELHA no n8n. Com
        // neverError, um INSERT recusado pelo banco (ex.: not-null) fazia
        // o fluxo terminar verde com o log vazio. Pego em 08/12/2026.
        options: {},
      },
      [2200, 420],
    ),
  );

  // O log sai DIRETO do nó que decidiu, não depois do envio: uma linha por
  // decisão, com a decisão inteira. Antes o ramo do envio entregava a
  // resposta da API no lugar da decisão, e a linha ia quase toda nula.
  liga(antesDoEnvio, "Montar registro");
  liga("Montar registro", "Gravar no log");
  if (comIA) {
    liga("Juntar", "Marcou visita?");
    liga("Marcou visita?", "Avisar o consultor", 0);
  }

  return {
    name: comIA ? "Bot de Plantão (fase 2, com IA)" : "Bot de Plantão (fase 1, sem IA)",
    nodes: nos,
    connections: lig,
    settings: { executionOrder: "v1" },
    pinData: {},
  };
}

/* ---------------------------------------------------------------- *
 * Outbound: lead que entrou no funil e nunca escreveu
 * ---------------------------------------------------------------- */

function montarOutbound() {
  seq = 0;
  const nos = [];
  const lig = {};
  const liga = (de, para, saida = 0) => {
    lig[de] = lig[de] || { main: [] };
    while (lig[de].main.length <= saida) lig[de].main.push([]);
    lig[de].main[saida].push({ node: para, type: "main", index: 0 });
  };

  nos.push(
    no(
      "A cada 1 min",
      "n8n-nodes-base.scheduleTrigger",
      1.2,
      // ✅ Elen (08/12/2026): *"quando os leads entrarem no funil, ele deve
      // chamar na hr"*. Com rodada de 15 min o lead esperava, em media, 7 min
      // so para ser VISTO. De 1 em 1 minuto ele e visto quase na hora.
      // Custo: a consulta leva 80 ms e so roda dentro da janela do bot.
      { rule: { interval: [{ field: "minutes", minutesInterval: 1 }] } },
      [0, 300],
    ),
  );
  nos.push(
    http(
      "Buscar leads novos",
      {
        __cred: CRED_SUPABASE,
        method: "POST",
        url: `${SUPA}/rest/v1/rpc/bot_plantao_leads_novos`,
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: "Content-Type", value: "application/json" },
            { name: "Content-Profile", value: "crm" },
          ],
        },
        sendBody: true,
        specifyBody: "json",
        jsonBody: '={{ JSON.stringify({ p_horas: 12 }) }}',
        options: { response: { response: { neverError: true } } },
      },
      [220, 300],
    ),
  );
  nos.push(code("Escolher lead", ESCOLHER_LEAD, [440, 300]));
  nos.push(code("Decidir outbound", DECIDIR_OUTBOUND, [660, 300]));
  nos.push(seEhVerdade("Vai enviar?", "={{ $json.enviar === true }}", [880, 300]));
  nos.push(code("Separar mensagens", SEPARAR_MENSAGENS, [1100, 200]));
  nos.push(umPorVez("Uma mensagem por vez", [1320, 200]));
  nos.push(
    no(
      "Esperar a vez",
      "n8n-nodes-base.wait",
      1.1,
      { amount: "={{ $json.esperaSeg }}", unit: "seconds" },
      [1540, 200],
      { webhookId: idWebhook() },
    ),
  );
  // Outbound vai pela Evolution: o lead ainda não tem conversa no Chatwoot.
  // A integração Evolution->Chatwoot cria a conversa sozinha (autoCreate).
  nos.push(
    http(
      "Enviar pela Evolution",
      {
        __cred: CRED_EVOLUTION,
        method: "POST",
        url: `=${EVOLUTION}/message/sendText/{{ $json.instancia }}`,
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: "Content-Type", value: "application/json" },
          ],
        },
        sendBody: true,
        specifyBody: "json",
        jsonBody:
          "={{ JSON.stringify({ number: $json.telefone, text: $json.texto }) }}",
        options: { response: { response: { neverError: true } } },
      },
      [1760, 200],
    ),
  );
  nos.push(code("Montar registro", GRAVAR, [1100, 420]));
  nos.push(
    http(
      "Gravar no log",
      {
        __cred: CRED_SUPABASE,
        method: "POST",
        url: `${SUPA}/rest/v1/bot_plantao_log`,
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: "Content-Type", value: "application/json" },
            { name: "Content-Profile", value: "crm" },
            { name: "Prefer", value: "return=minimal" },
          ],
        },
        sendBody: true,
        specifyBody: "json",
        jsonBody: "={{ JSON.stringify($json) }}",
        // ⚠️ SEM neverError aqui, de propósito. É o último nó: se a
        // gravação falhar, a execução tem que ficar VERMELHA no n8n. Com
        // neverError, um INSERT recusado pelo banco (ex.: not-null) fazia
        // o fluxo terminar verde com o log vazio. Pego em 08/12/2026.
        options: {},
      },
      [1320, 420],
    ),
  );

  liga("A cada 1 min", "Buscar leads novos");
  liga("Buscar leads novos", "Escolher lead");
  liga("Escolher lead", "Decidir outbound");
  liga("Decidir outbound", "Vai enviar?");
  liga("Vai enviar?", "Separar mensagens", 0);
  travaDeUltimaHora(nos, liga, 1210);
  liga("Uma mensagem por vez", "Esperar a vez", 1); // saída "loop"
  liga("Esperar a vez", "Enviar pela Evolution");
  liga("Enviar pela Evolution", "Uma mensagem por vez"); // volta para a próxima
  // O log sai DIRETO do nó que decidiu: uma linha por lead da rodada,
  // calando ou falando, sem depender de o envio ter chegado ao fim.
  liga("Decidir outbound", "Montar registro");
  liga("Montar registro", "Gravar no log");

  return {
    name: "Bot de Plantão (outbound: lead novo no funil)",
    nodes: nos,
    connections: lig,
    settings: { executionOrder: "v1" },
    pinData: {},
  };
}

/**
 * Fluxo 4 - follow-up da manha ("bom dia" das 7h45).
 *
 * Elen (03/12/2026). Acorda de 15 em 15 min; quem segura a hora e o motor,
 * em BRT. So a batida das 7h45 passa pela trava `naJanelaDoBomDia`.
 */
function montarFollowUpManha() {
  seq = 0;
  const nos = [];
  const lig = {};
  const liga = (de, para, saida = 0) => {
    lig[de] = lig[de] || { main: [] };
    while (lig[de].main.length <= saida) lig[de].main.push([]);
    lig[de].main[saida].push({ node: para, type: "main", index: 0 });
  };

  nos.push(
    no(
      "A cada 15 min (manha)",
      "n8n-nodes-base.scheduleTrigger",
      1.2,
      { rule: { interval: [{ field: "minutes", minutesInterval: 15 }] } },
      [0, 300],
    ),
  );
  nos.push(
    http(
      "Buscar quem nao respondeu",
      {
        __cred: CRED_SUPABASE,
        method: "POST",
        url: `${SUPA}/rest/v1/rpc/bot_plantao_followup_manha`,
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: "Content-Type", value: "application/json" },
            { name: "Content-Profile", value: "crm" },
          ],
        },
        options: { response: { response: { neverError: true } } },
      },
      [220, 300],
    ),
  );
  nos.push(code("Escolher pendente", ESCOLHER_PENDENTE, [440, 300]));
  nos.push(code("Decidir bom dia", DECIDIR_BOM_DIA, [660, 300]));
  nos.push(seEhVerdade("Vai enviar?", "={{ $json.enviar === true }}", [880, 300]));
  nos.push(code("Separar mensagens", SEPARAR_MENSAGENS, [1100, 200]));
  nos.push(umPorVez("Uma mensagem por vez", [1320, 200]));
  nos.push(
    no(
      "Esperar a vez",
      "n8n-nodes-base.wait",
      1.1,
      { amount: "={{ $json.esperaSeg }}", unit: "seconds" },
      [1540, 200],
      { webhookId: idWebhook() },
    ),
  );
  // Vai pela Evolution, como o outbound: parte destes contatos nasceu la e
  // pode nao ter conversation_id gravado no log.
  nos.push(
    http(
      "Enviar pela Evolution",
      {
        __cred: CRED_EVOLUTION,
        method: "POST",
        url: `=${EVOLUTION}/message/sendText/{{ $json.instancia }}`,
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: "Content-Type", value: "application/json" },
          ],
        },
        sendBody: true,
        specifyBody: "json",
        jsonBody:
          "={{ JSON.stringify({ number: $json.telefone, text: $json.texto }) }}",
        options: { response: { response: { neverError: true } } },
      },
      [1760, 200],
    ),
  );
  nos.push(code("Montar registro", GRAVAR, [1100, 420]));
  nos.push(
    http(
      "Gravar no log",
      {
        __cred: CRED_SUPABASE,
        method: "POST",
        url: `${SUPA}/rest/v1/bot_plantao_log`,
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: "Content-Type", value: "application/json" },
            { name: "Content-Profile", value: "crm" },
            { name: "Prefer", value: "return=minimal" },
          ],
        },
        sendBody: true,
        specifyBody: "json",
        jsonBody: "={{ JSON.stringify($json) }}",
        // ⚠️ SEM neverError aqui, de propósito. É o último nó: se a
        // gravação falhar, a execução tem que ficar VERMELHA no n8n. Com
        // neverError, um INSERT recusado pelo banco (ex.: not-null) fazia
        // o fluxo terminar verde com o log vazio. Pego em 08/12/2026.
        options: {},
      },
      [1320, 420],
    ),
  );

  liga("A cada 15 min (manha)", "Buscar quem nao respondeu");
  liga("Buscar quem nao respondeu", "Escolher pendente");
  liga("Escolher pendente", "Decidir bom dia");
  liga("Decidir bom dia", "Vai enviar?");
  liga("Vai enviar?", "Separar mensagens", 0);
  travaDeUltimaHora(nos, liga, 1210);
  liga("Uma mensagem por vez", "Esperar a vez", 1); // saída "loop"
  liga("Esperar a vez", "Enviar pela Evolution");
  liga("Enviar pela Evolution", "Uma mensagem por vez"); // volta para a próxima
  // O log sai DIRETO do nó que decidiu: uma linha por lead da rodada,
  // calando ou falando, sem depender de o envio ter chegado ao fim.
  liga("Decidir bom dia", "Montar registro");
  liga("Montar registro", "Gravar no log");

  return {
    name: "Bot de Plantao (bom dia das 7h45)",
    nodes: nos,
    connections: lig,
    settings: { executionOrder: "v1" },
    pinData: {},
  };
}
await mkdir(SAIDA_DIR, { recursive: true });
const saidas = [
  ["workflow-fase1-sem-ia.json", montar(false)],
  ["workflow-fase2-com-ia.json", montar(true)],
  ["workflow-outbound-lead-novo.json", montarOutbound()],
  ["workflow-followup-manha.json", montarFollowUpManha()],
];
for (const [arquivo, wf] of saidas) {
  await writeFile(path.join(SAIDA_DIR, arquivo), JSON.stringify(wf, null, 2), "utf8");
  console.log(`${arquivo}: ${wf.nodes.length} nós`);
}
console.log("\nImporte como fluxo NOVO. Rode em 'Execute workflow' antes de ativar.");
console.log(`modo sombra: ${MODO_SOMBRA ? "LIGADO" : "DESLIGADO"} | ensaio: ${ENSAIO ? "LIGADO" : "desligado"} (nos QUATRO fluxos)`);
