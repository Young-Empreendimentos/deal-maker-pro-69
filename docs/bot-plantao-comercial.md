# Bot de Plantão do Comercial

> Rascunho de projeto — 03/12/2026. Decisões da Elen marcadas com ✅.
> Ainda **não implementado**. Este arquivo é o combinado antes de construir.

## O problema, com número

O lead que escreve fora do expediente espera até o dia seguinte para ser respondido, e
nesse intervalo esfria. Medido no espelho `crm.crm_atendimento_mensagens` (ago–dez/2026):

| Quando chega o contato novo | Contatos | % |
|---|---|---|
| Horário comercial | 1.156 | 71,0% |
| Noite/madrugada (18h–8h) | 289 | 17,7% |
| Almoço (12h–13h) | 103 | 6,3% |
| Domingo (dia todo) | 81 | 5,0% |

**29% dos contatos novos caem fora do atendimento** — cerca de 135 por mês.

E do outro lado: nos últimos 60 dias, **361 leads (24%) entraram no funil e nunca
receberam nenhuma mensagem no WhatsApp**. Desses, a maioria veio do Meta — e **330
informaram o melhor horário de contato** no próprio formulário (`crm_deals.melhor_horario_contato`),
campo que hoje ninguém usa.

## O que o bot é (e o que ele não é)

O bot **segura o lead até o consultor chegar**. Ele não vende, não negocia, não simula,
não informa preço. O objetivo único é: acolher, criar vínculo e **marcar a visita**.

✅ Ele **assina como a própria consultora**, sem dizer que é automático.
Isso sai de graça: as caixas já têm `signMsg` ligado no Chatwoot, então toda mensagem
postada na caixa certa já sai com `*H. Cardoso:*` na frente. O bot só precisa postar
na caixa certa.

> ⚠️ **Arrumar antes de ligar:** os nomes de agente no Chatwoot estão abreviados e o
> cliente vê isso — "H. Cardoso", "J. Mantovane", "D. Wünsch". Para um bot que se passa
> pela consultora, o nome tem que ser o que ela usaria: "Helen", "Joana", "Diego".

## Janela — quando o bot fala

✅ **18h → 8h**, todos os dias, **e 12h–13h**.
Fora disso ele fica calado, mesmo que o consultor demore a responder.

Regras duras (⚙️, calculadas em **BRT na mão** — ver "Fusos" no fim):

- Domingo: o bot atende o dia todo (não há expediente), mas **nunca marca visita para domingo**.
- Sábado: mesma janela dos dias úteis (há visita das 8h às 18h).
- **Se a consultora responder, o bot cala na hora** e não volta naquela conversa.
- Máximo de **6 mensagens do bot por conversa por noite**. Atingiu o limite:
  "te respondo certinho logo cedo" e para.

## Quem o bot atende

### a) Lead que escreve (inbound)

Três filtros, nesta ordem:

1. ⚙️ **É um contato novo?** ✅ Definição escolhida: **a consultora nunca respondeu esse
   telefone** — mesmo que o lead já tenha escrito antes.
   ⚠️ Como essa regra pega lead que já escreveu, o bot **não pode se apresentar do zero**
   nesse caso ("me chamo Luciane, do Morada da Coxilha") — soaria como se ninguém
   tivesse lido nada. Quando houver mensagem anterior do lead, a abertura reconhece a
   demora em vez de se apresentar.
2. ⚙️ **Não é da lista de exclusão:** grupo (`@g.us`), número interno da Young, corretor
   parceiro ou fornecedor conhecido. A lista sai dos dados — hoje já aparecem no espelho
   "Simone balestieri Corretora", "Matheus Padilha | Corretor Cruz Alta", "Corretor Marcos
   Renato Prunzel", "Caroline Bortoluzzi | Gerente", além dos grupos de lançamento.
3. ✨ **É lead mesmo?** O que sobrou vai para a IA decidir. Esta é a lição do bot do
   financeiro: regex sozinho pegava cliente por engano. ⚙️ resolve o óbvio, ✨ resolve o
   ambíguo. Na dúvida, **o bot não fala**.

> ⚠️ **Não atropelar a resposta automática que já existe.** Hoje já sai
> *"Que bom que se interessou em nosso empreendimento aqui em Bagé, aguarde um momento
> que um de nossos consultores irá lhe chamar!"*. O bot tem que saber conviver com ela —
> mapear de qual fluxo vem e em quais caixas, antes de ligar.

