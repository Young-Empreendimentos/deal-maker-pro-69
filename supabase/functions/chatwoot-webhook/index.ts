import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

// Recebe os eventos do Chatwoot (webhook) e espelha as mensagens no Supabase.
// v20 (2026-09-10): ROTEAMENTO POR CAIXA, fail-closed. Regra da Elen: caixa que NÃO é de vendas NUNCA cai no CRM.
//   1) Toda mensagem passa primeiro pela RPC public.chatwoot_gravar_mensagem, que consulta chatwoot.caixas
//      (caixas de ÁREA: 6 Financeiro → bot_financeiro.atendimento_mensagens, 7 Licenciamento →
//      chatwoot.mensagens_licenciamento, 8 Novos Negocios → chatwoot.mensagens_novos_negocios) e grava lá.
//      Celular novo de área = criar a tabela + 1 linha em chatwoot.caixas. Nada muda aqui.
//   2) Se a RPC devolve 'ignorada' (caixa não é de área), só vai para o espelho do CRM se a caixa estiver
//      cadastrada em crm.crm_atendimento_inbox (VENDAS). Qualquer outra caixa é IGNORADA e logada.
//   3) Erro na RPC = para aqui (não cai no CRM por engano).
// Escrita via service role (o app só lê). Segurança: secret opcional (?s=).
//
// v21 (2026-12-08): a mensagem do BOT DE PLANTÃO não gera tarefa "Atendimento WhatsApp".
//   Ela continua sendo espelhada no CRM — a consultora precisa ver o que foi dito na conversa
//   dela — mas a tarefa sairia NO NOME DELA, como se tivesse atendido de madrugada.
//   O bot marca as mensagens dele com content_attributes.bot_plantao = true.
//
// v22 (2026-12-08, horas depois): a v21 só pegava METADE do bot.
//   content_attributes.bot_plantao só existe quando a mensagem sai pela API do Chatwoot —
//   que é o caminho da RESPOSTA (fase 2). A ABERTURA de lead novo e o BOM DIA das 7h45 saem
//   pela EVOLUTION, e a integração Evolution→Chatwoot espelha o texto SEM atributo nenhum.
//   Resultado: toda abertura criava a tarefa falsa, exatamente o que a v21 queria impedir.
//   Achado no primeiro teste de envio real, horas antes de o bot entrar no ar.
//   Agora o bot também assina o texto com a MARCA invisível U+200B (mesmo truque do bot do
//   financeiro desde setembro): ela viaja junto com a mensagem, não depende de atributo,
//   de consulta nem de tempo. As duas travas valem; basta uma delas reconhecer.
//
// v43 (2026-12-09): AUTOR REAL + inbox_id no espelho do CRM. Antes autor_nome vinha sempre "Elen"
//   (o proxy envia com o token de admin, e o Chatwoot atribui a saída ao dono do token). Agora o
//   autor sai da ASSINATURA do texto (*Nome:*) p/ saídas pela tela, com fallbacks; e grava a caixa.
//
// v44 (2026-12-09): o match telefone→negociação PREFERE a negociação do DONO DA CAIXA. Quando o
//   mesmo número está em leads de consultores diferentes (lead duplicado), a conversa segue quem é
//   dono da caixa — não "a mais nova" (que deixava uma duplicata de outro consultor roubar a
//   conversa, ex.: Mathias/Diego). Passa p_owner_user_id (dono da caixa) p/ crm_deal_por_telefone.

const CW_URL = Deno.env.get("CHATWOOT_URL") ?? "";
const CW_ACC = Deno.env.get("CHATWOOT_ACCOUNT_ID") ?? "1";
const CW_TOKEN = Deno.env.get("CHATWOOT_API_TOKEN") ?? "";
const EVO_URL = (Deno.env.get("EVOLUTION_URL") ?? "").trim();
const EVO_KEY = (Deno.env.get("EVOLUTION_API_KEY") ?? "").trim();
const EVO_INST = (Deno.env.get("EVOLUTION_INSTANCE") ?? "").trim();
const INBOX_FINANCEIRO = 6; // só para classificar saída do bot financeiro

