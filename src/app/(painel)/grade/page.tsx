"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileUp,
  ImageOff,
  LayoutList,
  PieChart,
  RotateCcw,
  Search,
  Timer,
  Trash2,
  Upload,
} from "lucide-react";
import { api, useApi } from "@/lib/client";
import { mlUrl } from "@/lib/ml";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";

type Row = {
  id: number;
  slot_at: string | null;
  title: string;
  category: string | null;
  source: string | null;
  store: string | null;
  de: number | null;
  por: number | null;
  pct: number | null;
  image_url: string | null;
  pkey?: string | null;
  link?: string | null;
  status: string;
  error: string | null;
};
type Grade = {
  day: string;
  jid: string;
  groups: { jid: string; name: string; role: string; on: boolean }[];
  on: boolean;
  window: { morning: string; night: string; start: string; end: string } | null;
  config: { peakHours: string[]; minGapSec: number };
  stats: {
    total: number;
    queued: number;
    sent: number;
    failed: number;
    missed: number;
    extra: number;
  };
  rows: Row[];
};
type ImportResult = {
  day: string;
  received: number;
  added: number;
  repeated: number;
  duplicated: number;
  invalid: number;
  extra: number;
  first: string | null;
  last: string | null;
};

const EASE = [0.23, 1, 0.32, 1] as const;
const TZ = "America/Sao_Paulo";
const MONTHS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];
const WEEK = [
  "domingo",
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
];
const hhmm = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: TZ,
      })
    : "--:--";
const hourOf = (iso: string) =>
  Number(
    new Date(iso).toLocaleString("en-US", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: TZ,
    }),
  );
const brl = (n: number | null) =>
  n == null
    ? ""
    : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const spToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const shiftDay = (d: string, n: number) =>
  new Date(Date.parse(d + "T12:00:00Z") + n * 86400e3)
    .toISOString()
    .slice(0, 10);
const dayLabel = (d: string) => {
  const dt = new Date(d + "T12:00:00Z");
  const t = spToday();
  const rel =
    d === t
      ? "Hoje"
      : d === shiftDay(t, 1)
        ? "Amanhã"
        : d === shiftDay(t, -1)
          ? "Ontem"
          : WEEK[dt.getUTCDay()];
  return `${rel}, ${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()]}`;
};

function Card({
  className,
  children,
  delay = 0,
}: {
  className?: string;
  children: React.ReactNode;
  delay?: number;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35, ease: EASE }}
      className={cn("rounded-[26px] bg-card p-5", className)}
    >
      {children}
    </motion.section>
  );
}

function Head({
  icon: Icon,
  title,
  sub,
  right,
}: {
  icon: React.ElementType;
  title: string;
  sub: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border text-foreground/70">
          <Icon className="size-[17px]" strokeWidth={1.9} />
        </span>
        <div>
          <h2 className="text-[15px] font-bold">{title}</h2>
          <p className="text-[12px] text-muted-foreground">{sub}</p>
        </div>
      </div>
      {right}
    </div>
  );
}

/* ---------------- importar ---------------- */

