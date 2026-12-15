// Retrospectiva 2026 ("Wrapped" da Young) dentro do Pingolead.
//
// Como funciona:
// - `useRetrospectiva()` chama a RPC `marketing.retrospectiva_minha()` (security definer:
//   cada pessoa só enxerga os PRÓPRIOS números, pelo e-mail do JWT). Retorna o objeto de
//   dados (nome, funil, leads, visitas, vendas, jornada, perfil, melhor mês…) + `visto`.
//   Devolve `null` quando a pessoa logada não está na lista da retrospectiva.
// - O visual fica em `public/retrospectiva.html` (template animado). A gente só joga o
//   JSON pra dentro do iframe via postMessage (`retro-ready` ⇄ `retro-data`). Assim o mesmo
//   template serve todo mundo; o que muda é o JSON de cada um.
// - Abre sozinha 1x por carregamento quando `visto === false`; nada em localStorage
//   (react-query guarda só em memória, por usuário).
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { marketingDb } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const EVENTO_ABRIR = "retro:abrir";
const abrirRetrospectiva = () => window.dispatchEvent(new Event(EVENTO_ABRIR));

type RetroData = Record<string, unknown> & { visto?: boolean };

function useRetrospectiva() {
  const { user } = useAuth();
  return useQuery<RetroData | null>({
    queryKey: ["retrospectiva-minha", user?.id],
    enabled: !!user,
    staleTime: Infinity, // 1x por carregamento; só em memória (sem localStorage)
    gcTime: Infinity,
    retry: false,
    queryFn: async () => {
      const { data, error } = await marketingDb.rpc("retrospectiva_minha");
      if (error) throw error;
      return (data as RetroData) ?? null; // null = sem retrospectiva pra essa pessoa
    },
  });
}

// Botão do cabeçalho (desktop). Só aparece pra quem tem retrospectiva.
export function RetrospectivaBotao({ className }: { className?: string }) {
  const { data } = useRetrospectiva();
  if (!data) return null;
  return (
    <button
      onClick={abrirRetrospectiva}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/20",
        className,
      )}
    >
      <Sparkles className="h-4 w-4" /> Sua retrospectiva 2026
    </button>
  );
}

// Sempre montado (fora do header): cuida do modal, do botão flutuante no celular e da
// abertura automática 1x quando a pessoa ainda não viu.
export function Retrospectiva() {
  const { data } = useRetrospectiva();
  const [aberta, setAberta] = useState(false);
  const [pronto, setPronto] = useState(false); // iframe carregado e dados entregues
  const boxRef = useRef<HTMLDivElement>(null);
  const autoAbriu = useRef(false);

  const enviarDados = () => {
    const win = boxRef.current?.querySelector("iframe")?.contentWindow;
    if (win && data) win.postMessage({ type: "retro-data", data }, "*");
  };

  // Entrega os dados quando o template avisa que está pronto (`retro-ready`); o onLoad do
  // iframe reforça. O iframe fica SEMPRE montado (escondido) pra abrir instantâneo.
  useEffect(() => {
    const onReady = (e: MessageEvent) => {
      const win = boxRef.current?.querySelector("iframe")?.contentWindow;
      if (e.data?.type === "retro-ready" && e.source === win) {
        enviarDados();
        setPronto(true);
      }
    };
    window.addEventListener("message", onReady);
    return () => window.removeEventListener("message", onReady);
  }, [data]);

  // Abre sozinha 1x — só quando o iframe já está pronto, pra abrir limpo (sem tela preta).
  useEffect(() => {
    if (data && data.visto === false && pronto && !autoAbriu.current) {
      autoAbriu.current = true;
      setAberta(true);
    }
  }, [data, pronto]);

  // Ouve o botão do header.
  useEffect(() => {
    const abrir = () => setAberta(true);
    window.addEventListener(EVENTO_ABRIR, abrir);
    return () => window.removeEventListener(EVENTO_ABRIR, abrir);
  }, []);

  // Fecha com ESC.
  useEffect(() => {
    if (!aberta) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberta(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aberta]);

  // Marca como vista ao abrir (fire-and-forget).
  useEffect(() => {
    if (!aberta) return;
    (marketingDb.rpc("retrospectiva_marcar_vista") as Promise<unknown>).then(
      () => {},
      () => {},
    );
  }, [aberta]);

  if (!data) return null;

  return (
    <>
      {/* Botão flutuante (celular) */}
      <button
        onClick={abrirRetrospectiva}
        className="fixed bottom-20 right-4 z-40 flex items-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-lg md:hidden"
      >
        <Sparkles className="h-4 w-4" /> Retrospectiva 2026
      </button>

      {/* Overlay SEMPRE montado: o iframe carrega escondido e abre na hora (sem tela preta).
          Fechado = invisível e sem capturar clique. */}
      <div
        className={cn(
          "fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-2 transition-opacity duration-150",
          aberta ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={(e) => {
          if (e.target === e.currentTarget) setAberta(false);
        }}
      >
        {aberta && (
          <button
            onClick={() => setAberta(false)}
            aria-label="Fechar"
            className="fixed right-4 top-3 z-[61] text-3xl leading-none text-white/80 hover:text-white"
          >
            ×
          </button>
        )}
        <div
          ref={boxRef}
          className="h-[94vh] max-w-full overflow-hidden rounded-2xl bg-black"
          style={{ aspectRatio: "9 / 16" }}
        >
          <iframe
            title="Retrospectiva 2026"
            src="/retrospectiva.html"
            allow="autoplay; web-share"
            className="h-full w-full border-0"
            onLoad={() => {
              enviarDados();
              setPronto(true);
            }}
          />
        </div>
      </div>
    </>
  );
}
