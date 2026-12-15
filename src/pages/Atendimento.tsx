import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppLayout } from "@/components/crm/AppLayout";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { chatwoot, type CwAgent, type CwAttachment, type CwConversation, type CwMessage } from "@/integrations/chatwoot";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  Headset, Send, CheckCheck, UserPlus, RotateCcw, Loader2,
  ArrowLeft, AlertTriangle, Search, X, Plus, Paperclip, Pencil, Check, Mic, Trash2, Smile,
} from "lucide-react";
import { AtendimentoDealPanel } from "@/components/crm/AtendimentoDealPanel";

const POLL_MS = 15000;
// Carrega TODAS as abertas no load inicial (o proxy pagina até 12 e PARA sozinho quando acabam,
// então com poucas conversas são 1-2 chamadas). Assim o filtro por atendente não fica vazio.
const PAGINAS_FULL = 12;

// Emojis mais usados no atendimento. Seletor leve, sem dependência externa.
const EMOJIS = [
  "😀","😃","😄","😁","😆","😅","😂","🤣","🙂","😊","😇","🙃","😉","😌","😍","🥰","😘","😜","😎","🤩",
  "🥳","🤔","🤝","👍","👎","👌","🙏","👏","🙌","💪","👋","🤙","☝️","✅","❌","⚠️","❤️","🧡","💛","💚",
  "💙","💜","🔥","⭐","🎉","🎊","💯","👀","😢","😭","😳","🥲","😴","🙄","🏠","🏡","🏢","🔑","📄",
  "📍","📅","💰","💵","📞","📱","✍️","🕐","👇","🤗",
];

type StatusTab = "open" | "resolved";
type AssigneeTab = "me" | "unassigned" | "all";

