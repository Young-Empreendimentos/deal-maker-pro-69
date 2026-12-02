import { useEffect, useState, useMemo, useRef } from "react";
import { supabase, crmDb } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate, Link } from "react-router-dom";
import { AppLayout } from "@/components/crm/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, LayoutGrid, Table as TableIcon, Filter, X, ArrowUpDown, ChevronDown, ChevronRight, TrendingDown, Clock, AlertTriangle, Upload } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { isTaskOverdue } from "@/lib/taskOverdue";
import { fetchAllPaged } from "@/lib/supabasePagination";
import { DealFormDialog } from "@/components/crm/DealFormDialog";
import { ImportLeadsCsvDialog } from "@/components/crm/ImportLeadsCsvDialog";
import { MultiSelectFilter } from "@/components/crm/MultiSelectFilter";
import { DateRangeFilter, type DateRange } from "@/components/crm/DateRangeFilter";
import { DragDropContext, Droppable, Draggable, DropResult } from "@hello-pangea/dnd";
import { useToast } from "@/hooks/use-toast";
import { Checkbox } from "@/components/ui/checkbox";
import { BulkActionsBar } from "@/components/crm/BulkActionsBar";

export const KANBAN_COLUMNS = [
  { value: "lead_recebido", label: "Lead Recebido" },
  { value: "contato_feito", label: "Contato Feito" },
  { value: "visita_agendada", label: "Visita Agendada" },
  { value: "visita_realizada", label: "Visita Realizada" },
  { value: "ficha_assinada", label: "Ficha Assinada" },
  { value: "proposta_recebida", label: "Proposta Recebida" },
  // Etapa MÁXIMA do consultor (01/10/2026): daqui só o FINANCEIRO (Laís) leva pra Vendido, depois de
  // lançar o contrato no Sienge — a data da venda passa a ser a do contrato. Entrar aqui avisa a Laís (gatilho n8n).
  { value: "sinal_pago_contrato_assinado", label: "Sinal pago e contrato assinado" },
] as const;

export const QUAL_COLORS: Record<string, string> = {
  frio: "bg-[hsl(var(--qual-frio))] text-white",
  morno: "bg-[hsl(var(--qual-morno))] text-white",
  quente: "bg-[hsl(var(--qual-quente))] text-white",
};

export type Deal = {
  id: string;
  cliente_nome: string;
  cliente_email: string | null;
  qualificacao: string;
  status: string;
  responsavel_id: string;
  created_at: string;
  updated_at: string;
  empreendimento_id: string | null;
  fonte_id: string | null;
  ordem_kanban: number;
  interesse: string | null;
  preco_lote: number | null;
  data_vendido: string | null;
  data_perdido: string | null;
  motivo_perda_id: string | null;
};

type Empreendimento = { id: string; nome: string; cidade: string };
type FonteLead = { id: string; nome: string };
type PendingTask = { deal_id: string; data_vencimento: string | null; hora_vencimento: string | null; concluida: boolean };
type UserOption = { id: string; email: string; nome: string };

const STATUS_FILTER_OPTIONS = [
  { value: "em_andamento", label: "Em andamento" },
  { value: "vendido", label: "Vendido" },
  { value: "perdido", label: "Perdido" },
];

const INTERESSE_OPTIONS = [
  { value: "moradia", label: "Moradia" },
  { value: "investimento", label: "Investimento" },
  { value: "comércio", label: "Comércio" },
  { value: "presente ou doação", label: "Presente ou doação" },
];

const FUNNEL_STAGE_COLORS = [
  { bar: "bg-violet-500",  light: "bg-violet-50  dark:bg-violet-950/30", border: "border-violet-200 dark:border-violet-800",  text: "text-violet-700 dark:text-violet-300" },
  { bar: "bg-indigo-500",  light: "bg-indigo-50  dark:bg-indigo-950/30", border: "border-indigo-200 dark:border-indigo-800",  text: "text-indigo-700 dark:text-indigo-300" },
  { bar: "bg-blue-500",    light: "bg-blue-50    dark:bg-blue-950/30",   border: "border-blue-200   dark:border-blue-800",    text: "text-blue-700   dark:text-blue-300" },
  { bar: "bg-cyan-500",    light: "bg-cyan-50    dark:bg-cyan-950/30",   border: "border-cyan-200   dark:border-cyan-800",    text: "text-cyan-700   dark:text-cyan-300" },
  { bar: "bg-teal-500",    light: "bg-teal-50    dark:bg-teal-950/30",   border: "border-teal-200   dark:border-teal-800",    text: "text-teal-700   dark:text-teal-300" },
  { bar: "bg-emerald-500", light: "bg-emerald-50 dark:bg-emerald-950/30",border: "border-emerald-200 dark:border-emerald-800", text: "text-emerald-700 dark:text-emerald-300" },
];

const PRECO_FAIXAS = [
  { value: "0-100000", label: "Até R$ 100 mil" },
  { value: "100000-200000", label: "R$ 100 - 200 mil" },
  { value: "200000-500000", label: "R$ 200 - 500 mil" },
  { value: "500000-99999999", label: "Acima de R$ 500 mil" },
];

const DEAL_LIST_COLUMNS = "id, cliente_nome, cliente_email, qualificacao, status, responsavel_id, created_at, updated_at, empreendimento_id, fonte_id, ordem_kanban, interesse, preco_lote, data_vendido, data_perdido, motivo_perda_id";

const LAST_90_DAYS_RANGE = (): DateRange => {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 90);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { from: fmt(from), to: fmt(to) };
};

