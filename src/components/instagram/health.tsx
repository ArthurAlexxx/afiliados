"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";

export type IgHealth = {
  ok: boolean;
  status: "conectado" | "desconectado" | "erro";
  error?: string | null;
  checkedAt?: string | null;
  mode?: string | null;
  dryRun?: boolean;
  approval?: boolean;
  account?: { username?: string | null; name?: string | null; picture?: string | null; followers?: number | null; following?: number | null; posts?: number | null } | null;
  quota?: { used: number; total: number } | null;
  posts?: Record<string, number> | null;
  videos?: number | null;
  lastPublished?: Quando;
  lastError?: string | null;
  autoDm?: { on?: boolean; hasLink?: boolean; last7d?: { sent?: number } | null; lastSent?: Quando; checkedAt?: Quando } | null;
};

const n = (v: number | null | undefined) => (v == null ? "—" : v.toLocaleString("pt-BR"));
/** Data vinda como texto ("2026-12-10 00:15:00", ISO) ou número (segundos ou milissegundos). */
const toDate = (v: string | number) =>
  typeof v === "number" ? new Date(v < 1e12 ? v * 1000 : v) : new Date(/[TZ]/.test(v) ? v : v.replace(" ", "T") + "Z");
type Quando = string | number | { at?: string | number | null; created_at?: string | null } | null | undefined;
/** A API manda a hora solta ou dentro de um objeto ({ at } do último post, { created_at } da última DM). */
const when = (q: Quando) => {
  const iso = q && typeof q === "object" ? q.at ?? q.created_at ?? null : q;
  return iso ? toDate(iso).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).replace(".", "") : "—";
};

export function useIgHealth() {
  const [h, setH] = React.useState<IgHealth | null>(null);
  const load = React.useCallback(async (force = false) => {
    try {
      setH(await api<IgHealth>(`/api/instagram/health${force ? "?force=1" : ""}`));
    } catch (e) {
      setH({ ok: false, status: "erro", error: (e as Error).message });
    }
  }, []);
  React.useEffect(() => {
    load();
    const t = setInterval(() => load(), 60000);
    return () => clearInterval(t);
  }, [load]);
  return { h, load };
}

/** Card completo da conexão com o Instagram (Configurações). */
export function InstagramHealthCard() {
  const { h, load } = useIgHealth();
  const [testing, setTesting] = React.useState(false);
  const a = h?.account;
  const quotaPct = h?.quota ? Math.min(100, (h.quota.used / Math.max(1, h.quota.total)) * 100) : 0;
  return (
    <section className="rounded-[26px] bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="relative flex size-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-[#feda75] via-[#d62976] to-[#4f5bd5] p-[2px]">
            {a?.picture ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.picture} alt="" className="size-full rounded-full border-2 border-white object-cover" />
            ) : (
              <span className="size-full rounded-full border-2 border-white bg-muted" />
            )}
          </span>
          <div>
            <h2 className="text-[15px] font-bold">Instagram</h2>
            <div className="text-[12.5px] text-muted-foreground">{h ? (a?.username ? `@${a.username}${a.name ? ` · ${a.name}` : ""}` : "Sem conta") : <Skel w={140} h={10} />}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {h ? (
            <span className={cn("inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-bold", h.ok ? "bg-primary-soft text-primary" : "bg-red-50 text-danger")}>
              {h.ok ? <CheckCircle2 className="size-3.5" /> : <AlertTriangle className="size-3.5" />}
              {h.status === "conectado" ? "Conectado" : h.status === "desconectado" ? "Desconectado" : "Com erro"}
            </span>
          ) : (
            <Skel w={100} h={32} />
          )}
          <button
            onClick={async () => {
              setTesting(true);
              await load(true);
              setTesting(false);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-[12px] font-semibold hover:border-primary hover:text-primary"
          >
            <RefreshCw className={cn("size-3.5", testing && "animate-spin")} /> Testar agora
          </button>
        </div>
      </div>
      {h?.error ? <p className="mt-3 rounded-[14px] bg-red-50 px-3 py-2 text-[12px] text-danger">{h.error}</p> : null}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
        {(
          [
            ["Seguidores", n(a?.followers)],
            ["Seguindo", n(a?.following)],
            ["Posts", n(a?.posts)],
            ["Vídeos na biblioteca", n(h?.videos)],
            ["Para aprovar", n(h?.posts?.draft ?? 0)],
            ["Agendados", n(h?.posts?.scheduled ?? 0)],
            ["Último publicado", when(h?.lastPublished)],
            ["Modo", h ? (h.dryRun ? "Teste (simula)" : "Publicando") : "—"],
          ] as const
        ).map(([l, v]) => (
          <div key={l} className="rounded-[18px] bg-muted/80 px-3 py-2.5">
            <div className="text-[11px] text-muted-foreground">{l}</div>
            <div className="mt-0.5 truncate text-[14px] font-bold tabular-nums">{h ? v : <Skel w={50} h={12} />}</div>
          </div>
        ))}
      </div>
      <div className="mt-4">
        <div className="mb-1.5 flex justify-between text-[12px]">
          <span className="font-semibold">Cota de publicação (24 h)</span>
          <span className="text-muted-foreground tabular-nums">{h?.quota ? `${h.quota.used} de ${h.quota.total}` : "—"}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div className={cn("h-full rounded-full", quotaPct > 80 ? "bg-warning" : "bg-primary")} style={{ width: `${quotaPct}%` }} />
        </div>
        <div className="mt-2 flex flex-wrap justify-between gap-2 text-[11.5px] text-muted-foreground">
          <span>{h?.lastError ? `Último erro: ${h.lastError}` : "Sem erros recentes"}</span>
          {h?.autoDm ? (
            <a href="/instagram/dm" className={cn("font-semibold hover:underline", h.autoDm.on && h.autoDm.hasLink ? "text-primary" : "text-danger")}>
              DM automática {h.autoDm.on ? (h.autoDm.hasLink ? "ligada" : "ligada, mas sem link") : "desligada"} · {h.autoDm.last7d?.sent ?? 0} enviadas em 7 dias
            </a>
          ) : null}
          <span>Conferido {when(h?.checkedAt)}</span>
        </div>
      </div>
    </section>
  );
}