### b) Lead que entrou no funil e não chamou (outbound)

✅ Negociação nova criada no Pingolead, lead **sem conversa no WhatsApp** → o bot puxa
conversa, na janela dele.

- Se `melhor_horario_contato` estiver preenchido, respeita: lead que pediu "manhã" não
  recebe mensagem às 22h — fica para as 8h… ou seja, **para a consultora**. Na prática o
  bot outbound cobre quem pediu noite ou não disse nada.
- Abertura no formato que elas já usam, com o empreendimento da negociação:
  > *"Bom dia, [nome]! Tudo bem? Sou a Helen do bairro Érico Veríssimo 😁 O motivo do meu
  > contato é devido ao teu interesse em nosso empreendimento. Qual a tua disponibilidade
  > de horário para conversarmos?"*

**Cada consultora é de um empreendimento** (confirmado nas negociações dos últimos 120 dias),
então a persona é por consultora:

| Consultora | Empreendimento |
|---|---|
| Carolini (C. Rivero) | Aurora |
| Helen (H. Cardoso) | Érico Veríssimo / EV2 |
| Joana (J. Mantovane) | Érico Veríssimo |
| Andreza | Érico Veríssimo (Comercial Érico) |
| Diego (D. Wünsch) | Morada da Coxilha |
| Bernardo | Morada da Coxilha |
| Luciane | Morada da Coxilha |
| Caroline Bortoluzzi | Ilha dos Açores / Algarve / Parque da Guarda |

### Quem o bot atende: seis, não nove

⚠️ **Fora do bot (Elen, 03/12/2026):**

| Quem | Caixa | Por quê | Último WhatsApp enviado |
|---|---|---|---|
| Carolini | 12 | WhatsApp desconectado da Evolution | 19/11 |
| Andreice | 14 | não faz mais parte do time | 19/11 |
| Tuane | 16 | não faz mais parte do time | 24/11 |
| Caroline Bortoluzzi | — | WhatsApp desconectado da Evolution | — |

**Aurora e Montecarlo ficam fora do plantão automático**, e isso é escolha, não
buraco: quem atende os dois é a Carolini, que não vai usar a automação. Lead desses
dois fora do horário segue como era antes do bot — espera o consultor de manhã.

Sobram **seis**: Helen, Joana, Andreza (Érico Veríssimo), Diego, Bernardo e Luciane
(Morada da Coxilha). Todos os seis mandaram mensagem hoje (03/12), então os números
estão vivos.

⚙️ **O sensor que achou os três números mortos** — rodar antes de cadastrar qualquer
persona nova, porque o Chatwoot não avisa que um número caiu:

```sql
select i.inbox_id, i.nome,
       count(*) filter (where m.msg_em >= now() - interval '7 days'
                          and m.direcao = 'out') as saiu_7d,
       max(m.msg_em) filter (where m.direcao = 'out') as ultima_saida
from crm.crm_atendimento_inbox i
left join crm.crm_deals d on d.responsavel_id = i.user_id
left join crm.crm_atendimento_mensagens m on m.deal_id = d.id
group by i.inbox_id, i.nome
order by saiu_7d desc;
```

**`saiu_7d = 0` é número morto.** Persona para número morto é mensagem que nunca sai.

### c) Quem não respondeu até de manhã (o bom dia das 7h45)

✅ **Elen (03/12/2026):** *"se tu responder a pessoa sei lá os minutos depois que se
cadastrou ou mandou mensagem e ela não responder, antes das 8h da manhã de São Paulo,
umas 7:45 você tem obrigação de mandar um bom dia para as pessoas, perguntando se
gostaria de continuar com uma simulação de financiamento ou de alguma proposta à vista."*

É a última mensagem do plantão, e a única do bot sem gatilho do cliente:

> Bom dia, Marcos! 😃
>
> Daqui a pouco chego no escritório. Quer que eu faça uma simulação do financiamento
> pra ti, ou prefere uma proposta à vista?

**Por que ela pode falar em simulação, se o bot não pode falar de valor.** Ela não
simula nada: oferece. Quem roda a simulação é a consultora, no sistema do escritório —
que é exatamente a desculpa que o bot já usa a noite toda. A frase é fixa e aprovada,
nunca passa pela IA, e não tem um algarismo dentro.

