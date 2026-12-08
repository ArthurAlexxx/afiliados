"use client";

import * as React from "react";
import { toast } from "sonner";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bookmark,
  ChevronDown,
  Clock,
  ExternalLink,
  Eye,
  Heart,
  Link2,
  MessageCircle,
  RefreshCw,
  Send,
  Share2,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";
import { InstagramTabs } from "@/components/instagram/tabs";

/* ---------------- tipos (GET /api/instagram/insights) ---------------- */

type Period = 1 | 7 | 30;
type DmInfo = { status: string; reason: string | null; error: string | null; publicReply: string | null; at: string } | null;
type Media = {
  id: string;
  title: string | null;
  caption: string;
  type: "reels" | "foto" | "carrossel";
  permalink: string | null;
  thumb: string | null;
  at: string;
  likes: number;
  comments: number;
  views: number | null;
  reach: number | null;
  shares: number | null;
  saved: number | null;
  interactions: number | null;
  avgWatchMs: number | null;
  totalWatchMs: number | null;
  skipRate: number | null;
  profileVisits: number | null;
  follows: number | null;
  engagement: number | null;
  dm: { sent: number; total: number };
};
type Comment = { id: string; mediaId: string; permalink: string | null; username: string | null; text: string; at: string; likes: number; mine: boolean; replies: { username: string | null; text: string; at: string }[]; dm: DmInfo };
type Data = {
  ok: boolean;
  error?: string;
  at: number;
  period: Period;
  account: { username: string; name: string | null; bio: string | null; picture: string | null; followers: number | null; following: number | null; posts: number | null; website: string | null };
  totals: Record<string, number | null>;
  days: { day: string; reach?: number; newFollowers?: number; followers?: number }[];
  media: Media[];
  comments: Comment[];
  audience: Record<string, { key: string; value: number }[]>;
  autoDm: { period: Record<string, number>; recent: { username: string | null; text: string; reason: string | null; media_id: string; permalink: string | null; created_at: string; title: string | null }[] };
  errors: Record<string, string>;
};

/* ---------------- formatação ---------------- */