function ImportCard({
  g,
  onDone,
}: {
  g: Grade | null;
  onDone: (day: string) => void;
}) {
  const input = React.useRef<HTMLInputElement>(null);
  const [items, setItems] = React.useState<unknown[] | null>(null);
  const [name, setName] = React.useState("");
  const [day, setDay] = React.useState<string>("");
  const [replace, setReplace] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<ImportResult | null>(null);
  React.useEffect(() => {
    if (g && !day) setDay(g.day);
  }, [g, day]);

  async function pick(f: File | undefined) {
    if (!f) return;
    setResult(null);
    try {
      const j = JSON.parse(await f.text());
      const list = Array.isArray(j)
        ? j
        : Array.isArray(j?.items)
          ? j.items
          : null;
      if (!list?.length)
        throw new Error("O arquivo não tem uma lista de produtos");
      setItems(list);
      setName(f.name);
    } catch (e) {
      toast.error((e as Error).message || "JSON inválido");
    }
  }
  async function send() {
    if (!g || !items) return;
    setBusy(true);
    try {
      const r = await api<{ result: ImportResult }>("/api/grade", {
        method: "POST",
        json: { action: "import", jid: g.jid, items, day, replace },
      });
      setResult(r.result);
      setItems(null);
      toast.success(`${r.result.added} produtos na grade`);
      onDone(r.result.day);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card delay={0.04} className="flex h-full flex-col">
      <Head
        icon={FileUp}
        title="Importar lista"
        sub="JSON da mineração (Mais vendidos + Radar)"
      />
      <div className="flex flex-1 flex-col">
        <button
          onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            pick(e.dataTransfer.files[0]);
          }}
          disabled={!g}
          className="mt-4 flex min-h-[64px] flex-1 items-center justify-center gap-3 rounded-[18px] border border-dashed border-border bg-muted/70 px-3 py-2.5 text-left transition-colors hover:border-primary hover:bg-primary-soft/50 disabled:opacity-60"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-primary">
            <Upload className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-semibold">
              {items ? `${items.length} produtos` : "Escolher arquivo JSON"}
            </span>
            <span className="block truncate text-[11.5px] text-muted-foreground">
              {items ? name : "ou arraste o arquivo aqui"}
            </span>
          </span>
        </button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => pick(e.target.files?.[0])}
        />

        <div className="mt-4 mb-4 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-[12.5px]">
            <CalendarDays className="size-4 text-muted-foreground" />
            <input
              type="date"
              value={day}
              onChange={(e) => setDay(e.target.value)}
              className="h-9 rounded-full border border-border bg-muted px-3 text-[12.5px] outline-none focus:border-primary"
            />
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-[12.5px]">
            <input
              type="checkbox"
              checked={replace}
              onChange={(e) => setReplace(e.target.checked)}
              className="size-4 accent-[var(--primary)]"
            />
            Trocar o que ainda não saiu
          </label>
        </div>
        <button
          onClick={send}
          disabled={!items || busy}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold text-white transition-colors hover:bg-primary-strong disabled:opacity-50"
        >
          {busy ? "Montando a grade…" : "Montar grade"}
        </button>
      </div>
      {result ? (
        <p className="mt-3 text-[12px] leading-relaxed text-muted-foreground">
          <b className="text-foreground">{result.added}</b> entraram ·{" "}
          {result.repeated} repetidos de dias anteriores · {result.duplicated}{" "}
          duplicados · {result.invalid} sem dados
          {result.extra ? ` · ${result.extra} não couberam no dia` : ""}
          {result.first
            ? ` · de ${hhmm(result.first)} a ${hhmm(result.last)}`
            : ""}
        </p>
      ) : null}
    </Card>
  );
}

/* ---------------- por hora ---------------- */