**Por que 7h45 e não 8h.** Às 8h a janela do bot fecha e quem fala é a consultora. O
bom dia tem que chegar antes, para o cliente já responder com ela no escritório.
O agendador bate de 15 em 15 min; a trava de hora (7h40-8h, em BRT) deixa passar só a
batida das 7h45 — e uma só, porque a seguinte já é 8h.

**As quatro travas**, porque mensagem não pedida é a que mais queima lead:

| Trava | Por quê |
|---|---|
| uma só por contato | o fluxo lê o próprio registro (`origem = 'bom_dia'`) antes de mandar |
| só quem não respondeu | respondeu de madrugada? de manhã é com a consultora |
| o bot falou há mais de 1h | falou às 7h10, não insiste às 7h45 |
| domingo não | a frase promete o escritório, e domingo ele não abre |

Quem alimenta o fluxo é `crm.bot_plantao_followup_manha()`, que devolve os **fatos**
(falou quando, respondeu, já recebeu o bom dia). Quem **decide** é o motor, em BRT.
## O que os leads perguntam de verdade

✅ Elen (03/12/2026): *"pode até ver as dúvidas dos leads assim que entram para
ficarmos mais preparados."* Fui olhar: **1.279 primeiras mensagens** de lead nos
últimos 90 dias, no banco.

| O que perguntam na primeira mensagem | Quantos | O bot responde? |
|---|---|---|
| veio de anúncio / "quero informações" | ~275 | ✅ a abertura já trata |
| valor, entrada, parcela | 187 | ✅ a desculpa do escritório |
| **onde fica** | 50 | ✅ **responde** |
| infraestrutura (água, luz, asfalto) | 27 | ❌ fica para o consultor |
| **que dia dá para visitar** | 19 | ✅ **responde** |
| tamanho do lote | 18 | ❌ depende do lote |
| construção | 17 | ❌ |
| prazo de obra | 8 | ❌ |
| escritura / documentação | 1 | ❌ |

⚠️ O número de "anúncio" está inflado: boa parte vem do **rodapé do card do
Facebook**, que entra junto com a mensagem ("🏡Terrenos disponíveis no Morada!"),
não de alguém escrevendo isso. Serve para dizer que o lead veio de anúncio — que
é o que o bot usa — mas não é pergunta.

### Três respostas saíram da IA e viraram código

Onde fica, que dias atende e como funciona o financiamento têm resposta **sempre
igual**, sem número e sem compromisso. Passar isso por um modelo só adicionava
risco. Agora saem direto do código — o que significa que **a fase 1, sem IA
nenhuma, já responde as três**.

O texto de *onde fica* não foi inventado: é o que os consultores respondem,
tirado das mensagens reais.

| Empreendimento | O que o bot responde | De quem veio |
|---|---|---|
| Morada da Coxilha | "Fica próximo ao bairro Passo das Pedras, na Avenida Astrogildo Amaral. O escritório fica no próprio loteamento, conhece a região?" | Bernardo, Diego e Luciane |
| Érico Veríssimo | "Estamos localizados na BR-158, entre a Valtra e a Redemaq. Conhece essa região?" | Andreza, que repete isso palavra por palavra |

As duas terminam em pergunta de propósito: é o gancho de volta para a visita.
**Consultor sem `ondeFica` cadastrado não fala de localização** — o bot não
inventa endereço.

### O financiamento direto, reforçado

✅ Elen (03/12/2026): *"acho que reforçar aquela parte que não pedimos comprovante
de renda e que o financiamento é direto conosco é muito bom."*

Quem perguntar de financiamento, boleto, análise de crédito, Serasa ou "meu nome
está sujo" recebe a frase aprovada, inteira, sem passar pela IA:

> Sobre o nosso financiamento, por ser realizado direto com a empresa, não há
> burocracia: você não precisa passar por análise de crédito ou comprovação de renda.

**Com número no meio, não.** *"Qual o valor da parcela do financiamento?"* é
pergunta de valor, e a resposta volta a ser o escritório.

### O almoço

