"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Clock, ImageOff, Power, RotateCcw, Send, Shuffle, Trash2, CheckCircle2, AlertTriangle, Sun, Moon } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { mlUrl } from "@/lib/ml";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";

type Row = {
  id: number;
  day: string;
  pos: number;
  slot_at: string | null;
  pkey: string;
  title: string;
  category: string | null;
  store: string | null;
  de: number | null;
  por: number | null;
  pct: number | null;
  ganhos?: number | null;
  source?: string | null;
  link: string | null;
  image_url: string | null;
  status: string;
  error: string | null;
  sent_at: string | null;
  curto?: string | null;
};

type Grade = {
  day: string;
  jid: string;
  groups: { jid: string; name: string; role: string; on: boolean }[];
  on: boolean;
  window: { morning: string; night: string; start: string; end: string } | null;
  stats: { total: number; queued: number; sent: number; failed: number; missed: number; extra: number };
  next: { id: number; slot_at: string; title: string } | null;
  rows: Row[];
};

type Tab = "proximos" | "enviados" | "problemas" | "todos";

const EASE = [0.23, 1, 0.32, 1] as const;
const TZ = "America/Sao_Paulo";
const hhmm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }) : "--:--");
const brl = (n: number | null) => (n == null ? "" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));

function inMinutes(iso: string | null, now: number) {
  if (!iso) return "";
  const m = Math.round((new Date(iso).getTime() - now) / 60000);
  if (m <= 0) return "agora";
  if (m < 60) return `em ${m} min`;
  const h = Math.floor(m / 60);
  return `em ${h} h${m % 60 ? ` ${m % 60} min` : ""}`;
}

function useNow(ms = 30000) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function Card({ className, children, delay = 0 }: { className?: string; children: React.ReactNode; delay?: number }) {
  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.35, ease: EASE }} className={cn("rounded-[26px] bg-card p-5", className)}>
      {children}
    </motion.section>
  );
}

function Thumb({ url, size = 56, className }: { url: string | null; size?: number; className?: string }) {
  const [bad, setBad] = React.useState(false);
  return (
    <span className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-[16px] bg-white ring-1 ring-border", className)} style={{ width: size, height: size }}>
      {url && !bad ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" onError={() => setBad(true)} className="size-full object-contain p-1" />
      ) : (
        <ImageOff className="size-4 text-muted-foreground" />
      )}
    </span>
  );
}

const STATUS: Record<string, { label: string; cls: string }> = {
  queued: { label: "Na fila", cls: "bg-muted text-foreground/80" },
  sent: { label: "Enviado", cls: "bg-primary-soft text-primary" },
  failed: { label: "Falhou", cls: "bg-red-50 text-danger" },
  missed: { label: "Perdeu o horário", cls: "bg-amber-50 text-warning" },
  extra: { label: "Fora do horário", cls: "bg-muted text-muted-foreground" },
  removed: { label: "Tirado da fila", cls: "bg-muted text-muted-foreground" },
};

/* ---------------- topo ---------------- */

