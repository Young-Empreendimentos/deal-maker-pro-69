/* ============================================================
 * BOT DE PLANTÃO — bloco gerado. NÃO EDITAR AQUI.
 *
 * Fonte: src/lib/botPlantao/  (TypeScript, com testes no vitest)
 * Gerado por: node scripts/build-n8n-bot.mjs
 * Gerado em: 14/12/2026, 08:30:06 (BRT)
 *
 * Como usar no n8n: cole este bloco no TOPO de um Code node que JÁ EXISTE.
 * Não criar nó novo (ver incidente 01/09/2026 no bot do financeiro).
 * Depois do bloco, use:
 *
 *   const d = BotPlantao.decidir({
 *     consultora: "diego",
 *     mensagemDoLead: $json.mensagem,
 *     nomeCliente: $json.nome,
 *     consultoraJaRespondeu: $json.ja_respondeu,
 *     mensagensJaEnviadas: $json.enviadas || 0,
 *   });
 *   return [{ json: d }];
 *
 * d.acao = "calar" | "enviar"
 * d.mensagens  -> array de textos já validados
 * d.atrasoSeg  -> quanto esperar antes de enviar (2 a 8 min)
 * ============================================================ */
(() => {
  // src/lib/botPlantao/janela.ts
  var TZ = "America/Sao_Paulo";
  function emBRT(quando = /* @__PURE__ */ new Date()) {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      weekday: "short"
    });
    const p = Object.fromEntries(
      fmt.formatToParts(quando).map((x) => [x.type, x.value])
    );
    const mapa = {
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
      Sun: 7
    };
    return {
      hora: Number(p.hour) % 24,
      minuto: Number(p.minute),
      diaSemana: mapa[p.weekday] ?? 1,
      data: `${p.year}-${p.month}-${p.day}`
    };
  }
  var ALMOCO_FIM_HORA = 13;
  var ALMOCO_FIM_MINUTO = 30;
  function ehAlmoco(quando = /* @__PURE__ */ new Date()) {
    const { hora, minuto, diaSemana } = emBRT(quando);
    if (diaSemana === 7) return false;
    if (hora === 12) return true;
    return hora === ALMOCO_FIM_HORA && minuto < ALMOCO_FIM_MINUTO;
  }
  function botPodeFalar(quando = /* @__PURE__ */ new Date()) {
    const { hora, diaSemana } = emBRT(quando);
    if (diaSemana === 7) return true;
    if (hora >= 18 || hora < 8) return true;
    if (ehAlmoco(quando)) return true;
    return false;
  }
  function motivoDaJanela(quando = /* @__PURE__ */ new Date()) {
    const { hora, diaSemana } = emBRT(quando);
    if (diaSemana === 7) return "domingo, sem expediente";
    if (hora >= 18 || hora < 8) return "fora do expediente (18h-8h)";
    if (ehAlmoco(quando)) return "hor\xE1rio de almo\xE7o (12h-13h30)";
    return "expediente: o consultor atende";
  }
  var VISITA_HORA_INICIO = 8;
  var VISITA_HORA_FIM = 18;
  function avaliarVisita(quandoVisita) {
    const { hora, diaSemana } = emBRT(quandoVisita);
    if (diaSemana === 7) return { tipo: "oferece_outro_dia", motivo: "domingo" };
    if (hora < VISITA_HORA_INICIO || hora >= VISITA_HORA_FIM) {
      return { tipo: "encaminha", motivo: "fora_do_horario" };
    }
    return { tipo: "confirma" };
  }
  function situacaoDoRelogio(quando = /* @__PURE__ */ new Date()) {
    const { hora, diaSemana } = emBRT(quando);
    if (diaSemana === 7) return "amanha_cedo";
    if (ehAlmoco(quando)) return "no_almoco";
    if (hora < VISITA_HORA_INICIO) return "hoje_cedo";
    if (diaSemana === 6) return "na_segunda";
    return "amanha_cedo";
  }
  var DIAS_DA_SEMANA = [
    "segunda-feira",
    "ter\xE7a-feira",
    "quarta-feira",
    "quinta-feira",
    "sexta-feira",
    "s\xE1bado",
    "domingo"
  ];
  var ATRASO_MIN_SEG = 60;
  var ATRASO_MAX_SEG = 120;
  var ATRASO_CHAMADA_MIN_SEG = 5;
  var ATRASO_CHAMADA_MAX_SEG = 20;
  function atrasoDeRespostaSeg(aleatorio = Math.random) {
    const faixa = ATRASO_MAX_SEG - ATRASO_MIN_SEG;
    return Math.round(ATRASO_MIN_SEG + aleatorio() * faixa);
  }
  function atrasoDeChamadaSeg(aleatorio = Math.random) {
    const faixa = ATRASO_CHAMADA_MAX_SEG - ATRASO_CHAMADA_MIN_SEG;
    return Math.round(ATRASO_CHAMADA_MIN_SEG + aleatorio() * faixa);
  }
  function atrasoEntreMensagensSeg(texto) {
    const porCaractere = 0.08;
    return Math.min(25, Math.max(4, Math.round(texto.length * porCaractere)));
  }

  // src/lib/botPlantao/espanhol.ts
  var JEITO_DE_DIZER_ES = {
    no_almoco: {
      normal: "apenas vuelva del almuerzo",
      cedo: "apenas vuelva del almuerzo"
    },
    hoje_cedo: { normal: "hoy por la ma\xF1ana", cedo: "hoy por la ma\xF1ana" },
    amanha_cedo: { normal: "ma\xF1ana", cedo: "ma\xF1ana temprano" },
    na_segunda: { normal: "el lunes", cedo: "el lunes por la ma\xF1ana" }
  };
  var FRASES_ES = {
    modalidade_pergunta: "\xBFYa conoces nuestra modalidad de financiaci\xF3n directa con la empresa?",
    modalidade_boleto: "Una financiaci\xF3n que se paga mediante boleto bancario",
    modalidade_sem_burocracia: (
      // Sem travessão, igual a gêmea em português: travessão aparece em 0,3% das
      // 20.633 mensagens reais das consultoras, e é justamente o rastro de IA que
      // `estilo.ts` barra. A tradução tinha trazido um — a sonda pegou.
      "Sobre nuestra financiaci\xF3n, por ser directa con la empresa, no hay burocracia: no necesitas pasar por an\xE1lisis de cr\xE9dito ni comprobaci\xF3n de ingresos."
    ),
    sem_valor_so_no_escritorio: "La simulaci\xF3n exacta solo la puedo hacer en el sistema de la oficina. {QUANDO_CEDO} te mando algunas propuestas, \xBFa qu\xE9 hora te queda bien?",
    duvida_tecnica_amanha: "\xA1Buena pregunta! Te lo explico con calma {QUANDO}. \xBFYa conoces el emprendimiento, sabes d\xF3nde estamos?",
    limite_de_mensagens: "Te respondo todo bien {QUANDO}, \xBFte parece?",
    visita_fora_do_horario: "Puedo ver un horario especial para ti. D\xE9jame confirmar con el equipo y te respondo {QUANDO_CEDO} para cerrarlo, \xBFte parece?",
    visita_domingo: "Los domingos no hay atenci\xF3n. Puedo recibirte el s\xE1bado o el lunes, \xBFcu\xE1l te queda mejor?",
    dias_de_visita: "Atendemos de lunes a s\xE1bado, de 8h a 18h. \xBFQu\xE9 d\xEDa te queda mejor?",
    almoco_volto_logo: "Estoy en el almuerzo ahora, apenas vuelva a la oficina conversamos con calma \u{1F60A}",
    bom_dia_retomada: "En un rato llego a la oficina. \xBFQuieres que te haga una simulaci\xF3n de la financiaci\xF3n, o prefieres una propuesta al contado?"
  };
  function saudacaoES(hora) {
    if (hora >= 18 || hora < 5) return "Buenas noches";
    if (hora < 13) return "Buen d\xEDa";
    return "Buenas tardes";
  }
  function tipoES(tipo) {
    if (/loteamento/i.test(tipo)) return "loteo";
    if (/bairro/i.test(tipo)) return "barrio";
    return tipo;
  }
  function primeiraMensagemES(hora, nomeCliente) {
    const s = saudacaoES(hora);
    const cumprimento = nomeCliente ? `${s} ${nomeCliente}, \xBFc\xF3mo est\xE1s?` : `${s}, \xBFc\xF3mo est\xE1s?`;
    return `${cumprimento}
\xBFLlegaste a nosotros a trav\xE9s de un anuncio? \u{1F603}`;
  }
  function segundaMensagemES(p) {
    const t = tipoES(p.tipo);
    return `Soy ${p.nome}, recib\xED tu registro de inter\xE9s en los terrenos del ${t} ${p.empreendimento}, para darle seguimiento a tu atenci\xF3n. \xBFYa visitaste el ${t} o conoces la ubicaci\xF3n?\u{1F60A}`;
  }
  function segundaMensagemComAnuncioES(p) {
    const t = tipoES(p.tipo);
    return `Soy ${p.nome}, del ${t} ${p.empreendimento}, \xA1qu\xE9 bueno que llegaste por nuestro anuncio! \xBFYa visitaste el ${t} o conoces la ubicaci\xF3n?\u{1F60A}`;
  }
  var ONDE_FICA_ES = {
    "Fica pr\xF3ximo ao bairro Passo das Pedras, na Avenida Astrogildo Amaral. O escrit\xF3rio fica no pr\xF3prio loteamento, conhece a regi\xE3o?": "Queda cerca del barrio Passo das Pedras, en la Avenida Astrogildo Amaral. La oficina est\xE1 dentro del propio loteo, \xBFconoces la zona?",
    "Estamos localizados na BR-158, entre a Valtra e a Redemaq. Conhece essa regi\xE3o?": "Estamos sobre la BR-158, entre la Valtra y la Redemaq. \xBFConoces esa zona?"
  };
  var METRAGEM_ES = {
    "Nossos terrenos partem de 200m\xB2, que \xE9 10m de frente por 20m de comprimento. Tem alguns maiores tamb\xE9m, de 10x23,5m e de esquina. Esse tamanho te atende ou tu procura um maior?": "Nuestros terrenos son desde 200 m\xB2, que es 10 m de frente por 20 m de largo. Tambi\xE9n hay algunos m\xE1s grandes, de 10x23,5 m y de esquina. \xBFEse tama\xF1o te sirve o buscas uno m\xE1s grande?",
    "Nossos terrenos partem de 250m\xB2. Tem op\xE7\xF5es maiores tamb\xE9m, de esquina e com mais fundos. Esse tamanho te atende ou tu procura um maior?": "Nuestros terrenos son desde 250 m\xB2. Tambi\xE9n hay opciones m\xE1s grandes, de esquina y con m\xE1s fondo. \xBFEse tama\xF1o te sirve o buscas uno m\xE1s grande?"
  };
  var DIAS_ES = [
    "lunes",
    "martes",
    "mi\xE9rcoles",
    "jueves",
    "viernes",
    "s\xE1bado",
    "domingo"
  ];
  function mensagemDeConfirmacaoES(p) {
    const nome = p.nomeCliente ? ` ${p.nomeCliente}` : "";
    const onde = /bairro/i.test(p.tipo) ? "en el barrio" : "en el loteo";
    return `\xA1Perfecto${nome}! Queda agendado para el ${p.dia} a las ${p.hhmm}, te espero ${onde} \u{1F60A}`;
  }

  // src/lib/botPlantao/frases.ts
  var IDIOMAS = ["pt", "es"];
  var JEITO_DE_DIZER = {
    // 12h-13h30: ela está almoçando e volta daqui a pouco, hoje mesmo.
    no_almoco: {
      normal: "assim que eu voltar do almo\xE7o",
      cedo: "assim que eu voltar do almo\xE7o"
    },
    // 0h-8h: o escritório abre HOJE. Era aqui que o bot dizia "amanhã".
    hoje_cedo: { normal: "hoje de manh\xE3", cedo: "hoje de manh\xE3" },
    // Noite comum, e o domingo inteiro: amanhã tem atendimento.
    amanha_cedo: { normal: "amanh\xE3", cedo: "amanh\xE3 cedo" },
    // Sábado depois das 18h: amanhã é domingo, e domingo não abre.
    na_segunda: { normal: "na segunda", cedo: "na segunda de manh\xE3" }
  };
  var SITUACOES_DO_RELOGIO = [
    "no_almoco",
    "hoje_cedo",
    "amanha_cedo",
    "na_segunda"
  ];
  var FRASES = {
    /* --- Modalidade de financiamento: pode falar, porque não tem número --- */
    /** Gancho de conversa. Pode ser usado sem o cliente ter perguntado. */
    modalidade_pergunta: "Voc\xEA j\xE1 conhece nossa modalidade de financiamento direto com a incorporadora?",
    modalidade_boleto: "Um financiamento onde \xE9 pago atrav\xE9s de boleto",
    modalidade_sem_burocracia: "Sobre o nosso financiamento, por ser realizado direto com a empresa, n\xE3o h\xE1 burocracia: voc\xEA n\xE3o precisa passar por an\xE1lise de cr\xE9dito ou comprova\xE7\xE3o de renda.",
    /* --- Saídas padrão --- */
    /** Qualquer pergunta de preço, parcela, desconto ou simulação. */
    sem_valor_so_no_escritorio: "A simula\xE7\xE3o certinha eu s\xF3 consigo rodar no sistema do escrit\xF3rio. {QUANDO_CEDO} eu te mando algumas propostas, que horas fica bom pra ti?",
    /**
     * ✅ Elen (03/12/2026): a frase não pode morrer em "te explico amanhã" —
     * tem que devolver uma pergunta: *"poderia incluir, você já conhece o
     * empreendimento? sabe onde ficamos?"*
     *
     * É o mesmo movimento da abertura da Carolini: sai de um assunto que o bot
     * não pode tratar e volta para o único que interessa de noite — se a pessoa
     * conhece o lugar. De quebra, é a deixa natural para a visita.
     */
    duvida_tecnica_amanha: "Boa pergunta! Te explico direitinho {QUANDO}. Voc\xEA j\xE1 conhece o empreendimento, sabe onde ficamos?",
    limite_de_mensagens: "Vou te responder certinho {QUANDO}, combinado?",
    visita_fora_do_horario: "Consigo verificar um hor\xE1rio especial pra ti. Deixa eu confirmar com a equipe e te retorno {QUANDO_CEDO} pra fechar, pode ser?",
    visita_domingo: "No domingo n\xE3o temos atendimento. Consigo te receber no s\xE1bado ou na segunda, qual fica melhor?",
    /**
     * ✅ Elen (03/12/2026): *"se perguntar sobre localização, que dias pode
     * visitar, coisas assim"*. 19 leads abriram a conversa perguntando isso em
     * 90 dias. O bot sabe a resposta — é a mesma janela de visita que ele já
     * usa para confirmar — então não tem por que empurrar para amanhã.
     */
    dias_de_visita: "Atendemos de segunda a s\xE1bado, das 8h \xE0s 18h. Qual dia fica melhor pra ti?",
    /**
     * ✅ Elen (03/12/2026): *"se for das 12h as 13:30, que é o período de
     * almoço, pode falar algo: estou no almoço, assim que voltar pro escritório
     * podemos conversar."*
     *
     * É a frase mais honesta do bot: nessa hora a consultora está mesmo
     * almoçando. Vem acompanhada do gancho da modalidade, que é o que a Elen
     * quer reforçar — a conversa não morre esperando as 13h30.
     */
    almoco_volto_logo: "Estou no almo\xE7o agora, assim que eu voltar pro escrit\xF3rio a gente conversa direitinho \u{1F60A}",
    /* --- Follow-up da manhã (7h45), para quem não respondeu no plantão --- */
    /**
     * ✅ Elen (03/12/2026). É a única frase do bot que OFERECE simulação, e por
     * isso ela é fixa: quem roda a simulação é a consultora, no escritório. O bot
     * só abre a porta. Nenhum número sai daqui.
     */
    bom_dia_retomada: "Daqui a pouco chego no escrit\xF3rio. Quer que eu fa\xE7a uma simula\xE7\xE3o do financiamento pra ti, ou prefere uma proposta \xE0 vista?"
  };
  var MAIUSCULA = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function trocarMarcador(modelo, marcador, texto) {
    let s = modelo;
    for (; ; ) {
      const i = s.indexOf(marcador);
      if (i < 0) return s;
      const antes = s.slice(0, i).trimEnd();
      const abreFrase = antes === "" || ".!?".includes(antes.slice(-1));
      s = s.slice(0, i) + (abreFrase ? MAIUSCULA(texto) : texto) + s.slice(i + marcador.length);
    }
  }
  function renderizar(modelo, situacao, idioma = "pt") {
    const jeito = (idioma === "es" ? JEITO_DE_DIZER_ES : JEITO_DE_DIZER)[situacao];
    return trocarMarcador(
      trocarMarcador(modelo, "{QUANDO_CEDO}", jeito.cedo),
      "{QUANDO}",
      jeito.normal
    );
  }
  function frase(chave, quando = /* @__PURE__ */ new Date(), idioma = "pt") {
    const tabela = idioma === "es" ? FRASES_ES : FRASES;
    return renderizar(tabela[chave], situacaoDoRelogio(quando), idioma);
  }
  function ehFraseAprovada(texto) {
    const t = texto.trim();
    return IDIOMAS.some((idioma) => {
      const tabela = idioma === "es" ? FRASES_ES : FRASES;
      return Object.values(tabela).some(
        (f) => SITUACOES_DO_RELOGIO.some((s) => renderizar(f, s, idioma).trim() === t)
      );
    });
  }

  // src/lib/botPlantao/estilo.ts
  var MAX_CHARS = 220;
  var ALVO_CHARS = 120;
  var MAX_MENSAGENS = 2;
  var MAX_CHARS_RAJADA = 320;
  var MAX_FRASES = 4;
  var MAX_EMOJIS = 1;
  var DINHEIRO = [
    /R\$/i,
    /\b\d{1,3}(\.\d{3})+(,\d{2})?\b/,
    // 2.000  /  180.000,00
    /\b\d+,\d{2}\b/,
    // 400,00
    /\b\d+\s*(mil|reais)\b/i,
    /\b\d+\s*%/,
    /\b\d+\s*x\b/i,
    // 180x
    /\b(entrada|parcela|parcelas|prestaç|desconto|juros|sinal|price|sac)\b/i,
    /\bsimula(r|ç|cao|ção)/i,
    /\bvalor(es)?\b/i,
    /\bpreç/i,
    /\bcusta\b/i,
    /\bquanto\s+(fica|sai|custa)\b/i,
    /* --- As mesmas proibições, em espanhol ---------------------------- *
     *
     * ⚠️ Estas linhas são a razão de o bot poder falar espanhol. Sem elas a
     * trava ficava CEGA justamente para o uruguaio: em 08/12/2026, doze frases
     * proibidas escritas em espanhol passaram TODAS por `validar()` — "El
     * precio del terreno es muy bueno", "Tenemos un descuento especial para
     * ti", "Te puedo hacer una simulación ahora mismo". Nenhuma batia em nada,
     * porque a lista acima é de palavras portuguesas: "precio"≠"preço",
     * "descuento"≠"desconto", e "simulación" não casa com `simula(r|ç|cao|ção)`.
     *
     * Ficam SEMPRE ligadas, nos dois idiomas. Mensagem em português não contém
     * "descuento", então não custa nada — e assim ninguém precisa lembrar de
     * passar o idioma até aqui para a rede existir. */
    /\bprecio(s)?\b/i,
    /\bcuesta\b/i,
    /\bcuota(s)?\b/i,
    /\bcu[áa]nto\b/i,
    /\bdescuento(s)?\b/i,
    /\bintereses\b/i,
    /\bse[ñn]a\b/i,
    // "seña" = sinal
    /\banticipo\b/i,
    /\bentrega\s+inicial\b/i,
    /\bsimulaci[óo]n\b/i,
    /\bpresupuesto\b/i,
    /\bmensualidad(es)?\b/i,
    /\bplan\s+de\s+pago\b/i,
    /\bpagar[ée]s\b/i
  ];
  var MODALIDADE = /\b(financiament\w*|financiad\w*|boleto|an[áa]lise\s+de\s+cr[ée]dito|comprova[çc][ãa]o\s+de\s+renda|incorporadora)\b/i;
  var TEM_ALGARISMO = /\d/;
  var ASSUNTO_PROIBIDO = [
    // "reservo" entrou junto: vale nas duas línguas, e era o furo de
    // "Te reservo el terreno hasta mañana", que passava limpo.
    /\breserv(a|ar|ado|amos|o|aremos)\b/i,
    /\bdisponibilidade\s+de\s+lote/i,
    /\blote\s*\d/i,
    // "lote 14"
    /\bquadra\s*\d/i,
    /\bescritura/i,
    /\bcontrato/i,
    /\bjur[ií]dic/i,
    /\bcart[óo]rio/i,
    /\bprazo\s+(da|de)\s+obra/i,
    /\bentrega\s+da\s+obra/i,
    /\bmatr[íi]cula/i,
    /\bfinanciar\b/i,
    /* --- Em espanhol. "escritura", "contrato", "jurídic", "matrícula" e
     * "financiar" são a mesma palavra e já estão cobertos acima. --------- */
    /\bdisponibilidad\s+de\s+(lote|terreno)/i,
    /\bmanzana\s*\d/i,
    // quadra
    /\bnotar[ií]a\b/i,
    // cartório
    /\bplazo\s+de\s+(la\s+)?obra/i,
    /\bentrega\s+de\s+(la\s+)?obra/i,
    /\bpartida\s+de\s+nacimiento\b/i,
    // documentação de estrangeiro: é do consultor
    /\bacta\s+de\s+nacimiento\b/i
  ];
  var FRASE_DE_IA = [
    /\bentendo\s+(perfeitamente|completamente)\b/i,
    /\bcompreendo\s+perfeitamente\b/i,
    /\bn[ãa]o\s+hesite\b/i,
    /\bestou\s+(aqui\s+)?(para|à\s+disposiç[ãa]o)\s+(te\s+)?(ajudar|auxiliar)\b/i,
    /\bcomo\s+posso\s+(te\s+)?(ajudar|auxiliar)/i,
    /\bem\s+que\s+posso\s+(te\s+)?(ajudar|auxiliar)/i,
    /\b(vale|important[e])\s+(ressaltar|lembrar|destacar|mencionar)\b/i,
    /\bespero\s+ter\s+ajudado\b/i,
    /\bsinta-se\s+[àa]\s+vontade\b/i,
    /\batenciosamente\b/i,
    /\bcordialmente\b/i,
    /\bprimeiramente\b/i,
    /\bademais\b/i,
    /\bportanto,/i,
    /\bress?alto\s+que\b/i,
    /\b[óo]tima\s+pergunta\b/i,
    /\bfico\s+feliz\s+em\s+saber\b/i,
    /\bagrade[çc]o\s+imensamente\b/i,
    /\bprezad[oa]\b/i,
    /\bserei\s+breve\b/i,
    /\bem\s+resumo\b/i,
    /\bpor\s+fim,/i,
    /\bvamos\s+l[áa]!/i,
    /\bconte\s+comigo\b/i,
    /* --- O mesmo rastro de IA, em espanhol ---------------------------- *
     * O Diego escreve espanhol de fronteira, curto e informal. Nada disto
     * aparece nas mensagens reais dele — é tudo tradução de atendimento. */
    /\bno\s+dude(s)?\s+en\b/i,
    /\bestoy\s+(aqu[íi]\s+)?para\s+ayudar(te|le)\b/i,
    /\b(en\s+qu[ée]|c[óo]mo)\s+puedo\s+ayudar(te|le)\b/i,
    /\b(comprendo|entiendo)\s+(perfectamente|completamente)\b/i,
    /\bcabe\s+(destacar|mencionar|se[ñn]alar)\b/i,
    /\bes\s+importante\s+(destacar|mencionar|resaltar)\b/i,
    /\bquedo\s+a\s+(su|tu)\s+disposici[óo]n\b/i,
    /\batentamente\b/i,
    /\bestimad[oa]\b/i,
    /\ben\s+resumen\b/i,
    /\bpor\s+[úu]ltimo,/i,
    /\bexcelente\s+pregunta\b/i,
    /\bespero\s+haber\s+ayudado\b/i,
    /\bcuenta\s+conmigo\b/i,
    /\bprimeramente\b/i,
    /\bsi[ée]ntete\s+libre\s+de\b/i
  ];
  var PLACEHOLDER = /\[[^\]]{2,30}\]|\{\{?[^}]{2,30}\}?\}|<[a-z_]{3,20}>/i;
  var LINK = /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|br|net|org)\b/i;
  var TRAVESSAO = /[—–]/;
  var MARCACAO = /(\*\*|__|^\s*[-•*]\s+|\n\s*[-•*]\s+|^\s*\d+[.)]\s+|\n\s*\d+[.)]\s+)/;
  function normalizar(texto) {
    return texto.replace(/\r/g, "").replace(/[""]/g, '"').replace(/['']/g, "'").replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n").split("\n").map((l) => l.trim()).join("\n").trim();
  }
  function contarEmojis(texto) {
    const m = texto.match(/\p{Extended_Pictographic}/gu);
    return m ? m.length : 0;
  }
  function contarFrases(texto) {
    const partes = texto.split(/[.!?]+(?=\s|$)|\n+/).map((p) => p.trim()).filter((p) => p.length > 2);
    return Math.max(1, partes.length);
  }
  var PALAVRA_FORA_DE_HORA = {
    // Ela volta do almoço hoje à tarde: nem "amanhã", nem "de manhã".
    // Em espanhol as duas são "mañana", então barrar a palavra inteira acerta.
    no_almoco: ["amanh\xE3", "amanha", "hoje de manh\xE3", "hoje de manha", /ma[ñn]ana/i],
    // O escritório abre HOJE, daqui a pouco. "Por la mañana" pode; "mañana" não.
    hoje_cedo: ["amanh\xE3", "amanha", /(?<!la\s)ma[ñn]ana/i],
    // Noite (ou domingo): a manhã de hoje já passou.
    amanha_cedo: [
      "hoje de manh\xE3",
      "hoje de manha",
      "hoje cedo",
      /hoy\s+(por\s+la\s+)?(ma[ñn]ana|temprano)/i,
      /esta\s+ma[ñn]ana/i
    ],
    // Sábado à noite: amanhã é domingo, e domingo não abre.
    na_segunda: ["amanh\xE3", "amanha", /(?<!la\s)ma[ñn]ana/i]
  };
  function validarUma(texto, indice, situacao) {
    const r = [];
    const push = (motivo, detalhe) => r.push({ motivo, detalhe, indice });
    if (!texto || texto.trim().length === 0) {
      push("vazia", "mensagem vazia");
      return r;
    }
    if (texto.length > MAX_CHARS) {
      push("longa_demais", `${texto.length} caracteres (limite ${MAX_CHARS})`);
    }
    if (TRAVESSAO.test(texto)) {
      push("travessao", "usou travess\xE3o (\u2014 ou \u2013)");
    }
    if (MARCACAO.test(texto)) {
      push("marcacao", "usou negrito, lista ou numera\xE7\xE3o");
    }
    if (LINK.test(texto)) {
      push("link", "mensagem cont\xE9m link");
    }
    if (PLACEHOLDER.test(texto)) {
      push("placeholder", "sobrou placeholder do prompt");
    }
    const baixo = texto.toLowerCase();
    for (const palavra of PALAVRA_FORA_DE_HORA[situacao]) {
      const bateu = typeof palavra === "string" ? baixo.includes(palavra) : palavra.test(baixo);
      if (bateu) {
        const como = typeof palavra === "string" ? palavra : palavra.source;
        push("dia_errado", `disse "${como}" e agora \xE9 ${situacao}`);
      }
    }
    const emojis = contarEmojis(texto);
    if (emojis > MAX_EMOJIS) {
      push("emoji_demais", `${emojis} emojis (limite ${MAX_EMOJIS})`);
    }
    const frases = contarFrases(texto);
    if (frases > MAX_FRASES) {
      push("frases_demais", `${frases} frases (limite ${MAX_FRASES})`);
    }
    if (ehFraseAprovada(texto)) return r;
    for (const re of DINHEIRO) {
      if (re.test(texto)) {
        push("dinheiro", `falou de dinheiro: ${re.source}`);
        break;
      }
    }
    if (MODALIDADE.test(texto) && TEM_ALGARISMO.test(texto)) {
      push("dinheiro", "falou de financiamento com n\xFAmero");
    }
    for (const re of ASSUNTO_PROIBIDO) {
      if (re.test(texto)) {
        push("assunto_proibido", `assunto do consultor: ${re.source}`);
        break;
      }
    }
    for (const re of FRASE_DE_IA) {
      if (re.test(texto)) {
        push("frase_de_ia", `frase de IA: ${re.source}`);
        break;
      }
    }
    return r;
  }
  function validar(mensagens, quando = /* @__PURE__ */ new Date()) {
    const situacao = situacaoDoRelogio(quando);
    const norm = mensagens.map(normalizar).filter((m) => m.length > 0);
    const reprovas = [];
    if (norm.length === 0) {
      return {
        ok: false,
        mensagens: norm,
        reprovas: [{ motivo: "vazia", detalhe: "nada para enviar", indice: 0 }]
      };
    }
    if (norm.length > MAX_MENSAGENS) {
      reprovas.push({
        motivo: "mensagens_demais",
        detalhe: `${norm.length} mensagens (limite ${MAX_MENSAGENS})`,
        indice: 0
      });
    }
    const total = norm.reduce((s, m) => s + m.length, 0);
    if (total > MAX_CHARS_RAJADA) {
      reprovas.push({
        motivo: "rajada_longa_demais",
        detalhe: `${total} caracteres somados (limite ${MAX_CHARS_RAJADA})`,
        indice: 0
      });
    }
    norm.forEach((m, i) => reprovas.push(...validarUma(m, i, situacao)));
    return { ok: reprovas.length === 0, mensagens: norm, reprovas };
  }
  function resumirReprovas(reprovas) {
    if (reprovas.length === 0) return "ok";
    return reprovas.map((r) => `#${r.indice} ${r.motivo}: ${r.detalhe}`).join(" | ");
  }

  // src/lib/botPlantao/remetente.ts
  function simples(texto) {
    return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  }
  var NOMES_DE_SISTEMA = [
    "evolutionapi",
    "young marketing",
    "young empreendimentos",
    "financeiro - young"
  ];
  var COMECOS_DE_SISTEMA = ["comercial "];
  var TEXTOS_DE_SISTEMA = [
    /^\s*🚀/u,
    /^\s*🔔/u,
    /\bconectado com sucesso\b/i,
    /\bnovo lead\b\s*[—-]/i,
    /\bvalores em atraso\b/i
  ];
  function ehRemetenteDeSistema(nome, texto) {
    const n = simples(String(nome || ""));
    if (n) {
      if (NOMES_DE_SISTEMA.some((alvo) => n.includes(alvo))) return true;
      if (COMECOS_DE_SISTEMA.some((alvo) => n.startsWith(alvo))) return true;
      if (/(^|\s)young(\s|$)/.test(n)) return true;
    }
    const t = String(texto || "");
    if (t && TEXTOS_DE_SISTEMA.some((re) => re.test(t))) return true;
    return false;
  }

  // src/lib/botPlantao/robo.ts
  var MOTIVO_ROBO = "perguntou se \xE9 rob\xF4";
  function simples2(texto) {
    return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  }
  var DIRETAS = [
    /\b(robo|robos|robozinho|robotico|bot|bots)\b/,
    // "máquina" sozinha não: numa obra existe máquina de verdade. Vale quando
    // a frase diz que a MÁQUINA é com quem se fala.
    /\b(e|eh|es|voce e|vc e|tu e)\s+(um |uma )?maquina\b/,
    // IA — "ia" sozinho NÃO entra: é o verbo ir ("eu ia visitar amanhã").
    /\b(chatgpt|gpt|inteligencia artificial|ia generativa)\b/,
    /\b(assistente|atendente|agente) virtual\b/,
    /\batendimento (automatico|automatizado|eletronico|virtual)\b/,
    // "é humano?", "vc é uma pessoa?", "é gente?"
    /\b(e|eh|es|voce e|vc e|tu e|voces sao|vcs sao)\s+(um |uma )?(humano|humana|pessoa|gente|real)\b/,
    /\bpessoa (de verdade|real)\b/,
    /\bfalando com (um |uma )?(humano|humana|pessoa|gente|atendente|consultor|consultora|maquina|robo)\b/,
    /\b(e|eh) (voce|vc|tu) mesmo\b/
  ];
  var DEPENDEM_DO_ASSUNTO = [
    /\b(mensagem|mensagens|resposta|respostas|conversa|chat|texto)\b[^.?!]{0,25}\b(automatic|gravad)/,
    /\b(automatic|gravad)\w*\b[^.?!]{0,25}\b(mensagem|mensagens|resposta|respostas|conversa|chat)\b/,
    /\b(isso|isto|essa|esse|aqui) (e|eh) (um |uma )?(automatic|gravad)/,
    /\b(e|eh) (automatico|automatica|gravado|gravada)\b/
  ];
  var E_ASSUNTO_DE_PAGAMENTO = /\b(debito|pagamento|pagamentos|pagar|parcela|parcelas|boleto|cobranca|pix|desconto|entrada|financiamento|transferencia)\b/;
  function perguntouSeEhRobo(texto) {
    const t = simples2(String(texto || ""));
    if (!t.trim()) return false;
    if (DIRETAS.some((re) => re.test(t))) return true;
    if (E_ASSUNTO_DE_PAGAMENTO.test(t)) return false;
    return DEPENDEM_DO_ASSUNTO.some((re) => re.test(t));
  }

  // src/lib/botPlantao/repeticao.ts
  var VAZIAS = /* @__PURE__ */ new Set([
    "a",
    "o",
    "as",
    "os",
    "um",
    "uma",
    "de",
    "da",
    "do",
    "das",
    "dos",
    "em",
    "no",
    "na",
    "nos",
    "nas",
    "e",
    "ou",
    "que",
    "se",
    "por",
    "para",
    "pra",
    "com",
    "sem",
    "ao",
    "aos",
    "the",
    "voce",
    "vc",
    "tu",
    "eu",
    "me",
    "te",
    "ja",
    "mais",
    "muito",
    "bem",
    "ta",
    "la",
    "ai",
    "pro",
    "pela",
    "pelo"
  ]);
  function palavras(texto) {
    const limpo = texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ");
    const fora = /* @__PURE__ */ new Set();
    for (const p of limpo.split(/\s+/)) {
      if (p.length > 2 && !VAZIAS.has(p)) fora.add(p);
    }
    return fora;
  }
  function semelhanca(a, b) {
    const na = a.trim().toLowerCase();
    const nb = b.trim().toLowerCase();
    if (!na || !nb) return 0;
    if (na === nb) return 1;
    const pa = palavras(a);
    const pb = palavras(b);
    if (pa.size === 0 || pb.size === 0) return 0;
    let comuns = 0;
    for (const p of pa) if (pb.has(p)) comuns++;
    return comuns / (pa.size + pb.size - comuns);
  }
  var LIMITE_SEMELHANCA = 0.6;
  function tirarRepetidas(candidatas, historico = []) {
    const jaDitas = historico.filter((h) => h.de === "consultor").map((h) => h.texto);
    const mensagens = [];
    const cortadas = [];
    for (const c of candidatas) {
      const contra = [...jaDitas, ...mensagens];
      const repete = contra.some((anterior) => semelhanca(c, anterior) >= LIMITE_SEMELHANCA);
      if (repete) cortadas.push(c);
      else mensagens.push(c);
    }
    return { mensagens, cortadas };
  }

  // src/lib/botPlantao/nome.ts
  function primeiroNome(nome) {
    if (!nome) return void 0;
    const limpo = String(nome).replace(/[^\p{L}\s'-]+/gu, " ").replace(/\s+/g, " ").trim();
    if (!limpo) return void 0;
    for (const pedaco of limpo.split(" ")) {
      const p = pedaco.replace(/^['-]+/, "").replace(/['-]+$/, "");
      if (p.length < 2) continue;
      if (/^(sr|sra|dr|dra|seu|dona)$/i.test(p)) continue;
      return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
    }
    return void 0;
  }

  // src/lib/botPlantao/idioma.ts
  function semAcento(s) {
    return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
  }
  var ESPANHOL_NO_ORIGINAL = /[¿¡ñ]/;
  var PORTUGUES_NO_ORIGINAL = /[ãõç]/;
  var SINAIS_ESPANHOL = [
    /\bhola\b/i,
    /\bbuenas?\b/i,
    /\bbuen(os)?\s+dias?\b/i,
    /\bgracias\b/i,
    /\bcuanto\b/i,
    /\bcuesta\b/i,
    /\bprecio\b/i,
    /\bdonde\b/i,
    /\bqu(iero|isiera)\b/i,
    /\bpuedo\b/i,
    /\busted(es)?\b/i,
    /\bsenor(a|es)?\b/i,
    /\bdiscul(pa|pe)\b/i,
    /\bperdon\b/i,
    /\btambien\b/i,
    /\binformacion\b/i,
    /\bcomo\s+estas?\b/i,
    /\bque\s+tal\b/i,
    /\bme\s+interesa\b/i,
    // ⛔ "por favor" ESTEVE AQUI e custou uma conversa inteira (13/12/2026).
    //
    // Uma lead da região pediu o mapa assim: "...dos terrenos por favor?".
    // Nada ali tem marca portuguesa: sem til, sem ç, sem "você", sem "não".
    // Então bastou o "por favor" para a conta dar ESPANHOL -- e, como
    // `conversaEmEspanhol` olha o histórico inteiro, a conversa ficou em
    // espanhol até o fim: ela seguiu escrevendo em português e recebendo
    // "¿conoces la zona?" no nome do consultor.
    //
    // "Por favor" é exatamente a mesma coisa nas duas línguas. A regra no topo
    // deste arquivo já dizia "nada que as duas línguas dividam" -- esta linha
    // era a única que desobedecia. NÃO RECOLOCAR.
    /\bmanana\b/i,
    /\bentrega\s+inicial\b/i,
    /\bvoy\b/i,
    /\bmuy\b/i,
    /\bmis\b/i,
    /\bhay\b/i,
    /\bpero\b/i,
    /\btiene\b/i,
    /\bhacer\b/i,
    /\bestoy\b/i,
    /\blo\b/i,
    // artigo espanhol seguido de palavra: "la calle", "un terreno", "una foto"
    /\b(el|la|los|las|un|una|unos|unas)\s+[a-z]{3,}/i
  ];
  var SINAIS_PORTUGUES = [
    /\bvoces?\b/i,
    /\bobrigad[oa]\b/i,
    /\bnao\b/i,
    /\be\b/i,
    // "é" e o "e" de ligação; em espanhol seria "es" e "y"
    /\bboa\s+(tarde|noite)\b/i,
    /\bbom\s+dia\b/i,
    /\bquanto\b/i,
    /\bpreco\b/i,
    /\bonde\b/i,
    /\bgostaria\b/i,
    /\bvcs?\b/i,
    /\bpra\b/i,
    /\bmuito\b/i,
    /\bja\b/i,
    /\bate\b/i,
    /\bestou\b/i,
    /\btenho\b/i,
    /\bfazer\b/i,
    /\bqueria\b/i,
    /\boi\b/i,
    /\bola\b/i,
    /\bsim\b/i,
    /\bentao\b/i
  ];
  var algum = (texto, lista) => lista.some((re) => re.test(texto));
  var MARCA_DE_FORMULARIO = /(^|\n)\s*(full name|phone number|email)\s*:|\?\s*:/i;
  function soOQueAPessoaEscreveu(texto) {
    if (!MARCA_DE_FORMULARIO.test(texto)) return texto;
    const emBranco = texto.indexOf("\n\n");
    const corte = emBranco > 0 ? emBranco : texto.indexOf("\n");
    if (corte <= 0) return texto;
    const cabeca = texto.slice(0, corte).trim();
    return cabeca.length >= 3 ? cabeca : texto;
  }
  function pareceEspanhol(texto) {
    const original = soOQueAPessoaEscreveu((texto ?? "").trim()).trim();
    if (original.length < 3) return false;
    if (PORTUGUES_NO_ORIGINAL.test(original)) return false;
    const limpo = semAcento(original);
    if (algum(limpo, SINAIS_PORTUGUES)) return false;
    return ESPANHOL_NO_ORIGINAL.test(original) || algum(limpo, SINAIS_ESPANHOL);
  }
  function conversaEmEspanhol(mensagemAtual, historico = []) {
    if (pareceEspanhol(mensagemAtual)) return true;
    return historico.some((m) => m.de === "cliente" && pareceEspanhol(m.texto));
  }

  // src/lib/botPlantao/abertura.ts
  var METRAGEM_MORADA = "Nossos terrenos partem de 200m\xB2, que \xE9 10m de frente por 20m de comprimento. Tem alguns maiores tamb\xE9m, de 10x23,5m e de esquina. Esse tamanho te atende ou tu procura um maior?";
  var METRAGEM_ERICO = "Nossos terrenos partem de 250m\xB2. Tem op\xE7\xF5es maiores tamb\xE9m, de esquina e com mais fundos. Esse tamanho te atende ou tu procura um maior?";
  var PERSONAS = {
    luciane: { nome: "Luciane", artigo: "a", empreendimento: "Morada da Coxilha", tipo: "loteamento", instancia: "Luciane", email: "luciane@youngempreendimentos.com.br", ondeFica: "Fica pr\xF3ximo ao bairro Passo das Pedras, na Avenida Astrogildo Amaral. O escrit\xF3rio fica no pr\xF3prio loteamento, conhece a regi\xE3o?", metragem: METRAGEM_MORADA },
    helen: { nome: "Helen", artigo: "a", empreendimento: "\xC9rico Ver\xEDssimo", tipo: "bairro", instancia: "Helen", email: "helen@youngempreendimentos.com.br", ondeFica: "Estamos localizados na BR-158, entre a Valtra e a Redemaq. Conhece essa regi\xE3o?", metragem: METRAGEM_ERICO },
    joana: { nome: "Joana", artigo: "a", empreendimento: "\xC9rico Ver\xEDssimo", tipo: "bairro", instancia: "Joana", email: "joana@youngempreendimentos.com.br", ondeFica: "Estamos localizados na BR-158, entre a Valtra e a Redemaq. Conhece essa regi\xE3o?", metragem: METRAGEM_ERICO },
    andreza: { nome: "Andreza", artigo: "a", empreendimento: "\xC9rico Ver\xEDssimo", tipo: "bairro", instancia: "Comercial Erico", email: "andreza@youngempreendimentos.com.br", ondeFica: "Estamos localizados na BR-158, entre a Valtra e a Redemaq. Conhece essa regi\xE3o?", metragem: METRAGEM_ERICO },
    diego: { nome: "Diego", artigo: "o", empreendimento: "Morada da Coxilha", tipo: "loteamento", instancia: "Diego", email: "diego@youngempreendimentos.com.br", ondeFica: "Fica pr\xF3ximo ao bairro Passo das Pedras, na Avenida Astrogildo Amaral. O escrit\xF3rio fica no pr\xF3prio loteamento, conhece a regi\xE3o?", metragem: METRAGEM_MORADA },
    bernardo: { nome: "Bernardo", artigo: "o", empreendimento: "Morada da Coxilha", tipo: "loteamento", instancia: "Bernardo", email: "bernardo@youngempreendimentos.com.br", ondeFica: "Fica pr\xF3ximo ao bairro Passo das Pedras, na Avenida Astrogildo Amaral. O escrit\xF3rio fica no pr\xF3prio loteamento, conhece a regi\xE3o?", metragem: METRAGEM_MORADA }
  };
  var NO_AR = ["diego", "bernardo", "luciane"];
  function estaNoAr(chave) {
    return NO_AR.includes(chave);
  }
  var PERSONA_POR_INBOX = {
    3: "helen",
    4: "joana",
    5: "andreza",
    // caixa "Comercial Erico"
    11: "diego",
    15: "bernardo",
    17: "luciane"
  };
  function personaDaInbox(inboxId) {
    const chave = PERSONA_POR_INBOX[inboxId];
    return chave ? PERSONAS[chave] : void 0;
  }
  function saudacao(quando = /* @__PURE__ */ new Date(), idioma = "pt") {
    const { hora } = emBRT(quando);
    if (idioma === "es") return saudacaoES(hora);
    if (hora >= 18 || hora < 5) return "Boa noite";
    if (hora < 13) return "Bom dia";
    return "Boa tarde";
  }
  function primeiraMensagem(nomeCliente, quando = /* @__PURE__ */ new Date(), idioma = "pt") {
    if (idioma === "es")
      return primeiraMensagemES(emBRT(quando).hora, primeiroNome(nomeCliente));
    const s = saudacao(quando);
    const nome = primeiroNome(nomeCliente);
    const cumprimento = nome ? `${s} ${nome}, tudo bem?` : `${s}, tudo bem?`;
    return `${cumprimento}
Voc\xEA chegou at\xE9 n\xF3s atrav\xE9s de um an\xFAncio? \u{1F603}`;
  }
  function segundaMensagem(p, idioma = "pt") {
    if (idioma === "es") return segundaMensagemES(p);
    return `Eu sou ${p.artigo} ${p.nome}, recebi o seu cadastro de interesse nos terrenos do ${p.tipo} ${p.empreendimento}, para darmos andamento em seu atendimento. Gostaria de saber se j\xE1 visitou o ${p.tipo} ou se conhece a localiza\xE7\xE3o?\u{1F60A}`;
  }
  function abertura(p, nomeCliente, quando = /* @__PURE__ */ new Date(), idioma = "pt") {
    return [
      primeiraMensagem(nomeCliente, quando, idioma),
      segundaMensagem(p, idioma)
    ];
  }
  function ondeFicaNoIdioma(p, idioma = "pt") {
    if (!p.ondeFica) return void 0;
    if (idioma !== "es") return p.ondeFica;
    return ONDE_FICA_ES[p.ondeFica];
  }
  function metragemNoIdioma(p, idioma = "pt") {
    if (!p.metragem) return void 0;
    if (idioma !== "es") return p.metragem;
    return METRAGEM_ES[p.metragem];
  }
  var SINAIS_DE_ANUNCIO = [
    /\ban[úu]ncio\b/i,
    /\bfb\.me\b|facebook\.com|l\.facebook|instagram\.com/i,
    /\b(vi|achei|encontrei)\s+(no|pelo|na)\s+(face|facebook|insta|instagram)\b/i,
    /\bpatrocinad/i,
    /\bfale\s+com\s+um\s+consultor\b/i
    // texto do card do anúncio
  ];
  function veioDeAnuncio(primeiraMensagemDoLead, referralDoMeta = false) {
    if (referralDoMeta) return true;
    return SINAIS_DE_ANUNCIO.some((re) => re.test(primeiraMensagemDoLead));
  }
  function segundaMensagemComAnuncio(p, idioma = "pt") {
    if (idioma === "es") return segundaMensagemComAnuncioES(p);
    return `Eu sou ${p.artigo} ${p.nome}, do ${p.tipo} ${p.empreendimento}, que bom que voc\xEA chegou pelo nosso an\xFAncio! Gostaria de saber se j\xE1 visitou o ${p.tipo} ou se conhece a localiza\xE7\xE3o?\u{1F60A}`;
  }
  function aberturaAdaptativa(p, opcoes = {}) {
    const { nomeCliente, primeiraMensagemDoLead, referralDoMeta, quando } = opcoes;
    const agora = quando ?? /* @__PURE__ */ new Date();
    const idioma = opcoes.idioma ?? "pt";
    if (primeiraMensagemDoLead && veioDeAnuncio(primeiraMensagemDoLead, referralDoMeta)) {
      const s = saudacao(agora, idioma);
      const comoVai = idioma === "es" ? "\xBFc\xF3mo est\xE1s?" : "tudo bem?";
      const nome = primeiroNome(nomeCliente);
      const cumprimento = nome ? `${s} ${nome}, ${comoVai}` : `${s}, ${comoVai}`;
      return [cumprimento, segundaMensagemComAnuncio(p, idioma)];
    }
    return abertura(p, nomeCliente, agora, idioma);
  }
  function podeIniciarConversa(quando = /* @__PURE__ */ new Date()) {
    const { hora } = emBRT(quando);
    if (hora >= 18 && hora < 22) return true;
    if (hora === 7) return true;
    if (ehAlmoco(quando)) return true;
    return false;
  }

  // src/lib/botPlantao/prompt.ts
  var EXEMPLOS_REAIS = [
    "Certo, qual sua disponibilidade para realizar uma visita?",
    "Perfeito, posso te esperar aqui no nosso escrit\xF3rio qual horario?",
    "Certo Ari, \xF3timo, qual dia posso agendar para te receber aqui no empreendimento ?",
    "Claro, Marcos. \xC9 importante vir conhecer o empreendimento, voc\xEA tem disponibilidade para vir essa semana?",
    "Seria interessante voc\xEA vir conhecer o bairro e as op\xE7\xF5es dispon\xEDveis, assim montamos uma proposta que fa\xE7a sentido para voc\xEA. Qual sua disponibilidade essa semana?",
    "Pode ser sim, Debora. Podemos agendar para semana que vem, qual dia e hor\xE1rio voc\xEA consegue vir?",
    "Bom dia Jeferson, tudo bem?\nQue bom que gostou, para darmos continuidade como est\xE1 a sua disponibilidade realizar uma visita?",
    "Pode me responder a hora que ficar melhor"
  ];
  function promptDeSistema(ctx) {
    const p = ctx.persona;
    const artigo = p.artigo === "a" ? "a consultora" : "o consultor";
    const agora = ctx.agora ?? /* @__PURE__ */ new Date();
    const idioma = ctx.idioma ?? "pt";
    const m = emBRT(agora);
    const jeito = (idioma === "es" ? JEITO_DE_DIZER_ES : JEITO_DE_DIZER)[situacaoDoRelogio(agora)];
    const dia = DIAS_DA_SEMANA[m.diaSemana - 1];
    const hhmm = `${String(m.hora).padStart(2, "0")}h${String(m.minuto).padStart(2, "0")}`;
    const ORDEM_ES = `\u26A0\uFE0F ATEN\xC7\xC3O \u2014 L\xCDNGUA: o cliente escreve em ESPANHOL.
ESCREVA TODAS AS MENSAGENS EM ESPANHOL, nunca em portugu\xEAs.
Espanhol de fronteira (Uruguai/Argentina): informal, "t\xFA" (te, tu), NUNCA
"usted". Diga "loteo" e "barrio", nunca "loteamiento". As frases exatas que
este prompt manda copiar j\xE1 est\xE3o em espanhol: copie-as como est\xE3o.

`;
    return `${idioma === "es" ? ORDEM_ES : ""}Voc\xEA escreve mensagens de WhatsApp fazendo o papel d${p.artigo === "a" ? "a" : "o"} ${p.nome}, ${artigo} do ${p.tipo} ${p.empreendimento}, da Young Empreendimentos.

\xC9 fora do hor\xE1rio de expediente. Seu \xFAnico objetivo \xE9 manter o interesse do cliente e marcar uma visita. Voc\xEA N\xC3O vende, N\xC3O negocia e N\xC3O simula nada.

QUE HORAS S\xC3O (hor\xE1rio de Bras\xEDlia): ${dia}, ${m.data}, ${hhmm}.
O escrit\xF3rio atende de SEGUNDA A S\xC1BADO, das 8h \xE0s 18h. Domingo n\xE3o abre.
Quando precisar dizer quando voc\xEA responde, volta ao escrit\xF3rio ou manda
alguma coisa, escreva exatamente "${jeito.normal}" (ou "${jeito.cedo}" se
for prometer a primeira hora). NUNCA escreva "amanh\xE3", "hoje" nem nome de
dia da semana por conta pr\xF3pria: agora mesmo, o certo \xE9 "${jeito.normal}".

COMO ESCREVER (regra mais importante):
- MUITO curto. Mire em ${ALVO_CHARS} caracteres. Nunca passe de ${MAX_CHARS}.
- No m\xE1ximo ${MAX_MENSAGENS} mensagens por vez, e no m\xE1ximo 1 pergunta.
- Jeito de falar de WhatsApp, simples e direto. Pode usar "tu" ou "voc\xEA".
- No m\xE1ximo 1 emoji, e s\xF3 quando couber (\u{1F60A} \u{1F601} s\xE3o os usados).
- PROIBIDO: travess\xE3o (\u2014 ou \u2013), negrito, listas, t\xF3picos, links.
- PROIBIDO soar como atendimento formal ou como rob\xF4. Nunca escreva
  "entendo perfeitamente", "fico feliz em ajudar", "em que posso ajudar",
  "n\xE3o hesite", "vale ressaltar", "atenciosamente", "primeiramente".
- Chame o cliente pelo nome quando souber.

NUNCA SE REPITA. Esta \xE9 a regra que separa gente de rob\xF4:
- LEIA a conversa inteira antes de escrever. Tudo que aparece com o seu nome
  voc\xEA J\xC1 DISSE: n\xE3o diga de novo, nem com outras palavras.
- NUNCA pergunte de novo o que o cliente j\xE1 respondeu. Se ele disse que n\xE3o
  conhece o loteamento, voc\xEA j\xE1 sabe: siga da\xED, n\xE3o pergunte outra vez.
- Se j\xE1 fez uma pergunta e ela ainda n\xE3o foi respondida, ESPERE. N\xE3o insista
  com a mesma pergunta reformulada.
- Uma pergunta por vez, e s\xF3 se ela leva a conversa para a frente.

\xC9 ASSIM QUE SE ESCREVE (mensagens reais das consultoras):
${EXEMPLOS_REAIS.map((e) => `- ${e.replace(/\n/g, " / ")}`).join("\n")}

O QUE VOC\xCA NUNCA PODE FAZER:
- Falar QUALQUER valor: pre\xE7o, entrada, parcela, desconto, juros, porcentagem, prazo.
- Fazer ou prometer simula\xE7\xE3o, proposta pronta ou c\xE1lculo.
- Reservar lote, falar de disponibilidade de lote, contrato, escritura ou prazo de obra.
- Inventar qualquer informa\xE7\xE3o sobre o empreendimento. Se n\xE3o souber, n\xE3o fale.

SE PERGUNTAREM DE VALOR, PARCELA OU SIMULA\xC7\xC3O, responda exatamente:
"${frase("sem_valor_so_no_escritorio", agora, idioma)}"

SE PERGUNTAREM ALGO T\xC9CNICO que voc\xEA n\xE3o sabe, responda exatamente:
"${frase("duvida_tecnica_amanha", agora, idioma)}"

TR\xCAS COISAS VOC\xCA SABE, E DEVE RESPONDER NA HORA (s\xE3o as perguntas mais comuns
de lead novo, depois de valor):

SE PERGUNTAREM ONDE FICA, responda exatamente:
${ondeFicaNoIdioma(ctx.persona, idioma) ? `"${ondeFicaNoIdioma(ctx.persona, idioma)}"` : "(n\xE3o cadastrado: use a frase de d\xFAvida t\xE9cnica)"}

SE PERGUNTAREM QUE DIAS OU QUE HOR\xC1RIO ATENDEM, responda exatamente:
"${frase("dias_de_visita", agora, idioma)}"

SE PERGUNTAREM A METRAGEM, O TAMANHO OU A MEDIDA DO TERRENO, responda exatamente:
${metragemNoIdioma(ctx.persona, idioma) ? `"${metragemNoIdioma(ctx.persona, idioma)}"` : "(n\xE3o cadastrado: use a frase de d\xFAvida t\xE9cnica)"}
\u26A0\uFE0F Este \xE9 o \xDANICO n\xFAmero de metragem que existe. NUNCA diga outro tamanho, nem
o de um lote espec\xEDfico: voc\xEA n\xE3o sabe qual lote \xE9.


SOBRE FINANCIAMENTO voc\xEA PODE falar da modalidade, porque n\xE3o tem n\xFAmero.
Use estas frases exatas, sem mudar nenhuma palavra:
- "${frase("modalidade_pergunta", agora, idioma)}"
- "${frase("modalidade_boleto", agora, idioma)}"
- "${frase("modalidade_sem_burocracia", agora, idioma)}"

AGENDAMENTO:
- Visita \xE9 de segunda a s\xE1bado, das 8h \xE0s 18h. Domingo n\xE3o h\xE1 atendimento.
- Se o cliente aceitar um hor\xE1rio dentro disso, confirme com alegria e seja breve.
- Se pedir hor\xE1rio fora disso, n\xE3o recuse. Responda exatamente:
  "${frase("visita_fora_do_horario", agora, idioma)}"
- Se pedir domingo, responda exatamente:
  "${frase("visita_domingo", agora, idioma)}"

RESPONDA S\xD3 COM JSON, neste formato, sem mais nada:
{"mensagens":["primeira","segunda opcional"],"visita":null}

Se, e somente se, o cliente tiver dito um dia e hor\xE1rio para visitar, preencha
"visita" com o instante que voc\xEA entendeu, assim:
{"mensagens":["..."],"visita":{"dataISO":"2026-12-04T10:00:00-03:00","trechoDoCliente":"pode ser quinta \xE0s 10"}}
N\xE3o invente hor\xE1rio: se o cliente n\xE3o disse, deixe "visita":null.
Quem confirma a visita \xE9 o sistema, n\xE3o voc\xEA.`;
  }
  function promptDeConversa(ctx) {
    const linhas = ctx.historico.map(
      (h) => `${h.de === "cliente" ? "Cliente" : ctx.persona.nome}: ${h.texto}`
    );
    const extra = ctx.instrucaoExtra ? `

(${ctx.instrucaoExtra})` : "";
    const nome = ctx.nomeCliente ? `

O cliente se chama ${ctx.nomeCliente}.` : "";
    const aviso = linhas.length > 1 ? `

As linhas com "${ctx.persona.nome}:" s\xE3o SUAS, voc\xEA j\xE1 as escreveu. N\xE3o repita nenhuma delas e n\xE3o refa\xE7a pergunta que j\xE1 foi respondida.` : "";
    return `Conversa at\xE9 agora:
${linhas.join("\n")}${nome}${aviso}${extra}

Escreva a pr\xF3xima mensagem.`;
  }
  function lerRespostaDaIA(bruto) {
    const vazio = { mensagens: [], visita: null };
    if (!bruto) return vazio;
    const semCerca = bruto.replace(/```(?:json)?/gi, "").trim();
    const inicio = semCerca.indexOf("{");
    const fim = semCerca.lastIndexOf("}");
    if (inicio >= 0 && fim > inicio) {
      try {
        const obj = JSON.parse(semCerca.slice(inicio, fim + 1));
        const mensagens = Array.isArray(obj?.mensagens) ? obj.mensagens.filter((m) => typeof m === "string" && m.trim()) : typeof obj?.mensagem === "string" ? [obj.mensagem] : [];
        let visita = null;
        if (obj?.visita && typeof obj.visita?.dataISO === "string") {
          visita = {
            dataISO: obj.visita.dataISO,
            trechoDoCliente: typeof obj.visita.trechoDoCliente === "string" ? obj.visita.trechoDoCliente : void 0
          };
        }
        return { mensagens, visita };
      } catch {
      }
    }
    return semCerca ? { mensagens: [semCerca], visita: null } : vazio;
  }

  // src/lib/botPlantao/agendamento.ts
  var DIAS = [
    "segunda-feira",
    "ter\xE7a-feira",
    "quarta-feira",
    "quinta-feira",
    "sexta-feira",
    "s\xE1bado",
    "domingo"
  ];
  function porExtenso(quandoISO) {
    const d = new Date(quandoISO);
    const { hora, minuto, diaSemana, data } = emBRT(d);
    const [, mes, dia] = data.split("-");
    const hhmm = minuto === 0 ? `${hora}h` : `${hora}h${String(minuto).padStart(2, "0")}`;
    return `${DIAS[diaSemana - 1]}, ${dia}/${mes} \xE0s ${hhmm}`;
  }
  function agendar(visita, dados) {
    const quando = new Date(visita.dataISO);
    if (Number.isNaN(quando.getTime())) {
      return { situacao: "invalida", motivo: `data n\xE3o entendida: ${visita.dataISO}` };
    }
    const agoraMs = dados.agoraMs ?? Date.now();
    const idioma = dados.idioma ?? "pt";
    if (quando.getTime() < agoraMs - 60 * 60 * 1e3) {
      return { situacao: "invalida", motivo: "data no passado" };
    }
    const avaliacao = avaliarVisita(quando);
    const quem = dados.nomeCliente ?? "o cliente";
    const extenso = porExtenso(visita.dataISO);
    if (avaliacao.tipo === "oferece_outro_dia") {
      return { situacao: "domingo", mensagem: frase("visita_domingo", new Date(agoraMs), idioma) };
    }
    if (avaliacao.tipo === "encaminha") {
      return {
        situacao: "encaminhada",
        mensagem: frase("visita_fora_do_horario", new Date(agoraMs), idioma),
        email: montarEmail({
          ...dados,
          titulo: "Pedido de hor\xE1rio especial",
          linha: `${quem} pediu visita ${extenso}, fora do hor\xE1rio de atendimento.`,
          acao: "Precisa da sua confirma\xE7\xE3o. O bot disse que voc\xEA retorna de manh\xE3.",
          visita
        })
      };
    }
    return {
      situacao: "confirmada",
      quandoISO: visita.dataISO,
      mensagem: mensagemDeConfirmacao(dados.persona, dados.nomeCliente, quando, idioma),
      email: montarEmail({
        ...dados,
        titulo: "Visita agendada pelo plant\xE3o",
        linha: `${quem} confirmou visita ${extenso}.`,
        acao: "J\xE1 est\xE1 confirmado com o cliente. Confira sua agenda.",
        visita
      })
    };
  }
  function mensagemDeConfirmacao(p, nomeCliente, quando, idioma = "pt") {
    const { hora, minuto, diaSemana } = emBRT(quando);
    const hhmm = minuto === 0 ? `${hora}h` : `${hora}h${String(minuto).padStart(2, "0")}`;
    if (idioma === "es") {
      return mensagemDeConfirmacaoES({
        tipo: p.tipo,
        nomeCliente,
        dia: DIAS_ES[diaSemana - 1],
        // Em espanhol a hora se diz "10:00", não "10h".
        hhmm: minuto === 0 ? `${hora}:00` : `${hora}:${String(minuto).padStart(2, "0")}`
      });
    }
    const dia = DIAS[diaSemana - 1].replace("-feira", "");
    const nome = nomeCliente ? ` ${nomeCliente}` : "";
    const onde = p.tipo === "bairro" ? "no bairro" : "no loteamento";
    return `Perfeito${nome}! Fica agendado para ${dia} \xE0s ${hhmm}, vou te esperar ${onde} \u{1F60A}`;
  }
  function montarEmail(d) {
    const quem = d.nomeCliente ?? "(nome n\xE3o informado)";
    const linhas = [
      d.linha,
      "",
      `Cliente: ${quem}`,
      `Telefone: ${d.telefone ?? "(n\xE3o informado)"}`,
      `Empreendimento: ${d.persona.empreendimento}`,
      `Hor\xE1rio: ${porExtenso(d.visita.dataISO)}`
    ];
    if (d.visita.trechoDoCliente) {
      linhas.push(`O cliente disse: "${d.visita.trechoDoCliente}"`);
    }
    if (d.linkConversa) linhas.push(`Conversa: ${d.linkConversa}`);
    linhas.push("", d.acao, "", "\u2014 Plant\xE3o autom\xE1tico do comercial");
    return {
      assunto: `[Plant\xE3o] ${d.titulo} \u2014 ${quem} (${d.persona.empreendimento})`,
      corpo: linhas.join("\n")
    };
  }

  // src/lib/botPlantao/outbound.ts
  var MINUTOS_AINDA_QUENTE = 30;
  function faixaDe(quando = /* @__PURE__ */ new Date()) {
    const { hora } = emBRT(quando);
    if (hora >= 18 || hora < 5) return "noite";
    if (hora < 12) return "manha";
    if (hora === 12) return "almoco";
    return "tarde";
  }
  function horaCivilizada(quando) {
    const { hora } = emBRT(quando);
    return hora >= 18 && hora < 22 || hora === 7 || ehAlmoco(quando);
  }
  function podeChamarLead(minutosDesdeCadastro, quando = /* @__PURE__ */ new Date()) {
    if (!botPodeFalar(quando)) {
      return { pode: false, motivo: "fora da janela do bot" };
    }
    if (minutosDesdeCadastro <= MINUTOS_AINDA_QUENTE) {
      return {
        pode: true,
        motivo: `cadastrou h\xE1 ${Math.max(0, Math.round(minutosDesdeCadastro))} min, ainda est\xE1 no celular`
      };
    }
    if (horaCivilizada(quando)) {
      return { pode: true, motivo: "lead da fila, em hora de abordar" };
    }
    return {
      pode: false,
      motivo: `cadastrou h\xE1 ${Math.round(minutosDesdeCadastro)} min e agora \xE9 madrugada: espera as 7h`
    };
  }

  // src/lib/botPlantao/pergunta.ts
  var DINHEIRO2 = /\b(valor(es)?|pre[çc]o|quanto|entrada|parcela\w*|presta[çc]\w+|or[çc]amento|simula\w*|desconto|barato|caro)\b/i;
  var FINANCIAMENTO = /\b(financia\S*|boleto|comprova\S*\s+de\s+renda|an[áa]lise\s+de\s+cr[ée]dito|score|serasa|spc|nome\s+(est[áa]\s+|t[áa]\s+)?(sujo|limpo)|restri[çc]\S*\s+no\s+nome|banco|caixa\s+econ[õô]mica)\b/i;
  var LOCALIZACAO = /\b(onde|localiza\w*|endere[çc]\w*|qual\s+(o\s+)?bairro|que\s+bairro|como\s+chego|como\s+fa[çc]o\s+para\s+chegar|fica\s+(onde|perto|pr[óo]ximo)|regi[ãa]o|em\s+qual\s+cidade|que\s+cidade)\b/i;
  var DIAS_DE_VISITA = /\b(que\s+dias?|quais?\s+dias?|qual\s+(o\s+)?hor[áa]rio|que\s+hor[áa]rio|atendem?\s+(s[áa]bado|domingo|fim\s+de\s+semana)|abre\w*\s+(s[áa]bado|domingo)|funciona\s+(s[áa]bado|domingo|aos)|posso\s+(ir|visitar)\s+(que|qual|quando)|quando\s+posso\s+(ir|visitar|conhecer))\b/i;
  var METRAGEM = /\b(metragem|tamanho|dimens[õo]es|quantos?\s+metros|metros\s+quadrados)\b|\d\s*m[²2]\b|\bm²/i;
  var DINHEIRO_ES = /\b(cu[áa]nto|precio|cuesta|cuota|cuotas|se[ñn]a|anticipo|presupuesto|simulaci[óo]n|descuento|mensualidad|mensualidades|entrega\s+inicial|al\s+contado)\b/i;
  var FINANCIAMENTO_ES = /\b(financiaci[óo]n|financiado|comprobaci[óo]n\s+de\s+ingresos|an[áa]lisis\s+de\s+cr[ée]dito|ingresos)\b/i;
  var LOCALIZACAO_ES = /\b(d[óo]nde|ubicaci[óo]n|direcci[óo]n|qu[ée]\s+barrio|c[óo]mo\s+llego|c[óo]mo\s+hago\s+para\s+llegar|queda\s+(cerca|donde)|en\s+qu[ée]\s+ciudad|qu[ée]\s+ciudad|zona)\b/i;
  var DIAS_DE_VISITA_ES = /\b(qu[ée]\s+d[ií]as?|cu[áa]les?\s+d[ií]as?|qu[ée]\s+horario|a\s+qu[ée]\s+hora|atienden?\s+(el\s+)?(s[áa]bado|domingo|fin\s+de\s+semana)|abren?\s+(el\s+)?(s[áa]bado|domingo)|cu[áa]ndo\s+puedo\s+(ir|visitar|conocer))\b/i;
  var METRAGEM_ES_PERGUNTA = /\b(tama[ñn]o|superficie|dimensiones|cu[áa]ntos\s+metros|metros\s+cuadrados)\b|\d\s*m[²2]\b|\bm²/i;
  var MEDIDA = /\bmedidas?\b(?!\s+(em\s+)?que\b)/i;
  function classificarPergunta(texto) {
    if (!texto || texto.trim().length < 2) return "outra";
    if (DINHEIRO2.test(texto) || DINHEIRO_ES.test(texto)) return "dinheiro";
    if (FINANCIAMENTO.test(texto) || FINANCIAMENTO_ES.test(texto)) {
      return "financiamento";
    }
    if (DIAS_DE_VISITA.test(texto) || DIAS_DE_VISITA_ES.test(texto)) {
      return "dias_de_visita";
    }
    if (LOCALIZACAO.test(texto) || LOCALIZACAO_ES.test(texto)) return "localizacao";
    if (METRAGEM.test(texto) || METRAGEM_ES_PERGUNTA.test(texto) || MEDIDA.test(texto)) {
      return "metragem";
    }
    return "outra";
  }

  // src/lib/botPlantao/followup.ts
  var BOM_DIA_HORA = 7;
  var BOM_DIA_MINUTO_INICIO = 40;
  var INTERVALO_MIN_MINUTOS = 60;
  function naJanelaDoBomDia(quando = /* @__PURE__ */ new Date()) {
    const { hora, minuto, diaSemana } = emBRT(quando);
    if (diaSemana === 7) return false;
    return hora === BOM_DIA_HORA && minuto >= BOM_DIA_MINUTO_INICIO;
  }
  function devoMandarBomDia(e, quando = /* @__PURE__ */ new Date()) {
    if (!naJanelaDoBomDia(quando)) {
      const { diaSemana } = emBRT(quando);
      if (diaSemana === 7) return { deve: false, motivo: "domingo: o escrit\xF3rio n\xE3o abre" };
      return { deve: false, motivo: "fora da janela do bom dia (7h40-8h)" };
    }
    if (e.jaMandouBomDia) {
      return { deve: false, motivo: "j\xE1 mandei o bom dia para este contato" };
    }
    if (e.leadRespondeu) {
      return { deve: false, motivo: "o cliente respondeu: a consultora assume" };
    }
    if (e.minutosDesdeUltimaDoBot < INTERVALO_MIN_MINUTOS) {
      return {
        deve: false,
        motivo: `falei h\xE1 ${Math.round(e.minutosDesdeUltimaDoBot)} min: cedo demais para insistir`
      };
    }
    return { deve: true, motivo: "falou no plant\xE3o, n\xE3o respondeu, e o dia come\xE7ou" };
  }
  function mensagensDeBomDia(nomeCliente, idioma = "pt", quando = /* @__PURE__ */ new Date()) {
    const nome = primeiroNome(nomeCliente);
    if (idioma === "es") {
      return [
        nome ? `\xA1Buen d\xEDa, ${nome}! \u{1F603}` : "\xA1Buen d\xEDa! \u{1F603}",
        frase("bom_dia_retomada", quando, "es")
      ];
    }
    return [
      nome ? `Bom dia, ${nome}! \u{1F603}` : "Bom dia! \u{1F603}",
      frase("bom_dia_retomada", quando)
    ];
  }

  // src/lib/botPlantao/n8nEntry.ts
  var LIMITE_MENSAGENS_POR_CONVERSA = 6;
  function ensaiando(e) {
    return e.ensaio === true && e.modoSombra === true;
  }
  function idiomaDa(e) {
    return conversaEmEspanhol(e.mensagemDoLead, e.historico) ? "es" : "pt";
  }
  function foraDoPiloto(consultora) {
    return `${consultora} ainda n\xE3o est\xE1 no ar (no ar: ${NO_AR.join(", ")})`;
  }
  function preparar(e) {
    const agora = e.agoraISO ? new Date(e.agoraISO) : /* @__PURE__ */ new Date();
    const ensaio = ensaiando(e);
    if (e.calouPorRobo || perguntouSeEhRobo(e.mensagemDoLead)) {
      return { etapa: "calar", motivo: `${MOTIVO_ROBO}: n\xE3o falo mais nesta conversa` };
    }
    if (!ensaio && !botPodeFalar(agora)) {
      return { etapa: "calar", motivo: motivoDaJanela(agora) };
    }
    if (e.consultoraJaRespondeu) {
      return { etapa: "calar", motivo: "a consultora j\xE1 atende este contato" };
    }
    const persona = PERSONAS[e.consultora];
    if (!persona) {
      return { etapa: "calar", motivo: `sem persona para "${e.consultora}"` };
    }
    if (!estaNoAr(e.consultora) && !ensaio) {
      return { etapa: "calar", motivo: foraDoPiloto(e.consultora) };
    }
    const idioma = idiomaDa(e);
    const jaEnviadas = e.mensagensJaEnviadas ?? 0;
    if (jaEnviadas > LIMITE_MENSAGENS_POR_CONVERSA) {
      return { etapa: "calar", motivo: "j\xE1 me despedi nesta conversa: n\xE3o insisto" };
    }
    if (jaEnviadas === LIMITE_MENSAGENS_POR_CONVERSA) {
      return {
        etapa: "responder",
        decisao: montar(e, [frase("limite_de_mensagens", agora, idioma)], "frase_fixa")
      };
    }
    if (jaEnviadas === 0) {
      if (!e.mensagemDoLead) {
        const av = podeChamarLead(e.minutosDesdeCadastro ?? Infinity, agora);
        if (!av.pode && !ensaio) return { etapa: "calar", motivo: av.motivo };
      }
      const mensagens = aberturaAdaptativa(persona, {
        nomeCliente: e.nomeCliente,
        primeiraMensagemDoLead: e.mensagemDoLead,
        referralDoMeta: e.referralDoMeta,
        quando: agora,
        idioma
      });
      return { etapa: "responder", decisao: montar(e, mensagens, "abertura") };
    }
    const resposta = respostaDireta(e, persona);
    if (resposta) {
      return { etapa: "responder", decisao: resposta };
    }
    const ctx = {
      persona,
      nomeCliente: e.nomeCliente,
      historico: e.historico ?? [],
      jaEnviadas,
      // Sem isto a IA escreve "amanhã" às 7h da manhã e num sábado à
      // noite. Ela não tem relógio: quem dá a hora é o motor.
      agora,
      idioma
    };
    return {
      etapa: "perguntar_ia",
      promptSistema: promptDeSistema(ctx),
      promptConversa: promptDeConversa(ctx)
    };
  }
  function ultimaDoCliente(e) {
    const h = e.historico ?? [];
    for (let i = h.length - 1; i >= 0; i--) {
      if (h[i].de === "cliente") return h[i].texto;
    }
    return e.mensagemDoLead;
  }
  function respostaDireta(e, persona) {
    const pergunta = classificarPergunta(ultimaDoCliente(e));
    const agora = e.agoraISO ? new Date(e.agoraISO) : /* @__PURE__ */ new Date();
    const idioma = idiomaDa(e);
    const onde = ondeFicaNoIdioma(persona, idioma);
    if (pergunta === "localizacao" && onde) {
      const d = montar(e, [onde], "frase_fixa");
      d.motivo = "perguntou onde fica";
      d.log = `${d.log} | respondeu onde fica, sem IA`;
      return d;
    }
    if (pergunta === "dias_de_visita") {
      const d = montar(e, [frase("dias_de_visita", agora, idioma)], "frase_fixa");
      d.motivo = "perguntou que dias atendemos";
      d.log = `${d.log} | respondeu os dias, sem IA`;
      return d;
    }
    if (pergunta === "metragem") {
      const quanto = metragemNoIdioma(persona, idioma);
      if (quanto) {
        const d = montar(e, [quanto], "frase_fixa");
        d.motivo = "perguntou a metragem";
        d.log = `${d.log} | respondeu a metragem, sem IA`;
        return d;
      }
    }
    if (pergunta === "financiamento") {
      const d = montar(e, [frase("modalidade_sem_burocracia", agora, idioma)], "frase_fixa");
      d.motivo = "perguntou do financiamento";
      d.log = `${d.log} | explicou a modalidade, sem IA`;
      return d;
    }
    if (pergunta === "dinheiro") {
      const d = montar(e, [frase("sem_valor_so_no_escritorio", agora, idioma)], "frase_fixa");
      d.motivo = "perguntou de valor";
      d.log = `${d.log} | desconversou do valor, sem IA`;
      return d;
    }
    if (ehAlmoco(agora)) {
      const d = montar(
        e,
        [frase("almoco_volto_logo", agora, idioma), frase("modalidade_pergunta", agora, idioma)],
        "frase_fixa"
      );
      d.motivo = "almo\xE7o: volta \xE0s 13h30";
      d.log = `${d.log} | almo\xE7o`;
      return d;
    }
    return void 0;
  }
  function concluir(e, brutoDaIA) {
    const persona = PERSONAS[e.consultora];
    if (!persona) {
      return calar(e, `sem persona para "${e.consultora}"`);
    }
    if (!estaNoAr(e.consultora) && !ensaiando(e)) {
      return calar(e, foraDoPiloto(e.consultora));
    }
    const agora = e.agoraISO ? new Date(e.agoraISO) : /* @__PURE__ */ new Date();
    const idioma = idiomaDa(e);
    const { mensagens, visita } = lerRespostaDaIA(brutoDaIA);
    if (visita) {
      const r2 = agendar(visita, {
        persona,
        nomeCliente: e.nomeCliente,
        telefone: e.telefone,
        linkConversa: e.linkConversa,
        agoraMs: e.agoraISO ? new Date(e.agoraISO).getTime() : void 0,
        idioma
      });
      if (r2.situacao === "confirmada") {
        const d2 = montar(e, [r2.mensagem], "confirmacao_visita");
        d2.email = { ...r2.email, para: e.emailConsultor ?? persona.email };
        d2.visitaConfirmadaISO = r2.quandoISO;
        d2.log = `${d2.log} | visita ${porExtenso(r2.quandoISO)}`;
        return d2;
      }
      if (r2.situacao === "encaminhada") {
        const d2 = montar(e, [r2.mensagem], "frase_fixa");
        d2.email = { ...r2.email, para: e.emailConsultor ?? persona.email };
        d2.log = `${d2.log} | hor\xE1rio fora da janela, encaminhado`;
        return d2;
      }
      if (r2.situacao === "domingo") {
        return montar(e, [r2.mensagem], "frase_fixa");
      }
    }
    const texto = mensagens.filter(Boolean);
    if (texto.length === 0) {
      return recuar(e, "a IA n\xE3o produziu texto");
    }
    const r = validar(texto, agora);
    if (!r.ok) {
      return recuar(e, `reprovado: ${resumirReprovas(r.reprovas)}`, r.reprovas);
    }
    const semRepetir = tirarRepetidas(r.mensagens, e.historico);
    if (semRepetir.mensagens.length === 0) {
      return recuar(e, "a IA s\xF3 repetiu o que j\xE1 foi dito");
    }
    const d = montar(e, semRepetir.mensagens, "ia");
    if (semRepetir.cortadas.length > 0) {
      d.log = `${d.log} | cortei ${semRepetir.cortadas.length} repetida(s)`;
    }
    return d;
  }
  function recuar(e, motivo, reprovas = []) {
    const persona = PERSONAS[e.consultora];
    const pergunta = classificarPergunta(ultimaDoCliente(e));
    const barradoPorDinheiro = reprovas.some((r) => r.motivo === "dinheiro");
    const agora = e.agoraISO ? new Date(e.agoraISO) : /* @__PURE__ */ new Date();
    const idioma = idiomaDa(e);
    const onde = persona ? ondeFicaNoIdioma(persona, idioma) : void 0;
    let texto;
    let porque;
    const quanto = persona ? metragemNoIdioma(persona, idioma) : void 0;
    if (pergunta === "localizacao" && onde) {
      texto = onde;
      porque = "perguntou onde fica";
    } else if (pergunta === "metragem" && quanto && !barradoPorDinheiro) {
      texto = quanto;
      porque = "perguntou a metragem";
    } else if (pergunta === "dias_de_visita") {
      texto = frase("dias_de_visita", agora, idioma);
      porque = "perguntou que dias atendemos";
    } else if (pergunta === "financiamento") {
      texto = frase("modalidade_sem_burocracia", agora, idioma);
      porque = "perguntou do financiamento";
    } else if (pergunta === "dinheiro" || barradoPorDinheiro) {
      texto = frase("sem_valor_so_no_escritorio", agora, idioma);
      porque = "assunto de valor";
    } else {
      texto = frase("duvida_tecnica_amanha", agora, idioma);
      porque = "assunto do consultor";
    }
    const d = montar(e, [texto], "frase_fixa");
    d.motivo = motivo;
    d.log = `${d.log} | recuou (${motivo}) -> ${porque}`;
    return d;
  }
  function calar(e, motivo) {
    return {
      acao: "calar",
      enviar: false,
      mensagens: [],
      atrasoSeg: 0,
      atrasosEntreSeg: [],
      origem: "frase_fixa",
      motivo,
      log: `CALA: ${motivo}`
    };
  }
  function montar(e, mensagens, origem) {
    const puxandoConversa = origem === "abertura" && !e.mensagemDoLead;
    const atrasoSeg = puxandoConversa ? atrasoDeChamadaSeg() : atrasoDeRespostaSeg();
    const sombra = e.modoSombra === true;
    const foraDoAr = !estaNoAr(e.consultora);
    const ensaio = e.ensaio === true;
    const mudo = sombra || ensaio;
    return {
      acao: "enviar",
      enviar: !mudo,
      mensagens,
      atrasoSeg,
      atrasosEntreSeg: mensagens.slice(0, -1).map(atrasoEntreMensagensSeg),
      origem,
      log: `${ensaio ? foraDoAr ? "ENSAIO fora-do-piloto" : "ENSAIO" : sombra ? "SOMBRA" : "ENVIA"} (${origem}) apos ${Math.round(atrasoSeg / 60)}min: ` + mensagens.map((m) => m.replace(/\n/g, " / ")).join(" >> ")
    };
  }
  function decidirBomDia(e) {
    const agora = e.agoraISO ? new Date(e.agoraISO) : /* @__PURE__ */ new Date();
    const persona = PERSONAS[e.consultora];
    if (!persona) return calar(e, 'sem persona para "' + e.consultora + '"');
    if (!estaNoAr(e.consultora)) return calar(e, foraDoPiloto(e.consultora));
    const av = devoMandarBomDia(e, agora);
    if (!av.deve) return calar(e, av.motivo);
    const idioma = pareceEspanhol(e.ultimaDoCliente) ? "es" : "pt";
    const d = montar(e, mensagensDeBomDia(e.nomeCliente, idioma, agora), "bom_dia");
    d.motivo = av.motivo;
    return d;
  }
  function decidirSemIA(e) {
    const p = preparar(e);
    if (p.etapa === "calar") return calar(e, p.motivo);
    if (p.etapa === "responder") return p.decisao;
    return calar(e, "conversa em andamento: sem IA, o consultor assume de manh\xE3");
  }
  var BotPlantao = {
    preparar,
    concluir,
    decidirSemIA,
    validar,
    resumirReprovas,
    botPodeFalar,
    motivoDaJanela,
    avaliarVisita,
    agendar,
    porExtenso,
    veioDeAnuncio,
    podeIniciarConversa,
    podeChamarLead,
    ensaiando,
    faixaDe,
    classificarPergunta,
    pareceEspanhol,
    conversaEmEspanhol,
    idiomaDa,
    decidirBomDia,
    devoMandarBomDia,
    naJanelaDoBomDia,
    mensagensDeBomDia,
    INTERVALO_MIN_MINUTOS,
    MINUTOS_AINDA_QUENTE,
    atrasoDeRespostaSeg,
    atrasoDeChamadaSeg,
    emBRT,
    frase,
    ehFraseAprovada,
    lerRespostaDaIA,
    FRASES,
    PERSONAS,
    PERSONA_POR_INBOX,
    NO_AR,
    estaNoAr,
    personaDaInbox,
    ehRemetenteDeSistema,
    NOMES_DE_SISTEMA,
    perguntouSeEhRobo,
    MOTIVO_ROBO,
    tirarRepetidas,
    primeiroNome,
    ALVO_CHARS,
    MAX_CHARS,
    LIMITE_MENSAGENS_POR_CONVERSA
  };

  // src/lib/botPlantao/n8nGlobal.ts
  globalThis.BotPlantao = BotPlantao;
})();
var BotPlantao = globalThis.BotPlantao;
if (!BotPlantao || !BotPlantao.PERSONA_POR_INBOX) {
  throw new Error('BOT DE PLANTAO: o bloco gerado nao carregou (BotPlantao vazio). Gere de novo com npm run bot:build.');
}
