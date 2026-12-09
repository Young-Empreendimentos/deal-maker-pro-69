-- Preferir a negociação do DONO DA CAIXA quando o telefone casa com leads de
-- consultores diferentes (evita que uma duplicata "roube" a conversa). Aditivo:
-- novo parâmetro opcional p_owner_user_id (default null) — quem chama só com
-- p_tel continua funcionando igual. (09/12/2026, caso Mathias/Diego.)
drop function if exists public.crm_deal_por_telefone(text);

create or replace function public.crm_deal_por_telefone(p_tel text, p_owner_user_id uuid default null)
 returns table(deal_id uuid, cliente_nome text, status text, empreendimento_nome text, telefone text)
 language sql
 stable security definer
 set search_path to 'crm','public'
as $function$
  with alvo as (
    select regexp_replace(coalesce(p_tel, ''), '\D', '', 'g') as dig
  ),
  dono as (  -- consultor(es) cuja conta é a dona da caixa que chamou
    select c.id
    from crm.crm_consultores c
    where p_owner_user_id is not null and c.user_id = p_owner_user_id
  )
  select d.id, d.cliente_nome, d.status::text, e.nome as empreendimento_nome, p.telefone
  from crm.crm_deal_phones p
  join crm.crm_deals d on d.id = p.deal_id
  left join crm.crm_empreendimentos e on e.id = d.empreendimento_id
  cross join alvo
  cross join lateral (select regexp_replace(p.telefone, '\D', '', 'g') as pdig) px
  where right(alvo.dig, 8) <> ''
    and right(px.pdig, 8) = right(alvo.dig, 8)
    and (
      alvo.dig !~ '^55[0-9]{10,11}$'
      or px.pdig !~ '^55[0-9]{10,11}$'
      or substr(alvo.dig, 3, 2) = substr(px.pdig, 3, 2)
    )
  order by (d.responsavel_id in (select id from dono)) desc,  -- dono da caixa primeiro
           (d.status::text = 'perdido') asc,
           (d.status::text = 'vendido') asc,
           d.created_at desc
  limit 5;
$function$;