// Busca a foto de perfil do WhatsApp na Evolution e seta como avatar do contato no Chatwoot.
// Usa a instância DA CAIXA (cada número tem a sua); cai na global EVO_INST se não vier.
// Best-effort: se faltar config, não tiver foto ou der erro, apenas ignora (fica nas iniciais).
async function sincronizarFoto(contactId: number | undefined, phone: string, jaTem: boolean, instancia?: string | null) {
  const inst = (instancia || EVO_INST || "").trim();
  if (jaTem || !contactId || !phone || !EVO_URL || !EVO_KEY || !inst || !CW_TOKEN) return;
  try {
    const pr = await fetch(`${EVO_URL}/chat/fetchProfilePictureUrl/${inst}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": EVO_KEY },
      body: JSON.stringify({ number: phone.replace(/[^0-9]/g, "") }),
    });
    const pj = await pr.json().catch(() => null);
    const foto = pj?.profilePictureUrl;
    if (!foto) return;
    await fetch(`${CW_URL}/api/v1/accounts/${CW_ACC}/contacts/${contactId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "api_access_token": CW_TOKEN },
      body: JSON.stringify({ avatar_url: foto }),
    });
  } catch (_e) { /* foto é opcional; ignora */ }
}

// ---- Classificacao de saida do bot financeiro (v17, 2026-09-03) ----
// Uma saida e' do BOT se (a) termina/contem a MARCA invisivel U+200B que os nos de IA anexam,
// ou (b) casa com um dos textos fixos abaixo. Manter em sincronia com o bloco v7 do Determinar Estado.
const MARCA_BOT = String.fromCharCode(8203);
const BOT_FIN = [/Bem-vindo ao atendimento Young/, /Op..o inv.lida/, /N.o entendi\. .{0,4} Digite o n.mero/, /informe o seu .{0,4}CPF ou CNPJ/,
  /Valores em atraso:/, /Aqui est.\(.o\) seu\(s\) boleto/, /Em breve um atendente/, /Recebemos o seu comprovante/,
  /Recebemos o seu arquivo/, /^Em breve te retornaremos/, /Atendimento encerrado/, /s. consigo entender mensagens de texto/,
  /N.o consegui identificar um CPF/, /n.o parece um CPF/, /n.o encontrado em nosso sistema/, /n.o est. autorizado a receber/,
  /Boleto . vencimento/, /Recebemos o seu pedido para falar/, /Tivemos um problema t.cnico/, /ainda n.o teve o boleto gerado/,
  /n.o encontramos valores em atraso/, /n.o encontramos nenhuma parcela vencida/, /N.o encontramos parcelas em aberto/, /Documento inv.lido/,
  /Este contato n.o est. autorizado/, /Pedimos desculpas pelo inc.modo/, /Se tiver alguma d.vida sobre esses valores/,
  /Os valores que te passei valiam/, /Vou pedir para uma atendente te ajudar/, /Tive um problema t.cnico aqui/,
  /Para n.o te passar um valor errado/, /Me manda o comprovante por aqui/, /Esse assunto . com o nosso administrativo/,
  /Nosso atendimento humano funciona/, /Para calcular a quita/, /^Anotado/, /Pode enviar por aqui a .{0,2}nota fiscal/,
  /tratados pelo nosso administrativo/, /N.o consegui entender o .udio/, /longo demais para eu entender/, /Quer o boleto deste m.s/];