const n = (v: number | null | undefined) => (v == null ? "—" : v.toLocaleString("pt-BR"));
const compact = (v: number | null | undefined) => (v == null ? "—" : v >= 10000 ? new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(v) : v.toLocaleString("pt-BR"));
const pct = (v: number | null | undefined) => (v == null ? "—" : `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);
const secs = (ms: number | null | undefined) => (ms == null ? "—" : `${(ms / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s`);
const hours = (ms: number | null | undefined) => (ms == null ? "—" : ms >= 3600_000 ? `${(ms / 3600_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h` : `${Math.round(ms / 60_000)} min`);
const toDate = (iso: string) => new Date(/[TZ]/.test(iso) ? iso : iso.replace(" ", "T") + "Z");
const when = (iso?: string | null) =>
  iso ? toDate(iso).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).replace(".", "") : "—";
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - toDate(iso).getTime()) / 60000));
  if (m < 1) return "agora";
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  return `há ${Math.round(h / 24)} d`;
};
const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");

const DM_STATUS: Record<string, [string, string]> = {
  sent: ["DM enviada", "bg-primary-soft text-primary"],
  skipped: ["Não mandou", "bg-muted text-muted-foreground"],
  dup: ["Já tinha recebido", "bg-muted text-muted-foreground"],
  failed: ["DM falhou", "bg-red-50 text-danger"],
};
const REASON: Record<string, string> = { palavra: "palavra-chave", emoji: "emoji", ia: "IA", ignorado: "sem interesse" };
const ERR_LABEL: Record<string, string> = {
  profile: "Perfil",
  media: "Posts",
  comments: "Comentários",
  "publico.age": "Público por idade",
  "publico.gender": "Público por gênero",
  "publico.city": "Público por cidade",
  "serie.reach": "Alcance por dia",
  "serie.follower_count": "Novos seguidores por dia",
};

/* ---------------- peças ---------------- */

function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return <section className={cn("min-w-0 rounded-[26px] bg-card p-5", className)}>{children}</section>;
}

function Head({ icon: Icon, title, sub, right }: { icon: React.ElementType; title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border text-foreground/70">
          <Icon className="size-[17px]" strokeWidth={1.9} />
        </span>
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold">{title}</h2>
          {sub ? <p className="truncate text-[12px] text-muted-foreground">{sub}</p> : null}
        </div>
      </div>
      {right}
    </div>
  );
}

function Seg<T extends string | number>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="scroll-thin flex max-w-full items-center gap-1 overflow-x-auto rounded-full bg-muted p-1">
      {options.map(([k, l]) => (
        <button
          key={String(k)}
          onClick={() => onChange(k)}
          className={cn("flex h-7 shrink-0 items-center rounded-full px-3 text-[12px] font-semibold transition-colors", value === k ? "bg-card text-foreground shadow-sm" : "text-foreground/60 hover:text-foreground")}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

/** Gráfico de linha simples em SVG, com ponto e valor ao passar o mouse/dedo. */
function LineChart({ points, ready }: { points: { label: string; value: number | null }[]; ready: boolean }) {
  const [hover, setHover] = React.useState<number | null>(null);
  const W = 640;
  const H = 180;
  const P = { l: 8, r: 8, t: 14, b: 22 };
  const vals = points.map((p) => p.value).filter((v): v is number => v != null);
  if (!ready) return <Skel w="100%" h={H} round="lg" />;
  if (vals.length < 2)
    return (
      <div className="flex h-[180px] items-center justify-center rounded-[18px] bg-muted/60 px-6 text-center text-[12.5px] text-muted-foreground">
        Ainda não há dias suficientes para o gráfico. Ele vai se formando dia a dia.
      </div>
    );
  const max = Math.max(...vals);
  const min = Math.min(0, ...vals);
  const x = (i: number) => P.l + (i * (W - P.l - P.r)) / Math.max(1, points.length - 1);
  const y = (v: number) => P.t + (H - P.t - P.b) * (1 - (v - min) / Math.max(1, max - min));
  const segs: string[] = [];
  let open = false;
  points.forEach((p, i) => {
    if (p.value == null) {
      open = false;
      return;
    }
    segs.push(`${open ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`);
    open = true;
  });
  const first = points.findIndex((p) => p.value != null);
  const last = points.length - 1 - [...points].reverse().findIndex((p) => p.value != null);
  const area = `${segs.join(" ")} L${x(last)},${H - P.b} L${x(first)},${H - P.b} Z`;
  const h = hover != null ? points[hover] : null;
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-[180px] w-full touch-none"
        preserveAspectRatio="none"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const i = Math.round(((e.clientX - r.left) / r.width) * (points.length - 1));
          setHover(Math.max(0, Math.min(points.length - 1, i)));
        }}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id="ig-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={P.l} x2={W - P.r} y1={P.t + (H - P.t - P.b) * f} y2={P.t + (H - P.t - P.b) * f} stroke="var(--border)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
        ))}
        <path d={area} fill="url(#ig-area)" />
        <path d={segs.join(" ")} fill="none" stroke="var(--primary)" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {hover != null && h?.value != null ? <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="var(--primary)" strokeOpacity={0.35} vectorEffect="non-scaling-stroke" /> : null}
      </svg>
      {hover != null && h?.value != null ? (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-foreground px-2.5 py-1 text-[11.5px] font-semibold text-white"
          style={{ left: `clamp(48px, ${(x(hover) / W) * 100}%, calc(100% - 48px))` }}
        >
          {h.label}: {n(h.value)}
        </div>
      ) : null}
      <div className="mt-1 flex justify-between text-[10.5px] text-muted-foreground">
        <span>{points[0]?.label}</span>
        <span>{points[Math.floor(points.length / 2)]?.label}</span>
        <span>{points[points.length - 1]?.label}</span>
      </div>
    </div>
  );
}

function Bars({ rows, ready, label }: { rows?: { key: string; value: number }[]; ready: boolean; label: (k: string) => string }) {
  if (!ready)
    return (
      <div className="flex flex-col gap-2">
        {[1, 2, 3, 4].map((i) => (
          <Skel key={i} w="100%" h={14} />
        ))}
      </div>
    );
  if (!rows?.length) return <p className="text-[12px] text-muted-foreground">Sem dado ainda.</p>;
  const total = rows.reduce((s, r) => s + r.value, 0) || 1;
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r) => (
        <div key={r.key} className="flex items-center gap-2 text-[12px]">
          <span className="w-24 shrink-0 truncate text-foreground/80">{label(r.key)}</span>
          <span className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
            <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${(r.value / total) * 100}%` }} />
          </span>
          <span className="w-10 shrink-0 text-right tabular-nums text-muted-foreground">{Math.round((r.value / total) * 100)}%</span>
        </div>
      ))}
    </div>
  );
}

