-- ============================================================================
-- Bot de Plantão do Comercial — tabela de registro e função de estado
--
-- Aplicar como migração no projeto young-workspace (vvtympzatclvjaqucebr).
-- Desfazer: sql/bot_plantao_reverter.sql
--
-- Regras da casa respeitadas aqui:
--  - RLS ligado NA MESMA migração que cria a tabela (nunca "ativo depois");
--  - nada de policy nem GRANT para `anon`;
--  - quem lê/escreve é o n8n, que usa a chave secreta (service_role);
--  - descrição (COMMENT) em tabela e coluna, no padrão dos outros schemas.
-- ============================================================================

create table if not exists crm.bot_plantao_log (
  id                bigserial primary key,
  telefone          text        not null,
  consultora        text        not null,
  conversation_id   bigint,
  deal_id           uuid,
  acao              text        not null check (acao in ('enviar','calar')),
  enviou            boolean     not null default false,
  origem            text,
  mensagens         jsonb       not null default '[]'::jsonb,
  motivo            text,
  atraso_seg        integer,
  visita_iso        timestamptz,
  modo_sombra       boolean     not null default false,
  criado_em         timestamptz not null default now()
);

comment on table crm.bot_plantao_log is
  'CRM · Uma linha por decisão do Bot de Plantão (fora do expediente). Grava: n8n (fluxo bot-plantao). Lê: n8n (para saber quantas mensagens já mandou) e a conferência da manhã. Guarda também o que NÃO foi enviado, no modo sombra.';

comment on column crm.bot_plantao_log.telefone is 'Telefone do lead, só dígitos com DDI. [PII]';
comment on column crm.bot_plantao_log.consultora is 'Chave da persona usada (diego, luciane, helen...). Bate com PERSONAS no código.';
comment on column crm.bot_plantao_log.conversation_id is 'Conversa no Chatwoot, quando conhecida.';
comment on column crm.bot_plantao_log.deal_id is 'Negociação do CRM casada pelo telefone, quando existe.';
comment on column crm.bot_plantao_log.acao is 'enviar = o bot tinha o que dizer. calar = ficou quieto. Valores: enviar, calar.';
comment on column crm.bot_plantao_log.enviou is 'A mensagem saiu mesmo. false quando acao=calar OU quando está em modo sombra.';
comment on column crm.bot_plantao_log.origem is 'De onde veio o texto: abertura (molde fixo), ia, frase_fixa (recuo), confirmacao_visita.';
comment on column crm.bot_plantao_log.mensagens is 'Array das mensagens, na ordem. Texto que o cliente leu (ou leria). [PII]';
comment on column crm.bot_plantao_log.motivo is 'Por que calou, ou por que o validador reprovou a IA.';
comment on column crm.bot_plantao_log.atraso_seg is 'Quantos segundos esperou antes de enviar (2 a 8 min sorteados).';
comment on column crm.bot_plantao_log.visita_iso is 'Preenchido só quando o bot confirmou visita.';
comment on column crm.bot_plantao_log.modo_sombra is 'true = o bot decidiu mas NÃO enviou nada (rodada de teste).';

create index if not exists bot_plantao_log_tel_idx
  on crm.bot_plantao_log (telefone, criado_em desc);
create index if not exists bot_plantao_log_criado_idx
  on crm.bot_plantao_log (criado_em desc);

-- RLS ligado junto com a criação. Sem policy: só quem ignora RLS entra
-- (service_role / postgres), que é exatamente o caso do n8n.
alter table crm.bot_plantao_log enable row level security;

revoke all on crm.bot_plantao_log from anon, authenticated;
grant select, insert on crm.bot_plantao_log to service_role;
grant usage, select on sequence crm.bot_plantao_log_id_seq to service_role;