function ehBotFinanceiro(t: string): boolean {
  return t.indexOf(MARCA_BOT) !== -1 || BOT_FIN.some((re) => re.test(t));
}

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);
    const secret = Deno.env.get("CHATWOOT_WEBHOOK_SECRET") ?? "";
    if (secret && url.searchParams.get("s") !== secret) return new Response("forbidden", { status: 403 });

    const body = await req.json().catch(() => ({} as any));
    if (body?.event !== "message_created") return new Response("ignored", { status: 200 });
    const ehPrivada = body?.private === true || body?.message?.private === true;

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const inboxIdEvt = Number(body?.conversation?.inbox_id ?? body?.inbox?.id ?? 0);

    // ---- 1) CAIXAS DE ÁREA (Financeiro, Licenciamento, Novos Negocios...): NAO alimentam o CRM.
    //      Copia analitica propria por area (RLS ligada, so service role le), roteada por chatwoot.caixas.
    //      Decisao da Elen: 2026-09-01 (Financeiro fora do CRM), 2026-09-02 (copia analitica),
    //      2026-09-10 (schema chatwoot, uma tabela por area; caixa de area NUNCA no CRM).
    //      Notas privadas SAO gravadas (origem 'nota'): e' onde fica a transcricao dos audios.
    {
      const conv = body.conversation ?? {};
      const mt = body.message_type ?? body.message?.message_type;
      const ehIn  = mt === "incoming" || mt === 0;
      const ehOut = mt === "outgoing" || mt === 1;
      const ehAct = mt === "activity" || mt === 2;
      const conteudo = String(body.content ?? "");
      const sourceId = body.source_id ?? body.message?.source_id ?? "";
      let origem = "sistema", direcao = "sistema";
      if (ehPrivada) { origem = "nota"; direcao = "nota"; }
      else if (ehIn) { origem = "cliente"; direcao = "in"; }
      else if (ehOut) {
        direcao = "out";
        if (inboxIdEvt === INBOX_FINANCEIRO && ehBotFinanceiro(conteudo)) origem = "bot";
        else if (!sourceId) origem = "atendente_chatwoot";     // digitado na tela do Chatwoot
        else origem = "whats_web";                             // equipe pelo WhatsApp Web / app / robos internos
      }
      const anexos = Array.isArray(body.attachments) && body.attachments.length
        ? body.attachments.map((a: any) => ({ tipo: a.file_type, tamanho: a.file_size, extensao: a.extension }))
        : null;
      const rawT = body.created_at;
      const msgEm = typeof rawT === "number" ? new Date(rawT * 1000).toISOString()
        : (rawT ? new Date(rawT).toISOString() : new Date().toISOString());
      const mid = body.id ?? body.message?.id ?? null;
      const { data: destino, error } = await admin.rpc("chatwoot_gravar_mensagem", { p: {
        inbox_id: inboxIdEvt,
        chatwoot_message_id: mid,
        conversation_id: conv.id ?? null,
        telefone: conv?.meta?.sender?.phone_number ?? null,
        contato_nome: conv?.meta?.sender?.name ?? null,
        direcao, origem,
        autor: body?.sender?.name ?? null,
        tipo: anexos ? anexos[0].tipo : (ehAct ? "activity" : (body.content_type ?? "text")),
        conteudo,
        anexos,
        status_conversa: conv.status ?? null,
        responsavel: conv?.meta?.assignee?.name ?? null,
        msg_em: msgEm,
      } });
      if (error) { console.error("chatwoot_gravar_mensagem:", error.message); return new Response("area-db-error", { status: 200 }); }
      if (destino !== "ignorada") return new Response(`ok (${destino})`, { status: 200 });
    }

    // ---- 2) CRM: SÓ caixas de VENDAS cadastradas em crm.crm_atendimento_inbox (fail-closed).
    //      Caixa desconhecida NÃO vaza para o CRM — é ignorada e logada.
    const { data: caixasVendas, error: caixasErr } = await admin.schema("crm").from("crm_atendimento_inbox").select("inbox_id");
    if (caixasErr) { console.error("crm_atendimento_inbox:", caixasErr.message); return new Response("db-error (caixas)", { status: 200 }); }
    const ehVendas = (caixasVendas ?? []).some((r: any) => Number(r.inbox_id) === inboxIdEvt);
    if (!ehVendas) {
      console.log(`caixa ${inboxIdEvt} não é de vendas nem de área cadastrada — ignorada (não vai pro CRM)`);
      return new Response("ignored (caixa fora do CRM)", { status: 200 });
    }

    // Nota interna (private) do Chatwoot é recado do time, NÃO é mensagem pro cliente — não espelha no CRM.
    if (ehPrivada) return new Response("ignored (private)", { status: 200 });

    const mid = body.id ?? body.message?.id;
    const messageType = body.message_type ?? body.message?.message_type;
    const direcao = messageType === "outgoing" || messageType === 1 ? "out"
      : (messageType === "incoming" || messageType === 0 ? "in" : null);
    if (!direcao || !mid) return new Response("ignored", { status: 200 });

    const conv = body.conversation ?? {};
    const convId = conv.id ?? body.conversation_id ?? null;
    const sender = conv?.meta?.sender ?? body?.sender ?? {};
    const phone = sender?.phone_number ?? "";
    const conteudo = body.content ?? "";
    const autor = body?.sender?.name ?? "";
    const anexos = body.attachments ?? null;
    const rawT = body.created_at;
    const msgEm = typeof rawT === "number" ? new Date(rawT * 1000).toISOString()
      : (rawT ? new Date(rawT).toISOString() : new Date().toISOString());

    // Dados da caixa (atendente + agente do Chatwoot + instância Evolution) — p/ autor, foto, tarefa,
    // atribuição E p/ preferir a negociação do DONO DA CAIXA no match por telefone.
    const inboxId = conv?.inbox_id ?? inboxIdEvt ?? null;
    let inbRow: any = null;
    if (inboxId) {
      const { data } = await admin.schema("crm").from("crm_atendimento_inbox")
        .select("user_id, nome, chatwoot_agent_id, evolution_instance").eq("inbox_id", inboxId).maybeSingle();
      inbRow = data;
    }

    // Casa o telefone com uma negociação (últimos 8 dígitos). Ordem: 1º a negociação do DONO DA CAIXA
    // (quando o nº está em leads de consultores diferentes, a conversa segue quem é dono da caixa),
    // depois ativo sobre perdido/vendido. Evita que uma duplicata de outro consultor "roube" a conversa.
    let dealId: string | null = null;
    if (phone) {
      const { data } = await admin.rpc("crm_deal_por_telefone", { p_tel: phone, p_owner_user_id: inbRow?.user_id ?? null });
      dealId = (data as any[])?.[0]?.deal_id ?? null;
    }

    // AUTOR REAL da mensagem. O proxy envia com o token de admin, então o Chatwoot atribui TODA
    // saída da tela ao dono do token ("Elen") — body.sender.name é inútil p/ saída. O autor de
    // verdade é quem CLICOU enviar, que viaja como ASSINATURA no texto (*Nome:*). Ordem p/ saída:
    //   1) assinatura do texto (respondeu pela tela do Pingo),
    //   2) bot de plantão (marca invisível U+200B / content_attributes.bot_plantao),
    //   3) dono da caixa (respondeu pelo WhatsApp Web/celular, sem assinatura),
    //   4) body.sender.name (fallback). Entrada = nome do cliente (sender.name).
    const ehBotPlantaoMsg = body?.content_attributes?.bot_plantao === true
      || body?.message?.content_attributes?.bot_plantao === true
      || (direcao === "out" && String(conteudo).indexOf(MARCA_BOT) !== -1);
    let autorNome: string | null = autor || null;
    if (direcao === "out") {
      const ass = String(conteudo).match(/^\*([^\n*]+):\*/);
      if (ass) autorNome = ass[1].trim();
      else if (ehBotPlantaoMsg) autorNome = "Bot de Plantão";
      else if (inbRow?.nome) autorNome = inbRow.nome;
    }

    // Grava (dedup por chatwoot_message_id). Guarda inbox_id (caixa) e o autor real.
    const { error } = await admin.schema("crm").from("crm_atendimento_mensagens").upsert({
      chatwoot_message_id: mid,
      conversation_id: convId,
      deal_id: dealId,
      inbox_id: inboxId,
      telefone: phone || null,
      direcao,
      conteudo,
      autor_nome: autorNome,
      anexos,
      msg_em: msgEm,
    }, { onConflict: "chatwoot_message_id", ignoreDuplicates: true });
    if (error) { console.error("chatwoot-webhook upsert:", error.message); return new Response("db-error", { status: 200 }); }

    // Foto de perfil (só p/ mensagens do cliente, quando o contato ainda não tem avatar) — instância da caixa.
    if (direcao === "in") await sincronizarFoto(sender?.id, phone, !!sender?.thumbnail, inbRow?.evolution_instance);

    // ⚠️ A mensagem do BOT DE PLANTÃO não pode virar tarefa "Atendimento WhatsApp":
    // ela sairia NO NOME DA CONSULTORA, concluída, como se ela tivesse atendido de
    // madrugada. A mensagem continua espelhada acima — o que não acontece é só a tarefa.
    //
    // São DUAS assinaturas porque são DOIS caminhos de envio, e a v21 só conhecia um:
    //   · content_attributes.bot_plantao = true → a RESPOSTA, que sai pela API do Chatwoot;
    //   · a MARCA invisível U+200B no fim do texto → a ABERTURA e o BOM DIA, que saem pela
    //     Evolution e chegam aqui espelhados, sem atributo nenhum.
    // Basta uma das duas reconhecer. Olhar só o atributo deixava passar justamente a
    // abertura, que é a mensagem que o bot mais manda.
    const ehDoBotPlantao = body?.content_attributes?.bot_plantao === true
      || body?.message?.content_attributes?.bot_plantao === true
      || (direcao === "out" && String(conteudo).indexOf(MARCA_BOT) !== -1);

    // Tarefa automática: 1 "Atendimento WhatsApp" concluída por dia por cliente, no nome
    // do atendente da caixa. Vale respondendo pela tela do Pingolead OU pelo celular.
    if (direcao === "out" && dealId && inbRow?.user_id && !ehDoBotPlantao) {
      const { error: taskErr } = await admin.rpc("crm_registra_atividade_whats", { p_deal: dealId, p_user: inbRow.user_id });
      if (taskErr) console.error("atividade whats:", taskErr.message);
    }

    // Atribuição automática: conversa da caixa vai pro atendente da caixa (se ainda sem atendente).
    if (inboxId && !conv?.meta?.assignee && CW_TOKEN && inbRow?.chatwoot_agent_id && convId) {
      try {
        await fetch(`${CW_URL}/api/v1/accounts/${CW_ACC}/conversations/${convId}/assignments`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "api_access_token": CW_TOKEN },
          body: JSON.stringify({ assignee_id: inbRow.chatwoot_agent_id }),
        });
      } catch (_e) { /* atribuição best-effort */ }
    }

    return new Response("ok", { status: 200 });
  } catch (e) {
    console.error("chatwoot-webhook:", (e as Error).message);
    return new Response("error", { status: 200 });
  }
});
