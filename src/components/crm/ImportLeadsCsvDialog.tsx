import { useEffect, useMemo, useRef, useState } from "react";
import { crmDb, supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from "@/hooks/use-toast";
import { Upload, AlertTriangle, CheckCircle2, FileText } from "lucide-react";

type Opt = { id: string; nome: string };
type UserOpt = { id: string; nome: string; email?: string };

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  users: UserOpt[];
  empreendimentos: Opt[];
  fontes: Opt[];
}

// Campos que a planilha pode trazer. Só "nome" é obrigatório.
const CAMPOS = [
  { key: "nome",           label: "Nome",          obrig: true },
  { key: "telefone",       label: "Telefone",      obrig: false },
  { key: "email",          label: "E-mail",        obrig: false },
  { key: "qualificacao",   label: "Qualificação",  obrig: false },
  { key: "empreendimento", label: "Empreendimento",obrig: false },
  { key: "fonte",          label: "Fonte",         obrig: false },
] as const;
type CampoKey = (typeof CAMPOS)[number]["key"];

// Nomes de coluna que mapeiam automaticamente pra cada campo.
const DETECTA: Record<CampoKey, string[]> = {
  nome:           ["nome", "cliente", "name", "nome do cliente", "nome cliente", "contato"],
  telefone:       ["telefone", "fone", "celular", "whatsapp", "whats", "phone", "tel", "numero", "número"],
  email:          ["email", "e-mail", "mail"],
  qualificacao:   ["qualificacao", "qualificação", "qualif", "temperatura"],
  empreendimento: ["empreendimento", "produto", "loteamento", "projeto"],
  fonte:          ["fonte", "origem", "source", "canal"],
};

const SEM_COLUNA = "__sem__";

const norm = (s: string) =>
  (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const digitos = (s: string) => (s ?? "").replace(/\D/g, "");
// Mesma chave de telefone do resto do sistema: últimos 8 dígitos (só vale pra número com 10+ dígitos).
const sufixo8 = (tel: string) => {
  const d = digitos(tel);
  return d.length >= 10 ? d.slice(-8) : "";
};
const qualifDe = (v: string, padrao: string) => {
  const n = norm(v);
  if (n.includes("quent")) return "quente";
  if (n.includes("morn")) return "morno";
  if (n.includes("fri")) return "frio";
  return padrao;
};

// Parser de CSV: trata aspas, delimitador (vírgula / ponto-e-vírgula / tab), BOM e CRLF.
function parseCSV(textoBruto: string): string[][] {
  const texto = textoBruto.replace(/^﻿/, "");
  const fimLinha1 = texto.indexOf("\n");
  const linha1 = texto.slice(0, fimLinha1 >= 0 ? fimLinha1 : texto.length);
  const conta = (s: string, c: string) => s.split(c).length - 1;
  const delim =
    conta(linha1, ";") > conta(linha1, ",") ? ";" :
    conta(linha1, "\t") > conta(linha1, ",") ? "\t" : ",";

  const linhas: string[][] = [];
  let linha: string[] = [];
  let campo = "";
  let aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"') {
        if (texto[i + 1] === '"') { campo += '"'; i++; } else aspas = false;
      } else campo += c;
    } else if (c === '"') {
      aspas = true;
    } else if (c === delim) {
      linha.push(campo); campo = "";
    } else if (c === "\n") {
      linha.push(campo); linhas.push(linha); linha = []; campo = "";
    } else if (c !== "\r") {
      campo += c;
    }
  }
  if (campo.length > 0 || linha.length > 0) { linha.push(campo); linhas.push(linha); }
  return linhas.filter((r) => r.some((x) => (x ?? "").trim() !== ""));
}

type Resumo = { inseridos: number; duplicados: number; erros: number } | null;

