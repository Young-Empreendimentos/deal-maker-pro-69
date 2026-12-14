# Bot de Plantão — como usar

Passo a passo para colocar no ar. O projeto e as decisões estão em
[bot-plantao-comercial.md](bot-plantao-comercial.md); aqui é só a operação.

> 🔴 **NO AR DE VERDADE desde 08/12/2026 — e para TRÊS desde 10/12/2026.**
> ✅ Elen: *"vamos ativar hj de noite para o diego, a partir das 18h."*
> ✅ Elen (10/12/2026): *"vamos deixar hoje o diego, o bernardo e a luciane"*
> — os três do Morada. Ver a seção do alargamento logo abaixo.
> O ensaio e a sombra estão **desligados** nos quatro fluxos. Da janela da noite
> em diante, o que o bot decide **sai no WhatsApp do cliente**.
>
> **Para calar o bot na hora:** `MODO_SOMBRA = true` em
> [`scripts/build-n8n-workflow.mjs`](../scripts/build-n8n-workflow.mjs), `npm run bot:build`
> e republicar. Ele volta a decidir e gravar sem mandar nada.
>
> A ordem importa e foi respeitada na virada: **o ensaio cai primeiro, a sombra
> depois.** Ensaio ligado com sombra desligada é o bot falando de verdade com
> gente que não está no piloto.

## 👥 O piloto cresceu: os três do Morada entraram (10/12/2026)

✅ Elen: *"Sim, alarga"* e, logo depois, *"vamos deixar hoje o diego, o
bernardo e a luciane"*. **No ar hoje: Diego, Bernardo e Luciane** — os três
do Morada da Coxilha. Helen, Joana e Andreza (Érico Veríssimo) têm persona
pronta e entram depois.

O recorte em três é o mesmo cuidado do piloto, numa escala maior: hoje é a
primeira noite com mais de uma pessoa, e os três falam do **mesmo**
empreendimento. Se sair alguma coisa torta, sai num texto só, não em dois.

O motivo de alargar foi o contrário do que a gente esperava. Em **duas noites no ar**, a
caixa do Diego recebeu **um** lead novo fora do horário — o João Victor, à
1h20 de 09/12. Na noite de 09→10/12 foram **341 decisões e zero envios**, e
não por defeito: das 5 mensagens que caíram na caixa dele, todas eram de dois
contatos que o Diego de verdade já atendia, mais um grupo. **O bot não estava
errado, estava faminto.** Esperar "uma noite limpa" só com ele levaria semanas.

No mesmo período caíram leads fora do horário nas caixas do **Bernardo**
(18h21) e da **Joana** (19h12), as duas caladas.

✅ Elen: *"Sim, alarga"*. `NO_AR` passou a ter os seis.

### 🤖 A trava que entrou junto: nem tudo que escreve é cliente

Alargar sozinho seria temerário. Olhando 30 dias das seis caixas, quem escreve
além dos leads:

| Quem | Caixa | O que manda |
|---|---|---|
| **EvolutionAPI** | 17 (Luciane) | `🚀 Conectado com sucesso!`, de 40 em 40 min |
| **Young Marketing** | 3 e 5 | `🔔 Novo lead — Erico Verissimo` |
| **Financeiro - Young Empreendimentos** | **11 (Diego)** | `Valores em atraso: Lote 257…` |
| **Comercial Livramento / Cruz / Young Bagé** | 3, 11, 15 | conversa entre as lojas |

Repara na terceira linha: cai na caixa do **Diego**, que já estava no ar. Na
noite de 09→10/12 o bot ficou quieto com todos eles, mas **pelo motivo errado**
— "a consultora já atende este contato", que é acidente: esses números têm
muita conversa antiga. Num número interno novo o acidente não segura, e o bot
responderia *"boa noite, tudo bem?"* para um aviso de sistema.

[`src/lib/botPlantao/remetente.ts`](../src/lib/botPlantao/remetente.ts) decide
pelo **nome** de quem escreveu e, como rede, pelo **texto** (se o robô trocar de
nome amanhã, o `🚀` continua entregando). A trava roda nos três fluxos: na
entrada do Chatwoot, no outbound que puxa lead do funil, e no bom dia das 7h45.

⚖️ Ela **falha calando, nunca falando**. Se errar, o preço é um lead sem
resposta automática. O preço do contrário é o bot cumprimentando um robô na
frente da consultora.

### O que foi conferido no ar na virada (08/12/2026, 14h)

| O quê | Como | Resultado |
|---|---|---|
| Os três fluxos batem com o gerador | `jsCode` de cada nó, sem a marca de hora | iguais |
| As duas chaves estão desligadas **em todo nó** | lendo o código publicado | sem sombra, sem ensaio |
| Rodada do outbound | execuções no n8n | de 1 em 1 minuto |
| WhatsApp do Diego | `connectionState/Diego` na Evolution | `open` |
| Credencial do Chatwoot | `/accounts/1/inboxes` | 200, caixa 11 = Diego |
| O webhook sobreviveu ao religar | POST de teste às 14h17 | calou: *"expediente: o consultor atende"*, `enviar: false`, log gravado |

### O envio foi provado com mensagem real (08/12/2026, 14h27)

✅ Elen passou um número e o bot mandou de verdade, pelos **mesmos nós** que
rodam em produção — "Separar mensagens", "Uma mensagem por vez", "Esperar a
vez" e "Enviar pela Evolution", copiados tal como estão no ar.

| O quê | Resultado |
|---|---|
| Duas mensagens pela Evolution | 14:27:31 e 14:27:37 — 6s de intervalo, as duas aceitas |
| Chegaram separadas, não coladas | sim (é a rajada que faz parecer gente) |
| Conversa criada no Chatwoot | 4717, caixa 11 (Diego), atribuída ao Diego sozinha |
| O lead respondeu | "Oi não conheço", 14:27:57 |
| A resposta caiu na fase 2 | calou: *"expediente: o consultor atende"* |

---

## 📏 A metragem agora é frase fixa, não vai mais para a IA (09/12/2026)

✅ Elen: *"tem uma mensagem do Diego sobre metragem, a partir de quanto lá no
Morada, dá uma olhada, podemos incluir no bot isso para não precisar passar
para IA."*

Era a 7ª pergunta mais comum de lead novo (**18 das 1.279** primeiras mensagens
em 90 dias) e a única dessa lista que ainda caía na IA. Foi justamente a
segunda pergunta do lead da madrugada: *"E mais a metragem do terreno"*.

### Por que isto PODE ser frase fixa, se valor não pode

Porque o **mínimo do loteamento** não depende de qual lote é. *"Quanto custa"*
depende; *"a partir de quantos metros"* não. Quem pergunta as duas coisas na
mesma linha cai em **dinheiro**, que vem antes no classificador, e ganha a
desculpa do escritório — testado com seis frases reais de lead.

### O número foi conferido duas vezes

| Fonte | Morada da Coxilha | Érico Veríssimo |
|---|---|---|
| O que o consultor escreve | *"Nossos terrenos partem de 200m²"* (Diego, repetido) | *"As metragens partem de 250m2"* |
| Cadastro (`comercial.comercial_lotes_detalhes`) | 272 lotes, **menor = 200,00 m²**, nenhum abaixo | 416 lotes, **menor = 250,00 m²** |
| Distribuição | 200 m² = 65,8%; 235 m² (10x23,5) = 11%; maior 359,82 | 250 m² = 38,6%; 256,50 m² = 23,3% |

O texto que sai, em português e espanhol (o espanhol é o jeito do próprio
Diego com os uruguaios: *"10 m de frente por 20 m de largo"*, *"superficie"*):

> Nossos terrenos partem de 200m², que é 10m de frente por 20m de comprimento.
> Tem alguns maiores também, de 10x23,5m e de esquina. Esse tamanho te atende
> ou tu procura um maior?

Cada loteamento tem o **seu** número, numa constante só por empreendimento —
três personas dividem cada um, e o jeito de errar é mudar numa e esquecer das
outras duas. Persona sem metragem cadastrada **não inventa**: a pergunta volta
a ir para a IA, igual ao `ondeFica`.

### ⚠️ A armadilha do "na medida que"

*"Mas na medida que eu conseguir eu entro em contato"* é mensagem real de lead,
e tem a palavra `medida` dentro. A primeira versão da trava barrou pelo artigo
de trás (`(?<!a\s)medida`) — e matou junto *"qual a medida do terreno?"*, que
também é real. **Quem separa os dois é o `que` DEPOIS**, não o artigo antes.

E o teste só pegou isso porque a lista **espanhola** tinha um `medidas?` solto,
sem trava nenhuma: o português barrava e o espanhol deixava passar, calado. Por
isso `medida` agora é um teste só, fora das duas listas — é a mesma palavra nas
duas línguas.

### Sensores

| Onde | O que mede |
|---|---|
| `metragem.test.ts` | 40 casos: 14 perguntas **reais** de lead (pt e es), 6 misturadas com valor que têm de virar dinheiro, o idioma "na medida que", o texto passando no `validar()` nas 6 personas × 2 línguas × todo momento do relógio, e cada loteamento com o seu número |
| `validar-n8n.mjs` | 4 casos rodados **no nó gerado**, provando que a etapa não é `perguntar_ia` |

---

## 🇪🇸 "por favor" fez o bot falar espanhol com brasileiro (13/12/2026)

Uma lead escreveu a conversa inteira em português e começou a receber as
frases fixas **em espanhol**, no nome do consultor.

A causa foi **uma linha** em `idioma.ts`:

```js
/\bpor\s+favor\b/i,   // ← estava na lista de SINAIS DE ESPANHOL
```

Ela mandou um pedido educado terminado em "por favor". Nada naquela frase
tinha marca portuguesa: **sem til, sem ç, sem "você", sem "não"**. Então
bastou o "por favor" para a conta dar espanhol — e, como `conversaEmEspanhol`
olha o **histórico inteiro**, a conversa ficou em espanhol até o fim, mesmo
ela seguindo em português.

"Por favor" é a mesma coisa nas duas línguas. O próprio topo do arquivo já
mandava não botar *"nada que as duas línguas dividam"* — era a única linha
que desobedecia. De 33 frases comuns testadas, **6 caíam nessa armadilha**,
todas com "por favor".

---

## ⏱️ A mesma frase duas vezes, com 60 segundos de intervalo (13/12/2026)

```
14:59:35  "Te respondo todo bien mañana, ¿te parece?"
15:00:35  "Te respondo todo bien mañana, ¿te parece?"
```

**Isto não é o defeito de repetição de 11/12**, e `repeticao.ts` não tinha
como pegar.