✅ Elen (03/12/2026): *"se for das 12h as 13:30, que é o período de almoço, pode
falar algo: estou no almoço, assim que voltar pro escritório podemos conversar."*
A janela do almoço foi de 12h-13h para **12h-13h30** — a meia hora a mais é
justamente quando o cliente escreve achando que já tem gente de volta.

> Estou no almoço agora, assim que eu voltar pro escritório a gente conversa direitinho 😊
>
> Você já conhece nossa modalidade de financiamento direto com a incorporadora?

É a frase mais honesta do bot: nessa hora a consultora está mesmo almoçando. O
gancho da modalidade vai junto para a conversa não morrer esperando as 13h30.

Mas pergunta respondível ganha a resposta, não a desculpa: quem perguntar onde
fica ao meio-dia recebe o endereço, não o "estou no almoço".
## O que o bot pode dizer

✅ **Só acolhe e puxa para o horário.** Qualquer dúvida técnica vira
*"te explico direitinho amanhã"*.

✅ **Nada de valor.** Nem preço de lote, nem entrada, nem parcela, nem o gancho do anúncio.
Toda pergunta de dinheiro recebe a mesma saída — e ela é **verdadeira**, não é desculpa:

> *"A simulação certinha eu só consigo rodar no sistema do escritório. Amanhã cedo eu te
> mando algumas propostas — que horas fica bom pra ti?"*