// Intervalo do mês corrente (padrão do filtro "Data de Criação")
const CURRENT_MONTH_RANGE = (): DateRange => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth(); // 0-based
  const mm = String(m + 1).padStart(2, "0");
  const lastDay = new Date(y, m + 1, 0).getDate();
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(lastDay).padStart(2, "0")}` };
};

// Opções do filtro por Etapa = as colunas do kanban (status "em andamento")
const ETAPA_OPTIONS = KANBAN_COLUMNS.map((c) => ({ value: c.value as string, label: c.label }));

// Filtro por situação de tarefas da negociação
const TAREFA_OPTIONS = [
  { value: "sem_tarefa", label: "Sem tarefa (atenção)" },
  { value: "pendente",   label: "Com tarefa pendente" },
  { value: "atrasada",   label: "Com tarefa atrasada" },
];

const CAROLINE_BORTOLUZZI_ID = "61aaeca9-f853-47af-836d-56e2f8ae6542";

// Persistência dos filtros/visão entre navegações (sessão do navegador):
// ao abrir uma negociação e voltar para a lista, os filtros continuam.
const FILTERS_STORAGE_KEY = "pingolead:negociacoes:filtros:v4";
type PersistedState = {
  view?: "kanban" | "table" | "funil";
  sortBy?: "created_at" | "cliente_nome" | "qualificacao" | "updated_at";
  sortDir?: "asc" | "desc";
  showFilters?: boolean;
  fStatusGroup?: string[]; fEtapa?: string[]; fTarefa?: string[]; fConsultor?: string[];
  fEmpreendimento?: string[]; fFonte?: string[]; fInteresse?: string[]; fPreco?: string[];
  fMotivoPerda?: string[];
  fDateCriacao?: DateRange; fDateContato?: DateRange; fDateVenda?: DateRange; fDatePerda?: DateRange;
};
function loadPersistedState(): PersistedState {
  try {
    const raw = sessionStorage.getItem(FILTERS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PersistedState) : {};
  } catch { return {}; }
}

export default function Negociacoes() {
  const { user, isAdmin, veTodosLeads, isRecuperacao, isGestor } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const fetchSeq = useRef(0);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [openStages, setOpenStages] = useState<Set<string>>(new Set());
  const [showForm, setShowForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [loading, setLoading] = useState(true);

  // Estado persistido (filtros/visão) — restaurado ao voltar de uma negociação
  const [persisted] = useState<PersistedState>(loadPersistedState);

  const [view, setView] = useState<"kanban" | "table" | "funil">(persisted.view ?? "kanban");
  const [showFilters, setShowFilters] = useState(persisted.showFilters ?? false);

  // Filter data
  const [empreendimentos, setEmpreendimentos] = useState<Empreendimento[]>([]);
  const [fontes, setFontes] = useState<FonteLead[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [motivosPerda, setMotivosPerda] = useState<{ id: string; nome: string }[]>([]);

  // Multi-select filter state (inicializa do persistido, com defaults)
  const [fStatusGroup, setFStatusGroup] = useState<string[]>(persisted.fStatusGroup?.length ? persisted.fStatusGroup : ["em_andamento"]);
  const [fEtapa, setFEtapa] = useState<string[]>(persisted.fEtapa ?? []);
  const [fTarefa, setFTarefa] = useState<string[]>(persisted.fTarefa ?? []);
  const [fConsultor, setFConsultor] = useState<string[]>(
    persisted.fConsultor ?? (user?.id === CAROLINE_BORTOLUZZI_ID ? [CAROLINE_BORTOLUZZI_ID] : [])
  );
  const [fEmpreendimento, setFEmpreendimento] = useState<string[]>(persisted.fEmpreendimento ?? []);
  const [fFonte, setFFonte] = useState<string[]>(persisted.fFonte ?? []);
  const [fInteresse, setFInteresse] = useState<string[]>(persisted.fInteresse ?? []);
  const [fPreco, setFPreco] = useState<string[]>(persisted.fPreco ?? []);
  const [fMotivoPerda, setFMotivoPerda] = useState<string[]>(persisted.fMotivoPerda ?? []);

  const EMPTY_RANGE: DateRange = { from: "", to: "" };
  const [fDateCriacao,  setFDateCriacao]  = useState<DateRange>(persisted.fDateCriacao ?? CURRENT_MONTH_RANGE());
  const [fDateContato,  setFDateContato]  = useState<DateRange>(persisted.fDateContato ?? EMPTY_RANGE);
  const [fDateVenda,    setFDateVenda]    = useState<DateRange>(persisted.fDateVenda ?? EMPTY_RANGE);
  const [fDatePerda,    setFDatePerda]    = useState<DateRange>(persisted.fDatePerda ?? EMPTY_RANGE);

  // Quando o usuário seleciona "Perdido" e não há período definido,
  // preenchemos automaticamente com os últimos 90 dias para evitar carregar 21k+ registros.
  useEffect(() => {
    const apenasPerdido = fStatusGroup.length === 1 && fStatusGroup[0] === "perdido";
    if (apenasPerdido && !fDatePerda.from && !fDatePerda.to) {
      setFDatePerda(LAST_90_DAYS_RANGE());
      toast({
        title: "Filtro de período aplicado",
        description: "Mostrando perdidos dos últimos 90 dias. Ajuste em 'Data de perda' se quiser outro intervalo.",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fStatusGroup]);

  const [sortBy, setSortBy] = useState<"created_at" | "cliente_nome" | "qualificacao" | "updated_at">(persisted.sortBy ?? "created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">(persisted.sortDir ?? "desc");

  // Salva filtros/visão na sessão para sobreviver à navegação (abrir negociação e voltar)
  useEffect(() => {
    try {
      sessionStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify({
        view, sortBy, sortDir, showFilters,
        fStatusGroup, fEtapa, fTarefa, fConsultor, fEmpreendimento, fFonte, fInteresse, fPreco, fMotivoPerda,
        fDateCriacao, fDateContato, fDateVenda, fDatePerda,
      } as PersistedState));
    } catch { /* ignora quota/serialização */ }
  }, [view, sortBy, sortDir, showFilters, fStatusGroup, fEtapa, fTarefa, fConsultor, fEmpreendimento, fFonte, fInteresse, fPreco, fMotivoPerda, fDateCriacao, fDateContato, fDateVenda, fDatePerda]);

  // Tarefas pendentes por negociação → alimenta o filtro e a tag de tarefas
  const [pendingTasks, setPendingTasks] = useState<PendingTask[]>([]);
  useEffect(() => {
    fetchAllPaged<PendingTask>((from, to) =>
      crmDb.from("crm_tasks").select("deal_id, data_vencimento, hora_vencimento, concluida")
        .eq("concluida", false).is("deleted_at", null).range(from, to)
    ).then(setPendingTasks).catch(() => setPendingTasks([]));
  }, []);

  const taskStateByDeal = useMemo(() => {
    const m = new Map<string, { pending: boolean; overdue: boolean }>();
    for (const t of pendingTasks) {
      const cur = m.get(t.deal_id) ?? { pending: false, overdue: false };
      cur.pending = true;
      if (isTaskOverdue(t)) cur.overdue = true;
      m.set(t.deal_id, cur);
    }
    return m;
  }, [pendingTasks]);

  const dealTaskState = (dealId: string): "atrasada" | "pendente" | "sem_tarefa" => {
    const st = taskStateByDeal.get(dealId);
    if (!st || !st.pending) return "sem_tarefa";
    return st.overdue ? "atrasada" : "pendente";
  };

  const taskTag = (dealId: string) => {
    const st = dealTaskState(dealId);
    if (st === "atrasada")
      return <span title="Tarefa atrasada" className="inline-flex shrink-0"><Clock className="h-3.5 w-3.5 text-red-500" /></span>;
    if (st === "sem_tarefa")
      return <span title="Sem tarefa (atenção)" className="inline-flex shrink-0"><AlertTriangle className="h-3.5 w-3.5 text-amber-500" /></span>;
    return <span title="Tarefa em dia" className="inline-flex shrink-0"><Clock className="h-3.5 w-3.5 text-green-500" /></span>;
  };

  // Tag "Novo": negócio criado há menos de 2 dias
  const novoTag = (createdAt: string) =>
    (Date.now() - new Date(createdAt).getTime()) < 2 * 24 * 60 * 60 * 1000
      ? <Badge className="text-[9px] px-1.5 py-0 h-4 leading-none border-0 bg-emerald-500 hover:bg-emerald-500 text-white">Novo</Badge>
      : null;

  // Seleção em massa (apenas admin, tabela)
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const toggleSel = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const hasDateFilter = (r: DateRange) => r.from !== "" || r.to !== "";
  const hasFilters = fEtapa.length > 0 || fTarefa.length > 0 || fConsultor.length > 0 || fEmpreendimento.length > 0 || fFonte.length > 0 || fInteresse.length > 0 || fPreco.length > 0 || fMotivoPerda.length > 0
    || hasDateFilter(fDateCriacao) || hasDateFilter(fDateContato) || hasDateFilter(fDateVenda) || hasDateFilter(fDatePerda);

  const handleStatusChange = (next: string[]) => {
    const estavaSomenteEmAndamento = fStatusGroup.length === 1 && fStatusGroup[0] === "em_andamento";
    const selecionouFinalizado = next.includes("perdido") || next.includes("vendido");
    setFStatusGroup(estavaSomenteEmAndamento && selecionouFinalizado ? next.filter((s) => s !== "em_andamento") : next);
  };

  const fetchDeals = async () => {
    const seq = ++fetchSeq.current;
    setLoading(true);
    try {

    // Determinar quais status buscar no servidor baseado no filtro
    const statusesToFetch: string[] = [];
    // Se "Sem dono" estiver selecionado, buscamos todos os status para que esses
    // registros apareçam independente do filtro de Status escolhido.
    const querSemDono = fConsultor.includes("__sem_dono__");
    if (querSemDono || fStatusGroup.length === 0 || fStatusGroup.includes("em_andamento")) {
      statusesToFetch.push(...KANBAN_COLUMNS.map((c) => c.value));
    }
    if (querSemDono || fStatusGroup.length === 0 || fStatusGroup.includes("vendido")) {
      statusesToFetch.push("vendido");
    }
    if (querSemDono || fStatusGroup.length === 0 || fStatusGroup.includes("perdido")) {
      statusesToFetch.push("perdido");
    }
    // Motivo da perda só existe em perdidos — garante que eles venham mesmo com outro Status.
    if (fMotivoPerda.length > 0 && !statusesToFetch.includes("perdido")) {
      statusesToFetch.push("perdido");
    }

    const apenasPerdido = fStatusGroup.length === 1 && fStatusGroup[0] === "perdido";
    const effectiveDatePerda = apenasPerdido && !fDatePerda.from && !fDatePerda.to
      ? LAST_90_DAYS_RANGE()
      : fDatePerda;

    // Buscar com paginação mas já filtrado no servidor
    let allDeals: Deal[] = [];
    let from = 0;
    const pageSize = 1000;
    let hasMore = true;

    while (hasMore) {
      let query = crmDb.from("crm_deals").select(DEAL_LIST_COLUMNS)
        .in("status", statusesToFetch as any)
        .order("created_at", { ascending: false })
        .range(from, from + pageSize - 1);
      if (!veTodosLeads && user) {
        // recuperacao: vê os próprios leads + os PERDIDOS de todos (o RLS libera; aqui replicamos o escopo).
        // Nos status ativos continua só os próprios; a condição status=perdido traz os perdidos de qualquer dono.
        if (isRecuperacao) query = query.or(`responsavel_id.eq.${user.id},status.eq.perdido`);
        else query = query.eq("responsavel_id", user.id);
      }
      if (veTodosLeads && fConsultor.length > 0) {
        const semDono = fConsultor.includes("__sem_dono__");
        const outras = fConsultor.filter((v) => v !== "__sem_dono__");
        if (semDono && outras.length > 0) query = query.or(`responsavel_id.is.null,responsavel_id.in.(${outras.join(",")})`);
        else if (semDono) query = query.is("responsavel_id", null);
        else query = query.in("responsavel_id", outras);
      }
      if (fEmpreendimento.length > 0) query = query.in("empreendimento_id", fEmpreendimento);
      if (fFonte.length > 0) query = query.in("fonte_id", fFonte);
      if (fMotivoPerda.length > 0) query = query.in("motivo_perda_id", fMotivoPerda);
      if (fInteresse.length > 0) {
        const interesses = new Set(fInteresse);
        if (interesses.has("presente ou doação")) {
          interesses.add("presente");
          interesses.add("doação");
        }
        query = query.in("interesse", Array.from(interesses));
      }
      if (fPreco.length > 0) {
        const ors = fPreco.map((faixa) => {
          const [min, max] = faixa.split("-").map(Number);
          return `and(preco_lote.gte.${min},preco_lote.lte.${max})`;
        });
        query = query.or(ors.join(","));
      }
      if (fDateCriacao.from) query = query.gte("created_at", fDateCriacao.from + "T00:00:00-03:00");
      if (fDateCriacao.to) query = query.lte("created_at", fDateCriacao.to + "T23:59:59-03:00");
      if (fDateContato.from) query = query.gte("updated_at", fDateContato.from + "T00:00:00-03:00");
      if (fDateContato.to) query = query.lte("updated_at", fDateContato.to + "T23:59:59-03:00");
      if (hasDateFilter(effectiveDatePerda)) {
        query = query.eq("status", "perdido");
        if (effectiveDatePerda.from) query = query.gte("data_perdido", effectiveDatePerda.from + "T00:00:00-03:00");
        if (effectiveDatePerda.to) query = query.lte("data_perdido", effectiveDatePerda.to + "T23:59:59-03:00");
      }
      if (hasDateFilter(fDateVenda)) {
        query = query.eq("status", "vendido");
      }
      if (fDateVenda.from) {
        query = query.gte("data_vendido", fDateVenda.from + "T00:00:00-03:00");
      }
      if (fDateVenda.to) {
        query = query.lte("data_vendido", fDateVenda.to + "T23:59:59-03:00");
      }
      const { data, error } = await query;
      if (seq !== fetchSeq.current) return;
      if (error) {
        toast({ title: "Erro ao carregar negociações", description: error.message, variant: "destructive" });
        setDeals([]);
        setLoading(false);
        return;
      }
      const page = (data as Deal[]) ?? [];
      allDeals = [...allDeals, ...page];
      hasMore = page.length === pageSize;
      from += pageSize;
    }

    if (seq === fetchSeq.current) setDeals(allDeals);
    } catch (e: any) {
      if (seq === fetchSeq.current) {
        toast({ title: "Erro ao carregar negociações", description: e?.message ?? "Falha inesperada", variant: "destructive" });
        setDeals([]);
      }
    } finally {
      if (seq === fetchSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeals();
    crmDb.from("crm_empreendimentos").select("id, nome, cidade").eq("ativo", true).then(({ data }) => setEmpreendimentos((data as Empreendimento[]) ?? []));
    crmDb.from("crm_fontes_lead").select("id, nome").eq("ativo", true).then(({ data }) => setFontes((data as FonteLead[]) ?? []));
    crmDb.from("crm_motivos_perda").select("id, nome").eq("ativo", true).order("nome").then(({ data }) => setMotivosPerda((data as { id: string; nome: string }[]) ?? []));
    if (veTodosLeads) {
      // Filtro de consultor: só quem tem negócios (ativos, vendidos ou perdidos)
      (supabase as any).rpc("crm_consultores_com_deals").then(({ data }: any) => {
        setUsers(((data as any[]) ?? []).map((u: any) => ({ id: u.user_id, email: "", nome: u.nome })));
      });
    }
  }, [veTodosLeads, user?.id, fStatusGroup, fConsultor, fEmpreendimento, fFonte, fInteresse, fPreco, fDateCriacao.from, fDateCriacao.to, fDateContato.from, fDateContato.to, fDatePerda.from, fDatePerda.to, fDateVenda.from, fDateVenda.to]);

  const qualOrder: Record<string, number> = { frio: 0, morno: 1, quente: 2 };
  const kanbanStatuses = new Set(KANBAN_COLUMNS.map((c) => c.value));

  // Helper: checa se uma data ISO cai dentro de um DateRange
  const inRange = (iso: string, r: DateRange) => {
    if (!r.from && !r.to) return true;
    const d = new Date(iso);
    if (r.from && d < new Date(r.from + "T00:00:00-03:00")) return false;
    if (r.to   && d > new Date(r.to   + "T23:59:59-03:00")) return false;
    return true;
  };

  const filtered = useMemo(() => {
    const list = deals.filter((d) => {
      // "Sem dono" ignora o filtro de Status para que esses registros sempre apareçam
      const semDonoSelecionado = fConsultor.includes("__sem_dono__");
      const ehSemDono = !d.responsavel_id;
      const bypassStatus = semDonoSelecionado && ehSemDono;
      // Status group filter
      if (fStatusGroup.length > 0 && !bypassStatus) {
        const isInProgress = kanbanStatuses.has(d.status as any);
        const matchesGroup = fStatusGroup.some((g) => {
          if (g === "em_andamento") return isInProgress;
          return d.status === g;
        });
        if (!matchesGroup) return false;
      }
      if (fEtapa.length > 0 && !fEtapa.includes(d.status)) return false;
      if (fTarefa.length > 0 && !fTarefa.includes(dealTaskState(d.id))) return false;
      if (fConsultor.length > 0) {
        const semDono = fConsultor.includes("__sem_dono__");
        const outras = fConsultor.filter((v) => v !== "__sem_dono__");
        if (d.responsavel_id) {
          if (outras.length > 0 && !outras.includes(d.responsavel_id)) return false;
          if (outras.length === 0 && semDono) return false; // tem dono mas só quer sem dono
        } else {
          if (!semDono) return false; // sem dono mas não marcou "Sem dono"
        }
      }
      if (fEmpreendimento.length > 0 && (!d.empreendimento_id || !fEmpreendimento.includes(d.empreendimento_id))) return false;
      if (fFonte.length > 0 && (!d.fonte_id || !fFonte.includes(d.fonte_id))) return false;
      if (fMotivoPerda.length > 0 && (!d.motivo_perda_id || !fMotivoPerda.includes(d.motivo_perda_id))) return false;
      if (fInteresse.length > 0) {
        // Normaliza registros antigos que tinham "presente" ou "doação" separados
        const normInteresse = (d.interesse === "presente" || d.interesse === "doação")
          ? "presente ou doação"
          : d.interesse;
        if (!normInteresse || !fInteresse.includes(normInteresse)) return false;
      }
      if (fPreco.length > 0) {
        if (!d.preco_lote) return false;
        const matches = fPreco.some((faixa) => {
          const [min, max] = faixa.split("-").map(Number);
          return d.preco_lote! >= min && d.preco_lote! <= max;
        });
        if (!matches) return false;
      }
      // Filtros de data
      if (hasDateFilter(fDateCriacao) && !inRange(d.created_at, fDateCriacao)) return false;
      if (hasDateFilter(fDateContato) && !inRange(d.updated_at, fDateContato)) return false;
      if (hasDateFilter(fDateVenda)) {
        if (d.status !== "vendido") return false;
        if (!inRange(d.data_vendido ?? d.created_at, fDateVenda)) return false;
      }
      if (hasDateFilter(fDatePerda)) {
        if (d.status !== "perdido") return false;
        if (!inRange(d.data_perdido ?? d.created_at, fDatePerda)) return false;
      }
      return true;
    });
    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "cliente_nome") cmp = a.cliente_nome.localeCompare(b.cliente_nome);
      else if (sortBy === "qualificacao") cmp = (qualOrder[a.qualificacao] ?? 0) - (qualOrder[b.qualificacao] ?? 0);
      else if (sortBy === "updated_at") cmp = new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime();
      else cmp = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [deals, fStatusGroup, fEtapa, fTarefa, taskStateByDeal, fConsultor, fEmpreendimento, fFonte, fMotivoPerda, fInteresse, fPreco,
      fDateCriacao, fDateContato, fDateVenda, fDatePerda, sortBy, sortDir]);

  const clearFilters = () => {
    setFEtapa([]);
    setFTarefa([]);
    setFConsultor([]);
    setFEmpreendimento([]);
    setFFonte([]);
    setFMotivoPerda([]);
    setFInteresse([]);
    setFPreco([]);
    setFDateCriacao(EMPTY_RANGE);
    setFDateContato(EMPTY_RANGE);
    setFDateVenda(EMPTY_RANGE);
    setFDatePerda(EMPTY_RANGE);
  };

  // Mantemos o handler simples — o filtro "Sem dono" passa a ignorar o filtro de
  // Status automaticamente para registros sem responsável (ver fetchDeals e filtered).
  const handleConsultorChange = (next: string[]) => setFConsultor(next);

  const onDragEnd = async (result: DropResult) => {
    const { draggableId, destination, source } = result;
    if (!destination) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;
    const newStatus = destination.droppableId;
    // Vendido só pelo financeiro (pela tela de detalhes, vinculando o contrato do Sienge). O banco também trava.
    if (newStatus === "vendido" && source.droppableId !== "vendido") {
      toast({ title: "Só o financeiro marca como vendido", description: "Leve até \"Sinal pago e contrato assinado\". O financeiro aprova na tela da negociação após lançar o contrato no Sienge.", variant: "destructive" });
      fetchDeals(); return;
    }
    // recuperacao assume o lead ao reativar um perdido (passa a ser o responsável).
    const assumir = (isRecuperacao || isGestor) && !!user && source.droppableId === "perdido" && newStatus !== "perdido";
    setDeals((prev) => prev.map((d) => (d.id === draggableId ? { ...d, status: newStatus, ordem_kanban: destination.index, ...(assumir ? { responsavel_id: user!.id } : {}) } : d)));
    const payload: any = { status: newStatus, ordem_kanban: destination.index };
    if (assumir) payload.responsavel_id = user!.id;
    const { error } = await crmDb.from("crm_deals").update(payload).eq("id", draggableId);
    if (error) { toast({ title: "Erro ao mover", description: error.message, variant: "destructive" }); fetchDeals(); }
  };

  const consultorOptions = [
    { value: "__sem_dono__", label: "Sem dono" },
    ...users.map((u) => ({ value: u.id, label: u.nome || u.email })),
  ];
  const empreendimentoOptions = empreendimentos.map((e) => ({ value: e.id, label: e.nome }));
  // Nome do consultor / empreendimento por id — p/ mostrar na visão de lista (dados já carregados em memória)
  const nomeConsultorPorId = new Map(users.map((u) => [u.id, u.nome || u.email]));
  const nomeEmpreendimentoPorId = new Map(empreendimentos.map((e) => [e.id, e.nome]));
  const fonteOptions = fontes.map((f) => ({ value: f.id, label: f.nome }));
  const motivoPerdaOptions = motivosPerda.map((m) => ({ value: m.id, label: m.nome }));

  const allFilteredSelected = filtered.length > 0 && filtered.every((d) => selected.has(d.id));
  const someFilteredSelected = filtered.some((d) => selected.has(d.id));
  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map((d) => d.id)));
    }
  };
  const selectedDeals = filtered.filter((d) => selected.has(d.id));

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight">Negociações</h1>
            <p className="text-sm text-muted-foreground">{filtered.length} negociações</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant={showFilters ? "secondary" : "outline"} size="sm" onClick={() => setShowFilters(!showFilters)} className="relative">
              <Filter className="h-4 w-4 mr-1" /> Filtros
              {hasFilters && <span className="absolute -top-1 -right-1 w-2 h-2 bg-primary rounded-full" />}
            </Button>
            <Select value={sortBy} onValueChange={(v: any) => setSortBy(v)}>
              <SelectTrigger className="w-[160px] text-sm h-9">
                <ArrowUpDown className="h-3.5 w-3.5 mr-1 shrink-0" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="created_at">Data de criação</SelectItem>
                <SelectItem value="updated_at">Contato recente</SelectItem>
                <SelectItem value="cliente_nome">Nome</SelectItem>
                <SelectItem value="qualificacao">Qualificação</SelectItem>
              </SelectContent>
            </Select>
            <button onClick={() => setSortDir((d) => d === "asc" ? "desc" : "asc")} className="p-2 rounded-md border border-input bg-background text-sm hover:bg-accent hover:text-accent-foreground transition-colors" title={sortDir === "asc" ? "Crescente" : "Decrescente"}>
              {sortDir === "asc" ? "↑" : "↓"}
            </button>
            <div className="flex bg-muted rounded-md p-0.5">
              <button onClick={() => setView("kanban")} className={cn("p-2 rounded-sm transition-colors", view === "kanban" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground")} title="Kanban">
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button onClick={() => setView("funil")} className={cn("p-2 rounded-sm transition-colors", view === "funil" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground")} title="Funil">
                <TrendingDown className="h-4 w-4" />
              </button>
              <button onClick={() => setView("table")} className={cn("p-2 rounded-sm transition-colors", view === "table" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground")} title="Tabela">
                <TableIcon className="h-4 w-4" />
              </button>
            </div>
            {isAdmin && (
              <Button onClick={() => setShowImport(true)} size="sm" variant="outline" title="Subir vários leads de uma planilha CSV"><Upload className="h-4 w-4 mr-1" /> Importar CSV</Button>
            )}
            <Button onClick={() => setShowForm(true)} size="sm"><Plus className="h-4 w-4 mr-1" /> Nova</Button>
          </div>
        </div>

        {/* Filters */}
        {showFilters && (
          <Card className="border bg-card">
            <CardContent className="p-4 space-y-3">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <MultiSelectFilter label="Status" options={STATUS_FILTER_OPTIONS} selected={fStatusGroup} onChange={handleStatusChange} />
                <MultiSelectFilter label="Etapa" options={ETAPA_OPTIONS} selected={fEtapa} onChange={setFEtapa} />
                <MultiSelectFilter label="Tarefas" options={TAREFA_OPTIONS} selected={fTarefa} onChange={setFTarefa} />
                {veTodosLeads && <MultiSelectFilter label="Consultor" options={consultorOptions} selected={fConsultor} onChange={handleConsultorChange} />}
                <MultiSelectFilter label="Empreendimento" options={empreendimentoOptions} selected={fEmpreendimento} onChange={setFEmpreendimento} />
                <MultiSelectFilter label="Fonte" options={fonteOptions} selected={fFonte} onChange={setFFonte} />
                <MultiSelectFilter label="Motivo da Perda" options={motivoPerdaOptions} selected={fMotivoPerda} onChange={setFMotivoPerda} />
                <MultiSelectFilter label="Interesse" options={INTERESSE_OPTIONS} selected={fInteresse} onChange={setFInteresse} />
                <MultiSelectFilter label="Preço" options={PRECO_FAIXAS} selected={fPreco} onChange={setFPreco} />
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1 border-t">
                <DateRangeFilter label="Data de Criação" value={fDateCriacao} onChange={setFDateCriacao} />
                <DateRangeFilter label="Último Contato"  value={fDateContato} onChange={setFDateContato} />
                <DateRangeFilter label="Data da Venda"   value={fDateVenda}   onChange={setFDateVenda} />
                <DateRangeFilter label="Data da Perda"   value={fDatePerda}   onChange={setFDatePerda} />
              </div>
              {hasFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters} className="text-xs text-muted-foreground">
                  <X className="h-3 w-3 mr-1" /> Limpar filtros
                </Button>
              )}
            </CardContent>
          </Card>
        )}

        {/* Content */}
        {loading ? (
          <div className="text-center text-muted-foreground py-12">Carregando...</div>
        ) : view === "funil" ? (() => {
          const maxCount = Math.max(1, ...KANBAN_COLUMNS.map((col) => filtered.filter((d) => d.status === col.value).length));
          const toggleStage = (v: string) => setOpenStages((prev) => {
            const next = new Set(prev);
            next.has(v) ? next.delete(v) : next.add(v);
            return next;
          });
          return (
            <div className="space-y-2 max-w-3xl mx-auto">
              {KANBAN_COLUMNS.map((col, i) => {
                const colDeals  = filtered.filter((d) => d.status === col.value);
                const count     = colDeals.length;
                const pct       = Math.round((count / maxCount) * 100);
                const isOpen    = openStages.has(col.value);
                const clr       = FUNNEL_STAGE_COLORS[i % FUNNEL_STAGE_COLORS.length];
                return (
                  <div key={col.value} className={cn("rounded-xl border-2 overflow-hidden transition-all duration-200", clr.border)}>
                    {/* Stage header — clicável */}
                    <button
                      onClick={() => toggleStage(col.value)}
                      className={cn("w-full flex items-center gap-4 px-5 py-4 text-left transition-colors", clr.light, "hover:brightness-95")}
                    >
                      {/* Chevron */}
                      <span className={cn("flex-shrink-0 transition-transform duration-200", isOpen && "rotate-90")}>
                        <ChevronRight className={cn("h-4 w-4", clr.text)} />
                      </span>

                      {/* Label + barra proporcional */}
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className={cn("text-sm font-semibold", clr.text)}>{col.label}</span>
                          <span className={cn("text-xs font-bold tabular-nums px-2 py-0.5 rounded-full", clr.bar, "text-white")}>
                            {count}
                          </span>
                        </div>
                        {/* Barra proporcional — cria o efeito visual de funil */}
                        <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10">
                          <div
                            className={cn("h-full rounded-full transition-all duration-500", clr.bar)}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </button>

                    {/* Deals expandidos */}
                    {isOpen && (
                      <div className="border-t border-inherit px-4 py-4 bg-card">
                        {colDeals.length === 0 ? (
                          <p className="text-sm text-muted-foreground text-center py-4">Nenhuma negociação neste estágio</p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {colDeals.map((deal) => (
                              <Link key={deal.id} to={`/negociacoes/${deal.id}`} className="block">
                                <Card className="cursor-pointer hover:shadow-md transition-shadow border">
                                <CardContent className="p-3 space-y-2">
                                  <p className="font-medium text-sm leading-snug">{deal.cliente_nome}</p>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <Badge className={cn("text-[10px] px-1.5 py-0", QUAL_COLORS[deal.qualificacao])}>
                                      {deal.qualificacao}
                                    </Badge>
                                    {taskTag(deal.id)}
                                    {novoTag(deal.created_at)}
                                    {deal.preco_lote && (
                                      <span className="text-[10px] text-muted-foreground font-medium">
                                        {deal.preco_lote.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })}
                                      </span>
                                    )}
                                    <span className="text-[10px] text-muted-foreground ml-auto">
                                      {new Date(deal.created_at).toLocaleDateString("pt-BR")}
                                    </span>
                                  </div>
                                </CardContent>
                                </Card>
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Resumo final: vendidos + perdidos */}
              <div className="grid grid-cols-2 gap-2 pt-2">
                {[
                  { status: "vendido", label: "Vendidos", bar: "bg-green-500", border: "border-green-200 dark:border-green-800", light: "bg-green-50 dark:bg-green-950/30", text: "text-green-700 dark:text-green-300" },
                  { status: "perdido", label: "Perdidos",  bar: "bg-red-500",   border: "border-red-200   dark:border-red-800",   light: "bg-red-50   dark:bg-red-950/30",   text: "text-red-700   dark:text-red-300" },
                ].map(({ status, label, bar, border, light, text }) => {
                  const colDeals = filtered.filter((d) => d.status === status);
                  const isOpen   = openStages.has(status);
                  return (
                    <div key={status} className={cn("rounded-xl border-2 overflow-hidden", border)}>
                      <button
                        onClick={() => toggleStage(status)}
                        className={cn("w-full flex items-center gap-3 px-4 py-3 text-left", light)}
                      >
                        <span className={cn("transition-transform duration-200 flex-shrink-0", isOpen && "rotate-90")}>
                          <ChevronRight className={cn("h-4 w-4", text)} />
                        </span>
                        <span className={cn("flex-1 text-sm font-semibold", text)}>{label}</span>
                        <span className={cn("text-xs font-bold px-2 py-0.5 rounded-full text-white", bar)}>
                          {colDeals.length}
                        </span>
                      </button>
                      {isOpen && (
                        <div className="border-t border-inherit px-4 py-4 bg-card">
                          {colDeals.length === 0 ? (
                            <p className="text-sm text-muted-foreground text-center py-2">Nenhuma negociação</p>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {colDeals.map((deal) => (
                                <Link key={deal.id} to={`/negociacoes/${deal.id}`} className="block">
                                  <Card className="cursor-pointer hover:shadow-md transition-shadow border">
                                  <CardContent className="p-3">
                                    <p className="font-medium text-sm truncate">{deal.cliente_nome}</p>
                                    <p className="text-[10px] text-muted-foreground mt-0.5">{new Date(deal.created_at).toLocaleDateString("pt-BR")}</p>
                                  </CardContent>
                                  </Card>
                                </Link>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })() : view === "kanban" ? (
          <DragDropContext onDragEnd={onDragEnd}>
            <div className="flex lg:grid lg:grid-cols-7 gap-2 overflow-x-auto lg:overflow-visible pb-4">
              {KANBAN_COLUMNS.map((col, i) => {
                const colDeals = filtered.filter((d) => d.status === col.value);
                const clr = FUNNEL_STAGE_COLORS[i % FUNNEL_STAGE_COLORS.length];
                return (
                  <div key={col.value} className="w-[230px] lg:w-auto flex-shrink-0 min-w-0">
                    <div className={cn("flex items-center justify-between gap-2 mb-2 px-2.5 py-1.5 rounded-md border", clr.light, clr.border)}>
                      <h3 className={cn("text-[11px] font-bold uppercase tracking-wide truncate", clr.text)}>{col.label}</h3>
                      <span className={cn("text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-full text-white flex-shrink-0", clr.bar)}>{colDeals.length}</span>
                    </div>
                    <Droppable droppableId={col.value}>
                      {(provided, snapshot) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.droppableProps}
                          className={cn("space-y-1.5 min-h-[120px] rounded-lg p-1.5 transition-colors", snapshot.isDraggingOver ? "bg-primary/5 ring-2 ring-primary/30" : "bg-muted/40")}
                        >
                          {colDeals.map((deal, index) => (
                            <Draggable key={deal.id} draggableId={deal.id} index={index}>
                              {(provided, snapshot) => (
                                <div
                                  ref={provided.innerRef}
                                  {...provided.draggableProps}
                                  {...provided.dragHandleProps}
                                  className={cn("cursor-pointer", snapshot.isDragging && "rotate-1 shadow-lg")}
                                >
                                  <Link to={`/negociacoes/${deal.id}`} className="block">
                                  <Card className="hover:shadow-md hover:-translate-y-0.5 transition-all border bg-card">
                                    <CardContent className="p-2 space-y-1.5">
                                      <p className="font-medium text-[13px] leading-tight line-clamp-2 break-words">{deal.cliente_nome}</p>
                                      <div className="flex items-center justify-between gap-1.5">
                                        <div className="flex items-center gap-1 min-w-0">
                                          <Badge className={cn("text-[9px] px-1.5 py-0 h-4", QUAL_COLORS[deal.qualificacao])}>{deal.qualificacao}</Badge>
                                          {taskTag(deal.id)}
                                          {novoTag(deal.created_at)}
                                        </div>
                                        <span className="text-[9px] text-muted-foreground tabular-nums">
                                          {new Date(deal.created_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                                        </span>
                                      </div>
                                      {deal.preco_lote && (
                                        <p className="text-[10px] font-semibold text-foreground/80 tabular-nums">
                                          {deal.preco_lote.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })}
                                        </p>
                                      )}
                                    </CardContent>
                                  </Card>
                                  </Link>
                                </div>
                              )}
                            </Draggable>
                          ))}
                          {provided.placeholder}
                          {colDeals.length === 0 && !snapshot.isDraggingOver && (
                            <div className="text-[10px] text-muted-foreground/60 text-center py-6 border border-dashed border-border/60 rounded-md">vazio</div>
                          )}
                        </div>
                      )}
                    </Droppable>
                  </div>
                );
              })}
            </div>
          </DragDropContext>
        ) : (
          <div className="bg-card rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  {isAdmin && (
                    <TableHead className="w-10">
                      <Checkbox
                        checked={allFilteredSelected ? true : someFilteredSelected ? "indeterminate" as any : false}
                        onCheckedChange={toggleSelectAll}
                        aria-label="Selecionar tudo"
                      />
                    </TableHead>
                  )}
                  <TableHead>Cliente</TableHead>
                  <TableHead>Consultor</TableHead>
                  <TableHead>Empreendimento</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Qualificação</TableHead>
                  <TableHead>Criado em</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((deal) => {
                  const statusLabel = KANBAN_COLUMNS.find((c) => c.value === deal.status)?.label
                    || (deal.status === "vendido" ? "Vendido" : deal.status === "perdido" ? "Perdido" : deal.status);
                  return (
                    <TableRow key={deal.id} className="cursor-pointer" onClick={() => navigate(`/negociacoes/${deal.id}`)}>
                       {isAdmin && (
                         <TableCell onClick={(e) => e.stopPropagation()} className="w-10">
                           <Checkbox
                             checked={selected.has(deal.id)}
                             onCheckedChange={() => toggleSel(deal.id)}
                             aria-label={`Selecionar ${deal.cliente_nome}`}
                           />
                         </TableCell>
                       )}
                      <TableCell className="font-medium">
                        <span className="inline-flex items-center gap-1.5">
                          <Link to={`/negociacoes/${deal.id}`} className="hover:underline" onClick={(e) => e.stopPropagation()}>{deal.cliente_nome}</Link>
                          {taskTag(deal.id)}
                          {novoTag(deal.created_at)}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm">{deal.responsavel_id ? (nomeConsultorPorId.get(deal.responsavel_id) ?? "—") : <span className="text-muted-foreground">Sem dono</span>}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{deal.empreendimento_id ? (nomeEmpreendimentoPorId.get(deal.empreendimento_id) ?? "—") : "—"}</TableCell>
                      <TableCell>
                        <Badge
                          variant={deal.status === "vendido" ? "default" : deal.status === "perdido" ? "destructive" : "outline"}
                          className="text-xs"
                        >
                          {statusLabel}
                        </Badge>
                      </TableCell>
                      <TableCell><Badge className={cn("text-xs", QUAL_COLORS[deal.qualificacao])}>{deal.qualificacao}</Badge></TableCell>
                      <TableCell className="text-muted-foreground text-sm">{new Date(deal.created_at).toLocaleDateString("pt-BR")}</TableCell>
                    </TableRow>
                  );
                })}
                {filtered.length === 0 && (
                  <TableRow><TableCell colSpan={isAdmin ? 7 : 6} className="text-center text-muted-foreground py-8">Nenhuma negociação encontrada</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <DealFormDialog open={showForm} onOpenChange={setShowForm} onSuccess={fetchDeals} />
      {isAdmin && (
        <ImportLeadsCsvDialog
          open={showImport}
          onOpenChange={setShowImport}
          onSuccess={fetchDeals}
          users={users}
          empreendimentos={empreendimentos}
          fontes={fontes}
        />
      )}
      {isAdmin && selected.size > 0 && (
        <BulkActionsBar
          selectedDeals={selectedDeals}
          users={users.map((u) => ({ id: u.id, nome: u.nome || u.email }))}
          empreendimentos={empreendimentos}
          fontes={fontes}
          onClear={() => setSelected(new Set())}
          onRefresh={fetchDeals}
        />
      )}
    </AppLayout>
  );
}
