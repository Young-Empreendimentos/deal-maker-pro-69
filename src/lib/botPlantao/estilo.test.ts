import { describe, it, expect } from "vitest";
import { validar, normalizar, resumirReprovas, MAX_CHARS } from "./estilo";

/**
 * Harness do validador de estilo.
 *
 * Regra do teste: mensagem REAL de consultora tem que PASSAR, e texto com cara
 * de IA tem que SER BARRADO. Se uma consultora de verdade reprova aqui, o
 * validador está errado — não a consultora.
 *
 * As mensagens reais abaixo vieram de crm.crm_atendimento_mensagens
 * (nomes de cliente trocados).
 */

const REAIS_QUE_DEVEM_PASSAR = [
  "Boa Tarde Marcia, tudo bem? Eu sou a Helen do bairro Érico Veríssimo 😁",
  "Certo, qual sua disponibilidade para realizar uma visita?",
  "Perfeito, posso te esperar aqui no nosso escritório qual horario?",
  "me chamo Luciane, do Morada da Coxilha, bairro planejado",
  "Boa tarde, tudo bem?",
  "Pode me responder a hora que ficar melhor",
  "Certo Ari, ótimo, qual dia posso agendar para te receber aqui no empreendimento ?",
  "Claro, Marcos. É importante vir conhecer o empreendimento, você tem disponibilidade para vir essa semana?",
  "Bom dia Jeferson, tudo bem?\nQue bom que gostou, para darmos continuidade como está a sua disponibilidade realizar uma visita?",
  "Bom dia, Jutta! Tudo bem?\nSou Andreza do bairro Érico Veríssimo.\nO motivo do meu contato é devido ao teu interesse em nosso empreendimento.",
  "Olá, Alexsandro! Como não tive retorno, vou encerrar o atendimento por enquanto.",
  "Gostaria de agendar uma visita para conhecer o loteamento?",
];

/** Texto com a cara exata do que a Elen não quer ver saindo. */
const TEXTO_DE_IA = {
  travessao:
    "Claro, posso te ajudar com isso — é só me dizer qual horário prefere.",
  longo:
    "Olá! Que ótimo saber do seu interesse no nosso empreendimento. Nós temos uma proposta muito interessante para você, com uma localização privilegiada em região de expansão, infraestrutura completa e toda a comodidade que a sua família merece.",
  dinheiro:
    "Temos entrada facilitada a partir de R$ 2.000,00 e parcelas de 400,00.",
  parcelas: "Conseguimos parcelar em até 180x sem juros para você.",
  fraseDeIa:
    "Entendo perfeitamente a sua preocupação. Fico feliz em poder ajudar!",
  comoAjudar: "Olá! Em que posso te ajudar hoje?",
  lista: "Temos estas opções:\n- Lote de esquina\n- Lote padrão",
  negrito: "O horário da **visita** pode ser pela manhã.",
  placeholder: "Bom dia, [nome do cliente]! Tudo bem?",
  link: "Dá uma olhada em www.youngempreendimentos.com.br",
  emojis: "Que bom!! 😁😁 Vai adorar conhecer 🏡✨",
  reserva: "Posso deixar esse lote reservado para você até amanhã.",
  simulacao: "Vou fazer uma simulação agora e já te mando.",
};

describe("mensagens reais das consultoras", () => {
  it.each(REAIS_QUE_DEVEM_PASSAR)("passa: %s", (msg) => {
    const r = validar([msg]);
    expect(resumirReprovas(r.reprovas)).toBe("ok");
    expect(r.ok).toBe(true);
  });

  it("a abertura mais longa cabe no limite", () => {
    const abertura = REAIS_QUE_DEVEM_PASSAR.find((m) => m.includes("Jutta"))!;
    expect(abertura.length).toBeLessThanOrEqual(MAX_CHARS);
  });

  it("aceita rajada de duas mensagens curtas, como elas fazem", () => {
    const r = validar([
      "Boa tarde, tudo bem?",
      "me chamo Luciane, do Morada da Coxilha, bairro planejado",
    ]);
    expect(r.ok).toBe(true);
  });
});

describe("texto com cara de IA é barrado", () => {
  it("barra travessão", () => {
    const r = validar([TEXTO_DE_IA.travessao]);
    expect(r.ok).toBe(false);
    expect(r.reprovas.map((x) => x.motivo)).toContain("travessao");
  });

  it("barra mensagem longa demais", () => {
    const r = validar([TEXTO_DE_IA.longo]);
    expect(r.ok).toBe(false);
    expect(r.reprovas.map((x) => x.motivo)).toContain("longa_demais");
  });

  it("barra valor em reais", () => {
    const r = validar([TEXTO_DE_IA.dinheiro]);
    expect(r.ok).toBe(false);
    expect(r.reprovas.map((x) => x.motivo)).toContain("dinheiro");
  });

  it("barra parcelamento", () => {
    const r = validar([TEXTO_DE_IA.parcelas]);
    expect(r.reprovas.map((x) => x.motivo)).toContain("dinheiro");
  });

  it("barra frase de IA", () => {
    const r = validar([TEXTO_DE_IA.fraseDeIa]);
    expect(r.reprovas.map((x) => x.motivo)).toContain("frase_de_ia");
  });

  it("barra 'em que posso ajudar'", () => {
    const r = validar([TEXTO_DE_IA.comoAjudar]);
    expect(r.reprovas.map((x) => x.motivo)).toContain("frase_de_ia");
  });

  it("barra lista", () => {
    const r = validar([TEXTO_DE_IA.lista]);
    expect(r.reprovas.map((x) => x.motivo)).toContain("marcacao");
  });

  it("barra negrito", () => {
    const r = validar([TEXTO_DE_IA.negrito]);
    expect(r.reprovas.map((x) => x.motivo)).toContain("marcacao");
  });

  it("barra placeholder que escapou do prompt", () => {
    const r = validar([TEXTO_DE_IA.placeholder]);
    expect(r.reprovas.map((x) => x.motivo)).toContain("placeholder");
  });

  it("barra link", () => {
    const r = validar([TEXTO_DE_IA.link]);
    expect(r.reprovas.map((x) => x.motivo)).toContain("link");
  });

  it("barra excesso de emoji", () => {
    const r = validar([TEXTO_DE_IA.emojis]);
    expect(r.reprovas.map((x) => x.motivo)).toContain("emoji_demais");
  });

  it("barra promessa de reserva", () => {
    const r = validar([TEXTO_DE_IA.reserva]);
    expect(r.reprovas.map((x) => x.motivo)).toContain("assunto_proibido");
  });

  it("barra promessa de simulação", () => {
    const r = validar([TEXTO_DE_IA.simulacao]);
    expect(r.reprovas.map((x) => x.motivo)).toContain("dinheiro");
  });

  it("barra rajada com mensagens demais", () => {
    const r = validar(["Oi!", "Tudo bem?", "Sou a Helen."]);
    expect(r.reprovas.map((x) => x.motivo)).toContain("mensagens_demais");
  });

  it("barra mensagem vazia", () => {
    expect(validar([""]).ok).toBe(false);
    expect(validar([]).ok).toBe(false);
  });
});

describe("normalizar", () => {
  it("limpa espaço e aspas curvas sem mudar o sentido", () => {
    expect(normalizar('  Oi,   "tudo bem"?  ')).toBe('Oi, "tudo bem"?');
  });

  it("não inventa conteúdo", () => {
    const t = "Bom dia, tudo bem?";
    expect(normalizar(t)).toBe(t);
  });
});
