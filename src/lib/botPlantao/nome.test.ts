import { describe, it, expect } from "vitest";
import { primeiroNome } from "./nome";
import { primeiraMensagem } from "./abertura";

describe("primeiro nome", () => {
  it("o caso que aconteceu: nome do WhatsApp com emoji", () => {
    // 11/12/2026, 07h13, caixa do Diego. O bot abriu com o nome inteiro,
    // emoji e tudo: "Bom dia Nanda Boeira 😎🌹🌞🌛, tudo bem?"
    expect(primeiroNome("Nanda Boeira 😎🌹🌞🌛")).toBe("Nanda");
  });

  it("emoji colado no nome também sai", () => {
    expect(primeiroNome("Nanda😎 Boeira")).toBe("Nanda");
  });

  it("sobrenome fica de fora", () => {
    expect(primeiroNome("Marlene Boeira da Rosa")).toBe("Marlene");
  });

  it("caixa alta vira nome de gente", () => {
    expect(primeiroNome("MARIA EDUARDA")).toBe("Maria");
  });

  it("acento se mantém", () => {
    expect(primeiroNome("Rômulo Teixeira")).toBe("Rômulo");
  });

  it("pula o que não é nome e pega o que é", () => {
    expect(primeiroNome("51 Fernanda")).toBe("Fernanda");
    expect(primeiroNome("Sr. Antônio")).toBe("Antônio");
  });

  it("nome curto de verdade continua valendo", () => {
    expect(primeiroNome("Ed Carvalho")).toBe("Ed");
  });

  it("sem nome utilizável, devolve nada — e o bot cumprimenta sem nome", () => {
    expect(primeiroNome("")).toBeUndefined();
    expect(primeiroNome(undefined)).toBeUndefined();
    expect(primeiroNome("5553999887766")).toBeUndefined();
    expect(primeiroNome("😎🌹🌞🌛")).toBeUndefined();
  });
});

describe("a abertura usa o primeiro nome", () => {
  const MANHA = new Date("2026-12-15T10:13:00Z"); // 07h13 BRT

  it("não repete o nome cru do WhatsApp", () => {
    const m = primeiraMensagem("Nanda Boeira 😎🌹🌞🌛", MANHA);
    expect(m).toContain("Nanda");
    expect(m).not.toContain("Boeira");
    expect(m).not.toContain("😎");
  });

  it("sem nome, cumprimenta sem nome nenhum (não sobra vírgula solta)", () => {
    const m = primeiraMensagem("😎🌹", MANHA);
    expect(m.split("\n")[0]).toMatch(/^Bom dia, tudo bem\?$/);
  });
});
