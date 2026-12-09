-- Desfaz sql/bot_plantao.sql.
-- A tabela guarda o histórico do plantão: confira antes de apagar.
--   select count(*), min(criado_em), max(criado_em) from crm.bot_plantao_log;

drop function if exists crm.bot_plantao_estado(text);
drop function if exists crm.bot_plantao_followup_manha();
drop function if exists crm.bot_plantao_leads_novos(integer);
drop function if exists crm.bot_plantao_eh_saudacao_automatica(text);
drop function if exists crm.bot_plantao_tem_marca_do_bot(text);
drop table if exists crm.bot_plantao_log;

notify pgrst, 'reload schema';
