-- Apoio ao import de leads por CSV do Pingolead: dado um lote de telefones (sufixo de 8 dígitos)
-- e e-mails da planilha, diz quais JÁ existem na base, pra marcar duplicados antes de importar.
-- Usa a MESMA chave de telefone do resto do sistema: os últimos 8 dígitos (há índice funcional
-- idx_crm_deal_phones_sufixo8 em right(regexp_replace(telefone,'\D','','g'),8)). Só leitura.
create or replace function public.crm_leads_existentes(
  p_sufixos text[] default null,
  p_emails  text[] default null
) returns jsonb
language plpgsql
stable
security definer
set search_path to 'crm','public'
as $function$
declare
  v_sufixos text[];
  v_emails  text[];
begin
  if not crm_esta_autorizado() then
    return jsonb_build_object('sufixos', '[]'::jsonb, 'emails', '[]'::jsonb);
  end if;

  if p_sufixos is not null and array_length(p_sufixos, 1) > 0 then
    select coalesce(array_agg(distinct suf), '{}')
      into v_sufixos
    from (
      select right(regexp_replace(ph.telefone, '\D', '', 'g'), 8) as suf
      from crm_deal_phones ph
      where right(regexp_replace(ph.telefone, '\D', '', 'g'), 8) = any(p_sufixos)
    ) s
    where s.suf <> '';
  else
    v_sufixos := '{}';
  end if;

  if p_emails is not null and array_length(p_emails, 1) > 0 then
    select coalesce(array_agg(distinct lower(d.cliente_email)), '{}')
      into v_emails
    from crm_deals d
    where d.cliente_email is not null
      and lower(d.cliente_email) = any(p_emails);
  else
    v_emails := '{}';
  end if;

  return jsonb_build_object('sufixos', to_jsonb(v_sufixos), 'emails', to_jsonb(v_emails));
end;
$function$;

revoke all on function public.crm_leads_existentes(text[], text[]) from public;
grant execute on function public.crm_leads_existentes(text[], text[]) to authenticated, service_role;