-- ============================================================================
-- Estado do telefone, numa chamada só (o n8n pede isto antes de decidir).
--
--   ja_respondeu  -> uma PESSOA já falou com esse número alguma vez?
--                    Mensagem do próprio bot NÃO conta. Resposta automática
--                    do Chatwoot NÃO conta.
--   ja_enviadas   -> quantas mensagens o bot já mandou nas últimas 12 horas.
--
-- ⚠️ A NOITE DE 08→09/12/2026: O BOT CALAVA A SI MESMO
-- ------------------------------------------------------
-- Primeira noite no ar. O bot abriu UMA conversa (01h21), o lead respondeu
-- duas vezes em menos de um minuto — e o bot ficou mudo nas duas, com o
-- motivo "a consultora já atende este contato". Ninguém além dele tinha
-- escrito para aquele número.
--
-- Eram DUAS falhas somadas, as duas da mesma classe: silenciosa, com o
-- fluxo terminando verde.
--
--  1. **O marcador invisível.** O que sai para o cliente leva um U+200B no
--     fim (posto em `SEPARAR_MENSAGENS`, para a tarefa do Chatwoot não
--     nascer no nome do consultor). O log guarda o texto SEM a marca. A
--     exclusão aqui comparava texto com texto — e texto com marca nunca é
--     igual a texto sem marca. Então a própria abertura do bot voltava
--     como "a consultora respondeu", e ele se calava para sempre.
--
--     A lição que fica: *identidade de mensagem não se prova por texto,
--     porque quem envia reescreve o texto.* Prova-se pela MARCA, que viaja
--     junto. Por isso o marcador virou o teste principal, e a comparação
--     de texto ficou só como rede — agora normalizando a marca antes.
--
--  2. **A saudação automática.** "Que bom que se interessou em nosso
--     empreendimento... aguarde um momento que um de nossos consultores
--     irá lhe chamar!" é disparada pelo Chatwoot em TODO lead novo, como
--     `direcao = 'out'`: 211 vezes em 60 dias, 202 telefones. Ela chegava
--     3 segundos depois do lead naquela noite, e quem perde essa corrida é
--     calado para sempre. O bot ganhou uma por 57 segundos e perdeu outra
--     por 3 — isso era sorte, não regra. E a saudação diz justamente que
--     um consultor VAI chamar: é o contrário de "já atende".
-- ============================================================================

-- A saudação automática do Chatwoot, que não é ninguém atendendo.
-- `%` no fim tolera espaço/emoji; `%` no meio tolera a cidade mudar.
create or replace function crm.bot_plantao_eh_saudacao_automatica(p_texto text)
returns boolean
language sql
immutable
as $$
  select coalesce(p_texto, '') like
    'Que bom que se interessou em nosso empreendimento%irá lhe chamar!%';
$$;

-- A mensagem saiu do bot? A marca invisível viaja junto com o texto.
create or replace function crm.bot_plantao_tem_marca_do_bot(p_texto text)
returns boolean
language sql
immutable
as $$
  select position(chr(8203) in coalesce(p_texto, '')) > 0;
$$;

