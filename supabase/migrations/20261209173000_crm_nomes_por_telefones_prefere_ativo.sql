-- O nome exibido no atendimento preferia o lead MAIS NOVO (created_at desc), o que
-- fazia uma cópia duplicada/perdida "roubar" o nome (ex.: mostrava "Mathias" do Aurora
-- perdido em vez de "Mathias - URUGUAY" ativo do Diego). Agora prefere ATIVO sobre
-- perdido/vendido, depois o mais novo.
create or replace function public.crm_nomes_por_telefones(p_tels text[])
 returns table(sufixo text, cliente_nome text)
 language sql
 stable security definer
 set search_path to 'crm','public'
as $function$
  with sufs as (
    select distinct right(regexp_replace(coalesce(t,''),'\D','','g'),8) as suf
    from unnest(p_tels) as t
    where right(regexp_replace(coalesce(t,''),'\D','','g'),8) <> ''
  )
  select distinct on (s.suf) s.suf, d.cliente_nome
  from sufs s
  join crm.crm_deal_phones p
    on right(regexp_replace(p.telefone,'\D','','g'),8) = s.suf
  join crm.crm_deals d on d.id = p.deal_id
  order by s.suf,
           (d.status::text = 'perdido') asc,
           (d.status::text = 'vendido') asc,
           d.created_at desc;
$function$;
