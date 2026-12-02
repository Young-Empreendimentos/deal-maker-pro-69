-- Funil HISTÓRICO do período para o dashboard do Pingolead.
-- Conta, por etapa, quantos negócios DISTINTOS ENTRARAM naquela etapa dentro do período
-- (inclusive os que depois foram perdidos/vendidos) — o "histórico dos atendidos no período"
-- que o dashboard de hoje não mostra (ele só conta quem está ativo na etapa agora).
-- Regra importante: ignora transições vindas de 'perdido' (reabertura de perda NÃO é entrada
-- nova na etapa). Sem isso, ficha_assinada e lead_recebido ficam inflados (em 90 dias, 466 das
-- 489 entradas de ficha_assinada vinham de 'perdido').
-- Só leitura; segue o mesmo padrão de escopo das outras RPCs do dashboard
-- (admin/gestor pode filtrar por consultor; os demais só veem o próprio).
create or replace function public.crm_funil_periodo(
  p_from timestamptz,
  p_to   timestamptz,
  p_users uuid[] default null,
  p_emps  uuid[] default null
) returns jsonb
language plpgsql
stable
security definer
set search_path to 'crm','public'
as $function$
declare
  v_uid   uuid := auth.uid();
  v_admin boolean;
  v_users uuid[];
  v_out   jsonb;
begin
  if not crm_esta_autorizado() then
    return '{}'::jsonb;
  end if;

  v_admin := crm_has_role(v_uid, 'admin'::crm_app_role) or crm_has_role(v_uid, 'gestor'::crm_app_role);
  v_users := case when v_admin then p_users else array[v_uid] end;

  select coalesce(jsonb_object_agg(etapa, qtd), '{}'::jsonb) into v_out
  from (
    select l.status_novo as etapa, count(distinct l.deal_id)::int as qtd
    from crm_deal_status_log l
    where l.created_at >= p_from and l.created_at <= p_to
      and l.status_novo in (
        'lead_recebido','contato_feito','visita_agendada','visita_realizada',
        'ficha_assinada','proposta_recebida','sinal_pago_contrato_assinado'
      )
      and coalesce(l.status_anterior, '') <> 'perdido'
      and (v_users is null or l.responsavel_id = any(v_users))
      and (p_emps  is null or l.empreendimento_id = any(p_emps))
    group by l.status_novo
  ) s;

  return v_out;
end;
$function$;

revoke all on function public.crm_funil_periodo(timestamptz, timestamptz, uuid[], uuid[]) from public;
grant execute on function public.crm_funil_periodo(timestamptz, timestamptz, uuid[], uuid[]) to authenticated, service_role;
