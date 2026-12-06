"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, CalendarDays, RefreshCw, Send, Ban, Radio, Clock, Bot, CheckCircle2, AlertTriangle } from "lucide-react";
import { useApi } from "@/lib/client";
import { Skel } from "@/components/ui/skeleton";
import { mlFromText } from "@/lib/ml";
import { cn } from "@/lib/utils";
import { useIgHealth } from "@/components/instagram/health";

type Stats = {
  counts: Record<string, number>;
  today: { sent: number; captured: number; rejected: number };
  days: { day: string; captured: number; sent: number }[];
  bySource: { name: string; captured: number; sent: number }[];
  groups: Record<string, number>;
  config: {
    evolution: boolean;
    meli: boolean;
    agent: string;
    perHour: number;
    inWindow: boolean;
    activeFrom: string;
    activeTo: string;
    minIntervalSeconds: number;
  };
  lastSentAt: number | null;
};

type Post = {
  id: number;
  source_name: string;
  formatted_text: string;
  status: string;
  reason: string | null;
  created_at: string;
  has_media?: number;
  data_json?: string | null;
};
type PostData = { titulo?: string; preco?: string; preco_antigo?: string; descontoPct?: number; loja_nome?: string };

function postData(p: Post): PostData {
  try {
    return (JSON.parse(p.data_json || "{}").data || {}) as PostData;
  } catch {
    return {};
  }
}

const EASE = [0.23, 1, 0.32, 1] as const;
const nf = new Intl.NumberFormat("pt-BR");
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const WEEK = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** Dia de hoje em São Paulo (AAAA-MM-DD) menos `back` dias. */
function spDay(back = 0) {
  return new Date(Date.now() - 3 * 3600e3 - back * 86400e3).toISOString().slice(0, 10);
}
function fillDays(days: Stats["days"], n: number) {
  const out: Stats["days"] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = spDay(i);
    out.push(days.find((x) => x.day === d) || { day: d, captured: 0, sent: 0 });
  }
  return out;
}
const dm = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
const wd = (d: string) => WEEK[new Date(d + "T12:00:00Z").getUTCDay()];

function pct(now: number, before: number): number | null | undefined {
  if (!before) return now ? null : undefined;
  return Math.round(((now - before) / before) * 100);
}

function Card({ className, children, delay = 0 }: { className?: string; children: React.ReactNode; delay?: number }) {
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

function CardTitle({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="text-[15px] font-bold">{title}</h2>
        {sub ? <p className="mt-0.5 text-[12px] text-muted-foreground">{sub}</p> : null}
      </div>
      {action}
    </div>
  );
}

function RoundIcon({ icon: Icon, title }: { icon: React.ElementType; title?: string }) {
  return (
    <span title={title} className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border text-foreground/70">
      <Icon className="size-[17px]" strokeWidth={1.9} />
    </span>
  );
}

function Chip({ value, invert }: { value: number | null; invert?: boolean }) {
  if (value === null) return <span className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-foreground">novo</span>;
  const up = value >= 0;
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums",
        up !== !!invert ? "bg-accent text-accent-foreground" : "bg-red-50 text-danger",
      )}
    >
      {up ? "+" : ""}
      {value}%
    </span>
  );
}

function Big({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("text-[38px] leading-none font-extrabold tracking-tight tabular-nums", className)}>{children}</div>;
}

function minutesAgo(ms: number | null) {
  if (!ms) return "nenhum post ainda";
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return "último post agora";
  if (m < 60) return `último post há ${m} min`;
  if (m < 1440) return `último post há ${Math.floor(m / 60)} h`;
  return `último post há ${Math.floor(m / 1440)} d`;
}

/* ---------- cartões ---------- */