function PerHour({ g }: { g: Grade | null }) {
  const slots = (g?.rows || [])
    .filter((r) => r.slot_at && r.status !== "removed" && r.status !== "extra")
    .map((r) => r.slot_at!);
  const hours = Array.from({ length: 17 }, (_, i) => i + 7); // 07h a 23h
  const count = hours.map((h) => slots.filter((s) => hourOf(s) === h).length);
  const max = Math.max(1, ...count);
  const peaks = (g?.config.peakHours || []).map((p) => Number(p.slice(0, 2)));
  const times = slots.map((s) => new Date(s).getTime()).sort((a, b) => a - b);
  const gaps = times.slice(1).map((t, i) => (t - times[i]) / 60000);
  const fmt = (m: number) =>
    m < 1 ? `${Math.round(m * 60)} s` : `${Math.round(m)} min`;
  const stat = gaps.length
    ? {
        min: fmt(Math.min(...gaps)),
        avg: fmt(gaps.reduce((a, b) => a + b, 0) / gaps.length),
        max: fmt(Math.max(...gaps)),
      }
    : null;

  return (
    <Card delay={0.08} className="flex h-full flex-col">
      <Head
        icon={Timer}
        title="Posts por hora"
        sub={
          g ? (
            `${slots.length} posts agendados · picos ${g.config.peakHours.join(" e ")}`
          ) : (
            <Skel w={180} h={10} />
          )
        }
      />
      <div className="mt-4 flex min-h-[170px] flex-1 items-end gap-1.5">
        {hours.map((h, i) => {
          const v = count[i];
          const peak = peaks.includes(h);
          return (
            <div
              key={h}
              className="group relative flex h-full flex-1 flex-col items-center justify-end gap-1.5"
            >
              {g && v > 0 ? (
                <span
                  className={cn(
                    "text-[10.5px] font-semibold tabular-nums",
                    peak || v === max
                      ? "text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {v}
                </span>
              ) : null}
              {!g ? (
                <span
                  className="skel block w-full rounded-full"
                  style={{
                    height: `${[30, 45, 55, 60, 70, 85, 60, 50, 55, 65, 80, 70, 55, 45, 40, 35, 25][i]}%`,
                  }}
                />
              ) : (
                <motion.div
                  initial={{ height: 0 }}
                  animate={{
                    height: `${Math.max((v / max) * 100, v ? 4 : 1.5)}%`,
                  }}
                  transition={{ delay: i * 0.02, duration: 0.5, ease: EASE }}
                  className={cn(
                    "w-full rounded-full",
                    peak ? "bar-hatch-strong" : "bar-hatch",
                  )}
                  title={`${h}h: ${v} posts`}
                />
              )}
              <span
                className={cn(
                  "text-[10.5px] tabular-nums",
                  peak ? "font-bold text-primary" : "text-muted-foreground",
                )}
              >
                {h}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {(
          [
            ["Menor intervalo", stat?.min],
            ["Intervalo médio", stat?.avg],
            ["Maior intervalo", stat?.max],
          ] as const
        ).map(([l, val]) => (
          <div key={l} className="rounded-[18px] bg-muted/80 px-3 py-2.5">
            <div className="text-[11px] text-muted-foreground">{l}</div>
            <div className="mt-0.5 text-[15px] font-extrabold tabular-nums">
              {g ? val || "—" : <Skel w={44} h={13} />}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ---------------- categorias ---------------- */

function Mix({ g }: { g: Grade | null }) {
  const rows = (g?.rows || []).filter((r) => r.status !== "removed");
  const by = (k: "category" | "source") => {
    const m = new Map<string, number>();
    for (const r of rows) {
      // "Mais vendidos #12" conta junto com "Mais vendidos" (a posição fica só na lista)
      const key = (r[k] || "Outros").replace(/\s*#\d+$/, "");
      m.set(key, (m.get(key) || 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const cats = by("category").slice(0, 6);
  const sources = by("source");
  const total = Math.max(1, rows.length);
  return (
    <Card delay={0.12} className="flex h-full flex-col">
      <Head
        icon={PieChart}
        title="Mistura do dia"
        sub="Categorias e de onde veio cada produto"
      />
      <ul className="mt-4 flex flex-col gap-2.5">
        {!g
          ? [0, 1, 2, 3, 4, 5].map((i) => (
              <li key={i}>
                <div className="mb-1.5 flex justify-between">
                  <Skel w={[90, 70, 110, 80, 60, 95][i]} h={10} />
                  <Skel w={24} h={10} />
                </div>
                <Skel w="100%" h={8} className="!block" />
              </li>
            ))
          : cats.map(([c, n]) => (
              <li key={c}>
                <div className="mb-1 flex items-center justify-between text-[12.5px]">
                  <span className="truncate">{c}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {n}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <motion.div
                    className="h-full rounded-full bg-primary"
                    initial={{ width: 0 }}
                    animate={{ width: `${(n / total) * 100}%` }}
                    transition={{ duration: 0.5, ease: EASE }}
                  />
                </div>
              </li>
            ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
        {!g
          ? [0, 1].map((i) => <Skel key={i} w={120} h={26} />)
          : sources.map(([s, n]) => (
              <span
                key={s}
                className="rounded-full bg-primary-soft px-3 py-1 text-[12px] font-semibold text-primary"
              >
                {s} · {n}
              </span>
            ))}
      </div>
    </Card>
  );
}

/* ---------------- lista ---------------- */

const STATUS: Record<string, { label: string; cls: string }> = {
  queued: { label: "Agendado", cls: "bg-muted text-foreground/80" },
  sending: { label: "Enviando", cls: "bg-muted text-foreground/80" },
  sent: { label: "Enviado", cls: "bg-primary-soft text-primary" },
  failed: { label: "Falhou", cls: "bg-red-50 text-danger" },
  missed: { label: "Pulou", cls: "bg-amber-50 text-warning" },
  extra: { label: "Não coube", cls: "bg-muted text-muted-foreground" },
  removed: { label: "Tirado", cls: "bg-muted text-muted-foreground" },
};

function Thumb({ url }: { url: string | null }) {
  const [bad, setBad] = React.useState(false);
  return (
    <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-white ring-1 ring-border">
      {url && !bad ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          loading="lazy"
          onError={() => setBad(true)}
          className="size-full object-contain p-0.5"
        />
      ) : (
        <ImageOff className="size-4 text-muted-foreground" />
      )}
    </span>
  );
}

function List({ g, reload }: { g: Grade | null; reload: () => void }) {
  const [q, setQ] = React.useState("");
  const [cat, setCat] = React.useState("todas");
  const [busy, setBusy] = React.useState<number | null>(null);
  const cats = [
    ...new Set((g?.rows || []).map((r) => r.category || "Outros")),
  ].sort();
  const rows = (g?.rows || []).filter(
    (r) =>
      (cat === "todas" || (r.category || "Outros") === cat) &&
      (!q || r.title.toLowerCase().includes(q.toLowerCase())),
  );
  async function act(action: "remove" | "restore", id: number) {
    setBusy(id);
    try {
      await api("/api/grade", { method: "POST", json: { action, id } });
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  return (
    <Card delay={0.16} className="mt-4">
      <Head
        icon={LayoutList}
        title="Produtos da grade"
        sub={
          g ? (
            `${rows.length} de ${g.rows.length} produtos`
          ) : (
            <Skel w={110} h={10} />
          )
        }
        right={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={cat}
              onChange={(e) => setCat(e.target.value)}
              className="h-10 rounded-full border border-border bg-muted px-4 text-[12.5px] outline-none focus:border-primary"
              disabled={!g}
            >
              <option value="todas">Todas as categorias</option>
              {cats.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <label className="flex h-10 w-56 items-center gap-2 rounded-full border border-border bg-muted px-4">
              <Search className="size-4 text-muted-foreground" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar produto"
                className="w-full bg-transparent text-[12.5px] outline-none"
              />
            </label>
          </div>
        }
      />
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[860px] table-fixed text-left">
          <colgroup>
            <col className="w-[72px]" />
            <col />
            <col className="w-[150px]" />
            <col className="w-[130px]" />
            <col className="w-[150px]" />
            <col className="w-[110px]" />
            <col className="w-[56px]" />
          </colgroup>
          <thead>
            <tr className="text-[12px] text-muted-foreground">
              <th className="pb-2 pl-3 font-medium">Hora</th>
              <th className="pb-2 font-medium">Produto</th>
              <th className="pb-2 font-medium">Categoria</th>
              <th className="pb-2 font-medium">Fonte</th>
              <th className="pb-2 font-medium">Preço</th>
              <th className="pb-2 font-medium">Status</th>
              <th className="pb-2" />
            </tr>
          </thead>
          <tbody>
            {!g
              ? [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <tr
                    key={i}
                    className="odd:bg-muted/70 [&>td:first-child]:rounded-l-2xl [&>td:last-child]:rounded-r-2xl"
                  >
                    <td className="py-2 pl-3">
                      <Skel w={40} h={12} />
                    </td>
                    <td className="py-2">
                      <div className="flex items-center gap-3">
                        <Skel w={44} h={44} round="lg" className="shrink-0" />
                        <Skel
                          w={[260, 200, 300, 230, 180, 280, 210, 250][i]}
                          h={11}
                        />
                      </div>
                    </td>
                    <td>
                      <Skel w={80} h={10} />
                    </td>
                    <td>
                      <Skel w={70} h={10} />
                    </td>
                    <td>
                      <div className="flex flex-col gap-1.5">
                        <Skel w={70} h={11} />
                        <Skel w={50} h={9} />
                      </div>
                    </td>
                    <td>
                      <Skel w={70} h={24} />
                    </td>
                    <td className="pr-3">
                      <Skel w={32} h={32} />
                    </td>
                  </tr>
                ))
              : rows.map((r) => {
                  const st = STATUS[r.status] || {
                    label: r.status,
                    cls: "bg-muted",
                  };
                  return (
                    <tr
                      key={r.id}
                      className="text-[13px] odd:bg-muted/70 [&>td:first-child]:rounded-l-2xl [&>td:last-child]:rounded-r-2xl"
                    >
                      <td className="py-2 pl-3 font-bold tabular-nums">
                        {hhmm(r.slot_at)}
                      </td>
                      <td className="py-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <a
                            href={mlUrl(r.pkey, r.link) || undefined}
                            target="_blank"
                            rel="noreferrer"
                            className="shrink-0"
                            title="Abrir no Mercado Livre"
                          >
                            <Thumb url={r.image_url} />
                          </a>
                          <a
                            href={mlUrl(r.pkey, r.link) || undefined}
                            target="_blank"
                            rel="noreferrer"
                            className="line-clamp-2 font-semibold leading-snug hover:text-primary hover:underline"
                            title={`${r.title} · abrir no Mercado Livre`}
                          >
                            {r.title}
                          </a>
                        </div>
                      </td>
                      <td className="pr-3 text-[12.5px] leading-snug text-muted-foreground">
                        <span
                          className="line-clamp-2"
                          title={r.category || undefined}
                        >
                          {r.category || "—"}
                        </span>
                      </td>
                      <td className="pr-2 text-[12.5px] text-muted-foreground">
                        {(() => {
                          const m = (r.source || "").match(/^(.*?)\s*#(\d+)$/);
                          return m ? (
                            <span className="flex items-center gap-1.5">
                              <span className="truncate">{m[1]}</span>
                              <span className="shrink-0 rounded-full bg-primary-soft px-1.5 py-0.5 text-[11px] font-bold text-primary tabular-nums">
                                #{m[2]}
                              </span>
                            </span>
                          ) : (
                            <span className="line-clamp-2">
                              {r.source || "—"}
                            </span>
                          );
                        })()}
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <div>
                            <div className="font-semibold tabular-nums">
                              {brl(r.por)}
                            </div>
                            {r.de ? (
                              <div className="text-[11px] text-muted-foreground line-through tabular-nums">
                                {brl(r.de)}
                              </div>
                            ) : null}
                          </div>
                          {r.pct ? (
                            <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-accent-foreground">
                              -{r.pct}%
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold",
                            st.cls,
                          )}
                          title={r.error || undefined}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="pr-3 text-right">
                        {r.status === "queued" ? (
                          <button
                            onClick={() => act("remove", r.id)}
                            disabled={busy === r.id}
                            title="Tirar da grade"
                            aria-label="Tirar da grade"
                            className="inline-flex size-8 items-center justify-center rounded-full border border-border bg-card text-foreground/60 hover:text-danger"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        ) : r.status === "removed" ? (
                          <button
                            onClick={() => act("restore", r.id)}
                            disabled={busy === r.id}
                            title="Voltar para a grade"
                            aria-label="Voltar para a grade"
                            className="inline-flex size-8 items-center justify-center rounded-full border border-border bg-card text-foreground/60 hover:text-primary"
                          >
                            <RotateCcw className="size-3.5" />
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
          </tbody>
        </table>
        {g && !rows.length ? (
          <p className="py-10 text-center text-[13px] text-muted-foreground">
            Nenhum produto nesta grade.
          </p>
        ) : null}
      </div>
    </Card>
  );
}

export default function GradePage() {
  const [day, setDay] = React.useState<string | null>(null);
  const [jid, setJid] = React.useState<string | null>(null);
  const qs = new URLSearchParams();
  if (day) qs.set("day", day);
  if (jid) qs.set("jid", jid);
  const { data: g, reload } = useApi<Grade>(
    `/api/grade${qs.toString() ? `?${qs}` : ""}`,
    30000,
  );
  const cur = day || g?.day || spToday();
  const ours = g?.groups || [];

  return (
    <div className="pr-1">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[34px] font-semibold tracking-tight">
            Grade do <span className="text-muted-foreground">dia</span>
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {ours.length > 1 ? (
            <select
              value={g?.jid || ""}
              onChange={(e) => setJid(e.target.value)}
              className="h-10 rounded-full bg-card px-4 text-[13px] font-medium outline-none"
            >
              {ours.map((x) => (
                <option key={x.jid} value={x.jid}>
                  {x.name}
                </option>
              ))}
            </select>
          ) : null}
          <div className="flex items-center gap-1 rounded-full bg-card p-1">
            <button
              onClick={() => setDay(shiftDay(cur, -1))}
              aria-label="Dia anterior"
              className="flex size-8 items-center justify-center rounded-full hover:bg-muted"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="min-w-[124px] text-center text-[13px] font-semibold">
              {g ? dayLabel(cur) : <Skel w={90} h={11} />}
            </span>
            <button
              onClick={() => setDay(shiftDay(cur, 1))}
              aria-label="Próximo dia"
              className="flex size-8 items-center justify-center rounded-full hover:bg-muted"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
        <div className="xl:col-span-3">
          <ImportCard
            g={g}
            onDone={(d) => (d === cur ? reload() : setDay(d))}
          />
        </div>
        <div className="md:col-span-2 md:row-start-2 xl:col-span-6 xl:row-start-auto">
          <PerHour g={g} />
        </div>
        <div className="xl:col-span-3">
          <Mix g={g} />
        </div>
      </div>

      <List g={g} reload={reload} />
    </div>
  );
}
