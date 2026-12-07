import { useEffect, useState, useCallback, useMemo } from "react";
import { crmDb, comercialDb } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { useToast } from "@/hooks/use-toast";
import { Save, Search, ChevronsUpDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";

const INTERESSES = ["moradia", "investimento", "comércio", "presente ou doação"] as const;
const ESCOLARIDADES = ["Fundamental", "Médio", "Superior", "Pós-graduação", "Mestrado", "Doutorado"] as const;
const ESTADOS_CIVIS = ["Solteiro(a)", "Casado(a)", "Divorciado(a)", "Viúvo(a)", "União Estável"] as const;
const SEXOS = ["masculino", "feminino"] as const;
const TIPOS_RESIDENCIA = ["Própria quitada", "Alugada", "Própria financiada"] as const;
const RENDAS_FAMILIARES = [
  "Até 3 mil mensais",
  "3 a 5 mil mensais",
  "5 a 10 mil mensais",
  "10 a 15 mil mensais",
  "15 a 20 mil mensais",
  "Acima de 20 mil mensais",
] as const;
const FILHOS_OPTIONS = ["Nenhum", "1", "2", "3", "4 ou mais"] as const;
const INTERESSES_PESSOAIS = [
  "Animais de estimação", "Automóveis", "Casa e decoração", "Ciências/Tecnologia",
  "Cinema/Televisão/Jornalismo", "Educação/Cultura", "Esportes/Fitness/Saúde",
  "Finanças/Economia", "Gastronomia/Culinária", "Negócios/Empreendedorismo",
  "Política/Relações Públicas", "Viagens/Turismo",
] as const;
const FORMAS_PAGAMENTO = ["à vista", "financiado"] as const;

type DealProposalData = {
  empreendimento_id: string | null;
  numero_lote: string | null;
  preco_lote: number | null;
  forma_pagamento: string | null;
  link_contrato: string | null;
  versao_tabela: string | null;
  interesse: string | null;
  satisfacao_atendimento: number | null;
  satisfacao_produto: number | null;
  responsavel_venda_user_id: string | null;
  responsavel_venda_corretor_id: string | null;
  valor_entrada: number | null;
  data_nascimento: string | null;
  escolaridade: string | null;
  estado_civil: string | null;
  sexo: string | null;
  nacionalidade: string | null;
  cidade_cliente: string | null;
  logradouro: string | null;
  numero_logradouro: string | null;
  tipo_residencia: string | null;
  renda_familiar: string | null;
  filhos: string | null;
  interesses_pessoais: string[] | null;
};

type UserOption = { id: string; email: string; nome: string };
type ImobOption = { id: string; nome: string };
type TabelaPreco = { empreendimento: string; num_lote: string; data_preco: string; preco_av: number };

interface Props {
  dealId: string;
  initialData: DealProposalData;
  onSave: () => void;
}

export function DealProposalForm({ dealId, initialData, onSave }: Props) {
  const { toast } = useToast();
  const { isAdmin } = useAuth();
  const [form, setForm] = useState<DealProposalData>(initialData);
  const [saving, setSaving] = useState(false);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [imobiliarias, setImobiliarias] = useState<ImobOption[]>([]);
  const [respTypeLocal, setRespTypeLocal] = useState<"" | "usuario" | "imobiliaria">(
    initialData.responsavel_venda_corretor_id ? "imobiliaria" : initialData.responsavel_venda_user_id ? "usuario" : ""
  );

  // Tabela de preços state
  const [tabelaPrecos, setTabelaPrecos] = useState<TabelaPreco[]>([]);
  const [selectedEmpreendimento, setSelectedEmpreendimento] = useState<string>("");
  const [loteOpen, setLoteOpen] = useState(false);
  // Map id->nome dos empreendimentos do CRM (para casar com a coluna texto da tabela de preços)
  const [empNomeById, setEmpNomeById] = useState<Record<string, string>>({});

  // IBGE cities search
  const [cidadeSearch, setCidadeSearch] = useState(initialData.cidade_cliente || "");
  const [cidadeOptions, setCidadeOptions] = useState<string[]>([]);
  const [showCidades, setShowCidades] = useState(false);

  useEffect(() => {
    // Usuários internos = consultores cadastrados no CRM (crm_consultores).
    // O campo responsavel_venda_user_id é FK para crm_consultores.id.
    (async () => {
      const { data: ativos, error: errAtivos } = await crmDb
        .from("crm_consultores")
        .select("id, nome, ativo")
        .eq("ativo", true)
        .order("nome", { ascending: true });
      if (errAtivos) {
        console.error("[DealProposalForm] erro ao carregar consultores ativos:", errAtivos);
      }
      let list = ((ativos as any[]) ?? []).map((u) => ({ id: u.id, email: "", nome: u.nome }));

      // Garantir que o responsável já salvo apareça na lista, mesmo se estiver inativo
      const savedId = initialData.responsavel_venda_user_id;
      if (savedId && !list.some((u) => u.id === savedId)) {
        const { data: saved } = await crmDb
          .from("crm_consultores")
          .select("id, nome")
          .eq("id", savedId)
          .maybeSingle();
        if (saved) {
          list = [...list, { id: (saved as any).id, email: "", nome: `${(saved as any).nome} (inativo)` }];
          list.sort((a, b) => a.nome.localeCompare(b.nome));
        }
      }
      setUsers(list);
    })();
    // Migrado para comercial_corretores: a tabela imobiliarias foi descontinuada
    // no Pingolead. O id segue gravado em responsavel_venda_corretor_id.
    comercialDb
      .from("comercial_corretores")
      .select("id, nome, nome_exibicao")
      .eq("ativo", true)
      .order("nome_exibicao", { ascending: true, nullsFirst: false })
      .then(({ data }) => {
        const rows = (data ?? []) as { id: string; nome: string; nome_exibicao: string | null }[];
        setImobiliarias(rows.map((r) => ({ id: r.id, nome: r.nome_exibicao ?? r.nome })));
      });
    // Load all tabela precos (paginated to bypass 1000-row default limit).
    // IMPORTANTE: NÃO parar o loop quando uma página falha/volta vazia por erro —
    // os empreendimentos do fim (ex.: "Erico Verissimo 2", ~pág. 3) sumiam e o lote
    // "não constava". Tenta a MESMA página até 3x antes de desistir; se mesmo assim
    // falhar, avisa em vez de truncar a lista em silêncio.
    (async () => {
      const pageSize = 1000;
      let all: TabelaPreco[] = [];
      let page = 0;
      let falhou = false;
      while (true) {
        const from = page * pageSize;
        const to = from + pageSize - 1;
        let rows: TabelaPreco[] | null = null;
        for (let tentativa = 0; tentativa < 3; tentativa++) {
          const { data, error } = await comercialDb.from("comercial_tabela_precos")
            .select("empreendimento, num_lote, data_preco, preco_av")
            .not("empreendimento", "is", null)
            .not("num_lote", "is", null)
            .not("data_preco", "is", null)
            .not("preco_av", "is", null)
            .order("empreendimento")
            .order("num_lote")
            .order("data_preco", { ascending: false })
            .range(from, to);
          if (!error) { rows = (data as TabelaPreco[]) ?? []; break; }
          if (tentativa < 2) await new Promise((r) => setTimeout(r, 400 * (tentativa + 1)));
        }
        if (rows === null) { falhou = true; break; } // página falhou após 3 tentativas
        all = all.concat(rows);
        if (rows.length < pageSize) break;
        page++;
      }
      setTabelaPrecos(all);
      if (falhou) {
        toast({
          title: "Tabela de preços incompleta",
          description: "Não consegui carregar todos os lotes. Recarregue a página (Ctrl+F5) e tente de novo.",
          variant: "destructive",
        });
      }
    })();
    // Carrega mapa id->nome dos empreendimentos do CRM
    crmDb.from("crm_empreendimentos").select("id, nome").then(({ data }) => {
      const map: Record<string, string> = {};
      ((data as { id: string; nome: string }[]) ?? []).forEach((e) => { map[e.id] = e.nome; });
      setEmpNomeById(map);
    });
  }, []);

  const findTabelaEmpreendimento = useCallback((empId: string | null) => {
    if (!empId || !empNomeById[empId] || tabelaPrecos.length === 0) return null;
    const nome = empNomeById[empId].trim().toLowerCase();
    const normalize = (s: string) => s.trim().toLowerCase().replace(/\bii\b/g, "2").replace(/\biii\b/g, "3").replace(/\biv\b/g, "4");
    // Casa em ORDEM DE PRIORIDADE: exato → normalizado (II→2) → por aproximação (includes).
    // O "includes" só entra se não houver nome exato — senão "Erico Verissimo" (fase 1) e
    // "Erico Verissimo 2" (fase 2) se confundem (um é prefixo do outro) e trocam os lotes.
    const textos = Array.from(new Set(tabelaPrecos.map((t) => t.empreendimento)));
    return (
      textos.find((tn) => tn.trim().toLowerCase() === nome) ??
      textos.find((tn) => normalize(tn) === normalize(nome)) ??
      textos.find((tn) => { const t = tn.trim().toLowerCase(); return t.includes(nome) || nome.includes(t); }) ??
      null
    );
  }, [tabelaPrecos, empNomeById]);

  // Derive empreendimento on initial load
  useEffect(() => {
    if (selectedEmpreendimento || tabelaPrecos.length === 0) return;
    const found = findTabelaEmpreendimento(initialData.empreendimento_id);
    if (found) setSelectedEmpreendimento(found);
  }, [tabelaPrecos, empNomeById, initialData.empreendimento_id, selectedEmpreendimento, findTabelaEmpreendimento]);

  // Sync when empreendimento_id changes externally (e.g. saved in DealBasicEditor)
  useEffect(() => {
    if (initialData.empreendimento_id !== form.empreendimento_id) {
      setForm((f) => ({ ...f, empreendimento_id: initialData.empreendimento_id }));
    }
  }, [initialData.empreendimento_id]);

  useEffect(() => {
    if (tabelaPrecos.length === 0 || Object.keys(empNomeById).length === 0) return;
    const found = findTabelaEmpreendimento(form.empreendimento_id);
    if (found && found !== selectedEmpreendimento) setSelectedEmpreendimento(found);
  }, [form.empreendimento_id, findTabelaEmpreendimento]);

  // Derived lists
  const empreendimentos = useMemo(() => {
    const set = new Set(tabelaPrecos.map(t => t.empreendimento));
    return Array.from(set).sort();
  }, [tabelaPrecos]);

  const lotesDoEmpreendimento = useMemo(() => {
    if (!selectedEmpreendimento) return [];
    const set = new Set(tabelaPrecos.filter(t => t.empreendimento === selectedEmpreendimento).map(t => t.num_lote));
    return Array.from(set).sort((a, b) => {
      const na = parseInt(a), nb = parseInt(b);
      if (!isNaN(na) && !isNaN(nb)) return na - nb;
      return a.localeCompare(b);
    });
  }, [tabelaPrecos, selectedEmpreendimento]);

  const versoesTabela = useMemo(() => {
    if (!selectedEmpreendimento || !form.numero_lote) return [];
    return tabelaPrecos
      .filter(t => t.empreendimento === selectedEmpreendimento && t.num_lote === form.numero_lote)
      .map(t => t.data_preco)
      .filter((v, i, a) => a.indexOf(v) === i)
      .sort((a, b) => b.localeCompare(a)); // most recent first
  }, [tabelaPrecos, selectedEmpreendimento, form.numero_lote]);

  const searchCidades = useCallback(async (term: string) => {
    setCidadeSearch(term);
    if (term.length < 3) { setCidadeOptions([]); setShowCidades(false); return; }
    try {
      const res = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/municipios?orderBy=nome`);
      const data = await res.json();
      const filtered = (data as { nome: string; microrregiao: { mesorregiao: { UF: { sigla: string } } } }[])
        .filter((c) => c.nome.toLowerCase().includes(term.toLowerCase()))
        .slice(0, 20)
        .map((c) => `${c.nome} - ${c.microrregiao.mesorregiao.UF.sigla}`);
      setCidadeOptions(filtered);
      setShowCidades(true);
    } catch { setCidadeOptions([]); }
  }, []);

  const update = (key: keyof DealProposalData, value: any) => {
    setForm((f) => ({ ...f, [key]: value }));
  };

  // Mapa INVERSO (nome da tabela de preços → id do crm_empreendimentos), prioridade EXATO →
  // normalizado (II→2) → aproximação. Sem isso, "Erico Verissimo 2" casava por prefixo com a Fase 1.
  const idDoEmpreendimento = useCallback((nomeTabela: string): string | null => {
    if (!nomeTabela) return null;
    const alvo = nomeTabela.trim().toLowerCase();
    const normalize = (s: string) => s.trim().toLowerCase().replace(/\bii\b/g, "2").replace(/\biii\b/g, "3").replace(/\biv\b/g, "4");
    const ent = Object.entries(empNomeById);
    return (
      ent.find(([, n]) => n.trim().toLowerCase() === alvo)?.[0] ??
      ent.find(([, n]) => normalize(n) === normalize(alvo))?.[0] ??
      ent.find(([, n]) => { const x = n.trim().toLowerCase(); return x.includes(alvo) || alvo.includes(x); })?.[0] ??
      null
    );
  }, [empNomeById]);

  const handleEmpreendimentoChange = (emp: string) => {
    setSelectedEmpreendimento(emp);
    // Mantém o empreendimento do NEGÓCIO em sincronia com a tabela escolhida (salvo no handleSave).
    // Antes isso não existia → trocar pra "Erico Verissimo 2" na proposta não persistia e voltava pra Fase 1.
    update("empreendimento_id", emp ? idDoEmpreendimento(emp) : null);
    // Reset dependent fields
    update("numero_lote", null);
    update("versao_tabela", null);
    update("preco_lote", null);
  };

  const handleLoteChange = (lote: string) => {
    update("numero_lote", lote);
    update("versao_tabela", null);
    update("preco_lote", null);
    setLoteOpen(false);
  };

  const handleVersaoChange = (versao: string) => {
    update("versao_tabela", versao);
    // Auto-fill price
    const match = tabelaPrecos.find(
      t => t.empreendimento === selectedEmpreendimento && t.num_lote === form.numero_lote && t.data_preco === versao
    );
    if (match) {
      update("preco_lote", match.preco_av);
    }
  };

  const toggleInteresse = (item: string) => {
    const current = form.interesses_pessoais ?? [];
    const next = current.includes(item) ? current.filter((i) => i !== item) : [...current, item];
    update("interesses_pessoais", next);
  };

  const handleSave = async () => {
    setSaving(true);

    // Resolve nome do responsável para salvar como texto (usado pelo n8n)
    let responsavelNome: string | null = null;
    if (form.responsavel_venda_user_id) {
      const found = users.find((u) => u.id === form.responsavel_venda_user_id);
      if (found) responsavelNome = found.nome || found.email;
    } else if (form.responsavel_venda_corretor_id) {
      const found = imobiliarias.find((i) => i.id === form.responsavel_venda_corretor_id);
      if (found) responsavelNome = found.nome;
    }

    const { data: updated, error } = await crmDb.from("crm_deals").update({
      // Empreendimento da venda = a tabela escolhida no formulário (ex.: trocar p/ "Erico Verissimo 2").
      // Só grava quando há um id (evita zerar o empreendimento do negócio por engano).
      ...(form.empreendimento_id ? { empreendimento_id: form.empreendimento_id } : {}),
      numero_lote: form.numero_lote || null,
      preco_lote: form.preco_lote || null,
      forma_pagamento: form.forma_pagamento || null,
      link_contrato: form.link_contrato || null,
      versao_tabela: form.versao_tabela || null,
      interesse: form.interesse || null,
      satisfacao_atendimento: form.satisfacao_atendimento,
      satisfacao_produto: form.satisfacao_produto,
      responsavel_venda_user_id: form.responsavel_venda_user_id || null,
      responsavel_venda_corretor_id: form.responsavel_venda_corretor_id || null,
      responsavel_venda_original: responsavelNome,
      valor_entrada: form.valor_entrada || null,
      data_nascimento: form.data_nascimento || null,
      escolaridade: form.escolaridade || null,
      estado_civil: form.estado_civil || null,
      sexo: form.sexo || null,
      nacionalidade: form.nacionalidade || null,
      cidade_cliente: form.cidade_cliente || null,
      logradouro: form.logradouro || null,
      numero_logradouro: form.numero_logradouro || null,
      tipo_residencia: form.tipo_residencia || null,
      renda_familiar: form.renda_familiar || null,
      filhos: form.filhos || null,
      interesses_pessoais: form.interesses_pessoais ?? [],
    } as any).eq("id", dealId).select("id");

    if (error) {
      toast({ title: "Erro ao salvar", description: error.message, variant: "destructive" });
    } else if (!updated || updated.length === 0) {
      toast({
        title: "Sem permissão para salvar",
        description: "Você não tem permissão para editar este negócio. Verifique se é o responsável ou peça ao admin.",
        variant: "destructive",
      });
    } else {
      toast({ title: "Dados salvos com sucesso!" });
      onSave();
    }
    setSaving(false);
  };

  return (
    <Card>
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-semibold">Dados da Proposta</CardTitle>
        <Button size="sm" onClick={handleSave} disabled={saving}>
          <Save className="h-4 w-4 mr-1" /> {saving ? "Salvando..." : "Salvar"}
        </Button>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Lote & Pagamento */}
        <div className="space-y-4">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Lote e Pagamento</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Empreendimento (Tabela de Preços)</Label>
              <Select value={selectedEmpreendimento || "__none__"} onValueChange={(v) => handleEmpreendimentoChange(v === "__none__" ? "" : v)}>
                <SelectTrigger className="text-sm"><SelectValue placeholder="Selecione o empreendimento" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Selecione</SelectItem>
                  {empreendimentos.map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Número do Lote</Label>
              <Popover open={loteOpen} onOpenChange={setLoteOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" role="combobox" aria-expanded={loteOpen} className="w-full justify-between text-sm font-normal h-9" disabled={!selectedEmpreendimento}>
                    {form.numero_lote || "Selecione o lote"}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[250px] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Buscar lote..." />
                    <CommandList>
                      <CommandEmpty>Nenhum lote encontrado.</CommandEmpty>
                      <CommandGroup>
                        {lotesDoEmpreendimento.map((lote) => (
                          <CommandItem key={lote} value={lote} onSelect={() => handleLoteChange(lote)}>
                            <Check className={cn("mr-2 h-4 w-4", form.numero_lote === lote ? "opacity-100" : "opacity-0")} />
                            Lote {lote}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Versão da Tabela</Label>
              <Select
                value={form.versao_tabela || "__none__"}
                onValueChange={(v) => handleVersaoChange(v === "__none__" ? "" : v)}
                disabled={!form.numero_lote || versoesTabela.length === 0}
              >
                <SelectTrigger className="text-sm"><SelectValue placeholder="Selecione a versão" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Selecione</SelectItem>
                  {versoesTabela.map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Preço do Lote (R$)</Label>
              <Input type="number" step="0.01" value={form.preco_lote ?? ""} onChange={(e) => update("preco_lote", e.target.value ? parseFloat(e.target.value) : null)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Forma de Pagamento</Label>
              <Select value={form.forma_pagamento || "__none__"} onValueChange={(v) => update("forma_pagamento", v === "__none__" ? null : v)}>
                <SelectTrigger className="text-sm"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Selecione</SelectItem>
                  {FORMAS_PAGAMENTO.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Valor de Entrada (R$)</Label>
              <Input type="number" step="0.01" value={form.valor_entrada ?? ""} onChange={(e) => update("valor_entrada", e.target.value ? parseFloat(e.target.value) : null)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Link do Contrato</Label>
              <Input value={form.link_contrato ?? ""} onChange={(e) => update("link_contrato", e.target.value)} placeholder="https://drive.google.com/..." />
            </div>
          </div>
        </div>
        <div className="space-y-4">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Interesse e Satisfação</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Interesse</Label>
              <Select value={form.interesse ?? ""} onValueChange={(v) => update("interesse", v)}>
                <SelectTrigger className="text-sm"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {INTERESSES.map((i) => <SelectItem key={i} value={i} className="capitalize">{i}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Satisfação Atendimento: {form.satisfacao_atendimento ?? 0}</Label>
              <Slider value={[form.satisfacao_atendimento ?? 0]} onValueChange={([v]) => update("satisfacao_atendimento", v)} min={0} max={10} step={1} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Satisfação Produto: {form.satisfacao_produto ?? 0}</Label>
              <Slider value={[form.satisfacao_produto ?? 0]} onValueChange={([v]) => update("satisfacao_produto", v)} min={0} max={10} step={1} />
            </div>
          </div>
        </div>

        {/* Responsável pela Venda */}
        <div className="space-y-4">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Responsável pela Venda</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Tipo</Label>
              <Select value={respTypeLocal} onValueChange={(v) => {
                const tipo = v as "" | "usuario" | "imobiliaria";
                setRespTypeLocal(tipo);
                if (tipo === "usuario") { update("responsavel_venda_corretor_id", null); }
                else if (tipo === "imobiliaria") { update("responsavel_venda_user_id", null); }
              }}>
                <SelectTrigger className="text-sm"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="usuario">Usuário interno</SelectItem>
                  <SelectItem value="imobiliaria">Imobiliária / Corretor</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              {respTypeLocal === "usuario" ? (
                <>
                  <Label className="text-xs">Usuário</Label>
                  <Select value={form.responsavel_venda_user_id ?? ""} onValueChange={(v) => update("responsavel_venda_user_id", v)}>
                    <SelectTrigger className="text-sm"><SelectValue placeholder="Selecione o usuário" /></SelectTrigger>
                    <SelectContent>
                      {users.map((u) => <SelectItem key={u.id} value={u.id}>{u.nome || u.email}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </>
              ) : respTypeLocal === "imobiliaria" ? (
                <>
                  <Label className="text-xs">Imobiliária</Label>
                  <Select value={form.responsavel_venda_corretor_id ?? ""} onValueChange={(v) => update("responsavel_venda_corretor_id", v)}>
                    <SelectTrigger className="text-sm"><SelectValue placeholder="Selecione a imobiliária" /></SelectTrigger>
                    <SelectContent>
                      {imobiliarias.map((i) => <SelectItem key={i.id} value={i.id}>{i.nome}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </>
              ) : (
                <>
                  <Label className="text-xs">Selecione o tipo primeiro</Label>
                  <Input disabled placeholder="—" />
                </>
              )}
            </div>
          </div>
        </div>

        {/* Dados Pessoais */}
        <div className="space-y-4">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Dados Pessoais do Cliente</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Data de Nascimento</Label>
              <Input type="date" value={form.data_nascimento ?? ""} onChange={(e) => update("data_nascimento", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Sexo</Label>
              <Select value={form.sexo ?? ""} onValueChange={(v) => update("sexo", v)}>
                <SelectTrigger className="text-sm"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {SEXOS.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Nacionalidade</Label>
              <Input value={form.nacionalidade ?? ""} onChange={(e) => update("nacionalidade", e.target.value)} placeholder="Brasileira" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Escolaridade</Label>
              <Select value={form.escolaridade ?? ""} onValueChange={(v) => update("escolaridade", v)}>
                <SelectTrigger className="text-sm"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {ESCOLARIDADES.map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Estado Civil</Label>
              <Select value={form.estado_civil ?? ""} onValueChange={(v) => update("estado_civil", v)}>
                <SelectTrigger className="text-sm"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {ESTADOS_CIVIS.map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Filhos</Label>
              <Select value={form.filhos ?? ""} onValueChange={(v) => update("filhos", v)}>
                <SelectTrigger className="text-sm"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {FILHOS_OPTIONS.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Renda Familiar</Label>
              <Select value={form.renda_familiar ?? ""} onValueChange={(v) => update("renda_familiar", v)}>
                <SelectTrigger className="text-sm"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {RENDAS_FAMILIARES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Tipo de Residência</Label>
              <Select value={form.tipo_residencia ?? ""} onValueChange={(v) => update("tipo_residencia", v)}>
                <SelectTrigger className="text-sm"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {TIPOS_RESIDENCIA.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {/* Endereço */}
        <div className="space-y-4">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Endereço</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1.5 relative">
              <Label className="text-xs">Cidade (IBGE)</Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-8"
                  value={cidadeSearch}
                  onChange={(e) => searchCidades(e.target.value)}
                  onFocus={() => cidadeOptions.length > 0 && setShowCidades(true)}
                  onBlur={() => setTimeout(() => setShowCidades(false), 200)}
                  placeholder="Buscar cidade..."
                />
              </div>
              {showCidades && cidadeOptions.length > 0 && (
                <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-popover border rounded-md shadow-md max-h-48 overflow-y-auto">
                  {cidadeOptions.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className="w-full text-left px-3 py-2 text-sm hover:bg-accent hover:text-accent-foreground transition-colors"
                      onMouseDown={() => {
                        update("cidade_cliente", c);
                        setCidadeSearch(c);
                        setShowCidades(false);
                      }}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Logradouro</Label>
              <Input value={form.logradouro ?? ""} onChange={(e) => update("logradouro", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Número</Label>
              <Input value={form.numero_logradouro ?? ""} onChange={(e) => update("numero_logradouro", e.target.value)} />
            </div>
          </div>
        </div>

        {/* Interesses Pessoais */}
        <div className="space-y-4">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Interesses Pessoais</h4>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {INTERESSES_PESSOAIS.map((item) => (
              <label key={item} className="flex items-center gap-2 text-sm cursor-pointer p-2 rounded-md hover:bg-muted transition-colors">
                <Checkbox
                  checked={(form.interesses_pessoais ?? []).includes(item)}
                  onCheckedChange={() => toggleInteresse(item)}
                />
                {item}
              </label>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/** Check if all proposal fields are filled for marking as sold */
export function isProposalComplete(deal: any): { complete: boolean; missing: string[] } {
  const required: { key: string; label: string }[] = [
    { key: "numero_lote", label: "Número do Lote" },
    { key: "preco_lote", label: "Preço do Lote" },
    { key: "forma_pagamento", label: "Forma de Pagamento" },
    { key: "link_contrato", label: "Link do Contrato" },
    { key: "interesse", label: "Interesse" },
    { key: "satisfacao_atendimento", label: "Satisfação Atendimento" },
    { key: "satisfacao_produto", label: "Satisfação Produto" },
    { key: "valor_entrada", label: "Valor de Entrada" },
    { key: "data_nascimento", label: "Data de Nascimento" },
    { key: "escolaridade", label: "Escolaridade" },
    { key: "estado_civil", label: "Estado Civil" },
    { key: "sexo", label: "Sexo" },
    { key: "nacionalidade", label: "Nacionalidade" },
    { key: "cidade_cliente", label: "Cidade" },
    { key: "logradouro", label: "Logradouro" },
    { key: "numero_logradouro", label: "Número do Logradouro" },
    { key: "tipo_residencia", label: "Tipo de Residência" },
    { key: "renda_familiar", label: "Renda Familiar" },
    { key: "filhos", label: "Filhos" },
  ];

  const missing: string[] = [];
  for (const { key, label } of required) {
    const val = deal[key];
    if (val === null || val === undefined || val === "" || (typeof val === "number" && isNaN(val))) {
      missing.push(label);
    }
  }

  // Need at least one responsavel_venda
  if (!deal.responsavel_venda_user_id && !deal.responsavel_venda_corretor_id) {
    missing.push("Responsável pela Venda");
  }

  // interesses_pessoais should have at least one
  if (!deal.interesses_pessoais || deal.interesses_pessoais.length === 0) {
    missing.push("Interesses Pessoais");
  }

  return { complete: missing.length === 0, missing };
}