create or replace function crm.bot_plantao_estado(p_telefone text)
returns table (ja_respondeu boolean, ja_enviadas integer, calou_por_robo boolean, historico jsonb)
language sql
stable
security definer
set search_path = crm, public
as $$
  with suf as (select right(regexp_replace(p_telefone, '\D', '', 'g'), 8) as s),
  do_bot as (
    select coalesce(jsonb_array_length(mensagens), 0) as n, criado_em, mensagens
    from crm.bot_plantao_log, suf
    where right(regexp_replace(telefone, '\D', '', 'g'), 8) = suf.s
      and enviou = true
      and criado_em >= now() - interval '12 hours'
  )
  select
    exists (
      select 1
      from crm.crm_atendimento_mensagens m, suf
      where m.direcao = 'out'
        and right(regexp_replace(m.telefone, '\D', '', 'g'), 8) = suf.s
        -- 1. saiu do bot: a marca invisível prova, o texto não
        and not crm.bot_plantao_tem_marca_do_bot(m.conteudo)
        -- 2. é a resposta automática do Chatwoot, não uma pessoa
        and not crm.bot_plantao_eh_saudacao_automatica(m.conteudo)
        -- 3. rede antiga: o texto bate com o que o bot registrou no log.
        --    Tira a marca antes de comparar, senão nunca bate.
        and not exists (
          select 1 from crm.bot_plantao_log b
          where b.enviou = true
            and right(regexp_replace(b.telefone, '\D', '', 'g'), 8) = suf.s
            and b.mensagens @> to_jsonb(replace(m.conteudo, chr(8203), ''))
        )
    ) as ja_respondeu,
    coalesce((select sum(n)::int from do_bot), 0) as ja_enviadas,
    -- Perguntaram se o bot e robo/humano/automatico em algum momento desta
    -- conversa? Entao ele ja calou, e cala PARA SEMPRE aqui (regra da Elen,
    -- 11/12/2026). Quem DETECTA a pergunta e o codigo (`robo.ts`); o banco so
    -- lembra que aconteceu, lendo o motivo que o proprio bot gravou no log.
    -- Sem janela de 12h de proposito: desconfiou uma vez, desconfiou sempre.
    exists (
      select 1 from crm.bot_plantao_log b, suf
      where right(regexp_replace(b.telefone, '\D', '', 'g'), 8) = suf.s
        -- Padrão só com ASCII de propósito: o motivo tem acento
        -- ("perguntou se é robô"), e um LIKE com acento depende da
        -- codificação sobreviver a todo caminho até o banco. 'perguntou
        -- se %rob%' casa a mesma coisa e não depende de nada disso.
        and b.motivo like 'perguntou se %rob%'
    ) as calou_por_robo,
    -- A CONVERSA INTEIRA, para a IA enxergar o que ja foi dito.
    --
    -- Ate 11/12/2026 isto nao existia, e producao mandava para a IA uma linha
    -- so: a ultima mensagem do lead. Resultado na primeira conversa de verdade
    -- (10/12, 20h08): o bot perguntou "ja visitou o loteamento ou conhece a
    -- localizacao?", a cliente respondeu "Ainda n", e dois minutos depois ele
    -- perguntou "Ja conhece o Morada da Coxilha?". Ele nao sabia que ja tinha
    -- perguntado, porque nao enxergava nada. Elen: "dava para ver que era um
    -- robo".
    --
    -- 'consultor' e tudo que SAIU, do bot ou da pessoa: do ponto de vista da
    -- conversa e o mesmo lado. A saudacao automatica do Chatwoot fica de fora
    -- (ninguem a escreveu) e mensagem sem texto tambem (audio, foto).
    (
      select coalesce(
        jsonb_agg(jsonb_build_object('de', x.de, 'texto', x.texto) order by x.msg_em),
        '[]'::jsonb)
      from (
        select case when m.direcao = 'in' then 'cliente' else 'consultor' end as de,
               btrim(replace(m.conteudo, chr(8203), '')) as texto,
               m.msg_em
        from crm.crm_atendimento_mensagens m, suf
        where right(regexp_replace(m.telefone, '\D', '', 'g'), 8) = suf.s
          and m.msg_em >= now() - interval '12 hours'
          and coalesce(btrim(m.conteudo), '') <> ''
          and not crm.bot_plantao_eh_saudacao_automatica(m.conteudo)
        order by m.msg_em desc
        limit 16
      ) x
    ) as historico;
$$;

comment on function crm.bot_plantao_estado(text) is
  'Bot de Plantão · Diz se uma PESSOA já respondeu esse telefone (mensagem do próprio bot e saudação automática do Chatwoot não contam) e quantas mensagens o bot já mandou nas últimas 12h, se alguém já perguntou se ele é robô (aí ele cala para sempre nessa conversa), e a conversa das últimas 12h para a IA enxergar o que já foi dito. Chamada pelo n8n antes de decidir.';
comment on function crm.bot_plantao_eh_saudacao_automatica(text) is
  'Bot de Plantão · A resposta automática do Chatwoot a lead novo ("aguarde um momento que um de nossos consultores irá lhe chamar"). Não é atendimento humano.';
comment on function crm.bot_plantao_tem_marca_do_bot(text) is
  'Bot de Plantão · A mensagem leva o U+200B que o bot gruda no fim de tudo que envia. Serve de identidade: o texto sozinho não prova, porque o envio reescreve o texto.';

revoke all on function crm.bot_plantao_estado(text) from public, anon, authenticated;
grant execute on function crm.bot_plantao_estado(text) to service_role;
revoke all on function crm.bot_plantao_eh_saudacao_automatica(text) from public, anon, authenticated;
grant execute on function crm.bot_plantao_eh_saudacao_automatica(text) to postgres, service_role;
revoke all on function crm.bot_plantao_tem_marca_do_bot(text) from public, anon, authenticated;
grant execute on function crm.bot_plantao_tem_marca_do_bot(text) to postgres, service_role;

notify pgrst, 'reload schema';