export function ImportLeadsCsvDialog({ open, onOpenChange, onSuccess, users, empreendimentos, fontes }: Props) {
  const { user } = useAuth();
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);

  const [nomeArquivo, setNomeArquivo] = useState("");
  const [cabecalho, setCabecalho] = useState<string[]>([]);
  const [linhas, setLinhas] = useState<string[][]>([]);
  const [mapa, setMapa] = useState<Record<CampoKey, number>>({
    nome: -1, telefone: -1, email: -1, qualificacao: -1, empreendimento: -1, fonte: -1,
  });

  // Opções da importação
  const [responsavel, setResponsavel] = useState<string>("sem_dono"); // sem_dono | eu | <userId>
  const [duplicados, setDuplicados] = useState<"pular" | "importar">("pular");
  const [empPadrao, setEmpPadrao] = useState<string>(SEM_COLUNA);
  const [fontePadrao, setFontePadrao] = useState<string>(SEM_COLUNA);
  const [qualifPadrao, setQualifPadrao] = useState<string>("frio");

  const [busy, setBusy] = useState(false);
  const [progresso, setProgresso] = useState<{ feito: number; total: number } | null>(null);
  const [resumo, setResumo] = useState<Resumo>(null);

  useEffect(() => {
    if (!open) {
      // limpa ao fechar
      setNomeArquivo(""); setCabecalho([]); setLinhas([]);
      setMapa({ nome: -1, telefone: -1, email: -1, qualificacao: -1, empreendimento: -1, fonte: -1 });
      setResponsavel("sem_dono"); setDuplicados("pular"); setEmpPadrao(SEM_COLUNA);
      setFontePadrao(SEM_COLUNA); setQualifPadrao("frio"); setBusy(false); setProgresso(null); setResumo(null);
    }
  }, [open]);

  function aoEscolherArquivo(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const linhasCsv = parseCSV(String(reader.result ?? ""));
      if (linhasCsv.length < 2) {
        toast({ title: "Planilha vazia", description: "O arquivo precisa ter o cabeçalho e ao menos uma linha.", variant: "destructive" });
        return;
      }
      const head = linhasCsv[0].map((h) => h.trim());
      const dados = linhasCsv.slice(1);
      // auto-detecta cada campo pelo nome da coluna
      const novoMapa: Record<CampoKey, number> = { nome: -1, telefone: -1, email: -1, qualificacao: -1, empreendimento: -1, fonte: -1 };
      (Object.keys(DETECTA) as CampoKey[]).forEach((campo) => {
        const idx = head.findIndex((h) => DETECTA[campo].includes(norm(h)));
        if (idx >= 0) novoMapa[campo] = idx;
      });
      setNomeArquivo(file.name);
      setCabecalho(head);
      setLinhas(dados);
      setMapa(novoMapa);
      setResumo(null);
    };
    reader.onerror = () => toast({ title: "Não consegui ler o arquivo", variant: "destructive" });
    reader.readAsText(file, "utf-8");
  }

  // Resolve empreendimento/fonte pelo NOME da planilha (normalizado).
  const empPorNome = useMemo(() => {
    const m = new Map<string, string>();
    empreendimentos.forEach((e) => m.set(norm(e.nome), e.id));
    return m;
  }, [empreendimentos]);
  const fontePorNome = useMemo(() => {
    const m = new Map<string, string>();
    fontes.forEach((f) => m.set(norm(f.nome), f.id));
    return m;
  }, [fontes]);

  // Linhas já mapeadas + classificação local (sem/para nome).
  const preparadas = useMemo(() => {
    if (!linhas.length || mapa.nome < 0) return [];
    const val = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
    return linhas.map((r) => {
      const nome = val(r, mapa.nome);
      const telefone = val(r, mapa.telefone);
      const email = val(r, mapa.email);
      const empNome = val(r, mapa.empreendimento);
      const fonteNome = val(r, mapa.fonte);
      const empId = (empNome && empPorNome.get(norm(empNome))) || (empPadrao !== SEM_COLUNA ? empPadrao : null);
      const fonteId = (fonteNome && fontePorNome.get(norm(fonteNome))) || (fontePadrao !== SEM_COLUNA ? fontePadrao : null);
      const qualificacao = qualifDe(val(r, mapa.qualificacao), qualifPadrao);
      return { nome, telefone, email, empId, fonteId, qualificacao, suf: sufixo8(telefone), emailL: norm(email) };
    });
  }, [linhas, mapa, empPorNome, fontePorNome, empPadrao, fontePadrao, qualifPadrao]);

  const semNome = preparadas.filter((p) => !p.nome).length;
  const comNome = preparadas.length - semNome;

  async function importar() {
    if (!user) return;
    if (mapa.nome < 0) {
      toast({ title: "Falta mapear o Nome", description: "Escolha qual coluna da planilha é o nome do cliente.", variant: "destructive" });
      return;
    }
    const validas = preparadas.filter((p) => p.nome);
    if (!validas.length) {
      toast({ title: "Nada para importar", description: "Nenhuma linha tem nome preenchido.", variant: "destructive" });
      return;
    }

    setBusy(true);
    setResumo(null);
    try {
      // 1) Quais já existem na base (por sufixo de telefone e por e-mail).
      const sufixos = Array.from(new Set(validas.map((p) => p.suf).filter(Boolean)));
      const emails = Array.from(new Set(validas.map((p) => p.emailL).filter(Boolean)));
      const { data: existe, error: errExiste } = await (supabase as any).rpc("crm_leads_existentes", {
        p_sufixos: sufixos.length ? sufixos : null,
        p_emails: emails.length ? emails : null,
      });
      if (errExiste) throw new Error(errExiste.message);
      const sufExist = new Set<string>(((existe?.sufixos as string[]) ?? []));
      const emailExist = new Set<string>(((existe?.emails as string[]) ?? []));

      // 2) Classifica (inclui dedupe DENTRO da própria planilha).
      const vistosSuf = new Set<string>();
      const vistosEmail = new Set<string>();
      const novos: typeof validas = [];
      let duplicadosCount = 0;
      for (const p of validas) {
        const dupBase = (p.suf && sufExist.has(p.suf)) || (p.emailL && emailExist.has(p.emailL));
        const dupArquivo = (p.suf && vistosSuf.has(p.suf)) || (p.emailL && vistosEmail.has(p.emailL));
        if (p.suf) vistosSuf.add(p.suf);
        if (p.emailL) vistosEmail.add(p.emailL);
        if (dupBase || dupArquivo) {
          duplicadosCount++;
          if (duplicados === "pular") continue;
        }
        novos.push(p);
      }

      const responsavel_id = responsavel === "sem_dono" ? null : responsavel === "eu" ? user.id : responsavel;

      // 3) Insere em lotes (o gatilho de telefone roda por linha; lote modesto).
      const LOTE = 50;
      let inseridos = 0;
      setProgresso({ feito: 0, total: novos.length });
      for (let i = 0; i < novos.length; i += LOTE) {
        const parte = novos.slice(i, i + LOTE);
        const deals = parte.map((p) => ({
          id: crypto.randomUUID(),
          cliente_nome: p.nome,
          cliente_email: p.email || null,
          qualificacao: p.qualificacao,
          fonte_id: p.fonteId,
          empreendimento_id: p.empId,
          responsavel_id,
        }));
        const { error: errDeals } = await crmDb.from("crm_deals").insert(deals as any);
        if (errDeals) throw new Error(errDeals.message);

        const phones = parte
          .map((p, k) => ({ p, id: deals[k].id }))
          .filter((x) => digitos(x.p.telefone).length >= 8)
          .map((x) => ({ deal_id: x.id, telefone: x.p.telefone, telefone_digitos: digitos(x.p.telefone) }));
        if (phones.length) {
          const { error: errPhones } = await crmDb.from("crm_deal_phones").insert(phones as any);
          if (errPhones) throw new Error(errPhones.message);
        }
        inseridos += parte.length;
        setProgresso({ feito: Math.min(inseridos, novos.length), total: novos.length });
      }

      setResumo({ inseridos, duplicados: duplicadosCount, erros: semNome });
      toast({ title: "Importação concluída", description: `${inseridos} lead(s) criado(s).` });
      onSuccess();
    } catch (e) {
      toast({ title: "Erro na importação", description: e instanceof Error ? e.message : "Tente novamente.", variant: "destructive" });
    } finally {
      setBusy(false);
      setProgresso(null);
    }
  }

  const grande = linhas.length > 500;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!busy) onOpenChange(v); }}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">Importar leads por CSV</DialogTitle>
          <DialogDescription>
            A planilha precisa ter uma linha de cabeçalho. Só o nome é obrigatório.
          </DialogDescription>
        </DialogHeader>

        {/* Resultado final */}
        {resumo ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg border bg-card p-4">
              <CheckCircle2 className="h-5 w-5 text-green-500 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold">Importação concluída</p>
                <p className="text-muted-foreground mt-1">
                  {resumo.inseridos} criado(s)
                  {resumo.duplicados > 0 && ` · ${resumo.duplicados} duplicado(s) ${duplicados === "pular" ? "pulado(s)" : "importado(s)"}`}
                  {resumo.erros > 0 && ` · ${resumo.erros} sem nome (ignorado(s))`}
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => onOpenChange(false)}>Fechar</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* 1. Arquivo */}
            <div>
              <input
                ref={inputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) aoEscolherArquivo(f); e.target.value = ""; }}
              />
              <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>
                <Upload className="h-4 w-4 mr-2" /> Escolher arquivo CSV
              </Button>
              {nomeArquivo && (
                <span className="ml-3 text-sm text-muted-foreground inline-flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5" /> {nomeArquivo} — {linhas.length} linha(s)
                </span>
              )}
            </div>

            {cabecalho.length > 0 && (
              <>
                {grande && (
                  <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-3 text-xs text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                    <span>
                      São {linhas.length} linhas. Importar muitos de uma vez é pesado (cada telefone reconecta
                      conversas antigas de WhatsApp) e, se houver automação que dispara em lead novo, ela roda pra todos.
                      Prefira importar em partes e fora do horário de pico.
                    </span>
                  </div>
                )}

                {/* 2. Mapeamento de colunas */}
                <div>
                  <Label className="text-sm font-semibold">De qual coluna vem cada campo?</Label>
                  <div className="grid grid-cols-2 gap-3 mt-2">
                    {CAMPOS.map((campo) => (
                      <div key={campo.key} className="space-y-1">
                        <Label className="text-xs text-muted-foreground">
                          {campo.label}{campo.obrig && <span className="text-destructive"> *</span>}
                        </Label>
                        <Select
                          value={mapa[campo.key] >= 0 ? String(mapa[campo.key]) : SEM_COLUNA}
                          onValueChange={(v) => setMapa((m) => ({ ...m, [campo.key]: v === SEM_COLUNA ? -1 : Number(v) }))}
                        >
                          <SelectTrigger className={campo.obrig && mapa[campo.key] < 0 ? "border-destructive" : ""}>
                            <SelectValue placeholder="— nenhuma —" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={SEM_COLUNA}>— nenhuma —</SelectItem>
                            {cabecalho.map((h, i) => <SelectItem key={i} value={String(i)}>{h || `Coluna ${i + 1}`}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. Opções */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Responsável dos leads</Label>
                    <Select value={responsavel} onValueChange={setResponsavel}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="sem_dono">Sem dono (distribuir depois)</SelectItem>
                        <SelectItem value="eu">Eu</SelectItem>
                        {users.map((u) => <SelectItem key={u.id} value={u.id}>{u.nome || u.email}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Qualificação (quando a planilha não trouxer)</Label>
                    <Select value={qualifPadrao} onValueChange={setQualifPadrao}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="frio">Frio</SelectItem>
                        <SelectItem value="morno">Morno</SelectItem>
                        <SelectItem value="quente">Quente</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Empreendimento padrão (opcional)</Label>
                    <Select value={empPadrao} onValueChange={setEmpPadrao}>
                      <SelectTrigger><SelectValue placeholder="— nenhum —" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={SEM_COLUNA}>— nenhum —</SelectItem>
                        {empreendimentos.map((e) => <SelectItem key={e.id} value={e.id}>{e.nome}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Fonte padrão (opcional)</Label>
                    <Select value={fontePadrao} onValueChange={setFontePadrao}>
                      <SelectTrigger><SelectValue placeholder="— nenhuma —" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={SEM_COLUNA}>— nenhuma —</SelectItem>
                        {fontes.map((f) => <SelectItem key={f.id} value={f.id}>{f.nome}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* 4. Duplicados */}
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">
                    Quando o telefone ou e-mail já existir na base
                  </Label>
                  <RadioGroup value={duplicados} onValueChange={(v) => setDuplicados(v as "pular" | "importar")} className="flex gap-6">
                    <div className="flex items-center gap-2">
                      <RadioGroupItem value="pular" id="dup-pular" />
                      <Label htmlFor="dup-pular" className="font-normal cursor-pointer">Pular (não importar)</Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <RadioGroupItem value="importar" id="dup-importar" />
                      <Label htmlFor="dup-importar" className="font-normal cursor-pointer">Importar mesmo assim</Label>
                    </div>
                  </RadioGroup>
                </div>

                {/* Prévia */}
                <div className="rounded-md border bg-muted/30 p-3 text-sm">
                  <p className="text-muted-foreground">
                    {comNome} linha(s) com nome
                    {semNome > 0 && <span className="text-amber-600 dark:text-amber-400"> · {semNome} sem nome (serão ignoradas)</span>}
                  </p>
                  {preparadas.slice(0, 4).map((p, i) => (
                    <p key={i} className="truncate text-xs text-muted-foreground mt-1">
                      {p.nome || <span className="text-destructive">(sem nome)</span>}
                      {p.telefone && ` · ${p.telefone}`}
                      {p.email && ` · ${p.email}`}
                    </p>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-muted-foreground">
                    {progresso ? `Importando ${progresso.feito}/${progresso.total}…` : ""}
                  </span>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>Cancelar</Button>
                    <Button type="button" onClick={importar} disabled={busy || mapa.nome < 0 || comNome === 0}>
                      {busy ? "Importando…" : `Importar ${comNome} lead(s)`}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