function NextPost({ g, now, onSend, busy }: { g: Grade | null; now: number; onSend: (r: Row) => void; busy: number | null }) {
  const row = g?.next ? g.rows.find((r) => r.id === g.next!.id) || null : null;
  return (
    <Card className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold">Próximo post</h2>
          <p className="mt-0.5 text-[12px] text-muted-foreground">{g ? (row ? `Sai às ${hhmm(row.slot_at)}` : "Nada agendado para agora") : <Skel w={90} h={10} />}</p>
        </div>
        <span className="flex size-10 items-center justify-center rounded-full border border-border text-foreground/70">
          <Clock className="size-[17px]" strokeWidth={1.9} />
        </span>
      </div>
      <div className="relative mt-4 flex flex-1 items-center gap-4 overflow-hidden rounded-[22px] bg-primary p-4 text-white">
        <div className="pointer-events-none absolute -top-16 -right-10 size-44 rounded-full bg-white/10" />
        {!g ? (
          <>
            <Skel onGreen w={88} h={88} round="xl" className="shrink-0" />
            <div className="relative flex min-w-0 flex-1 flex-col gap-2.5">
              <Skel onGreen w={80} h={22} />
              <Skel onGreen w="85%" h={12} />
              <Skel onGreen w="55%" h={12} />
              <Skel onGreen w={120} h={30} />
            </div>
          </>
        ) : row ? (
          <>
            <span className="relative flex size-[88px] shrink-0 items-center justify-center overflow-hidden rounded-[20px] bg-white">
              {row.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={row.image_url} alt="" className="size-full object-contain p-1.5" />
              ) : (
                <ImageOff className="size-5 text-muted-foreground" />
              )}
            </span>
            <div className="relative min-w-0 flex-1">
              <span className="inline-flex rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-foreground">{inMinutes(row.slot_at, now)}</span>
              <div className="mt-1.5 line-clamp-2 text-[14px] leading-snug font-bold">{row.title}</div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]">
                <span className="font-bold tabular-nums">{brl(row.por)}</span>
                {row.de ? <span className="text-white/65 line-through tabular-nums">{brl(row.de)}</span> : null}
                {row.ganhos ? <span className="rounded-full bg-accent px-2 py-0.5 text-[10.5px] font-bold text-accent-foreground">{Math.round(row.ganhos)}% comissão</span> : null}
              </div>
              <button
                onClick={() => onSend(row)}
                disabled={busy === row.id}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-primary transition-colors hover:bg-primary-soft disabled:opacity-60"
              >
                <Send className="size-3.5" /> {busy === row.id ? "Enviando…" : "Enviar agora"}
              </button>
            </div>
          </>
        ) : (
          <div className="relative py-6 text-[13px] text-white/80">A grade de hoje terminou ou ainda não foi montada.</div>
        )}
      </div>
    </Card>
  );
}

function Stat({ label, value, sub, loading, delay }: { label: string; value: React.ReactNode; sub: React.ReactNode; loading: boolean; delay: number }) {
  return (
    <Card delay={delay}>
      <div className="text-[12px] text-muted-foreground">{label}</div>
      <div className="mt-1.5 text-[30px] leading-none font-extrabold tracking-tight tabular-nums">{loading ? <Skel w={56} h={28} /> : value}</div>
      <div className="mt-2 text-[11.5px] text-muted-foreground">{loading ? <Skel w={110} h={10} /> : sub}</div>
    </Card>
  );
}

function DayBar({ g, now }: { g: Grade | null; now: number }) {
  const w = g?.window;
  const start = w ? new Date(w.start).getTime() : 0;
  const end = w ? new Date(w.end).getTime() : 1;
  const pos = (iso: string) => Math.min(100, Math.max(0, ((new Date(iso).getTime() - start) / (end - start)) * 100));
  const nowPct = w ? Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100)) : 0;
  const slots = (g?.rows || []).filter((r) => r.slot_at && r.status !== "removed" && r.status !== "extra");
  return (
    <Card delay={0.16} className="col-span-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold">Linha do dia</h2>
          <p className="mt-0.5 text-[12px] text-muted-foreground">Cada traço é um post. Verde já saiu, cinza ainda vai sair.</p>
        </div>
        <div className="flex items-center gap-4 text-[12px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Sun className="size-3.5" /> {w ? `Bom dia ${w.morning}` : <Skel w={70} h={10} />}
          </span>
          <span className="flex items-center gap-1.5">
            <Moon className="size-3.5" /> {w ? `Boa noite ${w.night}` : <Skel w={80} h={10} />}
          </span>
        </div>
      </div>
      <div className="relative mt-5 h-12">
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-muted" />
        {g && w ? (
          <>
            <div className="absolute top-1/2 left-0 h-2 -translate-y-1/2 rounded-full bg-primary-soft" style={{ width: `${nowPct}%` }} />
            {slots.map((r) => (
              <span
                key={r.id}
                title={`${hhmm(r.slot_at)} · ${r.title}`}
                className={cn(
                  "absolute top-1/2 h-5 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full",
                  r.status === "sent" ? "bg-primary" : r.status === "failed" || r.status === "missed" ? "bg-danger" : "bg-gray-300",
                )}
                style={{ left: `${pos(r.slot_at!)}%` }}
              />
            ))}
            {nowPct > 0 && nowPct < 100 && (
              <span className="absolute top-0 bottom-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${nowPct}%` }}>
                <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-foreground">agora</span>
                <span className="w-px flex-1 bg-foreground/30" />
              </span>
            )}
          </>
        ) : (
          <span className="skel absolute inset-x-0 top-1/2 block h-2 -translate-y-1/2 rounded-full" />
        )}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-muted-foreground tabular-nums">
        {[0, 1, 2, 3, 4, 5].map((i) =>
          w ? <span key={i}>{hhmm(new Date(start + ((end - start) * i) / 5).toISOString())}</span> : <Skel key={i} w={30} h={9} />,
        )}
      </div>
    </Card>
  );
}