A lead mandou duas mensagens com 12 segundos de diferença. Cada uma virou
uma decisão. As duas leram o mesmo estado ("já enviei 6 mensagens"), as duas
escolheram a despedida — **e as duas estavam certas**, porque a mensagem da
outra ainda não tinha saído: o atraso humano é de 1 a 2 minutos
(`atraso_seg` 71 e 118 no log).

> A decisão é tomada num instante e a mensagem sai **um a dois minutos
> depois**. Nessa janela, outra decisão lê um estado que já envelheceu.

Nenhuma das duas execuções podia saber da outra. Quem sabe é o banco:

```sql
crm.bot_plantao_posso_dizer(telefone, texto)
```

Grava e devolve `false` para quem chegou depois. O `insert` com chave
primária é **atômico**: das duas, exatamente uma ganha — não importa a ordem
nem a diferença de milissegundos.

No fluxo são dois nós, **"Posso dizer?"** e **"Só o que é novo"**, entre
`Separar mensagens` e a fila de envio. Ficam **antes da espera** de propósito:
assim rodam milissegundos depois da decisão, e a janela de atropelamento
deixa de ser os dois minutos do atraso.

⚠️ **Falha aberta, de propósito.** Banco mudo, resposta estranha ou fora do
ar → a mensagem **sai**. Lead sem resposta custa mais caro do que lead que
recebeu frase repetida. Há teste para cada um desses casos.

🚧 **Ainda aberto:** na mesma conversa o bot **abriu duas vezes**, com 27
segundos de diferença, por dois caminhos, com textos diferentes. A trava nova
não pega, porque ela só corta texto **igual**.

---

## 👁️ A IA enxergava UMA linha da conversa (11/12/2026)

✅ Elen, lendo a primeira conversa de verdade: *"não gostei da forma que
falou, duplicado, dava para ver que era um robô"*.

Ela estava certa, e a culpa não era da IA. Era cegueira.

### O que acontecia

```js
historico: estado.historico || [{ de: 'cliente', texto: e.mensagemDoLead }]
```

`crm.bot_plantao_estado` **nunca devolveu `historico`**. Então o lado esquerdo
era sempre `undefined`, e o que chegava na IA era isto, a conversa inteira:

```
Conversa até agora:
Cliente: Gostaria de saber os valores
```

Uma linha. Ela não enxergava nada do que ela mesma tinha escrito dois minutos
antes. O resultado, no dia 10/12:

| hora | quem | |
|---|---|---|
| 20h06 | bot | "já visitou o loteamento ou **conhece a localização**?" |
| 20h06 | cliente | "Ainda ñ" |
| 20h08 | bot | "**Já conhece** o Morada da Coxilha?" ← **a mesma pergunta** |

Não foi burrice do modelo: ele não tinha como saber. E repergunta é o jeito
mais rápido de entregar que do outro lado tem máquina.

### Três camadas, porque uma só não resolve

| | o que faz | tipo |
|---|---|---|
| **1. Banco** | `bot_plantao_estado` devolve a conversa: até 16 mensagens das últimas 12h, mais antiga primeiro, com quem falou o quê | ⚙️ a causa |
| **2. Prompt** | seção "NUNCA SE REPITA" + aviso de quais linhas são dela | ✨ guia |
| **3. Trava** | `repeticao.ts` corta mensagem parecida demais com algo já dito | ⚙️ sensor |

Sem a camada 1 a 2 não teria o que descrever, e a 3 não teria com o que
comparar. **Guia reduz o erro; sensor garante.**

⚠️ **O que a trava NÃO pega**, e está escrito no próprio arquivo: "já visitou
o loteamento ou conhece a localização?" e "Já conhece o Morada da Coxilha?"
quase não têm palavra em comum — a semelhança dá 0,18, bem abaixo do corte de
0,6. Essa repetição quem resolve é o histórico e o prompt. Fingir que a trava
resolve as duas seria mentir sobre o que ela faz.

Em `'consultor'` entra tudo que **saiu**, do bot ou da pessoa: do ponto de
vista da conversa é o mesmo lado. A saudação automática do Chatwoot fica de
fora (ninguém a escreveu) e mensagem sem texto também (áudio, foto).

---

## 🤐 Perguntou se é robô? O bot cala e não fala mais (11/12/2026)

✅ Elen: *"se pergunta se é humano, ou robô, ou atendimento automático, deve
calar-se e não falar mais nada"*.

Não é uma objeção para contornar. É **o fim da participação do bot naquela
conversa**: ele não desmente, não desconversa, não responde "sou eu sim" —
para de falar. Quem continua é o consultor, quando chegar.

### Por que isso precisou de memória no banco

Produção manda para o bot só a **última** mensagem do lead. Se a trava olhasse
só ela, aconteceria isto:

| | |
|---|---|
| cliente | "isso é um robô?" |
| bot | *(cala — certo)* |
| cliente | "oi? me responde" |
| bot | *(volta a falar — **errado**)* |

"oi? me responde" não tem nada de robô, e o bot não lembraria de nada. Então o
silêncio fica **gravado**: a decisão de calar vai para o `bot_plantao_log` com
motivo próprio, e `crm.bot_plantao_estado` passou a devolver
**`calou_por_robo`** lendo esse motivo — sem janela de 12h, de propósito:
*desconfiou uma vez, desconfiou sempre*.

**Uma fonte só:** quem DETECTA a pergunta é o `robo.ts`. O banco apenas lembra
que aconteceu. Não existe lista de frases duplicada no SQL.

### A palavra que quase virou cilada: "automático"

A regra manda calar em "atendimento automático". Mas neste negócio:

> *"a parcela é débito automático?"*

É assunto de **dinheiro**, não de robô — e calar aí seria calar exatamente na
hora em que a pessoa está interessada. Então "automático" sozinho não cala:
só conta quando o assunto é a **conversa** ("essa mensagem é automática?"), e
**nunca** quando a frase fala de pagamento, parcela, boleto, entrada ou pix.

Mesma ideia em "máquina" (numa obra existe máquina de verdade) e em "ia", que
é o verbo ir — *"eu **ia** visitar amanhã"* não pode calar o bot.

⚠️ **Ao acrescentar frase nova à trava, lembre da direção do erro:** pegar de
menos faz o bot insistir com quem desconfiou (ruim). Pegar demais faz o bot
calar numa conversa boa (também ruim, e invisível). As duas doem — por isso o
`robo.test.ts` tem uma lista de frases que **NÃO** podem calar, do mesmo
tamanho da lista das que têm que calar.

---

## 🚨 O n8n SALVA sem COLOCAR NO AR (11/12/2026)

Três publicações seguidas — a metragem, a trava de remetente e os três do
Morada — ficaram **dois dias salvas no n8n sem nunca rodar**. Eu disse "está no
ar e conferido" três vezes. Estava errado as três.

**Por quê:** o n8n da Young roda em **modo fila** (versão 2.15). Quem executa é
um *worker*, e o que ele executa é a cópia que o processo principal **registrou
na ativação**, presa a um `versionId`. O `PATCH /rest/workflows/:id` grava a
versão nova no banco, o `GET` devolve ela bonitinha — **e o worker segue
rodando a antiga, calado, sem erro nenhum.** Falha calada com o fluxo terminando
verde, de novo.

**Pior:** `PATCH {active:false}` seguido de `{active:true}` responde **200 e não
faz nada**. Foi o que me enganou na primeira tentativa de conserto. O que
funciona são os endpoints dedicados, e o `activate` **exige** o `versionId`:

```
POST /rest/workflows/:id/deactivate   body {versionId}
POST /rest/workflows/:id/activate     body {versionId}   <- 400 sem versionId
```

### 🔎 O sensor que faltava: ler a EXECUÇÃO, não o fluxo salvo

Conferir o `GET /rest/workflows/:id` prova só que **salvou**. O que está no ar
se lê no retrato que o worker executou:

```js
// GET /rest/executions/:id?includeData=true  ->  data.workflowData
const c = wf.nodes.filter(n => n.parameters?.jsCode)
                  .map(n => n.parameters.jsCode).join("\n");
c.match(/NO_AR\s*=\s*\[[^\]]*\]/)   // o que REALMENTE rodou
```

**Quem denunciou não fui eu: foi o banco.** O `bot_plantao_log` gravava
`helen ainda não está no ar (no ar: diego)` — e no código do repositório esse
texto sai de `NO_AR.join(", ")`, que já tinha três nomes. Os dois não podiam
estar certos ao mesmo tempo. **Guia que fica: quando o log de produção
contradiz o código do repositório, quem está mentindo é a sua ideia do que está
publicado.**

---

## ⚠️ Armadilha: as automações do Chatwoot calam o bot (conferido 10/12/2026)

Toda mensagem de **saída** que o bot não reconhece como sua conta como "a
consultora já atende este contato" — e ele cala. A saudação automática já está
travada (`crm.bot_plantao_eh_saudacao_automatica`). **Mas ela não é a única
automação que existe nessa conta do Chatwoot.** Varrendo 90 dias:

| Texto automático | Contatos | Última vez | Travado? |
|---|---|---|---|
| `Que bom que se interessou… irá lhe chamar!` | 153 | **ainda hoje** | ✅ sim |
| `Oi, tudo bem? Você chegou até nós através de um anúncio? 😃` | 153 | 16/11/2026 | ❌ não |
| `Olá! Gostaríamos de saber se deseja dar continuidade… Digite 1` | 25 | 23/11/2026 | ❌ não |
| `Como não recebemos seu retorno, estamos encerrando este atendimento…` | 17 | 23/11/2026 | ❌ não |
| `Perfeito! Seu atendimento continuará normalmente…` | 1 | — | ❌ não |

As quatro de baixo **estão desligadas** hoje, e por isso não atrapalham. Mas
elas moram no Chatwoot, não no código: **se alguém religar qualquer uma delas,
o bot emudece naquele contato** e o fluxo continua verde, sem erro nenhum.

🔎 **Se o bot parar de falar sem motivo, a primeira pergunta é essa:** ligaram
alguma automação no Chatwoot? A consulta que responde:

```sql
select count(*) vezes, count(distinct telefone) contatos,
       crm.bot_plantao_eh_saudacao_automatica(conteudo) as travado,
       left(conteudo, 80) as texto
from crm.crm_atendimento_mensagens
where direcao='out' and msg_em >= now() - interval '7 days'
  and not crm.bot_plantao_tem_marca_do_bot(conteudo)
group by conteudo having count(distinct telefone) >= 3
order by contatos desc;
```

Texto idêntico para muitos contatos = automação. **Gente não repete frase
igualzinha para 20 pessoas** — com uma exceção que aparece na consulta: as
aberturas prontas que a consultora manda ela mesma (`*Luciane Hoffmann:* Boa
tarde`). Essas são gente de verdade e o bot deve calar mesmo.