-- ============================================================================
-- Fila do outbound — leads que entraram no funil e nunca receberam mensagem.
--
-- ✅ Elen (03/12/2026): *"quero que se entre algum lead, o bot consiga chamar,
-- se criou no funil uma negociação nova, ele não chamou no whats."*
--
-- Só entra aqui quem NUNCA trocou mensagem nenhuma (nem in, nem out) e em quem
-- o bot ainda não tocou. Quem decide a hora de chamar é o motor
-- (`podeChamarLead`), usando `minutos_desde_cadastro`.
-- ============================================================================

create or replace function crm.bot_plantao_leads_novos(p_horas integer default 12)
returns table (
  deal_id                 uuid,
  telefone                text,
  nome_cliente            text,
  inbox_id                integer,
  empreendimento          text,
  minutos_desde_cadastro  integer
)
language sql
stable
security definer
set search_path = crm, public
as $
  select distinct on (f.telefone)
    d.id,
    regexp_replace(f.telefone, '\D', '', 'g'),
    d.cliente_nome,
    i.inbox_id,
    e.nome,
    (extract(epoch from (now() - d.created_at)) / 60)::int
  from crm.crm_deals d
  join crm.crm_deal_phones f on f.deal_id = d.id
  join crm.crm_atendimento_inbox i on i.user_id = d.responsavel_id
  left join crm.crm_empreendimentos e on e.id = d.empreendimento_id
  where d.created_at >= now() - make_interval(hours => p_horas)
    and d.status not in ('perdido','vendido')
    and length(regexp_replace(f.telefone, '\D', '', 'g')) >= 10
    -- nunca houve mensagem nenhuma com esse telefone
    and not exists (
      select 1 from crm.crm_atendimento_mensagens m
      where right(regexp_replace(m.telefone, '\D', '', 'g'), 8)
          = right(regexp_replace(f.telefone, '\D', '', 'g'), 8)
    )
    -- e o bot ainda não tocou nele
    and not exists (
      select 1 from crm.bot_plantao_log b
      where right(regexp_replace(b.telefone, '\D', '', 'g'), 8)
          = right(regexp_replace(f.telefone, '\D', '', 'g'), 8)
    )
  order by f.telefone, d.created_at desc;
$;

comment on function crm.bot_plantao_leads_novos(integer) is
  'Bot de Plantão · Leads criados no funil nas últimas N horas que nunca receberam nem mandaram mensagem no WhatsApp. Chamada pelo n8n no fluxo de outbound.';

revoke all on function crm.bot_plantao_leads_novos(integer) from public, anon, authenticated;
grant execute on function crm.bot_plantao_leads_novos(integer) to service_role;

-- ============================================================================
-- Follow-up da manhã — quem o bot atendeu no plantão e NÃO respondeu.
--
-- ✅ Elen (03/12/2026): às 7h45 (antes de o escritório abrir) esses contatos
-- recebem um bom dia oferecendo a simulação ou a proposta à vista.
--
-- Devolve uma linha por telefone, com tudo que o n8n precisa para decidir.
-- Quem decide de verdade é o motor (`devoMandarBomDia`); esta função só junta
-- os fatos. Janela de 16h para cobrir o plantão inteiro (18h -> 7h45).
-- ============================================================================

create or replace function crm.bot_plantao_followup_manha()
returns table (
  telefone                     text,
  consultora                   text,
  nome_cliente                 text,
  conversation_id              bigint,
  deal_id                      uuid,
  minutos_desde_ultima_do_bot  integer,
  lead_respondeu               boolean,
  ja_mandou_bom_dia            boolean
)
language sql
stable
security definer
set search_path = crm, public
as $$
  with ultima as (
    select distinct on (right(regexp_replace(l.telefone, '\D', '', 'g'), 8))
           right(regexp_replace(l.telefone, '\D', '', 'g'), 8) as suf,
           l.telefone, l.consultora, l.conversation_id, l.deal_id, l.criado_em
    from crm.bot_plantao_log l
    where l.enviou = true
      and l.criado_em >= now() - interval '16 hours'
    order by right(regexp_replace(l.telefone, '\D', '', 'g'), 8), l.criado_em desc
  )
  select
    u.telefone,
    u.consultora,
    (select d.cliente_nome from crm.crm_deals d where d.id = u.deal_id) as nome_cliente,
    u.conversation_id,
    u.deal_id,
    (extract(epoch from now() - u.criado_em) / 60)::int as minutos_desde_ultima_do_bot,
    exists (
      select 1 from crm.crm_atendimento_mensagens m
      where m.direcao = 'in'
        and right(regexp_replace(m.telefone, '\D', '', 'g'), 8) = u.suf
        and m.msg_em > u.criado_em
    ) as lead_respondeu,
    exists (
      select 1 from crm.bot_plantao_log b
      where b.origem = 'bom_dia'
        and b.enviou = true
        and right(regexp_replace(b.telefone, '\D', '', 'g'), 8) = u.suf
        and b.criado_em >= now() - interval '16 hours'
    ) as ja_mandou_bom_dia
  from ultima u;
