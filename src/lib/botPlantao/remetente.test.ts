import { describe, it, expect } from "vitest";
import { ehRemetenteDeSistema, NOMES_DE_SISTEMA } from "./remetente";
import { PERSONAS, NO_AR } from "./abertura";
import { decidirSemIA } from "./n8nEntry";

/** Põe alguém no ar só durante o teste, e tira depois. */
function noArDurante<T>(chave: string, corpo: () => T): T {
  const faltava = !NO_AR.includes(chave);
  if (faltava) NO_AR.push(chave);
  try {
    return corpo();
  } finally {
    if (faltava) NO_AR.splice(NO_AR.indexOf(chave), 1);
  }
}

/**
 * A trava de remetente: nem tudo que escreve numa caixa de vendas é cliente.
 *
 * Os casos deste arquivo NÃO foram inventados: saíram de uma consulta de 30
 * dias nas seis caixas de vendas, em 10/12/2026, antes de alargar o bot.
 * Os nomes de cliente, esses sim, são inventados — dado de lead real não
 * entra em arquivo do repositório.
 */

/** 22h de quinta, 03/12/2026 (BRT = UTC-3). Fora do expediente. */
const NOITE = "2026-12-04T01:00:00Z";

describe("quem escreve e NÃO é cliente", () => {
  it.each([
    ["EvolutionAPI", "🚀 Conectado com sucesso!"],
    ["Young Marketing", "🔔 Novo lead — Erico Verissimo\nConsultor: Helen"],
    ["Financeiro - Young Empreendimentos", "Olá! 👋 Valores em atraso: Lote 257"],
    ["Comercial Livramento", "apagou porque?"],
    ["Comercial Cruz", "oi"],
    ["Comercial Young Bagé", "53999952387"],
    // Pessoa de dentro da casa, com "Young" no nome do WhatsApp. O nome e a
    // frase são inventados: dado de gente de verdade não entra no repositório.
    ["Marcia Pereira Young", "tudo certo por aí?"],
  ])("%s é remetente de sistema", (nome, texto) => {
    expect(ehRemetenteDeSistema(nome, texto)).toBe(true);
  });

  it("pega pelo nome mesmo sem o texto", () => {
    // O outbound puxa lead do funil: tem nome, não tem mensagem.
    expect(ehRemetenteDeSistema("EvolutionAPI", null)).toBe(true);
    expect(ehRemetenteDeSistema("Young Marketing", undefined)).toBe(true);
    expect(ehRemetenteDeSistema("Comercial Livramento", "")).toBe(true);
  });

  it("pega pelo texto mesmo se o robô trocar de nome", () => {
    // A rede de baixo: amanhã o EvolutionAPI pode se chamar outra coisa.
    expect(ehRemetenteDeSistema("Instancia 4", "🚀 Conectado com sucesso!")).toBe(true);
    expect(ehRemetenteDeSistema(null, "🔔 Novo lead — Morada da Coxilha")).toBe(true);
    expect(ehRemetenteDeSistema("", "Valores em atraso: Lote 12")).toBe(true);
  });

  it("não se perde com acento nem com caixa alta", () => {
    expect(ehRemetenteDeSistema("EVOLUTIONAPI", null)).toBe(true);
    expect(ehRemetenteDeSistema("young marketing", null)).toBe(true);
    expect(ehRemetenteDeSistema("COMERCIAL BAGÉ", null)).toBe(true);
    expect(ehRemetenteDeSistema("  Young Marketing  ", null)).toBe(true);
  });
});

describe("cliente de verdade NÃO é confundido com sistema", () => {
  it.each([
    ["Jeferson", "Vi o anúncio, queria saber mais"],
    ["Ana Paula", "Oi, qual o valor da entrada?"],
    ["Marcos Vinícius", "E mais a metragem do terreno"],
    ["Lucas", "Boa noite"],
    ["Rodrigo Comerciante", "trabalho no comércio aqui de Bagé"],
    ["Joana", "quero visitar sábado"],
    ["Diego", "pode me mandar a localização?"],
    ["Maria Youngblood", "tenho interesse nos lotes"],
  ])("%s é cliente", (nome, texto) => {
    expect(ehRemetenteDeSistema(nome, texto)).toBe(false);
  });

  it("sem nome e sem texto não acusa nada", () => {
    expect(ehRemetenteDeSistema(null, null)).toBe(false);
    expect(ehRemetenteDeSistema(undefined, undefined)).toBe(false);
    expect(ehRemetenteDeSistema("", "")).toBe(false);
  });

  it("'comercial' no meio da frase não é linha da Young", () => {
    // "Comercial X" é o COMEÇO do nome. No meio é só uma palavra.
    expect(ehRemetenteDeSistema("Paulo Comercial Silva", null)).toBe(false);
    expect(ehRemetenteDeSistema("Ana", "sou do comercial de uma loja")).toBe(false);
  });

  it("falar de lead novo no meio da conversa não cala o cliente", () => {
    // A marca é o começo da mensagem automática, não a palavra solta.
    expect(ehRemetenteDeSistema("Carlos", "vi que vocês têm novo lead ali")).toBe(false);
  });
});

describe("a trava não briga com as personas", () => {
  it("'Comercial Erico' é instância da Andreza, não nome de quem escreve", () => {
    // A persona da Andreza manda pela instância "Comercial Erico". A trava
    // lê o NOME DE QUEM ESCREVEU, que é outro campo — se um dia ela passar
    // a ler a instância, este teste cai e alguém vê.
    expect(PERSONAS.andreza.instancia).toBe("Comercial Erico");
    // O nome da instância, se fosse lido como remetente, cairia na trava:
    expect(ehRemetenteDeSistema(PERSONAS.andreza.instancia, null)).toBe(true);
    // ...e mesmo assim ela fala, porque a trava lê outro campo. A Andreza
    // está fora do ar desde 10/12, então o teste a põe no ar na hora: o que
    // ele guarda é a trava, não quem a Elen soltou.
    const d = noArDurante("andreza", () =>
      decidirSemIA({
        consultora: "andreza",
        telefone: "5553999112233",
        nomeCliente: "Jeferson",
        mensagemDoLead: "Vi o anúncio, queria saber mais",
        mensagensJaEnviadas: 0,
        agoraISO: NOITE,
      }),
    );
    expect(d.mensagens.length).toBeGreaterThan(0);
  });

  it("nenhum nome de persona cai na lista de sistema", () => {
    for (const p of Object.values(PERSONAS)) {
      expect(ehRemetenteDeSistema(p.nome, null), `${p.nome} virou sistema`).toBe(false);
    }
  });

  it("a lista de nomes de sistema não está vazia", () => {
    // Trava boba de propósito: lista vazia faria todos os outros testes
    // passarem pela rede do texto, e a do nome sumiria sem ninguém ver.
    expect(NOMES_DE_SISTEMA.length).toBeGreaterThanOrEqual(4);
    for (const n of NOMES_DE_SISTEMA) expect(n).toBe(n.toLowerCase());
  });
});