> 📌 Registro para depois: hoje as consultoras **respondem valor no WhatsApp** ("entrada de
> R$ 2.000 e parcelas a partir de R$ 400", "180x sem juros"). A Elen optou por o bot não
> repetir isso. Então, nesse ponto específico, o bot é mais fechado que a consultora real —
> e o lead que só queria saber o preço vai sentir. Se depois aparecer queda de resposta
> nesse tipo de pergunta, é aqui que se mexe primeiro.

**Nunca:** desconto, condição de pagamento, reserva de lote, disponibilidade de lote,
prazo de obra, assunto jurídico, nada sobre outro empreendimento.

## Como a IA é contida (e por que ela não vai "se estender")

✅ Preocupação da Elen (03/12): *"não podemos colocar uma IA que se estende, fala coisa
muito grande, pode alucinar também, ficar colocando - no meio das conversas; se os
clientes acharem que tão falando com bot não vão responder."*

A resposta não é pedir à IA que se comporte — é **um programa burro conferindo cada
mensagem antes de sair**. A IA redige; quem libera é código determinístico
(`src/lib/botPlantao/estilo.ts`). Reprovou, a mensagem **não é enviada**: a IA tenta uma
vez mais e, se reprovar de novo, sai um texto fixo aprovado.

Os limites saíram das **20.633 mensagens reais** das consultoras, não de achismo:

| Medida | Real | Limite do bot |
|---|---|---|
| Mediana do tamanho | **56 caracteres** | alvo 120, teto 220 |
| Até 120 caracteres | 68% | — |
| Travessão (— –) | **0,3%** | **proibido** |
| Negrito / lista | 1,6% | **proibido** |
| Emoji | 15% | no máximo 1 |
| Mensagens em rajada (<3 min) | 32,8% | no máximo 2 |

O que o validador barra: mensagem longa demais, travessão, negrito/lista, link,
placeholder que escapou do prompt, excesso de emoji, qualquer menção a dinheiro,
assunto do consultor (reserva, contrato, escritura, prazo de obra) e uma lista de
frases que denunciam IA em português ("entendo perfeitamente", "não hesite",
"em que posso te ajudar", "atenciosamente", "vale ressaltar"…).

> A lista de frases de IA foi conferida contra os dados: **todas aparecem em menos de
> 0,6% das mensagens reais**. Ou seja, são mesmo marca de robô, não jeito de falar delas.
> Em compensação "fico à disposição" **não** entra na lista — elas usam de verdade.

**Aferição honesta.** Rodando as regras contra as mensagens reais que fazem o trabalho do
bot (saudação, apresentação, agendamento — 6.895 mensagens), **28,8% reprovariam**, quase
tudo por comprimento. Isso não é defeito do validador: as mensagens longas das consultoras
são explicação de proposta e contorno de objeção, que o bot **não tem autorização para
fazer**. O bot é deliberadamente mais curto que a consultora média — e errar para o lado
curto é o lado seguro, porque texto longo é justamente o que denuncia IA.

### Ritmo

✅ A Elen pediu ~3 minutos de espera para não parecer bot. Medindo o tempo real de
resposta das consultoras: **média de 570 segundos (9,5 min)**. Então 3 min é até mais
rápido que o humano real. Ficou **sorteado entre 2 e 8 minutos** — imita melhor que um
valor fixo, porque intervalo sempre igual também é marca de robô. Entre as duas mensagens
da rajada, o intervalo é curto e proporcional ao texto, como quem está digitando.

## Agendamento

✅ O bot **confirma a visita de verdade** e **manda e-mail para a consultora**.

- Visita: **segunda a sábado, 8h às 18h**. **Domingo não tem.**
- Horário dentro da janela → confirma direto:
  > *"Perfeito! Então fica agendado pra quinta às 10h, vou te esperar aqui no empreendimento 😁"*
- Horário **fora** da janela (ex.: "só consigo às 19h") → **não recusa**, tenta:
  > *"Consigo verificar um horário especial pra ti. Deixa eu confirmar com a equipe e te
  > retorno amanhã cedo pra fechar, pode ser?"*
  Vira pendência para a consultora decidir, não promessa.
- Pedido para domingo → oferece sábado ou segunda.

Ao confirmar, o bot grava a visita no CRM e dispara o e-mail para a consultora com:
quem é o lead, telefone, empreendimento, horário combinado e **o link da conversa**.

## Guard-rails (o que faz isso não virar problema)

| Situação | O que o bot faz |
|---|---|
| Consultora responde | Cala na hora, para sempre naquela conversa |
| Lead pede preço/simulação/desconto | Resposta padrão do escritório, sem número |
| Lead irritado, reclamação, assunto delicado | Cala e marca a conversa como **urgente** para a manhã |
| Lead pergunta se é robô | Resposta única aprovada pela Elen — **precisa ser definida** |
| Lead pede para não receber mais mensagem | Cala, marca e nunca mais escreve |
| Fora da janela / domingo para visita | Não promete, encaminha |
| Qualquer coisa fora do roteiro | Não inventa: *"te explico direitinho amanhã"* |

⚠️ **Tarefa falsa.** O `chatwoot-webhook` cria a tarefa *"Atendimento WhatsApp"* no nome
da consultora a cada mensagem de saída. Se o bot mandar, vai constar que ela trabalhou de
madrugada — e isso suja a métrica de atendimento. As mensagens do bot precisam ser
marcadas para **não** gerar a tarefa (ou gerar uma separada, "Plantão do bot").

## A abertura — padrão da Carolini, para todos

✅ Elen (03/12): *"Carolini e a Luciane são as que mais vendem, então tínhamos que seguir
o padrão delas de início de conversa com todos os outros."* Confere com os dados: a
Carolini é a maior em volume de vendas (26 em 180 dias) e a Luciane, que entrou em
novembro, já converte acima dela.

O molde não foi inventado — é a abertura real da Carolini, **repetida 88 vezes**:

> **1ª** — *"Oi, tudo bem?*
> *Você chegou até nós através de um anúncio? 😃"*
>
> **2ª** — *"Eu sou a Carolini, recebi o seu cadastro de interesse nos terrenos do
> loteamento Aurora, para darmos andamento em seu atendimento. Gostaria de saber se já
> visitou o loteamento ou se conhece a localização?😊"*

Três coisas fazem esse padrão funcionar, e o bot preserva as três:

1. Abre com pergunta **fácil, de sim ou não** — responder não custa nada.
2. Só se apresenta na **segunda** mensagem, depois de já ter a atenção.
3. **Não pede visita de cara.** Pergunta se já conhece o local; a visita vem depois.

### Saudação

✅ Elen (03/12): *"nós estamos no horário de São Paulo, então depois das 18h pode colocar
boa noite, para parecer mais humano, e se for meio dia às 13h pode iniciar com bom dia."*

| Hora (BRT) | Saudação |
|---|---|
| 18h – 4h59 | Boa noite (a madrugada também) |
| 5h – 12h59 | Bom dia (inclui a janela do almoço) |
| 13h – 17h59 | Boa tarde |

Cumprimento de hora em vez de "Oi" genérico — mais humano, como ela pediu. E a conta é
feita na hora de Brasília lida pelo `Intl`, nunca por offset na mão.

### Quando o cliente já disse que veio do anúncio

✅ Elen (03/12): *"se a pessoa manda assim é óbvio que ela veio de anúncio né, se
perguntar de novo seria muita sacanagem."* Certíssimo — e era um furo do molde.

O clique em anúncio do Meta chega assim:

> *"Olá, vi seu anúncio sobre a entrada e parcela, como funciona?*
> *Terrenos à venda / 🏡Terrenos disponíveis no Morada! / https://fb.me/baJzvQa2V"*

Perguntar "você chegou por um anúncio?" depois disso é a marca registrada de robô.
O bot detecta (texto do card, link do Facebook, ou o `externalAdReply` do payload da
Evolution) e pula direto para a apresentação: *"que bom que você chegou pelo nosso
anúncio!"*.

## Modalidade de financiamento — pode falar

✅ Elen (03/12): o bot **pode** falar da modalidade, porque não tem número nenhum:

- *"Você já conhece nossa modalidade de financiamento direto com a incorporadora?"* (gancho)
- *"Um financiamento onde é pago através de boleto"*
- *"Sobre o nosso financiamento, por ser realizado direto com a empresa, não há
  burocracia: você não precisa passar por análise de crédito ou comprovação de renda."*

⚠️ Estas são **afirmações comerciais**. Se a IA parafrasear ("você já está aprovado"),
vira promessa falsa. Por isso saem **verbatim**: a IA escolhe *quando* usar, nunca *como*
escrever. A trava no validador é **modalidade pode, número não pode** — se a mensagem
fala de financiamento e traz qualquer algarismo, não sai.

## Como fica montado

✅ Elen (03/12): **no n8n**, não em edge function.

> Eu tinha recomendado edge function pelo risco de nó editado à mão (incidente 01/09 no
> bot do financeiro). A Elen decidiu n8n, que é onde ela opera e onde os outros bots já
> vivem. O risco fica coberto do jeito certo: **nada é escrito à mão no n8n**.

```
Lead no WhatsApp
   └─> Evolution (instância do consultor)
         ├─> Chatwoot (caixa dele)   ← já existe
         └─> webhook ──> n8n
                          ├─ Code node com o BLOCO GERADO  (⚙️ decide tudo)
                          ├─ espera o atraso sorteado (2-8 min)
                          └─ responde VIA API DO CHATWOOT
                                (sai pelo número dele, já assinado)
```

**A regra de ouro da montagem:** o que roda em produção é **gerado** a partir do
TypeScript versionado e testado (`src/lib/botPlantao/`), por
`node scripts/build-n8n-bot.mjs`. Nunca se edita o bloco dentro do n8n — mexe no
TypeScript, roda `npm test`, gera de novo e cola. Mesma regra do `build-escada.js`.
E **não se cria nó novo**: o bloco vai no topo de um Code node que já existe, então
desfazer é apagar o bloco.

- **Responder pelo Chatwoot, não pela Evolution direto.** Pelo Chatwoot já sai assinado,
  na caixa certa, e aparece na tela de Atendimento do Pingolead de manhã.
- Gatilho outbound: negociação nova sem conversa no WhatsApp → entra na fila do bot.

## Estado: o que já está pronto

| Peça | Situação |
|---|---|
| Validador de estilo (`estilo.ts`) | ✅ pronto, 31 testes |
| Janela de horário e ritmo (`janela.ts`) | ✅ pronto, 24 testes |
| Abertura + detecção de anúncio (`abertura.ts`) | ✅ pronto, 58 testes |
| Frases aprovadas (`frases.ts`) | ✅ pronto |
| Fila do outbound (`outbound.ts`) | ✅ pronto |
| Bom dia das 7h45 (`followup.ts`) | ✅ pronto, 20 testes |
| Motor de decisão (`n8nEntry.ts`) | ✅ pronto, 40 testes |
| Bloco para o n8n (`dist-n8n/bot-plantao.js`) | ✅ gerado, 31 KB |
| Prompt da IA (`prompt.ts`) | ✅ pronto |
| Agendamento + e-mail (`agendamento.ts`) | ✅ pronto |
| Modo sombra | ✅ pronto, vem LIGADO |
| Fluxo n8n fase 1, sem IA | ✅ gerado, 11 nós, conferido |
| Fluxo n8n outbound (lead novo no funil) | ✅ gerado, 11 nós, conferido |
| Fluxo n8n do bom dia das 7h45 | ✅ gerado, 11 nós, conferido |
| Fluxo n8n fase 2, com IA | ✅ gerado, 15 nós, conferido |
| Tabela e 3 funções no banco (`sql/bot_plantao.sql`) | ✅ aplicadas em produção |
| Aviso de visita por e-mail (nó Gmail) | ✅ no fluxo da fase 2, conferido |
| E-mail de cada consultor | ✅ nas personas, conferidos no banco em 03/12 |
| **Enviar um e-mail de verdade** | ❌ falta (depende da fase 2) |
| **Rodar a fase 2 contra o modelo de verdade** | ❌ falta |
| **Tarefa falsa "Atendimento WhatsApp"** | ❌ falta tratar |

Passo a passo de operação: [bot-plantao-como-usar.md](bot-plantao-como-usar.md).
Conferir tudo de uma vez: `npm run bot:check`.

### Piloto

✅ **Diego** (Morada da Coxilha). ⚠️ **Caroline Bortoluzzi fica fora**: o WhatsApp dela
está desconectado da Evolution — confirmado nos dados (7 mensagens em 7 dias, última em
27/11, contra ~975 do Diego).

⚠️ **Atenção no piloto:** o Diego é quem **mais trabalha dentro da janela do bot** —
25% das mensagens dele dos últimos 30 dias caem em 18h-8h ou no almoço (ele mandou
mensagem às 22h02 em 02/12). Para um primeiro teste isso é bom (ele é a rede de
segurança e a regra "cala se o consultor responder" vai disparar muito), mas significa
que vai sobrar pouca conversa de bot para avaliar.

### Caminho recomendado: ligar sem IA primeiro

A abertura é **100% determinística** — não usa IA nenhuma. E é justamente ela que cobre
o caso de maior valor (o lead novo fora do horário, 29% do total). Então:

- **Fase 1** — só a abertura, sem IA. Risco de alucinação: zero. Pode ir ao ar hoje.
- **Fase 2** — respostas livres com IA, atrás do validador, depois do modo sombra.

## Como saber se está funcionando (antes de ir pro ar)

Nada em produção sem simular o fluxo inteiro. Três degraus:

1. **Replay** — rodar as conversas reais já gravadas contra o bot e comparar a resposta
   dele com a que a consultora deu de verdade. O banco tem 45 mil mensagens; o material
   de teste já existe.
2. **Modo sombra** — por 1 a 2 semanas o bot escreve a resposta e **não envia**. Fica
   gravada. De manhã a consultora lê e diz se teria mandado aquilo. É o degrau que mais
   tira risco, e custa quase nada.
3. **Piloto com uma consultora só**, antes de abrir para as outras. Era para ser a
   Carolini, de maior volume — mas o WhatsApp dela está fora e ela não vai usar a
   automação, então o piloto é o **Diego** (Morada da Coxilha).

Depois de no ar, o número que importa: **taxa de visita agendada** entre os leads que
chegam fora do horário, antes e depois.

## Fusos (fonte conhecida de erro)

Três relógios diferentes: Chatwoot/Supabase em **UTC**, n8n em **−04:00**, cliente em
**Brasília**. Já geraram dois diagnósticos falsos num dia só. A janela de horário do bot
é calculada **na mão em BRT**, e tudo que for falado com a Elen vai etiquetado "(BRT)".

## Em aberto

- [ ] Texto da resposta "você é um robô?" — precisa de decisão da Elen.
- [ ] De qual fluxo vem o auto-reply "Que bom que se interessou… aqui em Bagé" e em quais caixas.
- [ ] Nomes dos agentes no Chatwoot ("H. Cardoso" → "Helen").
- [ ] Onde a visita confirmada é gravada no CRM (tarefa? campo próprio?).
- [ ] Confirmar com a Elen se o aviso de visita deve ir só para o consultor ou
      também para uma caixa do comercial (hoje vai só para o consultor).
- [ ] As consultoras aprovam o texto da persona de cada uma antes de ligar.
- [ ] O bom dia das 7h45 ainda não rodou numa manhã de verdade (depende de o plantão
      ter atendido alguém na véspera).