$$;

comment on function crm.bot_plantao_followup_manha() is
  'Bot de Plantão · Lista quem o bot atendeu no plantão (últimas 16h) e diz, por telefone, se o cliente respondeu e se o bom dia das 7h45 já foi mandado. Chamada pelo n8n no fluxo de follow-up da manhã.';

revoke all on function crm.bot_plantao_followup_manha() from public, anon, authenticated;
grant execute on function crm.bot_plantao_followup_manha() to service_role;

notify pgrst, 'reload schema';


-- ============================================================================
-- A TRAVA DE ULTIMA HORA · não dizer duas vezes a mesma coisa.
--
-- 13/12/2026. Duas mensagens da cliente com 12 segundos de diferença viraram
-- DUAS decisões. As duas leram o mesmo estado ("já enviei 6 mensagens"), as
-- duas escolheram a despedida, e as duas mandaram -- com 60 s de intervalo:
--
--   14:59:35  "Te respondo todo bien mañana, ¿te parece?"
--   15:00:35  "Te respondo todo bien mañana, ¿te parece?"
--
-- repeticao.ts não viu nada, e estava certa: ela compara com o histórico, e
-- no histórico a primeira ainda não existia. Nenhuma das duas execuções
-- PODIA saber da outra -- cada uma só enxerga o que já está gravado.
--
-- Este é o único lugar que as duas enxergam ao mesmo tempo. O insert com
-- chave primária é ATÔMICO: das duas, exatamente uma ganha.
--
-- Já aplicada em produção: migration bot_plantao_trava_de_ultima_hora.
-- ============================================================================

create table if not exists crm.bot_plantao_falas (
  telefone_suf text        not null,
  hash_texto   text        not null,
  dito_em      timestamptz not null default now(),
  primary key (telefone_suf, hash_texto)
);

alter table crm.bot_plantao_falas enable row level security;
-- Sem policy de propósito: quem escreve é o n8n, com chave secreta (ignora
-- RLS). Ninguém mais tem o que fazer aqui.
revoke all on table crm.bot_plantao_falas from public, anon, authenticated;
grant select, insert, delete on table crm.bot_plantao_falas to service_role;

create index if not exists bot_plantao_falas_dito_em
  on crm.bot_plantao_falas (dito_em);

create or replace function crm.bot_plantao_posso_dizer(
  p_telefone text,
  p_texto    text,
  p_minutos  integer default 30
)
returns boolean
language plpgsql
security definer
set search_path = crm, public
as $$
declare
  v_suf   text;
  v_texto text;
  v_n     integer;
begin
  v_suf := right(regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g'), 8);
  -- chr(8203) é a marca invisível do bot; sem tirar, a mesma frase teria
  -- hash diferente.
  v_texto := btrim(replace(coalesce(p_texto, ''), chr(8203), ''));

  -- ⚠️ FALHA ABERTA, DE PROPÓSITO. Sem telefone ou sem texto não há como
  -- julgar, e aí o bot FALA. Lead sem resposta custa mais caro do que lead
  -- que recebeu frase repetida -- a mesma assimetria de idioma.ts.
  if length(v_suf) < 8 or v_texto = '' then
    return true;
  end if;

  delete from crm.bot_plantao_falas
   where telefone_suf = v_suf
     and dito_em < now() - make_interval(mins => greatest(p_minutos, 1));

  insert into crm.bot_plantao_falas (telefone_suf, hash_texto)
  values (v_suf, md5(lower(v_texto)))
  on conflict (telefone_suf, hash_texto) do nothing;

  get diagnostics v_n = row_count;
  -- ganhou a corrida (gravou) = pode dizer. Perdeu = já foi dito.
  return v_n > 0;
end;
$$;

revoke all on function crm.bot_plantao_posso_dizer(text, text, integer)
  from public, anon, authenticated;
grant execute on function crm.bot_plantao_posso_dizer(text, text, integer)
  to service_role;