function hora(ts?: number) {
  if (!ts) return "";
  return new Date(ts * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
function chaveDia(ts?: number) {
  if (!ts) return "";
  const d = new Date(ts * 1000);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
function rotuloDia(ts?: number) {
  if (!ts) return "";
  const data = new Date(ts * 1000);
  const hoje = new Date();
  const inicioDoDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diferencaEmDias = Math.round((inicioDoDia(hoje) - inicioDoDia(data)) / 86_400_000);
  if (diferencaEmDias === 0) return "Hoje";
  if (diferencaEmDias === 1) return "Ontem";
  return data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}
function iniciais(nome?: string) {
  const n = (nome || "?").trim();
  const p = n.split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase() || "?";
}
function fonePretty(f?: string | null) {
  return f || "sem telefone";
}
function pareceNumero(s: string) {
  return s.replace(/[^0-9]/g, "").length >= 6;
}
// Normaliza um telefone p/ dígitos COM código do país.
// - Começa com "+": internacional (ex.: Uruguai +598…) — confia, NÃO prefixa 55.
// - Sem "+": assume Brasil — completa o 55 se vier só DDD+número.
// Devolve null se ficar curto demais pra ser um número válido.
function normalizaTelefone(raw?: string | null): string | null {
  const bruto = (raw ?? "").trim();
  let d = bruto.replace(/[^0-9]/g, "");
  if (!bruto.startsWith("+")) {
    if (d.length <= 11 && !d.startsWith("55")) d = "55" + d; // só DDD+número → Brasil
  }
  return d.length >= 10 ? d : null;
}
function limpaAssinatura(s: string) {
  // No WhatsApp a assinatura do atendente vira negrito (*Nome:*); no painel, mostra sem os asteriscos.
  return s.replace(/^\*([^\n*]+):\*/, "$1:");
}
function fmtSeg(s: number) {
  const m = Math.floor(s / 60), r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}
// Escolhe um formato de áudio que o navegador saiba gravar (opus é o ideal p/ WhatsApp).
function melhorMimeAudio() {
  const cands = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  for (const m of cands) {
    try { if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) return m; } catch { /* ignora */ }
  }
  return "";
}
function blobParaBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onloadend = () => { const s = String(r.result || ""); const i = s.indexOf(","); resolve(i >= 0 ? s.slice(i + 1) : s); };
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

export default function Atendimento() {
  const { user, nome, isAdmin } = useAuth();
  const { toast } = useToast();
  const [sp] = useSearchParams();

  const [statusTab, setStatusTab] = useState<StatusTab>("open");
  // Piloto (número central): todos veem as conversas do número. A separação por pessoa
  // ("Minhas") entra quando cada consultor tiver o próprio número conectado.
  const [assigneeTab, setAssigneeTab] = useState<AssigneeTab>("all");
  const [filtroAtendente, setFiltroAtendente] = useState("");
  const [convs, setConvs] = useState<CwConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [carregandoMais, setCarregandoMais] = useState(false); // ainda baixando as demais páginas (nada é escondido)
  // Paginação da aba "Abertas": o app pede N páginas (25 cada) e mostra "Carregar mais 25".
  // Antes a tela trazia só a 1ª página (25) e, em dia cheio, as abertas quietas caíam fora e SUMIAM.
  const paginasRef = useRef(1);                               // quantas páginas de abertas carregar (poll e load respeitam)
  const [temMais, setTemMais] = useState(false);             // Chatwoot ainda tem abertas além das carregadas
  const [carregandoPagina, setCarregandoPagina] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [selId, setSelId] = useState<number | null>(() => {
    try { const s = sessionStorage.getItem("atendimento_sel"); return s ? Number(s) : null; } catch { return null; }
  });
  const [msgs, setMsgs] = useState<CwMessage[]>([]);
  // Conversa aberta via "Conversar" (negociação) antes da lista chegar: um objeto provisório
  // (nome/telefone do CRM) p/ o painel renderizar NA HORA, sem esperar baixar a lista inteira.
  const [selProvisorio, setSelProvisorio] = useState<CwConversation | null>(null);
  // "Abrindo…" via Conversar: mostra o painel IMEDIATAMENTE (nome/telefone) enquanto acha a conversa.
  const [abrindoTel, setAbrindoTel] = useState<{ nome: string; phone: string } | null>(null);
  const [carregandoMsgs, setCarregandoMsgs] = useState(false); // buscando as mensagens da conversa aberta
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [agents, setAgents] = useState<CwAgent[]>([]);
  const [busy, setBusy] = useState(false);
  const [busca, setBusca] = useState("");
  const [convsTodas, setConvsTodas] = useState<CwConversation[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [nomeInicial, setNomeInicial] = useState("");
  const [iniciando, setIniciando] = useState(false);
  const [inboxesEnvio, setInboxesEnvio] = useState<{ inbox_id: number; nome: string }[]>([]);
  const [inboxEnvio, setInboxEnvio] = useState<number | null>(null);
  const [contatos, setContatos] = useState<{ deal_id: string; cliente_nome: string; telefone: string; empreendimento_nome?: string }[]>([]);
  const [compose, setCompose] = useState<{ phone: string; nome: string; inboxId: number | null } | null>(null);
  // Dígitos do número que a checagem do Evolution disse NÃO ter WhatsApp (pra avisar antes de enviar).
  const [avisoSemWhats, setAvisoSemWhats] = useState<string | null>(null);
  const [agenda, setAgenda] = useState<{ nome: string; telefone: string; inbox_id: number; inboxNome: string }[]>([]);
  const [agendaLoaded, setAgendaLoaded] = useState<number[]>([]);
  const [nomesManuais, setNomesManuais] = useState<Record<number, string>>(() => {
    try { return JSON.parse(localStorage.getItem("atendimento_nomes") || "{}"); } catch { return {}; }
  });
  const [editandoNome, setEditandoNome] = useState(false);
  const [nomeEdit, setNomeEdit] = useState("");
  const [salvandoNome, setSalvandoNome] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [enviandoAudio, setEnviandoAudio] = useState(false);
  const [segGrav, setSegGrav] = useState(0);
  const gravadorRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const enviarAoPararRef = useRef(false);
  const ocupadoRef = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);
  const msgsBoxRef = useRef<HTMLDivElement>(null);
  const replyRef = useRef<HTMLTextAreaElement>(null); // p/ inserir emoji na posição do cursor
  // Insere o emoji onde está o cursor (ou no fim) e mantém o foco no campo.
  const inserirEmoji = useCallback((emoji: string) => {
    const el = replyRef.current;
    setReply((atual) => {
      const ini = el?.selectionStart ?? atual.length;
      const fim = el?.selectionEnd ?? atual.length;
      const novo = atual.slice(0, ini) + emoji + atual.slice(fim);
      // reposiciona o cursor logo após o emoji (depois do re-render)
      requestAnimationFrame(() => {
        if (el) { const p = ini + emoji.length; el.focus(); el.setSelectionRange(p, p); }
      });
      return novo;
    });
  }, []);
  const grudarRef = useRef(true); // rolar pro fim SÓ quando o usuário está no fim (ou abriu/enviou agora)

  const loadSeq = useRef(0); // ordena os loads (troca de aba / polling) p/ o mais novo vencer
  const loadConvs = useCallback(async (silent = false) => {
    const seq = ++loadSeq.current;
    if (!silent) setLoading(true);
    let fullChegou = false;
    try {
      // POLL (silent): NÃO repuxa todas as abertas (podem ser centenas — travava e demorava). Busca
      // só as recentes de forma global (leve) e MESCLA: atualiza/insere sem derrubar as antigas já
      // carregadas. A exibição é ordenada por atividade (ver "filtered"), então a ordem não quebra.
      if (silent) {
        // Poll LEVE: busca só as 2 páginas mais recentes e MESCLA (porId preserva as antigas já
        // carregadas). Conversa com mensagem nova sobe pro topo → entra nessas 2 páginas e atualiza.
        const r = await chatwoot.listConversations(statusTab, "all", 2);
        if (seq === loadSeq.current) {
          const recentes = r.data?.payload ?? [];
          setConvs((prev) => {
            const porId = new Map(prev.map((c) => [c.id, c]));
            for (const c of recentes) porId.set(c.id, c);
            return [...porId.values()];
          });
          setErro(null);
          setTemMais(!!r.has_more);
        }
        return;
      }
      // Abertura rápida SEM esconder nada: pinta as ~25 conversas MAIS RECENTES (global) em ~0,5s
      // (max_pages=1); em seguida o load COMPLETO (por caixa, TODAS as abertas) substitui pela lista
      // inteira. O aviso "carregando as demais" mostra que ainda vem mais.
      setCarregandoMais(true);
      chatwoot.listConversations(statusTab, "all", 1)
        .then((r) => {
          if (seq === loadSeq.current && !fullChegou) {
            setConvs(r.data?.payload ?? []);
            setErro(null);
            setLoading(false);
          }
        })
        .catch(() => { /* ignora: o load completo resolve */ });
      const r = await chatwoot.listConversations(statusTab, "all", statusTab === "open" ? PAGINAS_FULL : undefined);
      fullChegou = true;
      if (seq === loadSeq.current) {
        setConvs(r.data?.payload ?? []);
        setErro(null);
        setTemMais(!!r.has_more);
        if (statusTab === "open") paginasRef.current = PAGINAS_FULL; // "Carregar mais" continua a partir daqui
      }
    } catch (e) {
      if (seq === loadSeq.current) setErro((e as Error).message);
    } finally {
      if (seq === loadSeq.current) { if (!silent) setLoading(false); setCarregandoMais(false); }
    }
  }, [statusTab]);

  // "Carregar mais 25": pede a próxima página de abertas e MESCLA (não derruba as já carregadas).
  const carregarMais = useCallback(async () => {
    const prox = paginasRef.current + 1;
    setCarregandoPagina(true);
    try {
      const r = await chatwoot.listConversations("open", "all", prox);
      const novas = r.data?.payload ?? [];
      setConvs((prev) => {
        const porId = new Map(prev.map((c) => [c.id, c]));
        for (const c of novas) porId.set(c.id, c);
        return [...porId.values()];
      });
      paginasRef.current = prox;
      setTemMais(!!r.has_more);
    } catch {
      toast({ title: "Não consegui carregar mais conversas. Tente de novo.", variant: "destructive" });
    } finally {
      setCarregandoPagina(false);
    }
  }, [toast]);

  const loadMsgs = useCallback(async (id: number, silent = false) => {
    if (!silent) setCarregandoMsgs(true);
    try {
      // Poll (silent) busca só as últimas mensagens (1 página, leve p/ o Chatwoot) e MESCLA;
      // abrir a conversa (não-silent) busca o histórico e substitui.
      const r = await chatwoot.getMessages(id, silent);
      const novas = r.data?.payload ?? [];
      if (silent) {
        if (novas.length) setMsgs((prev) => {
          const porId = new Map(prev.map((m) => [m.id, m]));
          for (const m of novas) porId.set(m.id, m);
          return [...porId.values()].sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
        });
      } else {
        setMsgs(novas);
      }
    } catch {
      if (!silent) toast({ title: "Não consegui carregar as mensagens", variant: "destructive" });
    } finally {
      if (!silent) setCarregandoMsgs(false);
    }
  }, [toast]);

  // Sem "tel" na URL: carrega a lista já. Com "tel" (veio de "Conversar"), o efeito do tel
  // abre a conversa PRIMEIRO e só depois carrega a lista — pra não travar a abertura.
  useEffect(() => { if (!sp.get("tel")) loadConvs(); }, [loadConvs, sp]);
  useEffect(() => { chatwoot.listAgents().then((r) => setAgents(r.data ?? [])).catch(() => {}); }, []);
  useEffect(() => {
    if (selId) {
      setAbrindoTel(null); // a conversa real resolveu — troca o placeholder "abrindo" pelo painel
      loadMsgs(selId);
      // Marca como lida no Chatwoot (some a bolinha) e limpa localmente na hora.
      chatwoot.markRead(selId).catch(() => {});
      setConvs((cs) => cs.map((c) => (c.id === selId ? { ...c, unread_count: 0 } : c)));
    } else setMsgs([]);
  }, [selId, loadMsgs]);
  useEffect(() => {
    setEditandoNome(false);
    // trocou de conversa no meio de uma gravação: descarta o áudio
    enviarAoPararRef.current = false;
    if (gravadorRef.current && gravadorRef.current.state !== "inactive") gravadorRef.current.stop();
  }, [selId]);
  // Ao sair da tela, garante que o microfone seja liberado.
  useEffect(() => () => { streamRef.current?.getTracks().forEach((t) => t.stop()); if (timerRef.current) clearInterval(timerRef.current); }, []);
  // Guarda os nomes definidos no lápis (sobrevive ao reload de 5 min).
  useEffect(() => { try { localStorage.setItem("atendimento_nomes", JSON.stringify(nomesManuais)); } catch { /* ignora */ } }, [nomesManuais]);
  // Mantém a conversa aberta mesmo depois de um reload (rede de segurança abaixo).
  useEffect(() => {
    try { if (selId) sessionStorage.setItem("atendimento_sel", String(selId)); else sessionStorage.removeItem("atendimento_sel"); } catch { /* ignora */ }
  }, [selId]);
  useEffect(() => { ocupadoRef.current = !!(reply.trim() || gravando || enviandoAudio || sending); }, [reply, gravando, enviandoAudio, sending]);

  // Atualização automática (sem realtime), ENXUTA p/ não travar em tablet:
  // • Mensagens da conversa aberta: a cada 6s (leve — 1 conversa).
  // • Lista de "Abertas": a cada 25s (pesado — baixa TODAS as abertas) e só nessa aba.
  // • Ao voltar o foco pra tela (trocar de aba / destravar o tablet): 1 atualização na hora.
  // (Antes a lista repuxava a cada 6s + um window.location.reload() a cada 5 min recarregava o
  //  app inteiro — travava o tablet. Removido o reload; lista 6s→25s.)
  useEffect(() => {
    if (!selId) return;
    // Só consulta com a aba VISÍVEL — aba em 2º plano não martela o Chatwoot (evita sobrecarga/trava).
    const t = setInterval(() => { if (!document.hidden) loadMsgs(selId, true); }, POLL_MS);
    return () => clearInterval(t);
  }, [loadMsgs, selId]);

  useEffect(() => {
    if (statusTab !== "open") return;
    const t = setInterval(() => { if (!document.hidden && !ocupadoRef.current) loadConvs(true); }, 45000);
    return () => clearInterval(t);
  }, [loadConvs, statusTab]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== "visible" || ocupadoRef.current) return;
      if (statusTab === "open") loadConvs(true);
      if (selId) loadMsgs(selId, true);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [loadConvs, loadMsgs, selId, statusTab]);

  // Ao abrir/trocar de conversa, "cola" no fim (mostra as últimas mensagens).
  useEffect(() => { grudarRef.current = true; }, [selId]);
  // Rola pro fim SÓ se estiver colado no fim — assim, subir pra ler o histórico não é mais
  // puxado de volta pro fim a cada atualização (o poll de 6s recarrega as mensagens).
  useEffect(() => { if (grudarRef.current) endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  // Números (caixas) pelos quais dá pra iniciar conversa.
  useEffect(() => {
    chatwoot.sendableInboxes().then((r) => {
      const list = r.data ?? [];
      setInboxesEnvio(list);
      setInboxEnvio((prev) => prev ?? list[0]?.inbox_id ?? null);
    }).catch(() => {});
  }, []);

  // Carrega a agenda (contatos salvos) de TODOS os números do atendente — 1x cada.
  useEffect(() => {
    if (busca.trim().length < 2 || inboxesEnvio.length === 0) return;
    const faltam = inboxesEnvio.filter((i) => !agendaLoaded.includes(i.inbox_id));
    if (faltam.length === 0) return;
    setAgendaLoaded((prev) => [...prev, ...faltam.map((i) => i.inbox_id)]);
    (async () => {
      const novos = await Promise.all(faltam.map((i) =>
        chatwoot.whatsappContacts(i.inbox_id)
          .then((r) => (r.data ?? []).map((c) => ({ ...c, inbox_id: i.inbox_id, inboxNome: i.nome })))
          .catch(() => [] as { nome: string; telefone: string; inbox_id: number; inboxNome: string }[])
      ));
      setAgenda((prev) => [...prev, ...novos.flat()]);
    })();
  }, [busca, inboxesEnvio, agendaLoaded]);

  // Busca: usa a BUSCA DO SERVIDOR do Chatwoot (rápida, indexada) + contatos do CRM.
  // ⚠️ Antes baixava TODAS as conversas (abertas + resolvidas = milhares) só pra filtrar local —
  //    isso levava MINUTOS e travava a tela. Agora é uma busca leve; as conversas abertas já
  //    carregadas são filtradas localmente e mescladas (ver listaExibida).
  useEffect(() => {
    const q = busca.trim();
    if (q.length < 2) { setConvsTodas([]); setContatos([]); setBuscando(false); return; }
    setBuscando(true);
    const t = setTimeout(async () => {
      try {
        const [tc, rk] = await Promise.all([
          chatwoot.searchConversations(q).catch(() => ({ data: { payload: [] } } as any)),
          chatwoot.searchContacts(q).catch(() => ({ data: [] } as any)),
        ]);
        setConvsTodas(tc.data?.payload ?? []);
        setContatos(rk.data ?? []);
      } finally {
        setBuscando(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [busca]);

  // Veio de "Conversar no WhatsApp" numa negociação: tenta ABRIR a conversa
  // existente (find_only acha inclusive as RESOLVIDAS). Se NÃO houver conversa
  // (ou der qualquer erro), cai na BUSCA — que mostra o "iniciar nova conversa".
  // Assim resolve o 2º contato SEM travar as negociações antigas/sem conversa.
  useEffect(() => {
    const tel = sp.get("tel");
    if (!tel) return;
    const nome = sp.get("nome") ?? "";
    setNomeInicial(nome);
    const d = normalizaTelefone(tel); // respeita o "+" (internacional) — não força 55 no uruguaio
    if (!d) { setBusca(tel); loadConvs(); return; } // número curto/estranho: busca
    // Abre o painel IMEDIATAMENTE (nome/telefone da negociação) — não fica em branco esperando.
    setAbrindoTel({ nome, phone: "+" + d });
    (async () => {
      try {
        const r = await chatwoot.startConversation("+" + d, nome || undefined, undefined, true);
        const id = (r as any)?.conversation_id;
        if (id) {
          // Objeto provisório p/ o painel virar a conversa real; as mensagens carregam pelo efeito de selId.
          setSelProvisorio({ id, status: "open", meta: { sender: { id: 0, name: nome || "", phone_number: "+" + d } } } as unknown as CwConversation);
          setSelId(id);
        } else { setAbrindoTel(null); setBusca(tel); } // sem conversa existente → busca (iniciar nova)
      } catch {
        setAbrindoTel(null); setBusca(tel); // qualquer erro no lookup → cai na busca
      } finally {
        loadConvs(true); // completa a lista DEPOIS de abrir a conversa (não a trava)
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mapa telefone(últimos 8)→nome salvo na agenda, p/ mostrar o nome nas conversas.
  const agendaMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const a of agenda) { const suf = a.telefone.replace(/[^0-9]/g, "").slice(-8); if (suf && !m[suf]) m[suf] = a.nome; }
    return m;
  }, [agenda]);

  // Contatos da agenda que batem com a busca (fora os que já vieram do CRM).
  const agendaMatches = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (q.length < 2) return [] as typeof agenda;
    const jaTem = new Set(contatos.map((c) => c.telefone.replace(/[^0-9]/g, "").slice(-8)));
    const vistos = new Set<string>();
    const out: typeof agenda = [];
    for (const a of agenda) {
      if (!a.nome.toLowerCase().includes(q)) continue;
      const suf = a.telefone.replace(/[^0-9]/g, "").slice(-8);
      if (jaTem.has(suf) || vistos.has(suf)) continue;
      vistos.add(suf);
      out.push(a);
      if (out.length >= 8) break;
    }
    return out;
  }, [agenda, busca, contatos]);

  // Atendentes/caixas p/ o filtro do admin. Lista TODAS as caixas (inboxesEnvio = todas, p/ admin),
  // não só quem tem conversa carregada agora — assim o admin sempre vê Diego, Carolini, Helen, Joana,
  // Comercial Erico, Bernardo, Luciane etc. no filtro. Soma quem está ATRIBUÍDO nas conversas abertas.
  const atendentes = useMemo(() => {
    const s = new Set<string>();
    for (const i of inboxesEnvio) { if (i.nome) s.add(i.nome); }
    for (const c of convs) { const n = (c as any).atendente_nome; if (n) s.add(n); }
    return Array.from(s).sort();
  }, [convs, inboxesEnvio]);

  const filtered = useMemo(() => {
    const me = user?.email?.toLowerCase();
    const ts = (c: any) => Number(c.last_activity_at ?? c.timestamp ?? 0);
    return convs.filter((c) => {
      if (filtroAtendente && (c as any).atendente_nome !== filtroAtendente) return false;
      if (assigneeTab === "me") return c.meta?.assignee?.email?.toLowerCase() === me;
      if (assigneeTab === "unassigned") return !c.meta?.assignee;
      return true;
    }).sort((a, b) => ts(b) - ts(a)); // mais recentes no topo (ordem estável, independe de como veio)
  }, [convs, assigneeTab, user, filtroAtendente]);

  const buscaAtiva = busca.trim().length >= 2;
  // Ao buscar, junta: (1) conversas já carregadas que batem pelo nome RESOLVIDO
  // (CRM / agenda / nome dado no lápis) ou telefone, e (2) o resultado do Chatwoot
  // (nome do contato / conteúdo). Assim a conversa recente aparece mesmo quando o
  // contato só tem o número (ex.: Paloma). Dedup por id; conversas primeiro.
  const listaExibida = useMemo(() => {
    if (!buscaAtiva) return filtered;
    const q = busca.trim().toLowerCase();
    const qDig = q.replace(/[^0-9]/g, ""); // dígitos digitados (p/ casar telefone em qualquer formato)
    const nomeDe = (c: any) => {
      const suf = String(c?.meta?.sender?.phone_number ?? "").replace(/[^0-9]/g, "").slice(-8);
      return String(nomesManuais[c?.id] || c?.cliente_nome_crm || (suf && agendaMap[suf]) || c?.meta?.sender?.name || "").toLowerCase();
    };
    const bate = (c: any) => {
      if (nomeDe(c).includes(q)) return true;
      if (qDig.length >= 4) {
        const cd = String(c?.meta?.sender?.phone_number ?? "").replace(/[^0-9]/g, "");
        if (cd.includes(qDig)) return true;
      }
      return false;
    };
    // (1) conversas ABERTAS já carregadas que batem (instantâneo) + (2) resultado da busca do
    // servidor (traz antigas/resolvidas). Dedup por id; as já carregadas primeiro.
    const m = new Map<number, CwConversation>();
    for (const c of convs) if (bate(c)) m.set(c.id, c);
    for (const c of convsTodas) if (!m.has(c.id)) m.set(c.id, c);
    return [...m.values()];
  }, [buscaAtiva, filtered, busca, convs, convsTodas, nomesManuais, agendaMap]);

  const sel = useMemo(
    () => convs.find((c) => c.id === selId)
      ?? convsTodas.find((c) => c.id === selId)
      ?? (selProvisorio && selProvisorio.id === selId ? selProvisorio : null),
    [convs, convsTodas, selId, selProvisorio],
  );

  async function enviar() {
    const texto = reply.trim();
    if (!texto || sending) return;
    setSending(true);
    try {
      const alvo = await garantirConversa();
      if (!alvo) return;
      await chatwoot.sendMessage(alvo.id, texto, nome || undefined, alvo.phone ?? undefined);
      setReply("");
      grudarRef.current = true; // acabei de enviar → rola pro fim pra ver a mensagem
      await loadMsgs(alvo.id, true);
    } catch (e) {
      toast({ title: "Não consegui enviar", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSending(false);
    }
  }

  async function transferir(agent: CwAgent) {
    if (!sel) return;
    setBusy(true);
    try {
      await chatwoot.assign(sel.id, agent.id);
      toast({ title: `Transferida para ${agent.name}` });
      await loadConvs(true);
    } catch (e) {
      toast({ title: "Não consegui transferir", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  async function salvarNomeContato() {
    const novo = nomeEdit.trim();
    if (!sel || !novo) { setEditandoNome(false); return; }
    const convId = sel.id;
    const cid = sel.meta?.sender?.id;
    setSalvandoNome(true);
    // O nome definido no lápis vale NA HORA (e persiste no navegador) — não depende do Chatwoot.
    setNomesManuais((m) => ({ ...m, [convId]: novo }));
    setConvs((cs) => cs.map((c) => (c.id === convId
      ? { ...c, meta: { ...c.meta, sender: { ...c.meta?.sender, name: novo } } }
      : c)));
    setEditandoNome(false);
    try {
      // Best-effort: também renomeia o contato no Chatwoot (compartilha com todos), se tiver id.
      if (cid) await chatwoot.renameContact(cid, novo);
      toast({ title: "Nome salvo" });
    } catch {
      toast({ title: "Nome salvo", description: "Aparece pra você; não consegui gravar no Chatwoot." });
    } finally {
      setSalvandoNome(false);
    }
  }

  function pararStreamGrav() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  }

  async function iniciarGravacao() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast({ title: "Seu navegador não permite gravar áudio", variant: "destructive" });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = melhorMimeAudio();
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = async () => {
        const deveEnviar = enviarAoPararRef.current;
        enviarAoPararRef.current = false;
        const tipo = mr.mimeType || mime || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: tipo });
        const temAlvo = !!(sel || compose);
        pararStreamGrav();
        setGravando(false);
        setSegGrav(0);
        if (!deveEnviar || !temAlvo || blob.size === 0) return;
        setEnviandoAudio(true);
        try {
          const alvo = await garantirConversa();
          if (!alvo) return;
          const b64 = await blobParaBase64(blob);
          await chatwoot.sendAudio(alvo.id, b64, tipo, nome || undefined);
          grudarRef.current = true; // acabei de enviar → rola pro fim
          await loadMsgs(alvo.id, true);
        } catch (e) {
          toast({ title: "Não consegui enviar o áudio", description: (e as Error).message, variant: "destructive" });
        } finally {
          setEnviandoAudio(false);
        }
      };
      mr.start();
      gravadorRef.current = mr;
      setGravando(true);
      setSegGrav(0);
      timerRef.current = window.setInterval(() => setSegGrav((s) => s + 1), 1000);
    } catch {
      toast({ title: "Não consegui acessar o microfone", description: "Permita o uso do microfone no navegador.", variant: "destructive" });
      pararStreamGrav();
    }
  }

  function enviarAudio() {
    if (!gravadorRef.current || gravadorRef.current.state === "inactive") return;
    enviarAoPararRef.current = true;
    gravadorRef.current.stop();
  }

  function cancelarGravacao() {
    enviarAoPararRef.current = false;
    if (gravadorRef.current && gravadorRef.current.state !== "inactive") {
      gravadorRef.current.stop();
    } else {
      pararStreamGrav();
      setGravando(false);
      setSegGrav(0);
    }
  }

  async function resolverOuReabrir() {
    if (!sel) return;
    const novo = sel.status === "resolved" ? "open" : "resolved";
    const alvoId = sel.id;
    // OTIMISTA: tira da lista e fecha o painel NA HORA — o toggle_status e a recarga rodam em
    // 2º plano. Antes o botão esperava `await loadConvs` (baixava a lista inteira) → "lento pra resolver".
    setConvs((cs) => cs.filter((c) => c.id !== alvoId));
    setConvsTodas((cs) => cs.filter((c) => c.id !== alvoId));
    setSelId(null);
    setSelProvisorio(null);
    toast({ title: novo === "resolved" ? "Conversa resolvida" : "Conversa reaberta" });
    try {
      await chatwoot.toggleStatus(alvoId, novo);
      loadConvs(true); // sincroniza a lista em 2º plano (não trava o botão)
    } catch (e) {
      toast({ title: "Não consegui atualizar", description: (e as Error).message, variant: "destructive" });
      loadConvs(true); // falhou → recarrega pra trazer a conversa de volta
    }
  }

  // Abre a conversa com um número (já com código do país). Cria/reaproveita no Chatwoot
  // pela caixa (número) de envio escolhida, injeta na lista e abre na hora.
  // Abre a conversa com um número: se já existe, abre com o histórico; se não, entra no
  // "modo escrever" — NÃO cria nada no Chatwoot (a conversa só nasce ao enviar a 1ª mensagem).
  async function abrirConversa(phoneComPais: string, nomeContato: string, inboxOverride?: number) {
    const digits = phoneComPais.replace(/[^0-9]/g, "");
    const inbox = inboxOverride ?? inboxEnvio ?? undefined;
    // Checa no Evolution se o número tem WhatsApp — em paralelo, sem travar a abertura.
    // Se NÃO tiver, avisa (toast + faixa na caixa de resposta) antes de a pessoa escrever.
    setAvisoSemWhats(null);
    chatwoot.checkWhatsapp("+" + digits, inbox).then((res) => {
      if (res.exists === false) {
        setAvisoSemWhats(digits);
        toast({ title: "⚠️ Número sem WhatsApp", description: "Esse número não tem WhatsApp — a mensagem não será entregue. Confira o número na negociação.", variant: "destructive" });
      }
    }).catch(() => { /* fail-open: não atrapalha o atendimento */ });
    setIniciando(true);
    try {
      const r = await chatwoot.startConversation("+" + digits, nomeContato || undefined, inbox, true);
      setBusca(""); setNomeInicial(""); setContatos([]);
      const id = (r as any)?.conversation_id;
      if (id) {
        setCompose(null);
        // Objeto PROVISÓRIO: a conversa achada pode não estar na lista atual (ex.: resolvida, ou de
        // outra aba) — sem isto o painel ficava vazio ("a conversa não aparece"). status:"open" deixa
        // a caixa de resposta disponível pra já responder/reabrir. O objeto real assume quando a lista carrega.
        setSelProvisorio({ id, status: "open", meta: { sender: { id: 0, name: nomeContato || "", phone_number: "+" + digits } } } as unknown as CwConversation);
        setSelId(id);
        await loadMsgs(id, true);
        loadConvs(true);
      } else {
        setSelProvisorio(null);
        setSelId(null);
        setCompose({ phone: "+" + digits, nome: nomeContato || "", inboxId: inbox ?? null });
      }
    } catch (e) {
      toast({ title: "Não consegui abrir a conversa", description: (e as Error).message, variant: "destructive" });
    } finally {
      setIniciando(false);
    }
  }

  // Garante uma conversa real p/ enviar: no modo escrever, cria agora (só na 1ª mensagem).
  async function garantirConversa(): Promise<{ id: number; phone?: string } | null> {
    if (sel) return { id: sel.id, phone: sel.meta?.sender?.phone_number ?? undefined };
    if (compose) {
      const r = await chatwoot.startConversation(compose.phone, compose.nome || undefined, compose.inboxId ?? undefined);
      const id = (r as any)?.conversation_id;
      if (!id) throw new Error("Não consegui abrir a conversa.");
      const novo: any = { id, status: "open", inbox_id: (r as any)?.inbox_id, meta: { sender: { id: 0, name: compose.nome || "", phone_number: (r as any)?.phone ?? compose.phone } } };
      setConvs((prev) => [novo, ...prev.filter((c) => c.id !== id)]);
      setCompose(null);
      setSelId(id);
      loadConvs(true);
      return { id, phone: compose.phone };
    }
    return null;
  }

  function fecharConversa() { setSelId(null); setCompose(null); setSelProvisorio(null); setAbrindoTel(null); setAvisoSemWhats(null); }

  // Botão "Iniciar conversa com o número digitado".
  // - Começa com "+": número internacional completo (ex.: Uruguai +598…). Confia, NÃO força o 55.
  // - Sem "+": assume Brasil — completa o 55 se vier só DDD+número; senão pede o código do país.
  function iniciarConversa() {
    const d = normalizaTelefone(busca);
    if (!d) {
      toast({
        title: "Inclua o código do país",
        description: "Brasil: 55 51 99999-9999. Outro país: digite com + e o código (ex.: +598 para o Uruguai).",
        variant: "destructive",
      });
      return;
    }
    abrirConversa("+" + d, nomeInicial);
  }

  // Clique num contato do CRM (respeita o "+" internacional; sem "+" assume Brasil e completa o 55).
  function abrirContatoCrm(c: { cliente_nome: string; telefone: string }) {
    const d = normalizaTelefone(c.telefone);
    if (!d) { toast({ title: "Telefone do contato incompleto", variant: "destructive" }); return; }
    abrirConversa("+" + d, c.cliente_nome);
  }

  // Clique num contato da AGENDA do WhatsApp (abre pelo número dono daquela agenda).
  // O número vem do WhatsApp (jid) já COM o código do país — não prefixa 55 (senão quebra
  // números internacionais, ex.: Uruguai +598).
  function abrirAgenda(a: { nome: string; telefone: string; inbox_id: number }) {
    const d = (a.telefone || "").replace(/[^0-9]/g, "");
    if (d.length < 10) { toast({ title: "Telefone do contato incompleto", variant: "destructive" }); return; }
    abrirConversa("+" + d, a.nome, a.inbox_id);
  }

  const abasAssignee: { key: AssigneeTab; label: string; adminOnly?: boolean }[] = [
    { key: "me", label: "Minhas" },
    { key: "unassigned", label: "Não atribuídas", adminOnly: true },
    { key: "all", label: "Todas", adminOnly: true },
  ];

  // Nome exibido de um contato: 1º o nome que o atendente definiu no lápis (sessão),
  // 2º o nome do CRM (negociação), 3º o nome do WhatsApp, 4º o número.
  const nomeExibido = (c: any) => {
    const suf = String(c?.meta?.sender?.phone_number ?? "").replace(/[^0-9]/g, "").slice(-8);
    return nomesManuais[c?.id] || c?.cliente_nome_crm || (suf && agendaMap[suf]) || c?.meta?.sender?.name || fonePretty(c?.meta?.sender?.phone_number);
  };

  // Modo escrever (compose): conversa nova ainda não criada no Chatwoot.
  const emCompose = !sel && !!compose;
  const alvoConv: any = sel ?? (compose ? { id: 0, status: "open", inbox_id: compose.inboxId ?? undefined, meta: { sender: { id: 0, name: compose.nome, phone_number: compose.phone } } } : null);
  // Aviso "número sem WhatsApp": só pro alvo cujos dígitos batem com o que a checagem reprovou.
  const telAlvoDigits = String(alvoConv?.meta?.sender?.phone_number ?? "").replace(/[^0-9]/g, "");
  const avisoWhatsEl = (avisoSemWhats && telAlvoDigits === avisoSemWhats) ? (
    <div className="border-t bg-destructive/10 px-3 py-2 text-xs text-destructive flex items-start gap-2">
      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
      <span><strong>Número sem WhatsApp.</strong> A mensagem não vai ser entregue — confira o número na negociação antes de enviar.</span>
    </div>
  ) : null;

  // Caixa de resposta (texto + microfone/gravação) — usada tanto na conversa quanto no modo escrever.
  const caixaResposta = (gravando || enviandoAudio) ? (
    <div className="border-t p-2 flex items-center gap-2">
      {gravando && (
        <Button variant="ghost" size="icon" onClick={cancelarGravacao} title="Cancelar" className="h-[42px] w-[42px] shrink-0 text-destructive">
          <Trash2 className="h-4 w-4" />
        </Button>
      )}
      <div className="flex-1 flex items-center gap-2 text-sm text-muted-foreground">
        {enviandoAudio ? (
          <><Loader2 className="h-4 w-4 animate-spin" /> Enviando áudio…</>
        ) : (
          <><span className="h-2.5 w-2.5 rounded-full bg-destructive animate-pulse" /> Gravando… {fmtSeg(segGrav)}</>
        )}
      </div>
      {gravando && (
        <Button onClick={enviarAudio} size="icon" title="Enviar áudio" className="h-[42px] w-[42px] shrink-0">
          <Send className="h-4 w-4" />
        </Button>
      )}
    </div>
  ) : (
    <div className="border-t p-2 flex items-end gap-2">
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" title="Emoji" className="h-[42px] w-[42px] shrink-0 text-muted-foreground">
            <Smile className="h-5 w-5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" side="top" className="w-64 p-2">
          <div className="grid grid-cols-8 gap-0.5 max-h-52 overflow-y-auto">
            {EMOJIS.map((e, i) => (
              <button
                key={`${e}-${i}`}
                type="button"
                onClick={() => inserirEmoji(e)}
                className="h-8 w-8 rounded hover:bg-muted text-xl leading-none flex items-center justify-center"
              >
                {e}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
      <Textarea
        ref={replyRef}
        value={reply}
        onChange={(e) => setReply(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }}
        placeholder={`Responder como ${nome || "atendente"}…`}
        className="min-h-[42px] max-h-32 resize-none"
      />
      {reply.trim() ? (
        <Button onClick={enviar} disabled={sending} size="icon" className="h-[42px] w-[42px] shrink-0">
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      ) : (
        <Button onClick={iniciarGravacao} variant="outline" size="icon" title="Gravar áudio" className="h-[42px] w-[42px] shrink-0">
          <Mic className="h-4 w-4" />
        </Button>
      )}
    </div>
  );

  return (
    <AppLayout>
      <div className="mb-4 flex items-center gap-2">
        <Headset className="h-5 w-5 text-primary" />
        <h1 className="text-xl font-bold">Atendimento</h1>
      </div>

      {erro && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-sm text-amber-800 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <div>
            <p className="font-medium">Não consegui falar com o Chatwoot.</p>
            <p className="text-amber-700 dark:text-amber-300/80">{erro}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr_300px] gap-3 h-[calc(100vh-11rem)]">
        {/* Coluna 1 — lista de conversas */}
        <div className={cn("flex flex-col rounded-xl border bg-card overflow-hidden", (sel || compose) && "hidden lg:flex")}>
          {/* Busca de conversas (inclui antigas/resolvidas) */}
          <div className="p-2 border-b">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por nome ou número…"
                className="pl-8 pr-8 h-8 text-sm"
              />
              {busca && (
                <button onClick={() => setBusca("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
          {!buscaAtiva && (
            <div className="flex gap-1 p-2 border-b">
              <TabBtn active={statusTab === "open"} onClick={() => { setStatusTab("open"); setSelId(null); }}>Abertas</TabBtn>
              <TabBtn active={statusTab === "resolved"} onClick={() => { setStatusTab("resolved"); setSelId(null); }}>Resolvidas</TabBtn>
            </div>
          )}
          {isAdmin && !buscaAtiva && (
            <div className="flex gap-1 px-2 py-1.5 border-b overflow-x-auto">
              {abasAssignee.filter((a) => !a.adminOnly || isAdmin).map((a) => (
                <button
                  key={a.key}
                  onClick={() => setAssigneeTab(a.key)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors",
                    assigneeTab === a.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {a.label}
                </button>
              ))}
            </div>
          )}
          {isAdmin && !buscaAtiva && atendentes.length > 0 && (
            <div className="flex items-center gap-2 px-2 py-1.5 border-b text-xs">
              <span className="text-muted-foreground shrink-0">Atendente:</span>
              <select
                value={filtroAtendente}
                onChange={(e) => setFiltroAtendente(e.target.value)}
                className="flex-1 h-7 rounded-md border bg-background px-2 text-xs"
              >
                <option value="">Todos</option>
                {atendentes.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
          )}

          <div className="flex-1 overflow-y-auto">
            {(!buscaAtiva && loading) ? (
              <div className="flex items-center justify-center py-10 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>
            ) : (
              <>
                {/* Buscando: aviso pequeno (NÃO cobre a tela). A opção "iniciar nova conversa"
                    logo abaixo aparece na hora, sem esperar a busca terminar. */}
                {buscaAtiva && buscando && (
                  <div className="flex items-center justify-center gap-2 py-3 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando conversas…
                  </div>
                )}
                {listaExibida.length === 0 ? (
                  // Só diz "Nenhuma" quando REALMENTE terminou de carregar (senão a aba Resolvidas,
                  // cuja 1ª página é quase toda Financeiro/filtrada, mostrava "Nenhuma" no meio do load).
                  (buscaAtiva ? !buscando : !carregandoMais) && (
                    <p className="text-center text-sm text-muted-foreground py-8 px-4">
                      {buscaAtiva ? "Nenhuma conversa com esse nome." : `Nenhuma conversa ${statusTab === "open" ? "aberta" : "resolvida"} aqui.`}
                    </p>
                  )
                ) : (
                  listaExibida.map((c) => {
                    const s = c.meta?.sender;
                    const last = c.last_non_activity_message?.content ?? c.messages?.[c.messages.length - 1]?.content ?? "";
                    return (
                      <button
                        key={c.id}
                        onClick={() => { setCompose(null); setAvisoSemWhats(null); setSelId(c.id); }}
                        className={cn(
                          "w-full text-left flex gap-3 px-3 py-2.5 border-b hover:bg-muted/50 transition-colors",
                          selId === c.id && "bg-muted",
                        )}
                      >
                        <Avatar nome={nomeExibido(c)} foto={s?.thumbnail} className="h-9 w-9 text-xs" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-sm truncate">{nomeExibido(c)}</span>
                            <span className="text-[10px] text-muted-foreground shrink-0">{hora(c.timestamp)}</span>
                          </div>
                          <p className="text-xs text-muted-foreground truncate">{last || "—"}</p>
                          {c.atendente_nome && <p className="text-[10px] text-muted-foreground truncate">Atendente: {c.atendente_nome}</p>}
                        </div>
                        {!!c.unread_count && <span className="self-center h-2 w-2 rounded-full bg-primary shrink-0" />}
                      </button>
                    );
                  })
                )}
                {/* "Carregar mais 25": aparece no fim das abertas quando o Chatwoot ainda tem mais.
                    Assim nenhuma conversa aberta some da tela em dia cheio. */}
                {!buscaAtiva && statusTab === "open" && temMais && !carregandoMais && listaExibida.length > 0 && (
                  <button
                    onClick={carregarMais}
                    disabled={carregandoPagina}
                    className="w-full flex items-center justify-center gap-2 py-3 text-xs font-medium text-primary hover:bg-muted/50 transition-colors border-t disabled:opacity-60"
                  >
                    {carregandoPagina
                      ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando…</>
                      : "Carregar mais 25"}
                  </button>
                )}
                {/* Nada é escondido: enquanto o resto das páginas carrega, avisa (mesmo com a lista ainda
                    vazia — ex.: Resolvidas, cuja 1ª página é quase toda Financeiro/filtrada). */}
                {!buscaAtiva && carregandoMais && (
                  <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Carregando as demais conversas…
                  </div>
                )}
                {/* Buscar por nome: primeiro as conversas (acima); aqui embaixo, iniciar nova a partir do CRM. */}
                {buscaAtiva && (contatos.length > 0 || agendaMatches.length > 0 || pareceNumero(busca)) && (
                  <div className="border-t">
                    <p className="px-3 pt-2 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Iniciar nova conversa</p>
                    {inboxesEnvio.length > 1 && (
                      <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
                        <span className="shrink-0">Enviar pelo número:</span>
                        <select
                          value={inboxEnvio ?? ""}
                          onChange={(e) => setInboxEnvio(Number(e.target.value))}
                          className="flex-1 h-7 rounded-md border bg-background px-2 text-xs"
                        >
                          {inboxesEnvio.map((i) => <option key={i.inbox_id} value={i.inbox_id}>{i.nome}</option>)}
                        </select>
                      </div>
                    )}
                    {contatos.map((c, i) => (
                      <button
                        key={`ct-${c.deal_id}-${i}`}
                        onClick={() => abrirContatoCrm(c)}
                        disabled={iniciando}
                        className="flex items-center gap-2 px-3 py-2 border-t text-sm hover:bg-primary/5 transition-colors w-full text-left"
                      >
                        <Plus className="h-4 w-4 shrink-0 text-primary" />
                        <span className="min-w-0 flex-1 truncate">
                          Iniciar com <strong>{c.cliente_nome}</strong>
                          <span className="text-muted-foreground"> · {fonePretty(c.telefone)}{c.empreendimento_nome ? ` · ${c.empreendimento_nome}` : ""}</span>
                        </span>
                      </button>
                    ))}
                    {agendaMatches.map((a, i) => (
                      <button
                        key={`ag-${i}-${a.telefone}`}
                        onClick={() => abrirAgenda(a)}
                        disabled={iniciando}
                        className="flex items-center gap-2 px-3 py-2 border-t text-sm hover:bg-primary/5 transition-colors w-full text-left"
                      >
                        <Plus className="h-4 w-4 shrink-0 text-primary" />
                        <span className="min-w-0 flex-1 truncate">
                          Iniciar com <strong>{a.nome}</strong>
                          <span className="text-muted-foreground"> · {fonePretty("+" + a.telefone)} · agenda ({a.inboxNome})</span>
                        </span>
                      </button>
                    ))}
                    {pareceNumero(busca) && (
                      <button
                        onClick={iniciarConversa}
                        disabled={iniciando}
                        className="flex items-center gap-2 px-3 py-2 border-t text-sm text-primary hover:bg-primary/5 transition-colors w-full text-left"
                      >
                        {iniciando ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : <Plus className="h-4 w-4 shrink-0" />}
                        <span className="truncate">Iniciar conversa com o número <strong>{busca.trim()}</strong></span>
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Coluna 2 — conversa + resposta */}
        <div className={cn("flex flex-col rounded-xl border bg-card overflow-hidden", (!sel && !compose && !abrindoTel) && "hidden lg:flex")}>
          {emCompose ? (
            <>
              {/* Modo escrever — nova conversa (ainda não criada) */}
              <div className="flex items-center gap-2 px-3 py-2 border-b">
                <button className="lg:hidden p-1" onClick={fecharConversa}><ArrowLeft className="h-4 w-4" /></button>
                <Avatar nome={compose!.nome} className="h-8 w-8 text-xs" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm truncate">{compose!.nome || fonePretty(compose!.phone)}</p>
                  <p className="text-[11px] text-muted-foreground truncate">Nova conversa</p>
                </div>
                <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={fecharConversa} title="Fechar"><X className="h-4 w-4" /></Button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center text-center text-muted-foreground gap-1 bg-muted/20">
                <Send className="h-8 w-8 opacity-30" />
                <p className="text-sm">Escreva a 1ª mensagem para <strong>{compose!.nome || fonePretty(compose!.phone)}</strong>.</p>
                <p className="text-xs">A conversa só é criada quando você enviar.</p>
              </div>
              {avisoWhatsEl}
              {caixaResposta}
            </>
          ) : (!sel && abrindoTel) ? (
            <>
              {/* Abrindo via "Conversar": painel aparece NA HORA com o nome/telefone da negociação. */}
              <div className="flex items-center gap-2 px-3 py-2 border-b">
                <button className="lg:hidden p-1" onClick={fecharConversa}><ArrowLeft className="h-4 w-4" /></button>
                <Avatar nome={abrindoTel.nome || fonePretty(abrindoTel.phone)} className="h-8 w-8 text-xs" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm truncate">{abrindoTel.nome || fonePretty(abrindoTel.phone)}</p>
                  <p className="text-[11px] text-muted-foreground truncate">{fonePretty(abrindoTel.phone)}</p>
                </div>
              </div>
              <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground gap-2">
                <Loader2 className="h-5 w-5 animate-spin" />
                <p className="text-sm">Abrindo conversa…</p>
              </div>
            </>
          ) : !sel ? (
            <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground gap-2">
              <Headset className="h-10 w-10 opacity-30" />
              <p className="text-sm">Escolha uma conversa para começar a atender.</p>
            </div>
          ) : (
            <>
              {/* Cabeçalho da conversa */}
              <div className="flex items-center gap-2 px-3 py-2 border-b">
                <button className="lg:hidden p-1" onClick={fecharConversa}><ArrowLeft className="h-4 w-4" /></button>
                <Avatar nome={nomeExibido(sel)} foto={sel.meta?.sender?.thumbnail} className="h-8 w-8 text-xs" />
                <div className="min-w-0 flex-1">
                  {editandoNome ? (
                    <div className="flex items-center gap-1">
                      <Input
                        autoFocus
                        value={nomeEdit}
                        onChange={(e) => setNomeEdit(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") salvarNomeContato(); if (e.key === "Escape") setEditandoNome(false); }}
                        placeholder="Nome do contato"
                        className="h-7 text-sm"
                      />
                      <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" disabled={salvandoNome} onClick={salvarNomeContato}>
                        {salvandoNome ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => setEditandoNome(false)}>
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <p className="font-medium text-sm truncate">{nomeExibido(sel)}</p>
                      <button
                        type="button"
                        title="Dar/editar o nome deste contato"
                        className="p-0.5 text-muted-foreground hover:text-foreground shrink-0"
                        onClick={() => { setNomeEdit(nomesManuais[sel.id] || sel.cliente_nome_crm || sel.meta?.sender?.name || ""); setEditandoNome(true); }}
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                  <p className="text-[11px] text-muted-foreground truncate">
                    {sel.atendente_nome ? `Atendente: ${sel.atendente_nome}` : (sel.meta?.assignee ? `Atendente: ${sel.meta.assignee.name}` : "Sem atendente")}
                  </p>
                </div>

                {/* Transferir */}
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="h-8 gap-1.5" disabled={busy}>
                      <UserPlus className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Transferir</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-56 p-1">
                    <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">Transferir para…</p>
                    <div className="max-h-64 overflow-y-auto">
                      {agents.length === 0 && <p className="px-2 py-2 text-xs text-muted-foreground">Nenhum atendente cadastrado no Chatwoot ainda.</p>}
                      {agents.map((a) => (
                        <button key={a.id} onClick={() => transferir(a)} className="w-full text-left flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-muted text-sm">
                          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-semibold">{iniciais(a.name)}</div>
                          <span className="truncate">{a.name}</span>
                        </button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>

                {/* Resolver / Reabrir */}
                <Button variant={sel.status === "resolved" ? "outline" : "default"} size="sm" className="h-8 gap-1.5" onClick={resolverOuReabrir} disabled={busy}>
                  {sel.status === "resolved" ? <RotateCcw className="h-3.5 w-3.5" /> : <CheckCheck className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">{sel.status === "resolved" ? "Reabrir" : "Resolver"}</span>
                </Button>
              </div>

              {/* Mensagens */}
              <div
                ref={msgsBoxRef}
                onScroll={() => { const el = msgsBoxRef.current; if (el) grudarRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
                className="flex-1 overflow-y-auto p-3 space-y-2 bg-muted/20"
              >
                {carregandoMsgs && msgs.length === 0 && (
                  <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Carregando mensagens…
                  </div>
                )}
                {msgs.filter((m) => m.message_type !== 2 && !m.private).map((m, index, visiveis) => {
                  const mine = m.message_type === 1;
                  const novoDia = index === 0 || chaveDia(m.created_at) !== chaveDia(visiveis[index - 1].created_at);
                  return (
                    <div key={m.id}>
                      {novoDia && (
                        <div className="flex justify-center py-2">
                          <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground shadow-sm">
                            {rotuloDia(m.created_at)}
                          </span>
                        </div>
                      )}
                      <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
                        <div className={cn(
                          "max-w-[78%] rounded-2xl px-3 py-1.5 text-sm break-words",
                          mine ? "bg-primary text-primary-foreground rounded-br-sm" : "bg-card border rounded-bl-sm",
                        )}>
                          {(m.attachments ?? []).map((a) => <Anexo key={a.id} att={a} mine={mine} />)}
                          {m.content && <div className="whitespace-pre-wrap">{limpaAssinatura(m.content)}</div>}
                          {!m.content && !(m.attachments?.length) && <span className="italic opacity-60">(sem texto)</span>}
                          <div className={cn("text-[10px] mt-0.5 text-right", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>{hora(m.created_at)}</div>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>

              {/* Caixa de resposta */}
              {avisoWhatsEl}
              {sel.status !== "resolved" ? caixaResposta : (
                <div className="border-t p-3 text-center text-xs text-muted-foreground">
                  Conversa resolvida. Reabra para responder (ou o cliente reabre ao mandar mensagem).
                </div>
              )}
            </>
          )}
        </div>

        {/* Coluna 3 — painel da negociação (Fase 2) */}
        <div className="flex-col rounded-xl border bg-card overflow-hidden hidden lg:flex">
          {!alvoConv ? (
            <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm px-4 text-center">
              O painel da negociação aparece aqui ao abrir uma conversa.
            </div>
          ) : (
            <AtendimentoDealPanel phone={alvoConv.meta?.sender?.phone_number} nome={alvoConv.meta?.sender?.name} />
          )}
        </div>
      </div>
    </AppLayout>
  );
}

function Anexo({ att, mine }: { att: CwAttachment; mine: boolean }) {
  const url = att.data_url;
  if (!url) return null;
  if (att.file_type === "image") {
    return <img src={url} alt="imagem" loading="lazy" onClick={() => window.open(url, "_blank")} className="rounded-lg max-w-full max-h-64 mb-1 cursor-pointer block" />;
  }
  if (att.file_type === "audio") {
    return <audio controls src={url} className="max-w-full mb-1" />;
  }
  if (att.file_type === "video") {
    return <video controls src={url} className="rounded-lg max-w-full max-h-64 mb-1" />;
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" className={cn("flex items-center gap-1.5 underline mb-1", mine ? "text-primary-foreground" : "text-primary")}>
      <Paperclip className="h-3.5 w-3.5 shrink-0" /> {att.extension ? att.extension.toUpperCase() : "Arquivo"}
    </a>
  );
}

function Avatar({ nome, foto, className }: { nome?: string | null; foto?: string | null; className?: string }) {
  const [erro, setErro] = useState(false);
  const base = "shrink-0 rounded-full flex items-center justify-center font-semibold overflow-hidden";
  if (foto && !erro) {
    return <img src={foto} alt="" onError={() => setErro(true)} className={cn(base, "object-cover bg-muted", className)} />;
  }
  return <div className={cn(base, "bg-primary/10 text-primary", className)}>{iniciais(nome ?? undefined)}</div>;
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex-1 px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
        active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}