function Thumb({ m, className }: { m: Media; className?: string }) {
  const [bad, setBad] = React.useState(false);
  return m.thumb && !bad ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={m.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} className={cn("shrink-0 rounded-[14px] bg-muted object-cover", className)} />
  ) : (
    <span className={cn("flex shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-tr from-[#feda75] via-[#d62976] to-[#4f5bd5] text-white", className)}>
      <Eye className="size-4" />
    </span>
  );
}

function DmBadge({ dm, mine }: { dm: DmInfo; mine?: boolean }) {
  if (mine) return <span className="whitespace-nowrap rounded-full bg-muted px-2.5 py-1 text-[11px] font-bold text-muted-foreground">Nosso</span>;
  if (!dm) return <span className="whitespace-nowrap rounded-full bg-muted px-2.5 py-1 text-[11px] font-bold text-muted-foreground">Fora da automação</span>;
  const [l, c] = DM_STATUS[dm.status] || [dm.status, "bg-muted text-muted-foreground"];
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold", c)}>
      {dm.status === "sent" ? <Send className="size-3" /> : null}
      {l}
    </span>
  );
}

function CommentRow({ c, i, showPost, title }: { c: Comment; i: number; showPost?: boolean; title?: string | null }) {
  return (
    <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: Math.min(i, 10) * 0.02 }} className="flex items-start gap-3 border-t border-border py-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-[#feda75] via-[#d62976] to-[#4f5bd5] text-[13px] font-bold text-white">{(c.username || "?")[0].toUpperCase()}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px]">
          <span className="font-bold">@{c.username || "?"}</span>
          <span className="text-muted-foreground">{when(c.at)}</span>
          {showPost && title ? <span className="truncate rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-semibold text-foreground/70">{title}</span> : null}
        </div>
        <p className="mt-0.5 break-words text-[13px]">{c.text}</p>
        {c.dm?.reason && c.dm.status !== "skipped" ? <p className="mt-0.5 text-[11.5px] text-muted-foreground">Motivo da DM: {REASON[c.dm.reason] || c.dm.reason}</p> : null}
        {c.dm?.error ? <p className="mt-0.5 break-words text-[11.5px] text-danger">{c.dm.error}</p> : null}
        {c.replies.length ? (
          <div className="mt-1.5 flex flex-col gap-1 border-l-2 border-border pl-2.5">
            {c.replies.map((r, k) => (
              <p key={k} className="break-words text-[12px] text-foreground/80">
                <b>@{r.username}</b> {r.text}
              </p>
            ))}
          </div>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <DmBadge dm={c.dm} mine={c.mine} />
        {c.permalink ? (
          <a href={c.permalink} target="_blank" rel="noreferrer" aria-label="Ver post" className="flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
            <ExternalLink className="size-3.5" />
          </a>
        ) : null}
      </div>
    </motion.div>
  );
}

/* ---------------- tela ---------------- */

type Sort = "recentes" | "views" | "reach" | "engagement" | "comments";
type ChartKind = "reach" | "followers" | "newFollowers";
type CFilter = "all" | "sent" | "not" | "out";