function HeroToday({ st }: { st: Stats | null }) {
  return (
    <Card className="flex flex-col gap-4">
      <CardTitle title="Postados hoje" sub="No grupo Mamãe & Bebê" action={<RoundIcon icon={ArrowUpRight} />} />
      <div className="relative overflow-hidden rounded-[22px] bg-primary p-5 text-white">
        <div className="pointer-events-none absolute -top-16 -right-10 size-44 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -right-16 -bottom-20 size-48 rounded-full bg-white/5" />
        <div className="relative flex items-center justify-between">
          <span className="text-[13px] font-extrabold tracking-wide">2R PROMOS</span>
          <Send className="size-4 opacity-80" />
        </div>
        <div className="relative mt-5 text-[12px] text-white/75">Posts enviados</div>
        <Big className="relative mt-1 text-white">{st ? nf.format(st.today.sent) : <Skel onGreen w={64} h={32} className="my-[3px] !align-top" />}</Big>
        <div className="relative mt-5 flex items-center justify-between text-[11.5px] text-white/80">
          <span>{st ? minutesAgo(st.lastSentAt) : <Skel onGreen w={110} h={10} />}</span>
          <span className="rounded-full bg-white/15 px-2 py-0.5">{st ? `${st.config.perHour}/h` : <Skel onGreen w={18} h={9} />}</span>
        </div>
      </div>
    </Card>
  );
}

function CapturedToday({ st }: { st: Stats | null }) {
  const y = st ? fillDays(st.days, 2)[0].captured : 0;
  return (
    <Card delay={0.04}>
      <div className="text-[12px] text-muted-foreground">Ofertas lidas hoje</div>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <div className="text-[26px] font-extrabold tracking-tight tabular-nums">{st ? nf.format(st.today.captured) : <Skel w={90} h={24} />}</div>
        {!st ? <Skel w={52} h={26} /> : pct(st.today.captured, y) !== undefined ? <Chip value={pct(st.today.captured, y)!} /> : null}
      </div>
      <div className="mt-1 text-[11.5px] text-muted-foreground">{st ? `vs. ontem · ${st.groups.source || 0} grupos de origem` : <Skel w={170} h={10} />}</div>
    </Card>
  );
}