⚠️ Travar texto novo é mexer na direção PERIGOSA: errar aqui faz o bot
**falar** em cima de uma conversa que a pessoa está atendendo. Só travar texto
que se provou automático na consulta acima.

---

## 🔴 A primeira noite no ar: o bot calava a si mesmo (09/12/2026)

✅ Elen, de manhã: *"o bot não funcionou."*

Ela tinha razão, e a causa estava inteira no banco.

### O que aconteceu, minuto a minuto

| Hora | O quê |
|---|---|
| 01:20:32 | lead novo escreve na caixa do Diego ("vi seu anúncio sobre a entrada e parcela") |
| 01:20:49 | o bot consulta `crm.bot_plantao_estado` — ainda limpo |
| 01:21:31 | o **Chatwoot** dispara a saudação automática ("aguarde um momento…") |
| 01:21:51 | o bot manda a saudação dele |
| 01:21:55 | o bot manda a abertura |
| **01:22:27** | **o lead responde: "Sim gostaria de saber localização"** → bot **mudo** |
| **01:22:38** | **"E mais a metragem do terreno"** → bot **mudo** |
| 07:45 | o bom dia não sai (e está certo: o cliente tinha respondido) |
| 08:34 | o Diego de verdade assume a conversa |

Motivo gravado nas duas: *"a consultora já atende este contato"*. **Ninguém
além do próprio bot tinha escrito para aquele número.**

### Duas falhas somadas, as duas caladas

**1. O marcador invisível.** Tudo que sai para o cliente leva um `U+200B` no
fim (posto em `SEPARAR_MENSAGENS`, para a tarefa do Chatwoot não nascer no nome
do consultor). O log guarda o texto **sem** a marca. A exclusão de
`bot_plantao_estado` comparava texto com texto:

```sql
and b.mensagens @> to_jsonb(m.conteudo)   -- nunca batia
```

Texto com marca nunca é igual a texto sem marca. Então a própria abertura do
bot voltava como "a consultora respondeu", e **da segunda mensagem em diante o
bot se calava para sempre**.

> **A lição que fica (vale para qualquer bot da casa):** *identidade de
> mensagem não se prova por texto, porque quem envia reescreve o texto.*
> Prova-se pela **marca**, que viaja junto. Agora a marca é o teste principal
> e a comparação de texto ficou só como rede — normalizando a marca antes.

**2. A saudação automática do Chatwoot.** *"Que bom que se interessou em nosso
empreendimento aqui em Bagé, aguarde um momento que um de nossos consultores
irá lhe chamar!"* é disparada em **todo** lead novo como `direcao = 'out'`:
**211 vezes em 60 dias, 202 telefones**. Ela chega 1 a 3 segundos depois do
lead — e quem perde essa corrida fica calado para sempre. Naquela noite o bot
ganhou uma por **57 segundos** e, no outro lead novo, a saudação chegou **3
segundos** depois da mensagem dele. Isso era sorte, não regra. E a saudação diz
justamente que um consultor **vai** chamar: é o contrário de "já atende".

### O conserto

`crm.bot_plantao_estado` só conta como "uma pessoa respondeu" a mensagem que
passa nos três testes — migração `bot_plantao_estado_nao_contar_o_proprio_bot`:

```sql
and not crm.bot_plantao_tem_marca_do_bot(m.conteudo)        -- saiu do bot
and not crm.bot_plantao_eh_saudacao_automatica(m.conteudo)  -- é robô do Chatwoot
and not exists (... to_jsonb(replace(m.conteudo, chr(8203), '')) ...)
```

### Provado com a noite de verdade

| Caso real | Antes | Agora |
|---|---|---|
| o lead que o bot abriu, olhando só o que existia às 01h30 | calava | **responde** |
| lead novo que só recebeu a saudação automática | calava | **responde** |
| lead novo de 06/12, idem | calava | **responde** |
| cliente uruguaio que o Diego está atendendo de verdade | cala | **cala** |
| contato antigo que dois consultores já trabalharam | cala | **cala** |

E o raio de alcance foi medido antes de aplicar: de **2.547** telefones com
mensagem de saída, só **16** mudam de resposta — exatamente os que nunca
tiveram gente do outro lado.

**Sensor novo:** [`sql/bot_plantao_sensor.sql`](../sql/bot_plantao_sensor.sql),
8 casos, sem telefone nenhum dentro. **Rodar depois de qualquer mexida em
`bot_plantao_estado`.** O caso 8 é a armadilha em si: ele falha se a comparação
crua um dia voltar a bater, porque aí a marca sumiu.

### O que isto NÃO explica

A noite foi magra de qualquer jeito: **três leads novos** no total, e só **um**
era do Diego (o único no ar). Os outros dois eram da Luciane, fora do piloto.
Dos 57 recados que chegaram na madrugada, **os 57** foram vistos e decididos
pelo bot — o encanamento está certo, o que estava errado era a decisão.

---

## ⚠️ A tarefa falsa que a v21 só consertou pela metade

O teste acima achou um defeito que ia entrar no ar junto com o bot.

A `chatwoot-webhook` já tinha uma trava (v21, de manhã) para a mensagem do bot
**não** virar tarefa "Atendimento WhatsApp" no nome do consultor. Ela olhava
`content_attributes.bot_plantao`.

**Só que esse atributo só existe num dos dois caminhos de envio:**

| Caminho | Quem usa | Sai por | Leva o atributo? |
|---|---|---|---|
| Resposta | fase 1 e fase 2 | API do Chatwoot | ✅ sim |
| **Abertura de lead novo** | outbound | **Evolution** | ❌ não |
| **Bom dia das 7h45** | followup | **Evolution** | ❌ não |

A integração Evolution→Chatwoot espelha só o **texto**. Então a trava passava
batido justamente na **abertura**, que é a mensagem que o bot mais manda — e
todo lead do funil tem negócio, que é a condição que faz a tarefa nascer.
Cada lead chamado de madrugada ia aparecer de manhã como um atendimento
concluído que o consultor nunca fez.

**O conserto: a marca invisível.** Toda mensagem do bot sai assinada com
`U+200B` (zero-width space) no fim — é o mesmo truque que o bot do financeiro
usa desde setembro. Ela viaja dentro do texto, então não depende de atributo,
de consulta ao banco nem de quem chega primeiro. A `chatwoot-webhook` (v22 /
deploy 40) aceita **as duas** assinaturas: basta uma reconhecer.

**Provado de ponta a ponta** às 14h35: mandei uma mensagem com a marca pela
Evolution e li de volta em `crm.crm_atendimento_mensagens` —
`position(chr(8203) in conteudo) > 0` deu **true**. Ou seja: a marca atravessa
WhatsApp → Evolution → Chatwoot → edge function → banco sem ser comida.

O sensor que impede a volta do defeito está na conferência dos fluxos:
*"toda mensagem sai assinada como do bot"* e *"a marca não é o texto
inteiro"*, nos quatro fluxos.

⚠️ **Se um dia a marca sumir do texto** (alguém limpando espaços, uma versão
nova da Evolution), a tarefa falsa volta calada — ninguém vê erro. É por isso
que a conferência cobra a marca em todo fluxo gerado.

---

## O bom dia das 7h45 também está no ar (08/12/2026, 14h40)

✅ Elen: *"liga o bom dia."* O fluxo `baGXfzOmaupyGnok` está **ativo**.

Rodado na hora, com a fila vazia: `Buscar quem nao respondeu` devolveu **0
itens** e o fluxo parou ali, verde. É o que tem que acontecer fora da manhã.

### Duas batidas caem dentro da janela — e isso é de propósito

O agendador bate de **15 em 15 minutos** e a janela do bom dia é de **20**
(7h40 às 7h59). Logo a janela nunca é perdida, qualquer que seja a fase do
agendador — mas em compensação **duas** batidas podem cair dentro dela.

Ligado às 14h40, o relógio dele bate em :40, :55, :10 e :25 — ou seja, de
manhã, **7h40 e 7h55**, as duas dentro. O que impede a segunda mensagem é o
log, não o relógio: `Decidir bom dia` alimenta **ao mesmo tempo** o envio e o
`Montar registro`, então a linha `origem = 'bom_dia', enviou = true` é gravada
na hora da decisão, **antes** da espera de 1 a 2 minutos. Às 7h55 a RPC já
devolve `ja_mandou_bom_dia = true` e o bot cala.

⚠️ **Se um dia alguém inverter isso** — gravar o log só depois do envio —, as
duas batidas passam e o cliente recebe dois bons-dias. O sensor que segura é o
caso *"já recebeu o bom dia -> cala"* na conferência dos fluxos.

### O que ele ainda não viveu

Uma manhã de verdade. A fila só enche com quem o bot atender **esta noite**
(a RPC só olha quem tem `enviou = true` nas últimas 16h), então a primeira
mensagem de bom dia vai ser amanhã, 09/12, por volta das 7h40.

Ele roda de 15 em 15 minutos o dia inteiro e cala fora da janela, gravando o
motivo. Isso soma algumas dezenas de linhas por dia no log — ✅ Elen
(08/12/2026): *"deixa gravando tudo."*

---

## 🇺🇾 Espanhol: o bot responde, em espanhol

Três decisões da Elen no mesmo dia (08/12/2026), nesta ordem:

1. *"trava e cala."*
2. *"mas é só traduzir o que a IA fala em português, falar em espanhol se for cliente."*
3. e, depois de ver que a rede de proteção não enxergava espanhol: *"ligar hoje."*

**No ar desde 08/12/2026, 15h47.** Calar foi o estado seguro enquanto a trava
de conteúdo só conhecia palavra portuguesa. Hoje ela conhece as duas.

### Por que isto apareceu

A pergunta foi dela: *"verifica se tem mais alguma coisa com lead novo que o
Diego fala que não mapeamos."* Fui ler as conversas reais e achei isto:

| Medida | Número |
|---|---|
| Contatos do Uruguai (+598) em 30 dias | **76**, 1.430 mensagens |
| Palavra espanhola x portuguesa no que eles escrevem | **2,4x mais espanhola** |
| Consultores com contato +598 nos 2 dias de sombra | **só o Diego** (9 de 38 decisões) |
| Conversas abertas por lead em espanhol (30 dias) | 31 de 793 |
| Primeiras mensagens de +598 que são formulário do Meta (90 dias) | **42 de 146**, e 40 delas trazem "hola" |

E o Diego **responde em espanhol**, fluente — inclusive sobre documentação de
estrangeiro: *"Necesitamos proceder de la misma manera... el acta de
nacimiento, el CPF, el comprobante de domicilio."*

### ⚠️ O buraco que quase passou: a trava era toda em português