/* ---------------- lista ---------------- */

function QueueRow({ r, now, busy, onSend, onRemove, onRestore }: { r: Row; now: number; busy: boolean; onSend: () => void; onRemove: () => void; onRestore: () => void }) {
  const st = STATUS[r.status] || { label: r.status, cls: "bg-muted" };
  const time = r.status === "sent" ? hhmm(r.sent_at) : hhmm(r.slot_at);
  const canAct = r.status === "queued" || r.status === "failed" || r.status === "missed" || r.status === "extra";
  const quando = r.status === "queued" ? inMinutes(r.slot_at, now) : r.status === "sent" ? "saiu" : "—";
  const nome = r.curto || r.title;
  const origem = [r.source, r.category, r.store].filter(Boolean).join(" · ");
  // motivo de pulado/falha/tirado: sempre visível (Arthur, 08/dez: "sem informação de x post foi pulado e pq")
  const motivo = r.status !== "queued" && r.status !== "sent" ? r.error || (r.status === "removed" ? "Tirado da fila à mão" : null) : null;
  return (
    <li className="rounded-[20px] px-2.5 py-2.5 transition-colors sm:px-3 odd:bg-muted/70 hover:bg-primary-soft/60">
      <div className="flex items-start gap-3 sm:items-center sm:gap-4">
        <div className="hidden w-[64px] shrink-0 text-center sm:block">
          <div className="text-[16px] font-extrabold tabular-nums">{time}</div>
          <div className="text-[11px] text-muted-foreground">{quando}</div>
        </div>
        <a href={mlUrl(r.pkey, r.link) || undefined} target="_blank" rel="noreferrer" title="Abrir no Mercado Livre" className="shrink-0">
          <Thumb url={r.image_url} size={64} />
        </a>
        <div className="min-w-0 flex-1">
          <div className="mb-0.5 flex items-center gap-1.5 text-[12px] sm:hidden">
            <span className="font-extrabold tabular-nums text-foreground">{time}</span>
            <span className="text-muted-foreground">{quando}</span>
            {r.status !== "queued" && <span className={cn("rounded-full px-2 py-0.5 text-[10.5px] font-semibold", st.cls)}>{st.label}</span>}
          </div>
          <a
            href={mlUrl(r.pkey, r.link) || undefined}
            target="_blank"
            rel="noreferrer"
            className="line-clamp-2 text-[14px] leading-snug font-semibold break-words hover:text-primary hover:underline sm:line-clamp-1 sm:text-[13.5px]"
            title={`${r.title} · abrir no Mercado Livre`}
          >
            {nome}
          </a>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
            <span className="font-semibold tabular-nums">{brl(r.por)}</span>
            {r.de ? <span className="text-muted-foreground line-through tabular-nums">{brl(r.de)}</span> : null}
            {r.pct ? <span className="rounded-full bg-accent px-2 py-0.5 text-[10.5px] font-bold text-accent-foreground">-{r.pct}%</span> : null}
            {r.ganhos ? (
              <span className="shrink-0 whitespace-nowrap rounded-full bg-primary px-2 py-0.5 text-[10.5px] font-bold text-white" title="Ganhos extras do Mercado Livre">
                {Math.round(r.ganhos)}% comissão
              </span>
            ) : null}
          </div>
          {origem && <div className="mt-1 truncate text-[11.5px] text-muted-foreground">{origem}</div>}
        </div>
        <span className={cn("hidden shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold sm:inline-flex", st.cls)}>{st.label}</span>
        <div className="flex shrink-0 flex-col gap-1.5 sm:w-[84px] sm:flex-row sm:justify-end">
          {canAct && (
            <button onClick={onSend} disabled={busy} title="Enviar agora" aria-label="Enviar agora" className="flex size-9 items-center justify-center rounded-full bg-primary text-white transition-colors hover:bg-primary-strong disabled:opacity-60">
              <Send className="size-4" />
            </button>
          )}
          {r.status === "queued" && (
            <button onClick={onRemove} disabled={busy} title="Tirar da fila" aria-label="Tirar da fila" className="flex size-9 items-center justify-center rounded-full border border-border bg-card text-foreground/70 transition-colors hover:text-danger">
              <Trash2 className="size-4" />
            </button>
          )}
          {r.status === "removed" && (
            <button onClick={onRestore} disabled={busy} title="Voltar para a fila" aria-label="Voltar para a fila" className="flex size-9 items-center justify-center rounded-full border border-border bg-card text-foreground/70 transition-colors hover:text-primary">
              <RotateCcw className="size-4" />
            </button>
          )}
        </div>
      </div>
      {motivo && (
        <div className={cn("mt-2 rounded-[12px] px-3 py-1.5 text-[12px] leading-snug sm:ml-[80px]", r.status === "failed" || r.status === "missed" ? "bg-amber-50 text-warning" : "bg-card text-muted-foreground ring-1 ring-border")}>
          <span className="font-semibold">Por quê: </span>
          {motivo}
        </div>
      )}
    </li>
  );
}

