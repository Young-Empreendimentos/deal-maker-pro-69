-- Desfaz sql/bot_plantao.sql.
-- A tabela guarda o histórico do plantão: confira antes de apagar.
--   select count(*), min(criado_em), max(criado_em) from crm.bot_plantao_log;

drop function if exists crm.bot_plantao_estado(text);
drop function if exists crm.bot_plantao_followup_manha();
drop function if exists crm.bot_plantao_leads_novos(integer);
drop table if exists crm.bot_plantao_log;

notify pgrst, 'reload schema';