Antes de ligar, as frases proibidas foram escritas **em espanhol** e passadas
pelo `validar()` de verdade. **Doze passaram. Todas.**

```
PASSOU  El precio del terreno es muy bueno
PASSOU  La cuota mensual queda baja
PASSOU  Te puedo hacer una simulación ahora mismo
PASSOU  Tenemos un descuento especial para ti
PASSOU  Te reservo el terreno hasta mañana
PASSOU  El plazo de la obra es corto
PASSOU  No dudes en preguntarme lo que quieras
```

Em português cada uma dessas bate numa lista de `estilo.ts`. Em espanhol
nenhuma batia: *precio* ≠ *preço*, *descuento* ≠ *desconto*, *simulación* não
casa com o regex de "simular", e a lista de reserva pegava
*reserva/reservar/reservado* mas não *reservo*.

**É o defeito de sempre: falha calada, com o fluxo terminando verde.** Por
isso o espanhol não é "traduzir as frases" — é traduzir a rede inteira.

### O que fala espanhol

As 11 frases aprovadas, a abertura, a saudação, o "onde fica", a confirmação
de visita, o recuo de quando a IA erra, o prompt da IA e o bom dia das 7h45.
Registro de fronteira: **"tú"** (nunca *usted*), **loteo** (nunca
*loteamiento*), **barrio**.

| O lead escreve | O bot responde |
|---|---|
| "Hola, me interesa el terreno" | *Buenas noches, ¿cómo estás?* + *Soy Diego, recibí tu registro de interés en los terrenos del loteo…* |
| "¿Cuánto cuesta el terreno?" | *La simulación exacta solo la puedo hacer en el sistema de la oficina…* |
| "Puedo el jueves a las 10" | *¡Perfecto! Queda agendado para el jueves a las 10:00, te espero en el loteo 😊* |
| às 7h45 do dia seguinte | *¡Buen día, Juan! 😃* |
| "Quanto custa o terreno?" | continua tudo em português |

### O que barra em espanhol

- **`estilo.ts`** — `DINHEIRO`, `ASSUNTO_PROIBIDO` e `FRASE_DE_IA` ganharam as
  palavras espanholas. Ficam **sempre ligadas, nos dois idiomas**: mensagem em
  português não contém "descuento", então não custa nada, e assim não existe
  jeito de esquecer de ligar a rede.
- **A palavra de dia.** Em espanhol **"mañana" é amanhã E manhã**. Às 7h
  *"mañana te mando"* está errado (o escritório abre hoje) e *"hoy por la
  mañana"* está certo; às 23h é o contrário. Quem separa os dois é o "la" na
  frente — daí o `(?<!la\s)` na trava.
- **`pergunta.ts`**, achado pelo teste de ponta a ponta: *"cuánto cuesta"*
  caía em `outra` e ia para a IA em vez de bater na desculpa do escritório.

### O formulário do Meta é em português — mesmo para o uruguaio

O lead que clica no anúncio chega assim:

```
¡Hola! Completé el formulario y me gustaría obtener más información…

Qual é a sua renda familiar mensal aproximada?: 5 a 10 mil reais
Full name: María Exemplo
Quanto você pode pagar de entrada hoje?: Sem entrada
```

A primeira linha é da pessoa. O resto é formulário **nosso**, em português,
com "qual", "quanto" e "você" — então a conta de sinais dava **português**
para quem escreveu "¡Hola!". São **42 das 146** primeiras mensagens de +598
em 90 dias, quase um terço, logo na mensagem em que o bot abre a conversa.
Agora só conta o que a pessoa escreveu antes do formulário.

### Para que lado isto erra