function RowSkeleton({ i }: { i: number }) {
  return (
    <li className="flex items-center gap-2.5 rounded-[20px] px-2.5 py-2.5 odd:bg-muted/70 sm:gap-4 sm:px-3">
      <div className="flex w-[52px] shrink-0 flex-col items-center gap-1.5 py-[3px] sm:w-[64px]">
        <Skel w={46} h={15} />
        <Skel w={40} h={9} />
      </div>
      <Skel w={56} h={56} round="lg" className="shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Skel w={[320, 260, 360, 290, 240, 330][i % 6]} h={12} />
        <Skel w={170} h={10} />
      </div>
      <Skel w={64} h={24} className="hidden sm:inline-block" />
      <div className="flex w-[84px] shrink-0 justify-end gap-1.5">
        <Skel w={36} h={36} />
        <Skel w={36} h={36} />
      </div>
    </li>
  );
}

export default function FilaPage() {
  const { data: g, setData, reload } = useApi<Grade>("/api/grade", 20000);
  const now = useNow();
  const [tab, setTab] = React.useState<Tab>("proximos");
  const [busy, setBusy] = React.useState<number | null>(null);

  async function act(body: Record<string, unknown>, ok: string, id?: number) {
    if (id) setBusy(id);
    try {
      await api("/api/grade", { method: "POST", json: body });
      toast.success(ok);
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  const send = (r: Row) => act({ action: "sendNow", id: r.id }, "Enviado no grupo", r.id);
  const remove = (r: Row) => act({ action: "remove", id: r.id }, "Tirado da fila", r.id);
  const restore = (r: Row) => act({ action: "restore", id: r.id }, "Voltou para a fila", r.id);
  async function toggleRobot() {
    if (!g) return;
    const on = !g.on;
    setData({ ...g, on });
    await act({ action: "robot", jid: g.jid, on }, on ? "Robô ligado" : "Robô desligado");
  }

  const rows = (g?.rows || []).filter((r) => {
    if (tab === "proximos") return r.status === "queued";
    if (tab === "enviados") return r.status === "sent";
    if (tab === "problemas") return r.status === "failed" || r.status === "missed" || r.status === "extra" || r.status === "removed";
    return true;
  });
  const sorted = tab === "enviados" ? [...rows].sort((a, b) => (b.sent_at || "").localeCompare(a.sent_at || "")) : rows;
  const s = g?.stats;
  const group = g?.groups.find((x) => x.jid === g.jid)?.name;
  const problems = s ? s.failed + s.missed + s.extra : 0;

  return (
    <div className="pr-1">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[34px] font-semibold tracking-tight">
            Fila de <span className="text-muted-foreground">posts</span>
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => g && act({ action: "reshuffle", jid: g.jid }, "Horários sorteados de novo")}
            disabled={!g}
            className="flex items-center gap-2 rounded-full bg-card px-4 py-2.5 text-[13px] font-semibold transition-colors hover:bg-primary-soft disabled:opacity-60"
          >
            <Shuffle className="size-4" /> Sortear horários
          </button>
          <button
            onClick={toggleRobot}
            disabled={!g}
            className={cn(
              "flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-semibold transition-colors disabled:opacity-60",
              g?.on ? "bg-primary text-white hover:bg-primary-strong" : "bg-card text-foreground hover:bg-primary-soft",
            )}
          >
            <Power className="size-4" /> {g ? (g.on ? "Robô ligado" : "Robô desligado") : "Robô"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
        <div className="md:col-span-2 xl:col-span-5">
          <NextPost g={g} now={now} onSend={send} busy={busy} />
        </div>
        <div className="grid grid-cols-2 gap-4 md:col-span-2 xl:col-span-7">
          <Stat delay={0.04} loading={!g} label="Na fila" value={s?.queued} sub="ainda vão sair hoje" />
          <Stat delay={0.08} loading={!g} label="Enviados" value={s?.sent} sub={`de ${s?.total ?? 0} na grade de hoje`} />
          <Stat
            delay={0.12}
            loading={!g}
            label="Precisam de atenção"
            value={problems}
            sub={
              problems ? (
                <span className="inline-flex items-center gap-1 text-warning">
                  <AlertTriangle className="size-3.5" /> falharam ou ficaram fora do horário
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-primary">
                  <CheckCircle2 className="size-3.5" /> tudo certo
                </span>
              )
            }
          />
          <Stat
            delay={0.14}
            loading={!g}
            label="Janela de envio"
            value={g?.window ? <span className="whitespace-nowrap text-[clamp(20px,5vw,30px)]">{`${g.window.morning}–${g.window.night}`}</span> : "--"}
            sub="do bom dia ao boa noite"
          />
        </div>
        <DayBar g={g} now={now} />
      </div>

      <Card delay={0.2} className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-bold">Posts de hoje</h2>
            <p className="mt-0.5 text-[12px] text-muted-foreground">{g ? `${sorted.length} ${sorted.length === 1 ? "post" : "posts"} nesta lista` : <Skel w={110} h={10} />}</p>
          </div>
          <div className="flex rounded-full bg-muted p-1">
            {(
              [
                ["proximos", "Próximos"],
                ["enviados", "Enviados"],
                ["problemas", "Pulados"],
                ["todos", "Todos"],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={cn("rounded-full px-4 py-1.5 text-[12.5px] font-medium transition-colors", tab === k ? "bg-primary text-white" : "text-gray-600 hover:text-foreground")}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <ul className="mt-4 flex flex-col gap-1">
          {!g ? (
            [0, 1, 2, 3, 4, 5].map((i) => <RowSkeleton key={i} i={i} />)
          ) : sorted.length ? (
            sorted.map((r) => (
              <QueueRow key={r.id} r={r} now={now} busy={busy === r.id} onSend={() => send(r)} onRemove={() => remove(r)} onRestore={() => restore(r)} />
            ))
          ) : (
            <li className="py-12 text-center text-[13px] text-muted-foreground">
              {tab === "proximos" ? "Nenhum post esperando para sair hoje." : "Nada nesta lista."}
            </li>
          )}
        </ul>
      </Card>
    </div>
  );
}