export default function InstagramResultados() {
  const [period, setPeriod] = React.useState<Period>(7);
  const [d, setD] = React.useState<Data | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [sort, setSort] = React.useState<Sort>("recentes");
  const [chart, setChart] = React.useState<ChartKind>("reach");
  const [open, setOpen] = React.useState<string | null>(null);
  const [cf, setCf] = React.useState<CFilter>("all");
  const [showErr, setShowErr] = React.useState(false);
  const [, tick] = React.useState(0);

  const load = React.useCallback(async (p: Period, force = false) => {
    setLoading(true);
    try {
      const r = await api<Data>(`/api/instagram/insights?period=${p}${force ? "&force=1" : ""}`);
      setD(r);
      setErr(null);
      if (force) toast.success("Dados atualizados agora");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  React.useEffect(() => {
    load(period);
  }, [load, period]);
  React.useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30_000);
    const r = setInterval(() => load(period), 5 * 60_000);
    return () => {
      clearInterval(t);
      clearInterval(r);
    };
  }, [load, period]);

  const ready = !!d && d.period === period;
  const t = d?.totals || {};
  const dm = d?.autoDm.period || {};
  const titleOf = React.useMemo(() => new Map((d?.media || []).map((m) => [m.id, m.title || m.caption.split("\n")[0].slice(0, 60) || "Post"])), [d]);

  const media = React.useMemo(() => {
    const list = [...(d?.media || [])];
    const key: Record<Sort, (m: Media) => number> = {
      recentes: (m) => toDate(m.at).getTime(),
      views: (m) => m.views ?? -1,
      reach: (m) => m.reach ?? -1,
      engagement: (m) => m.engagement ?? -1,
      comments: (m) => m.comments,
    };
    return list.sort((a, b) => key[sort](b) - key[sort](a));
  }, [d, sort]);
  const best = React.useMemo(() => (d?.media || []).reduce<Media | null>((b, m) => ((m.views ?? -1) > (b?.views ?? -1) ? m : b), null), [d]);

  const comments = (d?.comments || []).filter((c) => {
    if (cf === "all") return true;
    if (cf === "sent") return c.dm?.status === "sent";
    if (cf === "not") return !!c.dm && c.dm.status !== "sent";
    return !c.dm && !c.mine;
  });

  const points = (d?.days || []).map((x) => ({ label: dayLabel(x.day), value: (chart === "reach" ? x.reach : chart === "followers" ? x.followers : x.newFollowers) ?? null }));
  const errKeys = Object.keys(d?.errors || {});
  const net = t.follows != null && t.unfollows != null ? t.follows - t.unfollows : null;

  const kpis: [string, React.ElementType, number | null | undefined, string?][] = [
    ["Views", Eye, t.views],
    ["Alcance", Users, t.reach, "contas diferentes"],
    ["Contas engajadas", Heart, t.accounts_engaged],
    ["Interações", Heart, t.total_interactions],
    ["Curtidas", Heart, t.likes],
    ["Comentários", MessageCircle, t.comments],
    ["Compartilhamentos", Share2, t.shares],
    ["Salvos", Bookmark, t.saves],
    ["Seguiram", UserPlus, t.follows],
    ["Deixaram de seguir", UserMinus, t.unfollows],
    ["Toques no link da bio", Link2, t.profile_links_taps],
    ["DMs enviadas", Send, dm.sent ?? 0, "pela automação"],
  ];

  return (
    <div className="pr-1 pb-24">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-[34px] font-semibold tracking-tight">
          Resultados <span className="text-muted-foreground">do Instagram</span>
        </h1>
        <InstagramTabs active="resultados" />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Seg<Period> value={period} onChange={setPeriod} options={[[1, "Hoje"], [7, "7 dias"], [30, "30 dias"]]} />
        <div className="flex items-center gap-2">
          <span className="text-[12px] text-muted-foreground">{d ? `Atualizado ${ago(new Date(d.at).toISOString())}` : <Skel w={110} h={10} />}</span>
          <button
            onClick={() => load(period, true)}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-[12.5px] font-semibold hover:border-primary hover:text-primary disabled:opacity-60"
          >
            <RefreshCw className={cn("size-3.5", loading && "animate-spin")} /> Atualizar
          </button>
        </div>
      </div>

      {err ? <p className="mb-4 rounded-[18px] bg-red-50 px-4 py-3 text-[12.5px] text-danger">{err}</p> : null}

      {/* perfil + destaque */}
      <div className="mb-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-center gap-3">
            {ready && d?.account.picture ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={d.account.picture} alt="" referrerPolicy="no-referrer" className="size-16 shrink-0 rounded-full object-cover ring-2 ring-[#d62976] ring-offset-2" />
            ) : (
              <Skel w={64} h={64} />
            )}
            <div className="min-w-0">
              <div className="truncate text-[16px] font-bold">{ready ? `@${d?.account.username}` : <Skel w={120} h={14} />}</div>
              <div className="truncate text-[12.5px] text-muted-foreground">{ready ? d?.account.name || "" : <Skel w={90} h={10} />}</div>
            </div>
          </div>
          <div className="grid flex-1 grid-cols-3 gap-2">
            {(
              [
                ["Seguidores", d?.account.followers],
                ["Seguindo", d?.account.following],
                ["Posts", d?.account.posts],
              ] as const
            ).map(([l, v]) => (
              <div key={l} className="rounded-[18px] bg-muted/70 px-3 py-2.5 text-center">
                <div className="text-[20px] font-extrabold tabular-nums">{ready ? n(v) : <Skel w={36} h={18} className="my-[3px]" />}</div>
                <div className="text-[11px] text-muted-foreground">{l}</div>
              </div>
            ))}
          </div>
        </Card>
        <Card className="flex items-center gap-4 bg-primary text-white">
          {ready && best ? (
            <>
              <Thumb m={best} className="h-[92px] w-[64px]" />
              <div className="min-w-0 flex-1">
                <div className="text-[11.5px] font-semibold text-white/75">Post com mais views</div>
                <div className="truncate text-[16px] font-bold">{titleOf.get(best.id)}</div>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-white/90">
                  <span>
                    <b className="text-[18px] tabular-nums">{compact(best.views)}</b> views
                  </span>
                  <span>
                    <b className="tabular-nums">{compact(best.reach)}</b> contas
                  </span>
                  <span>
                    <b className="tabular-nums">{n(best.comments)}</b> comentários
                  </span>
                </div>
              </div>
              {best.permalink ? (
                <a href={best.permalink} target="_blank" rel="noreferrer" aria-label="Abrir no Instagram" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/15 hover:bg-white/25">
                  <ExternalLink className="size-4" />
                </a>
              ) : null}
            </>
          ) : ready ? (
            <p className="text-[13px] text-white/85">Nenhum post ainda.</p>
          ) : (
            <div className="flex flex-1 items-center gap-4">
              <Skel w={64} h={92} round="lg" onGreen />
              <div className="flex flex-1 flex-col gap-2">
                <Skel w={100} h={10} onGreen />
                <Skel w="70%" h={14} onGreen />
                <Skel w="50%" h={12} onGreen />
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* números do período */}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
        {kpis.map(([l, Icon, v, hint]) => (
          <div key={l} className="min-w-0 rounded-[20px] bg-card px-4 py-3">
            <div className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
              <Icon className="size-3.5 shrink-0" />
              <span className="truncate">{l}</span>
            </div>
            <div className="mt-0.5 truncate text-[22px] font-extrabold tabular-nums">{ready ? n(v) : <Skel w={44} h={20} className="my-[3px] !align-top" />}</div>
            {hint ? <div className="truncate text-[10.5px] text-muted-foreground">{hint}</div> : null}
          </div>
        ))}
      </div>

      {/* gráfico + público */}
      <div className="mb-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <Head
            icon={Users}
            title="Últimos 30 dias"
            sub={chart === "reach" ? "Contas alcançadas por dia" : chart === "followers" ? "Total de seguidores (o painel anota todo dia)" : "Novos seguidores por dia"}
            right={
              <Seg<ChartKind>
                value={chart}
                onChange={setChart}
                options={[
                  ["reach", "Alcance"],
                  ["followers", "Seguidores"],
                  ["newFollowers", "Novos"],
                ]}
              />
            }
          />
          <LineChart points={points} ready={ready} />
          {ready && net != null ? (
            <p className="mt-3 text-[12px] text-muted-foreground">
              No período: <b className={net >= 0 ? "text-primary" : "text-danger"}>{net >= 0 ? `+${n(net)}` : n(net)}</b> seguidores ({n(t.follows)} entraram, {n(t.unfollows)} saíram).
            </p>
          ) : null}
        </Card>
        <Card>
          <Head icon={Users} title="Público" sub="Quem segue a conta" />
          {ready && !d?.audience.age?.length && !d?.audience.gender?.length && !d?.audience.city?.length ? (
            <p className="rounded-[18px] bg-muted/70 px-4 py-3 text-[12.5px] text-muted-foreground">A Meta só mostra idade, gênero e cidade a partir de 100 seguidores. Aparece aqui sozinho quando chegar lá.</p>
          ) : (
            <div className="flex flex-col gap-4">
              <div>
                <div className="mb-2 text-[12px] font-semibold">Gênero</div>
                <Bars rows={d?.audience.gender} ready={ready} label={(k) => ({ F: "Mulheres", M: "Homens", U: "Não informado" })[k] || k} />
              </div>
              <div>
                <div className="mb-2 text-[12px] font-semibold">Idade</div>
                <Bars rows={d?.audience.age} ready={ready} label={(k) => `${k} anos`} />
              </div>
              <div>
                <div className="mb-2 text-[12px] font-semibold">Cidades</div>
                <Bars rows={d?.audience.city} ready={ready} label={(k) => k.split(",")[0]} />
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* posts */}
      <Card className="mb-4">
        <Head
          icon={Eye}
          title="Posts"
          sub="Toque num post para ver tudo dele e os comentários"
          right={
            <Seg<Sort>
              value={sort}
              onChange={setSort}
              options={[
                ["recentes", "Recentes"],
                ["views", "Views"],
                ["reach", "Alcance"],
                ["engagement", "Engajamento"],
                ["comments", "Comentários"],
              ]}
            />
          }
        />
        <div className="flex flex-col">
          {!ready ? (
            Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex items-center gap-3 border-t border-border py-3">
                <Skel w={48} h={68} round="lg" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skel w="40%" h={12} />
                  <Skel w="70%" h={10} />
                </div>
              </div>
            ))
          ) : !media.length ? (
            <p className="border-t border-border py-10 text-center text-[12.5px] text-muted-foreground">Nenhum post ainda.</p>
          ) : (
            media.map((m) => {
              const isOpen = open === m.id;
              const own = (d?.comments || []).filter((c) => c.mediaId === m.id);
              return (
                <div key={m.id} className="border-t border-border">
                  <button onClick={() => setOpen(isOpen ? null : m.id)} className="flex w-full items-center gap-3 py-3 text-left">
                    <Thumb m={m} className="h-[68px] w-[48px]" />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-[13.5px] font-bold">{titleOf.get(m.id)}</span>
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-semibold capitalize text-foreground/70">{m.type}</span>
                      </div>
                      <div className="text-[11.5px] text-muted-foreground">{when(m.at)}</div>
                      <div className="mt-1 flex flex-wrap gap-x-3.5 gap-y-1 text-[12px] tabular-nums text-foreground/80">
                        <span className="inline-flex items-center gap-1">
                          <Eye className="size-3.5" /> <b>{compact(m.views)}</b>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="size-3.5" /> {compact(m.reach)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Heart className="size-3.5" /> {n(m.likes)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageCircle className="size-3.5" /> {n(m.comments)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Share2 className="size-3.5" /> {n(m.shares)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-primary">
                          <Send className="size-3.5" /> {m.dm.sent} DM
                        </span>
                      </div>
                    </div>
                    <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen ? (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                        <div className="pb-4">
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                            {(
                              [
                                ["Views", n(m.views)],
                                ["Alcance", n(m.reach)],
                                ["Curtidas", n(m.likes)],
                                ["Comentários", n(m.comments)],
                                ["Compartilhamentos", n(m.shares)],
                                ["Salvos", n(m.saved)],
                                ["Interações", n(m.interactions)],
                                ["Engajamento", pct(m.engagement)],
                                ...(m.type === "reels"
                                  ? ([
                                      ["Tempo médio assistido", secs(m.avgWatchMs)],
                                      ["Tempo total assistido", hours(m.totalWatchMs)],
                                      ["Pularam no início", m.skipRate == null ? "—" : `${m.skipRate.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`],
                                    ] as const)
                                  : ([
                                      ["Visitas ao perfil", n(m.profileVisits)],
                                      ["Seguiram", n(m.follows)],
                                    ] as const)),
                                ["DMs enviadas", `${m.dm.sent} de ${m.dm.total}`],
                              ] as [string, string][]
                            ).map(([l, v]) => (
                              <div key={l} className="min-w-0 rounded-[16px] bg-muted/70 px-3 py-2">
                                <div className="truncate text-[11px] text-muted-foreground">{l}</div>
                                <div className="truncate text-[15px] font-bold tabular-nums">{v}</div>
                              </div>
                            ))}
                          </div>
                          {m.caption ? <p className="mt-3 line-clamp-3 whitespace-pre-line break-words text-[12px] text-muted-foreground">{m.caption}</p> : null}
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[12.5px] font-semibold">Comentários deste post</span>
                            {m.permalink ? (
                              <a href={m.permalink} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-[12px] font-semibold hover:border-primary hover:text-primary">
                                <ExternalLink className="size-3.5" /> Abrir no Instagram
                              </a>
                            ) : null}
                          </div>
                          {own.length ? (
                            own.map((c, i) => <CommentRow key={c.id} c={c} i={i} />)
                          ) : (
                            <p className="mt-2 text-[12px] text-muted-foreground">{m.comments ? "Os comentários deste post não vieram da Meta." : "Nenhum comentário ainda."}</p>
                          )}
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </div>
              );
            })
          )}
        </div>
      </Card>

      {/* comentários + DM */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <Head
            icon={MessageCircle}
            title="Comentários"
            sub={ready ? `${d?.comments.length ?? 0} nos posts recentes` : <Skel w={90} h={10} />}
            right={
              <Seg<CFilter>
                value={cf}
                onChange={setCf}
                options={[
                  ["all", "Todos"],
                  ["sent", "Com DM"],
                  ["not", "Sem DM"],
                  ["out", "Fora da automação"],
                ]}
              />
            }
          />
          <div className="flex flex-col">
            {!ready ? (
              Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="flex items-center gap-3 border-t border-border py-3">
                  <Skel w={36} h={36} />
                  <div className="flex flex-1 flex-col gap-1.5">
                    <Skel w={120} h={10} />
                    <Skel w="70%" h={10} />
                  </div>
                  <Skel w={80} h={22} />
                </div>
              ))
            ) : !comments.length ? (
              <p className="border-t border-border py-10 text-center text-[12.5px] text-muted-foreground">Nenhum comentário aqui.</p>
            ) : (
              comments.slice(0, 80).map((c, i) => <CommentRow key={c.id} c={c} i={i} showPost title={titleOf.get(c.mediaId)} />)
            )}
          </div>
        </Card>

        <Card className="self-start">
          <Head icon={Send} title="DM automática" sub="Quem recebeu o link do grupo" />
          <div className="mb-3 grid grid-cols-2 gap-2">
            {(
              [
                ["Enviadas", dm.sent ?? 0, true],
                ["Não mandou", (dm.skipped ?? 0) + (dm.dup ?? 0), false],
                ["Falharam", dm.failed ?? 0, false],
                ["Avaliados", Object.values(dm).reduce((s, v) => s + v, 0), false],
              ] as const
            ).map(([l, v, hi]) => (
              <div key={l} className={cn("rounded-[18px] px-3 py-2.5", hi ? "bg-primary text-white" : "bg-muted/70")}>
                <div className={cn("text-[11px]", hi ? "text-white/75" : "text-muted-foreground")}>{l}</div>
                <div className="text-[20px] font-extrabold tabular-nums">{ready ? n(v) : <Skel w={30} h={18} onGreen={hi} className="my-[3px]" />}</div>
              </div>
            ))}
          </div>
          <div className="flex flex-col">
            {!ready ? (
              Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="flex items-center gap-2 border-t border-border py-2.5">
                  <Skel w={28} h={28} />
                  <Skel w="60%" h={10} />
                </div>
              ))
            ) : !d?.autoDm.recent.length ? (
              <p className="border-t border-border py-6 text-center text-[12.5px] text-muted-foreground">Nenhuma DM enviada ainda.</p>
            ) : (
              d.autoDm.recent.map((r, i) => (
                <div key={i} className="flex items-start gap-2.5 border-t border-border py-2.5">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[11px] font-bold text-primary">{(r.username || "?")[0].toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-[12.5px]">
                      <span className="font-bold">@{r.username}</span>
                      <span className="text-[11.5px] text-muted-foreground">{when(r.created_at)}</span>
                    </div>
                    <p className="truncate text-[12px] text-foreground/75">“{r.text}”</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {r.title || titleOf.get(r.media_id) || "post"} · {REASON[r.reason || ""] || r.reason}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
          <a href="/instagram/dm" className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold text-primary hover:bg-primary-soft">
            <Clock className="size-3.5" /> Histórico completo e configuração
          </a>
        </Card>
      </div>

      {ready && errKeys.length ? (
        <div className="mt-4 rounded-[20px] bg-card px-4 py-3">
          <button onClick={() => setShowErr((x) => !x)} className="flex w-full items-center justify-between gap-2 text-left text-[12.5px] font-semibold text-muted-foreground">
            <span>{errKeys.length} dado(s) que a Meta não liberou</span>
            <ChevronDown className={cn("size-4 transition-transform", showErr && "rotate-180")} />
          </button>
          {showErr ? (
            <ul className="mt-2 flex flex-col gap-1">
              {errKeys.map((k) => (
                <li key={k} className="break-words text-[11.5px] text-muted-foreground">
                  <b className="text-foreground/80">{ERR_LABEL[k] || k}:</b> {d?.errors[k]}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