Quem decide a língua é **o que o cliente escreveu, nunca o DDI** — tem
uruguaio que escreve português e brasileiro que escreve espanhol. A regra
continua **assimétrica**: só vira espanhol com sinal espanhol e **nenhum**
sinal português. Na dúvida, português. O portunhol de fronteira (*"Ti sabe me
dizer que data irão entregar os terrenos?"*, mensagem real de um +598) tem
marca portuguesa e segue em português — e está certo: o Diego respondeu essa
em português.

### ⚠️ A armadilha que custou a primeira versão

`/\bvocê\b/` **não casa com "você,"**. O `\b` do JavaScript é ASCII: para ele
"ê" não é letra, então depois de "você" vêm duas não-letras e a borda não
existe. Toda palavra que TERMINA em acento perde o `\b` final **em silêncio**.
Na primeira versão isso fazia *"Buenas, você atende sábado?"* ser classificada
como espanhol — ou seja, calaria um lead brasileiro.

O conserto foi não depender de acento: as palavras são comparadas contra o
texto **sem acento**, e os sinais que só existem por causa do acento
(`¿ ¡ ñ` de um lado, `ã õ ç` do outro) são olhados no texto original.

### No banco

`crm.bot_plantao_followup_manha()` passou a devolver **`ultima_do_cliente`**,
para o bom dia das 7h45 saber a língua da conversa da noite — sem isso o bot
falaria espanhol o plantão inteiro e *"Bom dia!"* às 7h45.

⚠️ **O `drop function` levou junto o ACL** e a função voltou aberta para
`PUBLIC`. Os grants foram restaurados iguais aos das irmãs
(`bot_plantao_estado`, `bot_plantao_leads_novos`): só `postgres` e
`service_role`. **Toda vez que uma função for recriada com `drop`, conferir o
`proacl` depois.**

### Sensores

| Onde | O que mede |
|---|---|
| `espanhol.test.ts` | 45 casos: 18 frases proibidas em espanhol que têm de ser barradas, as 11 frases aprovadas passando em todo momento do relógio, o par "mañana"/"hoy por la mañana", e o motor de ponta a ponta (abertura, valor, prompt, recuo, visita, bom dia) |
| `idioma.test.ts` | 30 casos, com mensagens **reais** de +598, incluindo o formulário do Meta |
| `validar-n8n.mjs` | 6 casos rodados **no nó gerado**, provando a língua pela palavra que só existe numa das versões ("oficina" x "escritório"), + a trava velha de calar não pode ter sobrado |
| `npm run bot:tipos` | **novo.** O `tsc` do projeto inteiro nunca serviu de sensor porque o `types.ts` gerado do Supabase está quebrado e enche a saída de erro. Apontado só para a pasta do bot, achou dois erros de tipo reais que estavam lá há meses |

### Como voltar atrás

Produção é **gerada** (R8), então o rollback é gerar a versão anterior e
republicar: `git checkout 2b39eb2 -- src/lib/botPlantao scripts`, depois
`npm run bot:check` e colar os três fluxos de novo. Os três flows tiveram só
o **código** trocado — mesma quantidade de nós, mesmas credenciais nó a nó.

⚠️ **No log, a trava do relógio vem antes.** De dia uma mensagem em espanhol
aparece como *"expediente: o consultor atende"*, não como espanhol. O motivo
do idioma só aparece dentro da janela da noite.

### O que NÃO foi feito (e precisa de decisão tua)

Ensinar o bot a **responder** em espanhol. Isso precisa de frases aprovadas em
espanhol — as fixas são todas em português — e é mudança de persona, não de
trava. Hoje ele cala, que é o seguro.

---

## Antes de começar

⛔ **Esquece variável de ambiente.** Conferido na instância dela em
07–08/12/2026: rodando um nó só de leitura, o `$env` devolve **"access to env
vars denied"** (ela sobe com `N8N_BLOCK_ENV_ACCESS_IN_NODE` ligado), e a aba
**Variables** mostra *"Upgrade to unlock variables"* — é recurso de plano pago.
Os dois caminhos estão fechados.

✅ Elen (07/12/2026), diante das duas saídas: **"Credenciais do n8n"** — em vez
de abrir a trava na Railway, que destravaria a leitura de variável para
qualquer nó de código de qualquer fluxo dela (inclusive a senha do Postgres).

Então **os fluxos não têm mais nenhum `$env`**. Endereço, que não é segredo,
está escrito no gerador; segredo fica guardado na credencial do n8n, que o
fluxo só aponta pelo id. É o mesmo padrão dos outros bots dela (SIENGE API e
Resend API já são `Header Auth`).

| Nó | Credencial | Tipo | Precisa fazer? |
|---|---|---|---|
| Buscar estado / Buscar leads novos / Buscar quem não respondeu / Gravar no log | **Supabase account 2** | Supabase API | não, já existia |
| Chamar IA (só fase 2) | **Gemini API AI Studio account** | Google Gemini(PaLM) Api | não, já existia |
| Enviar pelo Chatwoot | **Chatwoot - Bot de Plantao** | Header Auth | ⚠️ **colar o token** |
| Enviar pela Evolution | **Evolution - Bot de Plantao** | Header Auth | ⚠️ **colar a chave** |
| Avisar a consultora (e-mail) | **Chave Comercial** | Gmail OAuth2 | não, já existia |

As duas de Header Auth foram criadas **vazias** em 08/12/2026, já com o nome do
cabeçalho certo (`api_access_token` para o Chatwoot, `apikey` para a Evolution).
Falta só abrir cada uma no n8n e colar o valor no campo **Value**:

- **Chatwoot**: token da API, no perfil do Chatwoot → Access Token.
- **Evolution**: a chave global (`AUTHENTICATION_API_KEY`), nas variáveis da
  Railway do serviço `evolution-api-production-896d`.

⚠️ **Chave que aparece em conversa é chave queimada.** O valor vai direto do
lugar de origem para o campo do n8n — não passa por aqui, nem por arquivo do
repositório, nem pelo corpo do nó.

Os endereços que ficaram escritos no gerador (não são segredo):

| Para que | Endereço |
|---|---|
| Supabase | `https://vvtympzatclvjaqucebr.supabase.co` |
| Chatwoot | `https://chatwoot-production-1787.up.railway.app`, conta `1` |
| Evolution | `https://evolution-api-production-896d.up.railway.app` |

ℹ️ A credencial **Gemini** do n8n manda a chave como `?key=` **na URL**, não
como cabeçalho — é assim que o n8n faz, e é o que os outros fluxos Gemini dela
já fazem. Por isso o nó "Chamar IA" **não** manda mais `x-goog-api-key` na mão:
se mandasse, iriam as duas e o Google recusaria. A conferência trava se alguém
puser de volta.

ℹ️ O endereço da Evolution não estava escrito em lugar nenhum do repositório —
foi lido de um fluxo dela que já manda WhatsApp (o **Bot WhatsApp financeiro**).
Vale notar que aquele fluxo guarda a `apikey` **escrita dentro do nó**, em texto
puro. O bot de plantão não faz isso.

---

## O sandbox do n8n não é o Node (o pior achado do dia)

Em 08/12/2026 o fluxo rodou inteiro pela primeira vez, e morreu assim:

```
Problem in node 'Decidir outbound'
Cannot read properties of undefined (reading '12')  [line 996]
```

O `BotPlantao.PERSONA_POR_INBOX` estava `undefined`. O bloco carregava, o
`typeof BotPlantao` dava `object` — e **todas** as propriedades eram
`undefined`. O código salvo no n8n era idêntico ao do repositório, e aqui
rodava. A conferência passava.

Rodando um nó de diagnóstico dentro da instância dela, a causa:

| teste no Code node do n8n | resultado |
|---|---|
| `typeof Object.defineProperty` | `function` |
| `Object.keys(Object.defineProperty({}, 'x', { get: () => 1 }))` | **vazio** |
| `Object.getOwnPropertyNames(Object.defineProperty({}, 'y', { value: 2 }))` | **vazio** |
| `{ a: 1, b: 2 }` | `a,b` |
| `globalThis.x = 7` | `7` |

⛔ **`Object.defineProperty` existe, não faz nada e não reclama.**

E o esbuild monta os `export` de um módulo ESM **inteiramente** com ela
(`__export`, `__toCommonJS`, `__copyProps`). Ou seja: o pacote exportava um
objeto vazio, em silêncio, e o erro aparecia mil linhas depois da causa.

**O bot nunca teria funcionado no n8n.** Nem a fase 1, nem a fase 2, nem o bom
dia — todos os Code nodes dependem desse bloco. E não era um erro que o modo
sombra pegaria: ele estoura antes de decidir qualquer coisa.

### O conserto

`src/lib/botPlantao/n8nGlobal.ts`, uma entrada **sem export nenhum**, que
importa o objeto já montado e o pendura no `globalThis` com atribuição comum:

```ts
import { BotPlantao } from "./n8nEntry";
(globalThis as unknown as Record<string, unknown>).BotPlantao = BotPlantao;
```

Sem export, o esbuild não gera nada de `defineProperty` — zero ocorrências no
bloco. E o rodapé do bloco virou uma trava que **mata o nó na hora** se o
bloco não carregar, em vez de deixar passar e explodir longe:

```js
var BotPlantao = globalThis.BotPlantao;
if (!BotPlantao || !BotPlantao.PERSONA_POR_INBOX) {
  throw new Error('BOT DE PLANTAO: o bloco gerado nao carregou ...');
}
```

### O sensor

A conferência passava porque rodava os Code nodes num `vm` limpo do Node.
Agora ela **capa a `Object.defineProperty` igual ao n8n** antes de rodar
(`objetoDoN8n()` em `scripts/validar-n8n.mjs`). Testado dos dois lados: com o
pacote antigo ela reproduz o erro exato (`Cannot read properties of undefined
(reading '11')`), e com o novo passa. O que passa aqui, passa lá.

> **A regra que fica:** sandbox de terceiro não é o seu runtime. Antes de
> confiar num bloco gerado, rode um nó de diagnóstico **dentro dele** e meça
> o que existe de verdade — e depois faça a conferência imitar o que você
> mediu. Ler a documentação não teria pegado isto.

---

## O log vazio, e por que o fluxo ficava verde

Com o bloco consertado o fluxo rodou inteiro, todos os nós verdes — e
`crm.bot_plantao_log` continuou **vazio**. Abrindo o nó "Gravar no log":

```
code: 23502
message: null value in column "consultora" of relation "bot_plantao_log"
         violates not-null constraint
```

Duas coisas erradas ao mesmo tempo:

1. **A tabela exigia `consultora`.** Mas lead de caixa que não tem persona
   (a 12, da Carolini) não tem consultora nenhuma — e é justamente a linha
   que mostra *por que* o bot calou. Hoje a coluna aceita nulo, com
   `comment on column` explicando quando.
2. **O nó tinha `neverError: true`.** Ele existia para o bot não quebrar se o
   log falhasse; o efeito foi o banco recusar o INSERT e **ninguém ficar
   sabendo**. Agora os três nós de log falham alto: é o último nó de cada
   fluxo, a mensagem já saiu, então uma execução vermelha no n8n não custa
   nada e é a única forma de aparecer.

De quebra: o ramo "caixa sem persona" gravava `modo_sombra = false`, porque
saía antes de o motor montar a decisão. Faria o ensaio parecer envio real.

Depois dos três consertos, a primeira linha de verdade:

| | |
|---|---|
| consultora | *(nula)* |
| acao | `calar` |
| enviou | `false` |
| modo_sombra | `true` |
| motivo | caixa 12 não está no bot (sem persona cadastrada) |

### Todos os leads da rodada, e um de cada vez na hora de falar

✅ Elen (08/12/2026): *"todos"*.

Até hoje o bot atendia **um lead por rodada** — e ninguém tinha escolhido
isso. Eram dois nós lendo `$json` em modo *Run Once for All Items*, que é só
o **primeiro** item:

- o **"Escolher lead"** (o pior dos dois): o nó HTTP entrega **um item por
  linha** quando o banco devolve uma lista, então ele via o primeiro lead e
  os outros sumiam ali, antes de qualquer decisão;
- o **"Decidir outbound"**, logo depois, pelo mesmo motivo;
- e o **"Montar registro"**, que por isso gravava uma linha só.

Nada disso dava erro. O fluxo terminava **verde**, com o resto da fila
descartado em silêncio. É a mesma família dos outros três defeitos do dia.

Agora os três percorrem `$input.all()`. Teto de **20 leads por rodada**,
que a 15 em 15 minutos dá 80 por hora — é guarda contra fila represada, não
pacing.

**E aí aparece a outra ponta do problema.** Se o bot decidir falar com 5
pessoas e sair enviando, saem 5 mensagens no mesmo segundo — exatamente a
cara de robô que ele existe para não ter. O nó Wait do n8n **dorme uma vez
só para o lote inteiro** (lê a expressão do primeiro item), então ele não
resolve isso sozinho.

Por isso o caminho do envio virou uma **fila de um em um**:

```
Vai enviar? -> Separar mensagens -> Uma mensagem por vez (lote de 1)
                                      -> Esperar a vez -> Enviar -> volta
```

O "Separar mensagens" calcula a espera de **cada** mensagem: a primeira de
cada lead carrega o atraso humano dele (2 a 8 min), as seguintes só a pausa
de quem digita. Como o laço espera e manda uma de cada vez, os leads saem
**em fila**, nunca em rajada.

Dois defeitos antigos apareceram ao mexer nisso, os dois no caminho do envio
— que **nunca tinha rodado de verdade**:

- o "Separar mensagens" jogava fora `telefone` e `instancia`, que são o que
  monta a URL da Evolution. Ia sair `.../sendText/undefined`;
- o "Montar registro" era alimentado **depois do envio**, então recebia a
  resposta da API no lugar da decisão: a linha ia quase toda nula e `enviou`
  saía sempre `false`. Agora ele sai **direto do nó que decidiu**, uma linha
  por lead, falando ou calando.

**Sensores** (`npm run bot:check`): fila de 5 em três formatos → 5 itens;
rodada de 4 leads → 4 decisões e nenhum telefone perdido; "Montar registro"
com 3 decisões → 3 linhas; o laço existe, é de 1, e o envio volta para ele;
o log tem uma fonte só e ela não é o envio.

**Provado no ar em 08/12/2026**: 4 leads fixados no fluxo ativo, 4 linhas no
`crm.bot_plantao_log`, nenhuma com `enviou = true`.

---

## O schema `crm`, que quase deixou o bot mudo

As três funções e a tabela de log do bot moram no schema **`crm`**, não no
`public`. O PostgREST só sai do `public` se receber o cabeçalho
**`Content-Profile: crm`** — e os três nós de RPC estavam sem ele.

O que acontecia, rodando de verdade no n8n dela em 08/12/2026:

```json
{ "code": "PGRST202",
  "message": "Could not find the function public.bot_plantao_leads_novos(p_horas)" }
```

⚠️ **E o fluxo seguia verde.** A guarda que protege contra resposta ruim do
banco (`.filter(l => l && l.telefone ...)`) lê esse erro como *lista vazia* —
ou seja, "ninguém na fila". O bot nunca falaria com ninguém, nunca daria erro,
e o log ficaria limpo. É exatamente o tipo de falha que a gente mais teme:
**calada e com cara de certa.**

Corrigido: os três nós de RPC mandam `Content-Profile: crm`, e a conferência
passou a exigir esse cabeçalho em todo nó que fala com o Supabase.

Depois do conserto, o mesmo nó devolveu **4 leads de verdade** do banco.

---

## As caixas que o bot não conhece

Conferido no banco em 08/12/2026 (`crm.crm_atendimento_inbox`), com os
cadastros dos últimos 30 dias:

| Caixa | Quem atende | Leads em 30 dias | Tem persona? |
|---|---|---|---|
| 3 | Helen | 172 | sim — aguardando |
| 4 | Joana | 147 | sim — aguardando |
| 5 | Comercial Erico (Andreza) | 159 | sim — aguardando |
| 11 | **Diego** | 52 | sim — **no ar** |
| 12 | Carolini | **205** | ❌ não |
| 14 | Andreice | 14 | ❌ não |
| 15 | Bernardo | 66 | sim — **no ar** |
| 16 | Tuane (instância Silvia) | 0 | ❌ não |
| 17 | Luciane | 115 | sim — **no ar** |

Sem persona, o bot **cala** — é o comportamento certo, ele não inventa nome.
Mas vale saber: a **Carolini é quem mais recebe lead** da casa e o bot não a
conhece. Foi dela, aliás, que saiu o molde de abertura que todos usam.

Desde 10/12/2026 os seis que têm persona estão no ar, então **a Carolini é a
maior caixa que o bot não cobre** — 205 leads em 30 dias, quatro vezes o
Diego. Cadastrar a persona dela é a próxima decisão da Elen.

---

## Que dia vai ser: o bot não pode prometer um dia que não existe

✅ Elen (08/12/2026): *"quando for falar de manhã, tem q cuidar, nao pode
falar amanha no escitorio ne, tem q ter o sentido q dia vai ser, se e noite
ou de manha, se e dia de atendimento e etc, atendimento de segunda a
sabado."*

O bot fala em momentos bem diferentes — madrugada, manhã antes das 8h,
almoço, noite e domingo inteiro — e as frases dele prometiam **"amanhã"** em
todos. Em três desses, "amanhã" é mentira:

| Quando ele fala | "Amanhã" quer dizer | O certo |
|---|---|---|
| 0h às 8h (abre hoje às 8h) | daqui a 25 horas | **hoje de manhã** |
| almoço, 12h-13h30 | daqui a 20 horas | **assim que eu voltar do almoço** |
| **sábado** depois das 18h | **domingo**, que não abre | **na segunda** |
| noite comum, e domingo | amanhã mesmo | **amanhã** |

As frases aprovadas passaram a ter um marcador, `{QUANDO}` e `{QUANDO_CEDO}`,
resolvido pelo relógio em `situacaoDoRelogio()` (`janela.ts`). O texto da
Elen continua igual — muda só a palavra de tempo, e a maiúscula acompanha
quando o marcador abre a frase.

```
"Te explico direitinho {QUANDO}."
   quinta 20h  -> "Te explico direitinho amanhã."
   quinta 6h   -> "Te explico direitinho hoje de manhã."
   sábado 21h  -> "Te explico direitinho na segunda."
```

Isso é ⚙️ de propósito. A IA erraria o dia da semana uma hora — e o cliente
marca a cabeça dele pelo que o bot disse.

**Três camadas, não uma:**

1. as frases fixas saem calculadas (nunca escritas à mão);
2. o prompt da IA passou a dizer **que dia e que hora são**, que o
   atendimento é de segunda a sábado, e qual expressão usar — e proíbe ela de
   escrever "amanhã" por conta própria;
3. e o validador **reprova** (`dia_errado`) a mensagem que a IA escrever
   dizendo "amanhã" às 6h ou num sábado à noite, ou "hoje de manhã" às 20h.
   A camada 2 pede; a 3 é a que garante.

Sensor: `quando.test.ts`, 28 testes — o relógio em 11 momentos da semana, as
frases em cada um deles, a trava do texto livre, e o prompt levando o dia
certo.

---

## O ensaio: ver de dia o que ele faria de noite

✅ Elen (08/12/2026): *"vamos ativar essa sombra que faz isso, sem o horário,
assim conseguimos controlar hj o dia todo, ver o que ela faria e ativar a
noite."*

O modo sombra sozinho não basta para isso: de dia o bot **cala antes de
pensar** ("expediente: o consultor atende"), então o log do dia inteiro sairia
só com `CALA`. Não dá para ver nada.

O **ensaio** resolve: o motor decide **ignorando o relógio**. Durante o
expediente ele monta a mensagem que mandaria à noite, com lead de verdade, e
grava — sem enviar. À noite é só desligar o ensaio e a sombra.

Duas chaves, no topo de `scripts/build-n8n-workflow.mjs`:

```js
const ENSAIO = true;       // decide ignorando o relógio
const MODO_SOMBRA = true;  // decide mas não envia
```

⚠️ **O ensaio é a única coisa no bot que afrouxa uma regra** — e a regra que
ele afrouxa é a mais importante: a de não falar por cima do consultor. Por
isso tem trava dos dois lados, em `n8nEntry.ts`:

1. **`ensaio` sozinho não vale.** Sem `modoSombra` junto, o relógio continua
   valendo (`ensaiando()`). Quem esquecer a sombra **perde o ensaio**, não
   ganha um bot solto de dia.
2. **`ensaio: true` força `enviar: false`**, valendo ou não. Não existe
   combinação de flags em que o ensaio mande mensagem — tem um teste que
   percorre todas elas.

**Para soltar de verdade: tira o ensaio PRIMEIRO, a sombra depois.** Tirar a
sombra e esquecer o ensaio não solta o bot (ele continua mudo pela trava 2),
mas deixa o fluxo numa configuração sem sentido. A conferência avisa.

Os sensores: `ensaio.test.ts` (14 testes no motor) e, na conferência dos
fluxos gerados, as linhas `ensaio LIGADO/desligado`, `ensaio só existe com a
sombra ligada` e um `enviar = false` em **todo** caso, falando ou calando.

Hoje o ensaio está ligado **só no fluxo outbound** (o que puxa lead novo do
funil). O bom dia das 7h45 não entra: ele só tem o que ensaiar depois de uma
noite de plantão de verdade, e hoje a fila dele está vazia.


### O ensaio enxerga TODO MUNDO que tem persona

✅ Elen (08/12/2026): *"essa sombra pode olhar os contato de todo mundo,
assim teria controle melhor, conseguiria entender melhor."*

Em ensaio o bot decide também **para quem não está no piloto** — Helen,
Joana, Andreza, Bernardo, Luciane —, monta a mensagem e grava. Assim o log do
dia mostra a casa inteira, não só o Diego.

A linha do log avisa: começa com **`ENSAIO fora-do-piloto`** em vez de
`ENSAIO`. Lendo o log dá para saber na hora que aquela pessoa **não está no
ar** e que aquilo ali nunca sairia.

Isso **não solta ninguém**, e a razão é a ordem das travas: para passar do
piloto é preciso `ensaio`, e `ensaio` já força `enviar: false`. O invariante
que vale, e que tem teste exaustivo em todas as combinações de flags,
consultora e hora, é:

> **`enviar === true` só acontece para quem está em `NO_AR`.**

As três caixas **sem persona** (12 Carolini, 14 Andreice, 16 Tuane) seguem
caladas mesmo em ensaio, com o motivo no log. Não é trava: é que o bot não
tem a voz dessas pessoas para imitar, e inventar seria pior do que calar.

---

## Quem está no ar: só o Diego

✅ Elen (07/12/2026): *"vamos ativar primeiro do Diego, certo?"*

Ter persona cadastrada **não basta**. O bot só fala no nome de quem está na
lista `NO_AR`, em `src/lib/botPlantao/abertura.ts`:

```ts
export const NO_AR: string[] = ["diego"];
```

Para os outros cinco o bot **cala**, nos três fluxos, e grava o motivo no log:
`helen ainda não está no ar (no ar: diego)`. O log mostra o que ele **teria**
feito para elas sem mandar nada — serve de ensaio de graça.

A razão é simples: a primeira mensagem errada atinge **uma** conversa, não seis.

### Para soltar mais gente

Acrescente a chave na lista e rode `npm run bot:check`. É a única linha que muda
— **o n8n não precisa ser tocado**, porque a trava está no código que já está
dentro dos nós. Depois é só reimportar os fluxos.

A conferência tem um teste que quebra de propósito quando a lista muda
(`piloto.test.ts`): soltar gente tem que ser decisão, não descuido. Ele também
pega erro de digitação na lista, que calaria o bot sem ninguém notar.

⚠️ A caixa do Chatwoot é quem diz de quem é a conversa, não o nome. Diego é a
caixa **11**; o mapa inteiro está em `PERSONA_POR_INBOX`.

---

## Passo 1 — criar a tabela no banco

Rode `sql/bot_plantao.sql` no SQL Editor do Supabase (ou como migração).
Cria uma tabela e cinco funções, já com RLS ligado e acesso só para o n8n:

| O quê | Para quê |
|---|---|
| `crm.bot_plantao_log` | uma linha por decisão do bot (inclusive o que ele **não** enviou) |
| `crm.bot_plantao_estado(telefone)` | uma **pessoa** já respondeu esse número? quantas o bot já mandou? |
| `crm.bot_plantao_leads_novos(horas)` | fila do outbound: quem entrou no funil e nunca trocou mensagem |
| `crm.bot_plantao_followup_manha()` | quem o bot atendeu no plantão e **não respondeu** |
| `crm.bot_plantao_tem_marca_do_bot(texto)` | essa saída é do próprio bot? (o `U+200B` no fim) |
| `crm.bot_plantao_eh_saudacao_automatica(texto)` | é o robô do Chatwoot, não gente |

Para desfazer: `sql/bot_plantao_reverter.sql`.

Conferir que ficou de pé:

```sql
select * from crm.bot_plantao_estado('5553999112233');
-- deve voltar: ja_respondeu | ja_enviadas
```

⚠️ **Depois de qualquer mexida em `bot_plantao_estado`, rode o sensor:**

```sql
-- sql/bot_plantao_sensor.sql — 8 casos, nenhum telefone de verdade dentro.
-- Silêncio = passou. Qualquer caso errado levanta exceção.
```

## Passo 2 — importar o fluxo

No n8n: **Workflows → Import from File**.

São quatro fluxos, independentes entre si. Ligue um de cada vez:

| Arquivo | O que faz | Começa por |
|---|---|---|
| **`workflow-fase1-sem-ia.json`** | responde quem escreve, só com a abertura fixa | **este** |
| `workflow-outbound-lead-novo.json` | chama quem se cadastrou no funil e nunca escreveu | depois |
| `workflow-followup-manha.json` | o bom dia das 7h45 para quem não respondeu | depois |
| `workflow-fase2-com-ia.json` | conversa de verdade, com IA | por último |

Os três primeiros **não usam IA nenhuma**: texto fixo, risco de alucinação zero.

⚠️ Importe como fluxo **NOVO**. Não cole nada dentro de um fluxo que já roda.

## Passo 3 — ligar o webhook do Chatwoot

Copie a URL do nó **Webhook Chatwoot** (botão Test/Production URL).

No Chatwoot: **Settings → Integrations → Webhooks → Add new webhook**
- URL: a que você copiou
- Evento: **Message created** (só esse)

O Chatwoot aceita vários webhooks ao mesmo tempo, então isso **não mexe** no
webhook que já existe hoje.

Os fluxos de outbound e de bom dia **não precisam de webhook**: eles acordam
sozinhos de 15 em 15 minutos. Quem segura a hora é o código, em horário de
Brasília — o fuso do n8n (-04:00) não atrapalha.

## Passo 4 — testar antes de ativar

No n8n, clique em **Execute workflow** e mande uma mensagem de WhatsApp para o
número do Diego de um celular que **nunca** falou com ele.

O que tem que acontecer:
- o fluxo roda até o fim sem nó vermelho;
- aparece uma linha em `crm.bot_plantao_log`;
- **nada chega no WhatsApp do cliente** (modo sombra).

Se der nó vermelho, **não ative**. Me mande o print do nó.

## Passo 5 — ler o que ele teria dito

Deixe uma noite assim. Na manhã seguinte:

```sql
select criado_em at time zone 'America/Sao_Paulo' as quando,
       consultora, acao, origem, motivo, mensagens
from crm.bot_plantao_log
where criado_em >= now() - interval '1 day'
order by criado_em desc;
```

Leia como se fosse a consultora: **"eu teria mandado isso?"**
- Está bom → passo 6.
- Tem frase estranha → me diga qual, que a gente conserta o texto e gera de novo.

## Passo 6 — soltar de verdade

No nó **Normalizar entrada**, lá no fim, troque:

```js
modoSombra: true,     // vira false
```

Salve e **ative** o fluxo (chavinha no canto superior direito).

### Para desligar na hora

Desative o fluxo no n8n (a mesma chavinha). Para imediatamente, sem mexer em
mais nada. Não precisa apagar nem reverter o banco.

---

## O dia a dia

### O que o bot responde sozinho, sem IA

| O cliente pergunta | O bot responde |
|---|---|
| onde fica | o endereço, com a frase do próprio consultor |
| que dias / que horário atendem | "de segunda a sábado, das 8h às 18h" |
| financiamento, Serasa, comprovação de renda | a frase do financiamento direto |
| valor, entrada, parcela | a desculpa do escritório |
| qualquer outra coisa | "te explico amanhã" + "já conhece o empreendimento?" |

Isso vale **inclusive na fase 1**, que não usa IA nenhuma. Se o endereço mudar,
é em `PERSONAS` (`ondeFica`), no `abertura.ts`.

### Mudar o texto do bot

Os textos ficam em `src/lib/botPlantao/frases.ts` e `abertura.ts`.
**Nunca edite o bloco dentro do n8n** — ele é gerado, e a próxima geração
apaga o que você escreveu lá.

```powershell
npm run bot:check
```

Esse comando roda os testes, gera o bloco e confere os dois fluxos. Passando,
reimporte o fluxo (ou cole o bloco novo nos Code nodes).

### Entrar uma consultora nova

Em `src/lib/botPlantao/abertura.ts`:
1. acrescente em `PERSONAS` (nome, artigo `a`/`o`, empreendimento, tipo);
2. acrescente em `PERSONA_POR_INBOX` a caixa dela no Chatwoot;
3. `npm run bot:check` e reimporte.

Caixa que não estiver nesse mapa o bot ignora — é a trava que impede ele de
responder no Financeiro, no Licenciamento ou no Marketing.

### Conferir se está valendo a pena

```sql
-- o que o bot fez nos últimos 7 dias
select date(criado_em at time zone 'America/Sao_Paulo') as dia,
       count(*) filter (where acao='enviar' and enviou) as falou,
       count(*) filter (where acao='calar') as calou,
       count(*) filter (where origem='frase_fixa') as recuou,
       count(*) filter (where visita_iso is not null) as visitas_marcadas
from crm.bot_plantao_log
where criado_em >= now() - interval '7 days'
group by 1 order by 1 desc;
```

`recuou` alto = a IA está escrevendo fora do padrão e o validador está segurando.
É sinal de que o prompt precisa de ajuste, não de que o bot está quebrado.

---

## Quando o bot cala (é de propósito)

| Motivo | Por quê |
|---|---|
| `expediente: o consultor atende` | fora da janela 18h-8h / 12h-13h30 |
| `almoço: volta às 13h30` | não é silêncio: ele avisa e deixa o gancho |
| `perguntou a metragem` | respondeu "partem de 200m²" sozinho, sem IA |
| `a consultora já atende este contato` | uma **pessoa** já respondeu esse número antes. Mensagem do próprio bot e saudação automática do Chatwoot **não** contam — contaram até 09/12/2026, e era o que calava o bot ([o que aconteceu](#-a-primeira-noite-no-ar-o-bot-calava-a-si-mesmo-09122026)) |
| `caixa N não é de vendas` | Financeiro, Licenciamento, Marketing, ADM, Engenharia |
| `remetente de sistema, não é cliente` | quem escreveu é robô (EvolutionAPI, aviso do Young Marketing, cobrança do Financeiro) ou linha interna da Young ([por que existe](#-a-trava-que-entrou-junto-nem-tudo-que-escreve-é-cliente)) |
| `perguntou se é robô: não falo mais nesta conversa` | perguntaram se é robô, humano ou atendimento automático. **Cala para sempre nessa conversa**, mesmo nas mensagens seguintes ([regra da Elen](#-perguntou-se-é-robô-o-bot-cala-e-não-fala-mais-11122026)) |
| `já me despedi nesta conversa: não insisto` | já passou do teto de 6 mensagens e já disse a frase de despedida. Antes ele repetia a despedida a cada nova mensagem |
| `a IA só repetiu o que já foi dito` | a IA escreveu só coisa que o bot já tinha dito nesta conversa; sai frase fixa no lugar ([por quê](#️-a-ia-enxergava-uma-linha-da-conversa-11122026)) |
| `madrugada: não se chama ninguém` | o bot responde de madrugada, mas não puxa conversa |
| `nota interna` / `mensagem de saída` | não é mensagem de cliente chegando |
| `sem persona para "X"` | consultora não cadastrada (ex.: Caroline, WhatsApp desconectado) |
| `fora da janela do bom dia (7h40-8h)` | o bom dia só sai às 7h45 |
| `o cliente respondeu: a consultora assume` | respondeu de madrugada? de manhã é com ela |
| `já mandei o bom dia para este contato` | um por contato, nunca dois |
| `falei há N min: cedo demais para insistir` | o bot falou às 7h10; não insiste às 7h45 |
| `domingo: o escritório não abre` | o bom dia promete o escritório |

---

## O aviso de visita por e-mail

Quando o bot **confirma** uma visita, o consultor recebe um e-mail assim:

```
Assunto: [Plantão] Visita agendada pelo plantão — Jeferson (Morada da Coxilha)

Jeferson confirmou visita sexta-feira, 04/12 às 10h.

Cliente: Jeferson
Telefone: 5553999112233
Empreendimento: Morada da Coxilha
Horário: sexta-feira, 04/12 às 10h
O cliente disse: "pode ser sexta às 10"

Já está confirmado com o cliente. Confira sua agenda.

— Plantão automático do comercial
```

Quando o cliente pede um horário **fora** da janela de visita, o e-mail avisa
que ficou para o consultor confirmar de manhã.

### É um fluxo só, não um por consultor

O e-mail sai do cadastro da persona: a caixa do Chatwoot diz quem é o
consultor, e o consultor diz para onde vai o e-mail. Um fluxo atende os nove.

| Caixa | Consultor | E-mail |
|---|---|---|
| 3 | Helen | helen@ |
| 4 | Joana | joana@ |
| 5 (Comercial Erico) | Andreza | andreza@ |
| 11 | Diego | diego@ |

| 15 | Bernardo | bernardo@ |
| 17 | Luciane | luciane@ |

**Seis consultores.** Quem não está na tabela não tem persona, e caixa sem persona o
bot ignora — como ignora o Financeiro:

| Quem | Caixa | Por quê |
|---|---|---|
| Carolini | 12 | WhatsApp desconectado, e ela não vai usar a automação |
| Andreice | 14 | saiu do time |
| Tuane | 16 | saiu do time |

Com isso, **Aurora e Montecarlo ficam fora do plantão automático** — a Carolini
atende os dois, só que sem o bot.

⚙️ **Antes de cadastrar persona nova, confira se o número está vivo.** O Chatwoot não
avisa quando um número cai; foi assim que as três passaram despercebidas:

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

**`saiu_7d = 0` é número morto.**

Todos `@youngempreendimentos.com.br`. Conferidos no banco em 03/12/2026:

```sql
select i.inbox_id, i.nome, u.email
from crm.crm_atendimento_inbox i
join auth.users u on u.id = i.user_id
order by i.inbox_id;
```

Mudou o e-mail de alguém? É em `src/lib/botPlantao/abertura.ts`, no `PERSONAS`.
Depois `npm run bot:check` e reimporta.

### Três coisas que valem saber

- **Em modo sombra o e-mail não sai.** Ele é cortado pela mesma trava da
  mensagem (`enviar === true`), então a rodada de teste não incomoda ninguém.
- **O e-mail não espera os 2-8 min** de atraso humano: ele sai por um ramo
  paralelo, assim que o bot decide. Quem precisa parecer gente é a mensagem.
- **E-mail que falha não derruba o WhatsApp.** O nó é `continueRegularOutput`:
  se o Gmail der erro, a conversa com o cliente segue e o registro é gravado.

Só o fluxo da **fase 2 (com IA)** manda esse e-mail, porque só ele confirma
visita. A fase 1 não marca nada — ela só abre conversa.

---
## O bom dia das 7h45

Quem o bot atendeu durante a noite e **não respondeu** recebe uma última
mensagem antes de o escritório abrir:

> Bom dia, Marcos! 😃
>
> Daqui a pouco chego no escritório. Quer que eu faça uma simulação do
> financiamento pra ti, ou prefere uma proposta à vista?

É a **única** frase do bot que oferece simulação, e por isso ela é fixa: quem
roda a simulação é a consultora, no sistema do escritório. O bot só abre a
porta, e nenhum número sai dele.

Quatro travas, porque mensagem não pedida é a que mais queima lead:

1. **uma só por contato** — o fluxo olha o próprio registro antes de mandar;
2. **só quem não respondeu** — se o cliente escreveu, de manhã é com a consultora;
3. **só se o bot falou há mais de 1 hora** — falou às 7h10, não insiste às 7h45;
4. **domingo não** — a mensagem promete o escritório, e domingo ele não abre.

Para conferir, antes de ligar:

```sql
select telefone, consultora, minutos_desde_ultima_do_bot,
       lead_respondeu, ja_mandou_bom_dia
from crm.bot_plantao_followup_manha();
```

Quem aparecer com `lead_respondeu = false` e `ja_mandou_bom_dia = false` é
quem receberia o bom dia naquele momento.

---
## Quando alguma coisa dá errado

### O banco fora do ar não solta o bot: ele cala

Esse era o defeito mais perigoso, e ele terminava **verde** no n8n. O fluxo
pergunta ao banco se a consultora já respondeu aquele número. Se a resposta
não vier — erro, timeout, corpo vazio — a leitura antiga virava "ninguém
respondeu ainda", e o bot escreveria para **todo mundo**, inclusive para quem a
consultora já atende. O teto de 6 mensagens zerava junto.

Agora é o contrário: resposta que não for `{ ja_respondeu, ja_enviadas }` faz o
bot calar, e o registro guarda `estado indisponível (falha fechada)`. Bot calado
é prejuízo zero; bot falando errado custa o lead e a confiança da consultora.

Nos fluxos de horário (outbound e bom dia) a guarda é outra, mas dá no mesmo:
a linha precisa ter telefone e consultora para entrar na fila, e resposta de erro
não tem telefone — a fila sai vazia.

A conferência (`npm run bot:check`) testa isso com cinco respostas estragadas
diferentes, **nos quatro fluxos**.

### O que cada peça faz ao falhar

| Peça | Se falhar |
|---|---|
| leitura do estado no banco | o bot **cala** (falha fechada) |
| chamada da IA | cai na frase aprovada, nunca em texto estranho |
| validador reprova o texto | troca por frase aprovada |
| envio no WhatsApp | o registro é gravado do mesmo jeito |
| e-mail da visita | a conversa segue; o e-mail é que não sai |
| caixa sem persona | o bot **cala** |

### O raciocínio do modelo, que quase matou a fase 2 duas vezes

A fase 2 usa o **`gemini-3.5-flash-lite`**. Esse modelo **pensa antes de
responder**, e os tokens de raciocínio contam dentro do `maxOutputTokens`.

Com o teto apertado que o bot tinha antes (400), dava isto: a resposta vinha
cortada ou não vinha, e o raciocínio aparecia na frente do texto. O nó lia vazio
e caía na frase aprovada. Ou seja, a IA **nunca funcionaria** — toda conversa
sairia com a frase pronta, a chamada seria paga do mesmo jeito e o fluxo
terminaria verde. Ninguém perceberia.

Três coisas seguram isso agora:

| O quê | Por quê |
|---|---|
| `thinkingLevel: "minimal"` | é o mínimo que esse modelo aceita — **não dá para desligar de todo** |
| `maxOutputTokens: 2048` | folga para o raciocínio caber sem comer a resposta |
| o nó pula os pedaços `thought: true` | o texto vem **misturado** com o raciocínio, não é o `parts[0]` |

O teto de 2048 **não é** o que mantém a mensagem curta — quem faz isso é o
validador de estilo, que reprova texto comprido. E você paga os tokens que
realmente saem, não o teto.

Resposta com `finishReason: MAX_TOKENS` é descartada: melhor a frase aprovada do
que meia frase chegando no cliente.

⚠️ **Ative o faturamento no Google antes de ligar a fase 2.** No tier gratuito do
Gemini as conversas podem ser usadas para melhorar os produtos da Google — e aqui
são mensagens reais de cliente, com nome e telefone. No tier pago, não. O gasto
no nosso volume é de centavos por dia; a questão não é o preço.

### Dois ritmos: chamar é na hora, responder leva 1-2 min

✅ Elen (08/12/2026): *"quando os leads entrarem no funil, ele deve chamar na
hr, so para responder que pode leva um dois minutos, para nao verem q e ia."*

São duas coisas opostas, e por isso têm relógios diferentes:

| o bot está… | espera | por quê |
|---|---|---|
| **puxando conversa** (lead novo no funil, que nunca escreveu) | **5 a 20 s** | ninguém escreveu, então "rápido demais" não existe — e quem acabou de preencher o formulário está com o celular na mão |
| **respondendo** quem escreveu | **1 a 2 min** | responder em 2 segundos é o jeito mais rápido de a pessoa perceber que é robô |
| **bom dia das 7h45** | **1 a 2 min** | é mensagem dentro de uma conversa que já existe, não primeira abordagem |

Antes era um ritmo só, de 2 a 8 min, calcado na média real das consultoras
(570 s). A Elen preferiu mais rápido dos dois lados.

A espera da chamada não é zero cravado por dois motivos práticos: um nó de
espera com `0` não tem comportamento garantido, e numa rodada com vários leads
o sorteio evita que todos saiam no mesmo segundo.

**A rodada do outbound passou de 15 min para 1 min.** Com 15 minutos, o lead
esperava em média 7 minutos só para ser *visto* — o atraso de envio era o menor
dos problemas. A consulta custa 80 ms e só roda dentro da janela do bot.

### ⚠️ A armadilha que a pressa criou: queimar o lead de dia

Esta é a mais perigosa do arquivo, porque não dá erro nenhum.

A fila do outbound (`crm.bot_plantao_leads_novos`) tira da frente todo telefone
que já tenha linha em `bot_plantao_log`. A intenção era boa: não falar duas
vezes com a mesma pessoa.

Só que o bot **grava linha para toda decisão, inclusive para calar**. Então:

> Lead entra no funil às 10h da manhã. A rodada passa, o bot decide
> *"calar: expediente, o consultor atende"*, grava a linha — e aquele lead
> **some da fila para sempre.** À noite, que é exatamente a hora dele, ele não
> existe mais.

Com a rodada de 15 minutos isso já acontecia. Com a rodada de 1 minuto, o funil
inteiro do dia seria queimado em minutos, em silêncio, com o n8n todo verde.

**Dois consertos, que trabalham juntos:**

1. **O fluxo não decide fora da janela.** O nó `Decidir outbound` começa com
   `if (!ENSAIO && !botPodeFalar(agora)) return []`. Sem decisão não há linha,
   e sem linha o lead continua na fila. No ensaio continua rodando de dia — é
   para isso que o ensaio existe.
2. **A fila só esquece quem o bot atendeu de verdade.** A função SQL passou a
   excluir `enviou = true` **ou** linha das últimas 6 horas. Quem foi só
   decidido sem envio (sombra, ensaio, ou calar por qualquer motivo) volta a
   ser considerado depois. As 6 horas são o meio-termo: longo o bastante para
   não repetir a decisão a cada minuto, curto o bastante para o lead da manhã
   chegar inteiro ao plantão da noite.

De quebra, o item 2 conserta um caso que ninguém tinha notado: antes, um lead de
caixa sem persona era queimado **para sempre** — nem depois de cadastrarem a
persona ele voltaria.

### O corpo cru embrulhado em `{ data }` — a fase 2 muda, com o fluxo verde

Achado ao vivo em **08/12/2026**, na execução `161403`, no primeiro teste da
fase 2 contra o Gemini de verdade. É o melhor exemplo do defeito que mais
aparece aqui: **termina verde e não faz nada.**

O nó `Buscar estado` chamava o PostgREST com o cabeçalho
`Accept: application/vnd.pgrst.object+json`. O n8n **não reconhece esse
content-type como JSON**: em vez de entregar o objeto, ele entrega o corpo
**cru, como texto, dentro de `{ data: "..." }`**.

Do lado de dentro, o que o nó de decisão lia era isto:

```
{ "data": "{\"ja_respondeu\":false,\"ja_enviadas\":0}" }
```

`estado.ja_respondeu` era `undefined`. A falha fechada fazia o que devia fazer
— **calar** — e o registro saía com `motivo: "não consegui ler o estado no
banco"`. Só que isso não ia acontecer uma vez: ia acontecer **em toda conversa,
para sempre**. A fase 2 teria nascido muda, e o n8n mostraria execução
bem-sucedida em cima de bem-sucedida.

**Por que os outros fluxos não tinham isso:** o outbound e o bom dia chamam o
banco sem aquele `Accept`. O cabeçalho exótico só existia nos dois fluxos de
webhook.

**O conserto, em três camadas:**

1. O cabeçalho `Accept` saiu, e o nó agora manda `responseFormat: "json"`.
2. Os nós de decisão passaram a usar `lerEstado()`, que aceita o objeto direto,
   o texto JSON solto e o embrulho `{ data }` — e continua exigindo
   `ja_respondeu` booleano no fim. **Afrouxar o formato não afrouxa a trava.**
3. A conferência ganhou o sensor dos dois lados: `{ data: "<json bom>" }` tem
   que ser **lido** (o bot fala), e `{ data: "lixo" }`, `{ data: "{...}" }` sem
   `ja_respondeu`, corpo vazio, array vazio, texto solto e `null` têm que
   **calar**.

> **A regra que fica:** quando um nó HTTP alimenta uma decisão, o formato da
> resposta é parte da decisão. Confira o corpo **como o nó seguinte o enxerga**,
> não como a API promete. E rode a coisa inteira — este defeito passou por 278
> testes e 245 conferências sem aparecer, porque nenhum deles era o n8n.

### Webhook repetido

O nó de webhook responde na hora (`onReceived`), então o Chatwoot não repete a
entrega por demora. Se ainda assim chegasse repetido dentro dos 2-8 min de
espera, sairia mensagem dobrada — o registro só é gravado no fim. Nunca vi
acontecer, mas é o buraco conhecido.

### A tarefa falsa "Atendimento WhatsApp"

Existe outro fluxo no n8n, o `chatwoot-webhook`, que cria uma tarefa a cada
mensagem enviada — são ~91 por dia hoje. Quando o bot mandar, a tarefa vai
nascer **no nome da consultora**, como se ela tivesse atendido.

A mensagem do bot já vai marcada para esse fluxo poder pular:

```js
content_attributes: { bot_plantao: true }
```

Falta a outra ponta: no `chatwoot-webhook`, pular quando
`$json.content_attributes?.bot_plantao === true`. É uma linha, mas é num fluxo
que já roda — então quem mexe é quem cuida dele.

⚠️ A marca cobre a fase 1 e a fase 2, que mandam pelo Chatwoot. O **outbound** e
o **bom dia** mandam pela Evolution, e a mensagem chega ao Chatwoot pelo espelho,
sem a marca — nesses dois a tarefa falsa continua acontecendo.

Para achar as tarefas que o bot causou:

```sql
select t.id, t.titulo, t.created_at
from crm.crm_tasks t
join crm.bot_plantao_log b
  on right(regexp_replace(b.telefone, '\D', '', 'g'), 8)
   = right(regexp_replace(t.telefone, '\D', '', 'g'), 8)
where t.titulo = 'Atendimento WhatsApp'
  and b.enviou = true
  and t.created_at between b.criado_em - interval '5 minutes'
                       and b.criado_em + interval '15 minutes';
```

---
## O que ainda não está pronto

- **E-mail da visita**: o nó existe e foi conferido no simulador, mas **ainda
  não enviou um e-mail de verdade**. Depende da fase 2 rodar contra o modelo.
- **Fase 2 (IA)**: ✅ **rodou contra o Gemini de verdade em 08/12/2026**
  (execução `161420`), em ensaio: o modelo respondeu, a trava de estilo
  aprovou, e `enviar` ficou `false`. O que falta é o webhook do Chatwoot
  apontar para ela e o faturamento do Google estar ativo — ver o aviso acima.
- **Bom dia das 7h45**: conferido no simulador e no banco, mas ainda não rodou
  numa manhã de verdade — depende de o plantão ter atendido alguém na véspera.
- **Tarefa falsa no Pingolead**: ✅ **resolvido em 08/12/2026**. A edge function
  `chatwoot-webhook` foi para a **v39**: ela lê `content_attributes.bot_plantao`
  e pula a tarefa quando a mensagem é do bot. A mensagem continua espelhada no
  CRM — some só a tarefa. ⚠️ Ainda **não foi exercitado na vida real**: o bot
  nunca enviou. Na primeira noite solta, conferir com a consulta da seção
  "A tarefa falsa" se nasceu alguma tarefa em cima de uma mensagem do bot.

- ⚠️ **A cópia de `supabase/functions/chatwoot-webhook/index.ts` neste repositório
  está velha** — é de agosto/2026, 120 linhas, enquanto a de produção tem ~250 e
  está na v39. **Não publique a partir daqui**: isso desfaria quatro meses de
  mudanças, inclusive a trava acima.
