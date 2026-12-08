import { describe, it, expect } from "vitest";
import { pareceEspanhol, conversaEmEspanhol } from "./idioma";

/**
 * As frases deste arquivo NÃO foram inventadas: são mensagens reais de
 * números +598 nas conversas do Diego, lidas em `crm_atendimento_mensagens`
 * em 08/12/2026. É o mundo servindo de sensor.
 *
 * O que está sendo protegido é uma assimetria. Calar um lead brasileiro por
 * engano custa um lead; responder um uruguaio em português custa uma
 * resposta esquisita que o consultor conserta de manhã. Então a trava só
 * fecha com certeza, e na dúvida o bot fala.
 */

describe("o que o bot tem que reconhecer como espanhol", () => {
  const reais = [
    "Hola",
    "Diego buen día",
    "Hermoso quedó con la calle",
    "Te animas a mandarme una foto del terreno entero",
    "Que se vea la esquina completa",
    "Muchas gracias y disculpa la molestia",
    "Diego cómo estás ? Para adquirir un terreno al no ser ciudadano brasilero , se puede adquirir con el cpf y la partida de nacimiento Uruguay ?",
    "Y masomenos para saber cuánto tendría que ser la entrega inicial para decirle",
    "Lo voy a ofrecer a mis conocidos",
  ];
  for (const t of reais) {
    it(`cala: ${t.slice(0, 48)}`, () => {
      expect(pareceEspanhol(t)).toBe(true);
    });
  }

  it("a pergunta de valor em espanhol também cala — era a que furava a trava", () => {
    // "cuánto" nunca casou com /\bquanto\b/: sem esta trava ela ia para a IA
    // em vez de bater na frase fixa do escritório.
    expect(pareceEspanhol("Hola, cuánto cuesta el terreno?")).toBe(true);
    expect(pareceEspanhol("¿Cuál es el precio?")).toBe(true);
  });
});

describe("o que o bot NÃO pode calar por engano", () => {
  const portugues = [
    // Portunhol de fronteira — mensagens reais de números +598.
    "Ti sabe me dizer que data irão entregar os terrenos?",
    "Outra pergunta já estão divididos?",
    "Tenho que levar as minhas filas para conhecer...",
    // Lead brasileiro comum.
    "Quanto custa o terreno?",
    "Oi não conheço",
    "Olá, vi seu anúncio sobre a entrada e parcela, como funciona?",
    "Bom dia, gostaria de saber mais",
    "Onde fica?",
    "Boa noite, ainda tem lote disponível?",
    "vcs atendem sábado?",
  ];
  for (const t of portugues) {
    it(`fala: ${t.slice(0, 48)}`, () => {
      expect(pareceEspanhol(t)).toBe(false);
    });
  }

  it("sem sinal nenhum, o bot fala", () => {
    // Na dúvida fala: o custo de calar é maior.
    expect(pareceEspanhol("")).toBe(false);
    expect(pareceEspanhol(undefined)).toBe(false);
    expect(pareceEspanhol(null)).toBe(false);
    expect(pareceEspanhol("ok")).toBe(false);
    expect(pareceEspanhol("👍")).toBe(false);
    expect(pareceEspanhol("2")).toBe(false);
  });

  it("misturou as duas? fala — a marca portuguesa manda", () => {
    expect(pareceEspanhol("Hola, quanto custa o terreno?")).toBe(false);
    expect(pareceEspanhol("Buenas, você atende sábado?")).toBe(false);
  });
});

describe("formulário do Meta: só conta o que a PESSOA escreveu", () => {
  // Mensagens reais de números +598 (90 dias). O cabeçalho é do lead; o resto
  // é o formulário da Young, em português. São 42 das 146 primeiras mensagens
  // de uruguaio, e 40 delas trazem "hola".
  const FORM_URUGUAIO =
    "¡Hola! Completé el formulario y me gustaría obtener más información sobre el negocio.\n\n" +
    "Qual é a sua renda familiar mensal aproximada?: 5 a 10 mil reais\n" +
    "Full name: Ana Paula Cuña Poggi\n" +
    "Qual o melhor horário para entrarmos em contato?: Entre 15h e 18h\n" +
    "Phone number: +59891069604\n" +
    "Quanto você pode pagar de entrada hoje?: Sem entrada";

  const FORM_BRASILEIRO =
    "Olá! Preenchi o formulário e gostaria de mais informações sobre o negócio.\n\n" +
    "Qual seu principal interesse?: Moradia\n" +
    "Full name: Marcos Silva\n" +
    "Quanto você pode pagar de entrada hoje?: Sem entrada";

  it("uruguaio que preencheu o formulário é espanhol", () => {
    expect(pareceEspanhol(FORM_URUGUAIO)).toBe(true);
  });

  it("brasileiro que preencheu o MESMO formulário continua português", () => {
    expect(pareceEspanhol(FORM_BRASILEIRO)).toBe(false);
  });

  it("sem formulário, nada é cortado", () => {
    expect(pareceEspanhol("Bom dia\nvi o anúncio de vocês")).toBe(false);
    expect(pareceEspanhol("Hola\nme interesa el terreno")).toBe(true);
  });

  it("formulário sem nada escrito antes: decide com o que tem", () => {
    const so = "Full name: Marcos Silva\nQuanto você pode pagar?: Sem entrada";
    expect(pareceEspanhol(so)).toBe(false);
  });
});

describe("a conversa inteira, não só a última linha", () => {
  it("o lead falou espanhol lá atrás e agora só disse ok: continua calado", () => {
    expect(
      conversaEmEspanhol("ok", [
        { de: "cliente", texto: "Hola, me interesa el terreno" },
        { de: "consultor", texto: "Oi!" },
      ]),
    ).toBe(true);
  });

  it("espanhol só na boca do consultor não conta", () => {
    // Imitar o consultor falando espanhol é o objetivo, não o sinal.
    expect(
      conversaEmEspanhol("Quanto custa?", [
        { de: "consultor", texto: "Hola, ¿cómo estás?" },
      ]),
    ).toBe(false);
  });

  it("conversa toda em português segue normal", () => {
    expect(
      conversaEmEspanhol("E a parcela?", [
        { de: "cliente", texto: "Bom dia, vi o anúncio" },
      ]),
    ).toBe(false);
  });

  it("sem histórico nenhum não quebra", () => {
    expect(conversaEmEspanhol("Hola")).toBe(true);
    expect(conversaEmEspanhol("Bom dia")).toBe(false);
  });
});