function ActivityChart({ st }: { st: Stats | null }) {
  const [mode, setMode] = React.useState<"sent" | "captured">("sent");
  const days = fillDays(st?.days || [], 7);
  const vals = days.map((d) => d[mode]);
  const max = Math.max(1, ...vals);
  const step = Math.max(1, Math.ceil((max * 1.25) / 4));
  const top = step * 4;
  const ticks = [4, 3, 2, 1, 0].map((i) => i * step);
  // sem o mouse em cima: destaca o dia mais recente com dado (hoje, ou o último antes dele)
  const lastWithData = vals.reduce((acc, v, i) => (v > 0 ? i : acc), -1);
  const peak = st && vals.length ? (lastWithData >= 0 ? lastWithData : vals.length - 1) : -1;
  const [hover, setHover] = React.useState<number | null>(null);
  const focus = hover ?? peak;

  return (
    <Card delay={0.08} className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <RoundIcon icon={Radio} />
          <div>
            <h2 className="text-[15px] font-bold">Atividade</h2>
            <p className="text-[12px] text-muted-foreground">Últimos 7 dias</p>
          </div>
        </div>
        <div className="flex rounded-full bg-muted p-1">
          {(
            [
              ["sent", "Postados"],
              ["captured", "Ofertas lidas"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              onClick={() => setMode(k)}
              className={cn(
                "rounded-full px-4 py-1.5 text-[12.5px] font-medium transition-colors",
                mode === k ? "bg-primary text-white" : "text-gray-600 hover:text-foreground",
              )}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 flex min-h-[230px] flex-1 gap-3">
        <div className="flex flex-col justify-between pb-7 text-right text-[11px] text-muted-foreground tabular-nums">
          {ticks.map((t, ti) =>
            st ? <span key={t}>{t >= 1000 ? `${(t / 1000).toFixed(t % 1000 ? 1 : 0)}k` : t}</span> : <Skel key={ti} w={18} h={9} className="ml-auto" />,
          )}
        </div>
        <div className="relative flex flex-1 flex-col">
          <div className="pointer-events-none absolute inset-x-0 top-0 bottom-7 flex flex-col justify-between">
            {ticks.map((t) => (
              <div key={t} className="border-t border-dashed border-border" />
            ))}
          </div>
          <div
            className="relative flex flex-1 justify-around gap-3"
            onMouseMove={(e) => {
              // destaca a coluna mais perto do mouse, mesmo no espaço entre elas
              const cols = Array.from(e.currentTarget.children) as HTMLElement[];
              let best = 0;
              let dist = Infinity;
              cols.forEach((c, i) => {
                const r = c.getBoundingClientRect();
                const dx = Math.abs(e.clientX - (r.left + r.width / 2));
                if (dx < dist) {
                  dist = dx;
                  best = i;
                }
              });
              setHover(best);
            }}
          >
            {days.map((d, i) => {
              const v = vals[i];
              const h = (v / top) * 100;
              const on = i === focus;
              return (
                <div
                  key={d.day}
                  className="flex h-full w-full max-w-[64px] flex-col items-center"
                >
                  <div className="relative flex w-full flex-1 items-end">
                    {on && v > 0 && (
                      <div className="absolute left-1/2 z-10 flex -translate-x-1/2 translate-y-[7px] flex-col items-center" style={{ bottom: `${h}%` }}>
                        <span className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-accent-foreground">{nf.format(v)}</span>
                        <span className="mt-1 h-3 w-px bg-primary" />
                        <span className="size-3.5 rounded-full border-[3px] border-card bg-primary" />
                      </div>
                    )}
                    {!st ? (
                      <span className="skel block w-full rounded-full" style={{ height: `${[48, 70, 56, 86, 62, 78, 52][i]}%` }} />
                    ) : (
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${Math.max(h, v ? 4 : 1.5)}%` }}
                      transition={{ delay: i * 0.04, duration: 0.55, ease: EASE }}
                      className={cn("w-full rounded-full", on ? "bar-hatch-strong" : "bar-hatch")}
                    />
                    )}
                  </div>
                  <span className={cn("flex h-7 items-end text-[11px] uppercase", on ? "font-bold text-foreground" : "text-muted-foreground")}>
                    {i === days.length - 1 ? "hoje" : wd(d.day)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Card>
  );
}

function Spark({ values }: { values: number[] }) {
  const W = 300, H = 110;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => [(i / Math.max(1, values.length - 1)) * W, H - 8 - (v / max) * (H - 24)] as const);
  // curva suave (Catmull-Rom → Bézier)
  let d = pts.length ? `M${pts[0][0]},${pts[0][1]}` : "";
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-[110px] w-full" aria-hidden="true">
      <defs>
        <linearGradient id="spark" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--primary)" stopOpacity="0.28" />
          <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
        </linearGradient>
        <pattern id="grid" width="22" height="22" patternUnits="userSpaceOnUse">
          <path d="M22 0H0V22" fill="none" stroke="var(--border)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill="url(#grid)" opacity="0.7" />
      {d && <path d={`${d} L${W},${H} L0,${H} Z`} fill="url(#spark)" />}
      {d && <path d={d} fill="none" stroke="var(--primary)" strokeWidth="2.2" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

function TotalSent({ st }: { st: Stats | null }) {
  const days = st ? fillDays(st.days, 14) : [];
  const total14 = days.reduce((a, d) => a + d.sent, 0);
  return (
    <Card delay={0.12} className="flex h-full flex-col">
      <CardTitle title="Posts enviados" sub="Total desde o início" action={<RoundIcon icon={ArrowUpRight} />} />
      <div className="mt-5 text-center">
        <div className="text-[12px] text-muted-foreground">Total no grupo</div>
        <div className="mt-1 text-[34px] leading-none font-extrabold tracking-tight tabular-nums">
          {st ? nf.format(st.counts.sent || 0) : <Skel w={110} h={30} />}
        </div>
        <div className="mt-1.5 text-[11.5px] text-muted-foreground">{st ? `${nf.format(total14)} nos últimos 14 dias` : <Skel w={130} h={10} />}</div>
      </div>
      <div className="-mx-5 mt-3 flex-1">
        {st ? (
          <Spark values={days.map((d) => d.sent)} />
        ) : (
          <div className="px-5">
            <Skel w="100%" h={110} round="xl" className="!block" />
          </div>
        )}
      </div>
      <div className="mt-3 flex items-center justify-center gap-2">
        <span className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-[12.5px] font-semibold text-white">
          <Send className="size-3.5" /> {st ? st.today.sent : <Skel onGreen w={16} h={10} />} hoje
        </span>
        <span className="flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-[12.5px] font-semibold text-foreground/80">
          <Ban className="size-3.5" /> {st ? st.today.rejected : <Skel w={22} h={10} />} descartados
        </span>
      </div>
    </Card>
  );
}

const STATUS: Record<string, { label: string; dot: string }> = {
  queued: { label: "Na fila", dot: "bg-info" },
  sending: { label: "Enviando", dot: "bg-info" },
  sent: { label: "Enviado", dot: "bg-primary" },
  photo: { label: "Esperando foto", dot: "bg-warning" },
  review: { label: "Para aprovar", dot: "bg-warning" },
  failed: { label: "Falhou", dot: "bg-danger" },
  skipped: { label: "Descartado", dot: "bg-gray-400" },
  duplicate: { label: "Duplicado", dot: "bg-gray-400" },
};

function productName(p: Post, d: PostData) {
  if (d.titulo) return d.titulo;
  const lines = (p.formatted_text || "").split("\n").map((l) => l.replace(/[*_~]/g, "").replace(/^[^\p{L}\p{N}]+/u, "").trim()).filter(Boolean);
  return lines.find((l) => !/^(baixou|de:|por:|loja|link|https?:)/i.test(l) && l.length > 8) || lines[0] || "(sem texto)";
}

function Thumb({ p }: { p: Post }) {
  const [err, setErr] = React.useState(false);
  if (p.has_media && !err) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/api/media/${p.id}`} alt="" onError={() => setErr(true)} className="size-10 shrink-0 rounded-full bg-muted object-cover" />;
  }
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[11px] font-bold text-primary">
      {initials(p.source_name || "")}
    </span>
  );
}

function initials(s: string) {
  return s
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";
}

function sqlDate(s: string) {
  return new Date(s.replace(" ", "T") + "Z");
}

function RecentPosts({ rows }: { rows: Post[] | undefined }) {
  return (
    <Card delay={0.16} className="h-full">
      <CardTitle title="Últimas decisões do agente" sub="O que foi postado ou descartado agora há pouco" action={<RoundIcon icon={Bot} />} />
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[760px] table-fixed text-left">
          <colgroup>
            <col />
            <col className="w-[150px]" />
            <col className="w-[90px]" />
            <col className="w-[140px]" />
            <col className="w-[250px]" />
          </colgroup>
          <thead>
            <tr className="text-[12px] text-muted-foreground">
              <th className="pb-2 pl-2 font-medium">Produto</th>
              <th className="pb-2 font-medium">Preço</th>
              <th className="pb-2 font-medium">Quando</th>
              <th className="pb-2 font-medium">Status</th>
              <th className="pb-2 pr-2 font-medium">Origem</th>
            </tr>
          </thead>
          <tbody>
            {rows === undefined
              ? [0, 1, 2, 3, 4, 5, 6].map((i) => (
                  <tr key={i} className="text-[13px] odd:bg-muted/70 [&>td:first-child]:rounded-l-2xl [&>td:last-child]:rounded-r-2xl">
                    <td className="py-2.5 pl-2">
                      <div className="flex items-center gap-3">
                        <Skel w={40} h={40} />
                        <div className="flex flex-col gap-1.5 py-[3px]">
                          <Skel w={[220, 180, 250, 200, 170, 230, 190][i]} h={11} />
                          <Skel w={90} h={9} />
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="flex flex-col gap-1.5">
                          <Skel w={70} h={11} />
                          <Skel w={50} h={9} />
                        </div>
                        <Skel w={38} h={18} />
                      </div>
                    </td>
                    <td>
                      <div className="flex flex-col gap-1.5">
                        <Skel w={36} h={11} />
                        <Skel w={44} h={9} />
                      </div>
                    </td>
                    <td>
                      <Skel w={70} h={11} />
                    </td>
                    <td className="pr-2">
                      <div className="flex flex-col gap-1.5">
                        <Skel w={140} h={11} />
                        <Skel w={190} h={9} />
                      </div>
                    </td>
                  </tr>
                ))
              : rows.map((p) => {
                  const s = STATUS[p.status] || { label: p.status, dot: "bg-gray-400" };
                  const d = sqlDate(p.created_at);
                  const dt = postData(p);
                  return (
                    <tr key={p.id} className="text-[13px] odd:bg-muted/70 [&>td:first-child]:rounded-l-2xl [&>td:last-child]:rounded-r-2xl">
                      <td className="py-2.5 pl-2">
                        <div className="flex items-center gap-3">
                          <Thumb p={p} />
                          <div className="min-w-0">
                            {(() => {
                              const href = mlFromText(p.data_json, p.formatted_text);
                              return href ? (
                                <a href={href} target="_blank" rel="noreferrer" className="block max-w-[340px] truncate font-semibold hover:text-primary hover:underline" title="Abrir no Mercado Livre">
                                  {productName(p, dt)}
                                </a>
                              ) : (
                                <div className="max-w-[340px] truncate font-semibold">{productName(p, dt)}</div>
                              );
                            })()}
                            <div className="max-w-[340px] truncate text-[11.5px] text-muted-foreground">{dt.loja_nome ? `Loja ${dt.loja_nome}` : "Mercado Livre"}</div>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap">
                        {dt.preco ? (
                          <div className="flex items-center gap-2">
                            <div>
                              <div className="font-semibold tabular-nums">R$ {dt.preco}</div>
                              {dt.preco_antigo ? <div className="text-[11px] text-muted-foreground line-through tabular-nums">R$ {dt.preco_antigo}</div> : null}
                            </div>
                            {dt.descontoPct ? <span className="rounded-full bg-accent px-2 py-0.5 text-[10.5px] font-bold text-accent-foreground">-{dt.descontoPct}%</span> : null}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        <div className="tabular-nums">{d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</div>
                        <div className="text-[11px] text-muted-foreground">{d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</div>
                      </td>
                      <td className="whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <span className={cn("size-2 rounded-full", s.dot)} />
                          {s.label}
                        </span>
                      </td>
                      <td className="max-w-[240px] pr-2">
                        <div className="truncate">{p.source_name}</div>
                        {p.reason ? <div className="truncate text-[11px] text-muted-foreground" title={p.reason}>{p.reason}</div> : null}
                      </td>
                    </tr>
                  );
                })}
          </tbody>
        </table>
        {rows && !rows.length && <p className="py-8 text-center text-[13px] text-muted-foreground">Nenhum post ainda.</p>}
      </div>
    </Card>
  );
}

function Queue({ st }: { st: Stats | null }) {
  const q = (st?.counts.queued || 0) + (st?.counts.sending || 0);
  const waiting = (st?.counts.photo || 0) + (st?.counts.review || 0);
  return (
    <Card delay={0.2}>
      <div className="flex items-center gap-3">
        <RoundIcon icon={Clock} />
        <div>
          <h2 className="text-[15px] font-bold">Na fila</h2>
          <p className="text-[12px] text-muted-foreground">
            {st ? `Janela ${st.config.activeFrom} às ${st.config.activeTo}` : <Skel w={120} h={10} />}
          </p>
        </div>
      </div>
      <div className="mt-4 flex items-end justify-between gap-2">
        <Big>{st ? q : <Skel w={40} h={32} className="my-[3px] !align-top" />}</Big>
        {!st ? <Skel w={100} h={24} /> : <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold", st?.config.inWindow ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>
          {st?.config.inWindow ? "enviando agora" : "fora do horário"}
        </span>}
      </div>
      <div className="mt-2 text-[11.5px] text-muted-foreground">{st ? `${waiting} esperando foto ou aprovação` : <Skel w={160} h={10} />}</div>
    </Card>
  );
}

function Health({ st }: { st: Stats | null }) {
  const { h: ig } = useIgHealth();
  const items = [
    { ok: !!st?.config.evolution, label: "WhatsApp (Evolution)" },
    { ok: !!st?.config.meli, label: "Link de afiliado ML" },
    { ok: (st?.groups.destination || 0) > 0, label: `${st?.groups.destination || 0} grupo(s) de destino` },
    { ok: true, label: st?.config.agent === "claude" ? "Agente com Claude" : "Agente por regras" },
    { ok: !!ig?.ok, label: ig?.ok ? `Instagram @${ig.account?.username || "conectado"}` : ig ? "Instagram com problema" : "Instagram" },
  ];
  return (
    <div className="rounded-[22px] bg-muted p-4">
      <div className="text-[13px] font-bold">Saúde do robô</div>
      <ul className="mt-2.5 flex flex-col gap-2">
        {items.map((it) => (
          <li key={it.label} className="flex items-center gap-2 text-[12.5px]">
            {!st ? (
              <>
                <Skel w={16} h={16} />
                <Skel w={[130, 120, 140, 110, 125][items.indexOf(it)]} h={10} />
              </>
            ) : it.ok ? <CheckCircle2 className="size-4 text-primary" /> : <AlertTriangle className="size-4 text-warning" />}
            {st ? <span className={it.ok ? "" : "font-semibold text-warning"}>{it.label}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Sources({ st }: { st: Stats | null }) {
  const list = st?.bySource || [];
  const shown = list.slice(0, 4);
  return (
    <Card delay={0.24} className="flex flex-col gap-4">
      <CardTitle title="Grupos de origem" sub="Quem mais mandou ofertas · 7 dias" action={<RoundIcon icon={Radio} />} />
      <div className="flex items-center">
        {shown.map((g, i) => (
          <span
            key={g.name}
            title={`${g.name}: ${g.captured} ofertas`}
            className={cn(
              "flex size-11 items-center justify-center rounded-full border-[3px] border-card text-[12px] font-bold",
              ["bg-primary-soft text-primary", "bg-accent/60 text-accent-foreground", "bg-muted text-foreground", "bg-primary/15 text-primary-strong"][i % 4],
              i > 0 && "-ml-3",
            )}
          >
            {initials(g.name)}
          </span>
        ))}
        {list.length > 4 && (
          <span className="-ml-3 flex size-11 items-center justify-center rounded-full border-[3px] border-card bg-primary text-[12px] font-bold text-white">
            +{list.length - 4}
          </span>
        )}
        {!st && [0, 1, 2, 3, 4].map((i) => <Skel key={i} w={44} h={44} className={cn("border-[3px] border-card", i > 0 && "-ml-3")} />)}
        {st && !list.length && <span className="text-[12.5px] text-muted-foreground">Nenhuma oferta nos últimos 7 dias.</span>}
      </div>
      <Health st={st} />
    </Card>
  );
}

function PeriodPill() {
  const from = spDay(6), to = spDay(0);
  return (
    <span className="flex items-center gap-2 rounded-full bg-card px-4 py-2.5 text-[13px] font-medium">
      <CalendarDays className="size-4 text-foreground/70" />
      {dm(from)} – {dm(to)} {to.slice(0, 4)}
    </span>
  );
}

export default function Dashboard() {
  const { data: st, reload } = useApi<Stats>("/api/stats", 15000);
  const { data: recent, reload: reloadPosts } = useApi<{ rows: Post[] }>("/api/posts?limit=7", 15000);
  const [spin, setSpin] = React.useState(false);
  async function refresh() {
    setSpin(true);
    await Promise.all([reload(), reloadPosts()]);
    setTimeout(() => setSpin(false), 400);
  }

  return (
    <div className="pr-1">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[34px] font-semibold tracking-tight">
          Bem-vindo de volta, <span className="text-muted-foreground">Arthur</span>
        </h1>
        <div className="flex items-center gap-2">
          <PeriodPill />
          <button onClick={refresh} className="flex items-center gap-2 rounded-full bg-card px-4 py-2.5 text-[13px] font-semibold transition-colors hover:bg-primary-soft">
            <RefreshCw className={cn("size-4", spin && "animate-spin")} /> Atualizar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
        <div className="flex flex-col gap-4 xl:col-span-3">
          <HeroToday st={st} />
          <CapturedToday st={st} />
        </div>
        <div className="md:col-span-2 md:row-start-2 xl:col-span-6 xl:row-start-auto">
          <ActivityChart st={st} />
        </div>
        <div className="xl:col-span-3">
          <TotalSent st={st} />
        </div>

        <div className="md:col-span-2 xl:col-span-9">
          <RecentPosts rows={recent?.rows} />
        </div>
        <div className="flex flex-col gap-4 md:col-span-2 xl:col-span-3">
          <Queue st={st} />
          <Sources st={st} />
        </div>
      </div>
    </div>
  );
}
