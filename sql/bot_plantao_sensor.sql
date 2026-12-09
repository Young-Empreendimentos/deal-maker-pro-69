-- ============================================================================
-- Bot de Plantão · sensor de "quem falou com este número"
--
-- Rodar SEMPRE depois de mexer em `crm.bot_plantao_estado` ou nas duas
-- funções que ela usa. Não lê nenhuma conversa de verdade — é tudo texto
-- sintético, de propósito: sensor não carrega dado de cliente.
--
-- Levanta exceção no primeiro caso que falhar; silêncio = passou.
--
-- Por que ele existe (noite de 08→09/12/2026)
-- -------------------------------------------
-- O bot abriu uma conversa, o lead respondeu duas vezes e o bot ficou mudo
-- nas duas: a própria abertura dele voltava como "a consultora já atende".
-- O que sai para o cliente leva um U+200B no fim, o log guarda o texto sem
-- a marca, e a exclusão comparava texto com texto.
--
-- A lição, que é o caso 3 daqui: **identidade de mensagem não se prova por
-- texto, porque quem envia reescreve o texto.** Prova-se pela marca.
-- ============================================================================

do $sensor$
declare
  marca constant text := chr(8203);  -- U+200B
  saudacao constant text :=
    'Que bom que se interessou em nosso empreendimento aqui em Bagé, '
    || 'aguarde um momento que um de nossos consultores irá lhe chamar!';
  caso text;
  ok boolean;
begin
  -- 1. a marca invisível identifica o que saiu do bot
  caso := 'mensagem do bot (com a marca) é reconhecida';
  ok := crm.bot_plantao_tem_marca_do_bot('Boa noite Marcos, tudo bem?' || marca);
  if not ok then raise exception 'SENSOR FALHOU: %', caso; end if;

  caso := 'mensagem digitada por gente (sem marca) não é do bot';
  ok := not crm.bot_plantao_tem_marca_do_bot('Boa noite Marcos, tudo bem?');
  if not ok then raise exception 'SENSOR FALHOU: %', caso; end if;

  caso := 'texto vazio e nulo não quebram nem viram "do bot"';
  ok := not crm.bot_plantao_tem_marca_do_bot('')
    and not crm.bot_plantao_tem_marca_do_bot(null);
  if not ok then raise exception 'SENSOR FALHOU: %', caso; end if;

  -- 2. a saudação automática do Chatwoot não é atendimento humano
  caso := 'a saudação automática é reconhecida';
  ok := crm.bot_plantao_eh_saudacao_automatica(saudacao);
  if not ok then raise exception 'SENSOR FALHOU: %', caso; end if;

  caso := 'a saudação com emoji/espaço no fim continua reconhecida';
  ok := crm.bot_plantao_eh_saudacao_automatica(saudacao || ' 😊');
  if not ok then raise exception 'SENSOR FALHOU: %', caso; end if;

  caso := 'consultor dando bom dia NÃO é a saudação automática';
  ok := not crm.bot_plantao_eh_saudacao_automatica('Bom dia Marcos, tudo bem?')
    and not crm.bot_plantao_eh_saudacao_automatica('Que bom que você veio!')
    and not crm.bot_plantao_eh_saudacao_automatica(null);
  if not ok then raise exception 'SENSOR FALHOU: %', caso; end if;

  -- 3. ⚠️ O CASO QUE CUSTOU A PRIMEIRA NOITE NO AR.
  --    O log guarda o texto limpo; o que viaja leva a marca. Comparar os
  --    dois crus NÃO bate — por isso a marca sai antes da comparação.
  caso := 'texto com marca casa com o log depois de normalizar';
  ok := ('["Boa noite Marcos, tudo bem?"]'::jsonb)
          @> to_jsonb(replace('Boa noite Marcos, tudo bem?' || marca, marca, ''));
  if not ok then raise exception 'SENSOR FALHOU: %', caso; end if;

  caso := 'e a comparação crua de fato NÃO bateria (a falha de 08/12)';
  ok := not (('["Boa noite Marcos, tudo bem?"]'::jsonb)
               @> to_jsonb('Boa noite Marcos, tudo bem?' || marca));
  if not ok then raise exception 'SENSOR FALHOU: % (a armadilha sumiu?)', caso; end if;

  raise notice 'Bot de Plantão · sensor de quem falou: 8 casos, todos ok';
end
$sensor$;
