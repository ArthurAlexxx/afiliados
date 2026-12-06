"use client";

import * as React from "react";
import { VideoTabs } from "@/components/videos/tabs";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { CalendarDays, ChevronLeft, ChevronRight, Check, Clapperboard, Clock, RefreshCw, SkipForward, Sparkles, X } from "lucide-react";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";

/** Registro do agente diário (formato em instagram/formato-video-diario.md), servido por GET/POST /api/instagram/plan. */
type Stage = "ideia" | "roteiro" | "aprovado" | "gerando" | "previa" | "previa_aprovada" | "voz" | "renderizado" | "agendado" | "publicado" | "erro" | "pulado";
type Cena = { ordem: number; lugar?: string; fala: string; acao?: string; texto_tela?: string; duracao_aprox_s?: number };
type Oferta = { mlb?: string; titulo: string; de?: number | null; por: number; link?: string; imagem?: string };
type Raw = {
  id: string;
  data_post: string;
  status: Stage;
  titulo: string;
  gancho_tela?: string;
  estrutura?: string;
  narrador?: string;
  ofertas?: Oferta[];
  narracao?: string;
  cenas?: Cena[];
  legenda_post?: string;
  erro?: string | null;
  permalink?: string | null;
  thumb_url?: string | null;
  reels_url?: string | null;
  previa_url?: string | null;
  feed_url?: string | null;
  fila_posicao?: number | null;
  aprovado_em?: string | null;
  gerando_desde?: string | null;
  etapa?: "previa" | "final" | null;
};
type Fila = { automatica: boolean; max_gerando: number };
type Item = Raw & { date: string; time: string; stage: Stage };

const EASE = [0.23, 1, 0.32, 1] as const;
const TZ = "America/Sao_Paulo";
const STAGES: { key: Stage; label: string }[] = [
  { key: "ideia", label: "Ideia" },
  { key: "roteiro", label: "Roteiro" },
  { key: "aprovado", label: "Na fila" },
  { key: "gerando", label: "Gerando vídeo" },
  { key: "previa", label: "Prévia para aprovar" },
  { key: "previa_aprovada", label: "Na fila da voz" },
  { key: "renderizado", label: "Vídeo pronto" },
  { key: "agendado", label: "Agendado" },
  { key: "publicado", label: "Publicado" },
];
const stageIdx = (s: Stage) => STAGES.findIndex((x) => x.key === s);
const STAGE_TONE: Record<Stage, string> = {
  ideia: "bg-muted text-foreground/70",
  roteiro: "bg-accent text-accent-foreground",
  aprovado: "bg-primary-soft text-primary",
  gerando: "bg-primary-soft text-primary",
  previa: "bg-accent text-accent-foreground",
  previa_aprovada: "bg-primary-soft text-primary",
  voz: "bg-primary-soft text-primary",
  renderizado: "bg-primary-soft text-primary",
  agendado: "bg-primary-soft text-primary",
  publicado: "bg-primary text-white",
  erro: "bg-red-50 text-danger",
  pulado: "bg-muted text-muted-foreground",
};
const toItem = (r: Raw): Item => {
  const d = new Date(r.data_post);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const g = (t: string) => parts.find((x) => x.type === t)?.value;
  return { ...r, stage: r.status, date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}` };
};
/** "Na fila · 2º" / "Gerando há 4 min" / rótulo da etapa. */
const minsSince = (s?: string | null) => (s ? Math.max(0, Math.round((Date.now() - new Date(/[TZ]/.test(s) ? s : s.replace(" ", "T") + "Z").getTime()) / 60000)) : null);
const stageText = (it: Item) => {
  if (it.stage === "erro") return "Erro";
  if (it.stage === "pulado") return "Pulado";
  if (it.stage === "aprovado" && it.fila_posicao) return `Na fila · ${it.fila_posicao}º`;
  if (it.stage === "previa_aprovada" && it.fila_posicao) return `Na fila da voz · ${it.fila_posicao}º`;
  if (it.stage === "gerando") {
    const m = minsSince(it.gerando_desde);
    const o = it.etapa === "final" ? "Gerando voz e vídeo final" : "Gerando prévia";
    return m == null ? o : `${o} há ${m} min`;
  }
  return STAGES[stageIdx(it.stage)]?.label ?? it.stage;
};
const brl = (n: number | null | undefined) => (n == null ? "" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const spDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const addDays = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400e3).toISOString().slice(0, 10);
const label = (d: string) => {
  const dt = new Date(d + "T12:00:00Z");
  return { wd: dt.toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" }).replace(".", ""), dd: dt.getUTCDate() };
};

function Progress({ stage }: { stage: Stage }) {
  const i = stageIdx(stage);
  return (
    <div className="flex items-center gap-1" title={STAGES[i]?.label || "Erro"}>
      {STAGES.map((s, k) => (
        <span key={s.key} className={cn("h-1.5 flex-1 rounded-full", stage === "erro" ? (k === 0 ? "bg-danger" : "bg-border") : k <= i ? "bg-primary" : "bg-border")} />
      ))}
    </div>
  );
}

function VideoCard({ it, onOpen, selected }: { it: Item; onOpen: () => void; selected: boolean }) {
  return (
    <button
      onClick={onOpen}
      className={cn(
        "flex w-full flex-col gap-2 rounded-[18px] bg-muted/70 p-2.5 text-left ring-2 transition-[box-shadow,background-color] hover:bg-muted",
        selected ? "ring-primary" : "ring-transparent",
      )}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1 text-[11.5px] font-bold tabular-nums">
          <Clock className="size-3 text-muted-foreground" />
          {it.time || "--:--"}
        </span>
        {it.thumb_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={it.thumb_url} alt="" className="h-7 w-5 rounded-[5px] object-cover" />
        ) : null}
      </div>
      <div className="line-clamp-3 text-[12.5px] font-semibold leading-snug">{it.titulo}</div>
      {it.estrutura ? <div className="line-clamp-1 text-[11px] text-muted-foreground">{it.estrutura}</div> : null}
      <span className={cn("self-start whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-bold", STAGE_TONE[it.stage])}>{stageText(it)}</span>
      <Progress stage={it.stage} />
    </button>
  );
}

function Detail({ it, onClose, onAct }: { it: Item; onClose: () => void; onAct: (action: string, extra?: Record<string, unknown>) => Promise<void> }) {
  const [busy, setBusy] = React.useState<string | null>(null);
  const run = async (a: string, extra?: Record<string, unknown>) => {
    setBusy(a);
    await onAct(a, extra);
    setBusy(null);
  };
  const total = Math.round((it.cenas || []).reduce((s, x) => s + (x.duracao_aprox_s || 0), 0));
  return (
    <motion.aside
      key={it.id}
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, ease: EASE }}
      className="flex flex-col rounded-[26px] bg-card p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[12px] font-semibold text-primary">
            {label(it.date).wd}, {label(it.date).dd} · {it.time || "sem horário"}
          </div>
          <h2 className="mt-0.5 text-[17px] font-bold leading-snug">{it.titulo}</h2>
          {it.estrutura || it.narrador ? <p className="text-[12px] text-muted-foreground">{[it.estrutura, it.narrador].filter(Boolean).join(" · ")}</p> : null}
        </div>
        <button onClick={onClose} aria-label="Fechar" className="flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-muted">
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-3">
        <div className="mb-1.5 flex justify-between text-[11.5px] font-semibold">
          <span className={it.stage === "erro" ? "text-danger" : "text-primary"}>{stageText(it)}</span>
          {stageIdx(it.stage) >= 0 ? <span className="text-muted-foreground">etapa {stageIdx(it.stage) + 1} de {STAGES.length}</span> : null}
        </div>
        <Progress stage={it.stage} />
      </div>
      {it.erro ? <p className="mt-3 rounded-[14px] bg-red-50 px-3 py-2 text-[12px] text-danger">{it.erro}</p> : null}

      {it.reels_url ? (
        <video src={it.reels_url} poster={it.thumb_url || undefined} controls playsInline preload="none" className="mx-auto mt-4 aspect-[9/16] w-[170px] rounded-[18px] bg-foreground object-cover" />
      ) : it.previa_url ? (
        <div className="mt-4 flex flex-col items-center gap-1.5">
          <video src={it.previa_url} poster={it.thumb_url || undefined} controls playsInline preload="none" className="aspect-[9/16] w-[170px] rounded-[18px] bg-foreground object-cover" />
          <span className="text-[11.5px] text-muted-foreground">Prévia em motion, ainda sem voz</span>
        </div>
      ) : null}

      {it.ofertas?.length ? (
        <div className="mt-4 flex flex-col gap-2">
          {it.ofertas.map((o, k) => (
            <a key={k} href={o.link || undefined} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-[18px] bg-muted/70 p-2.5 hover:bg-muted">
              {o.imagem ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={o.imagem} alt="" className="size-11 shrink-0 rounded-[12px] bg-white object-contain p-0.5" />
              ) : null}
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-semibold">{o.titulo}</div>
                <div className="text-[12px] tabular-nums">
                  {o.de ? <s className="mr-1.5 text-muted-foreground">{brl(o.de)}</s> : null}
                  <b>{brl(o.por)}</b>
                </div>
              </div>
            </a>
          ))}
        </div>
      ) : null}

      {it.gancho_tela ? (
        <div className="mt-4 rounded-[18px] bg-accent/40 px-3.5 py-2.5 text-[13px]">
          <span className="text-[11px] font-bold uppercase tracking-wide text-accent-foreground/70">Gancho</span>
          <div className="font-semibold">{it.gancho_tela}</div>
        </div>
      ) : null}

      <div className="mt-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[13px] font-bold">Cenas</h3>
          {total ? <span className="text-[11.5px] text-muted-foreground tabular-nums">{total}s no total</span> : null}
        </div>
        {it.cenas?.length ? (
          <ol className="flex flex-col gap-2">
            {it.cenas.map((c) => (
              <li key={c.ordem} className="flex gap-2.5 rounded-[16px] border border-border p-2.5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[11px] font-bold text-primary">{c.ordem}</span>
                <div className="min-w-0 flex-1 text-[12.5px] leading-relaxed">
                  {c.lugar ? <div className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{c.lugar}</div> : null}
                  <div>“{c.fala}”</div>
                  {c.texto_tela ? <div className="mt-1 inline-block rounded-md bg-accent/60 px-1.5 text-[11.5px] font-semibold">{c.texto_tela}</div> : null}
                  {c.acao ? <div className="mt-0.5 text-[11.5px] text-muted-foreground">🎬 {c.acao}</div> : null}
                </div>
                {c.duracao_aprox_s ? <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">{c.duracao_aprox_s}s</span> : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="rounded-[16px] bg-muted/70 px-3 py-4 text-center text-[12px] text-muted-foreground">As cenas aparecem quando o agente terminar o roteiro.</p>
        )}
      </div>

      {it.narracao ? (
        <details className="mt-4 rounded-[16px] bg-muted/70 px-3.5 py-2.5 text-[12.5px]">
          <summary className="cursor-pointer font-semibold">Narração completa</summary>
          <p className="mt-2 whitespace-pre-line leading-relaxed">{it.narracao}</p>
        </details>
      ) : null}
      {it.legenda_post ? (
        <details className="mt-2 rounded-[16px] bg-muted/70 px-3.5 py-2.5 text-[12.5px]">
          <summary className="cursor-pointer font-semibold">Legenda do post</summary>
          <p className="mt-2 whitespace-pre-line leading-relaxed">{it.legenda_post}</p>
        </details>
      ) : null}

      {it.permalink ? (
        <a href={it.permalink} target="_blank" rel="noreferrer" className="mt-3 text-[12.5px] font-semibold text-primary hover:underline">
          Ver no Instagram ↗
        </a>
      ) : null}
      {it.stage !== "publicado" && it.stage !== "pulado" ? (
        <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          <button onClick={() => run("skip")} disabled={!!busy} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border px-4 text-[12.5px] font-semibold hover:text-danger disabled:opacity-60">
            <SkipForward className="size-3.5" /> Pular este dia
          </button>
          <button onClick={() => run("regenerate")} disabled={!!busy} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border px-4 text-[12.5px] font-semibold hover:border-primary hover:text-primary disabled:opacity-60">
            <RefreshCw className={cn("size-3.5", busy === "regenerate" && "animate-spin")} /> Refazer roteiro
          </button>
          {it.stage === "previa" ? (
            <>
              <button
                onClick={() => {
                  const motivo = window.prompt("O que precisa mudar na prévia?");
                  if (motivo !== null) void run("reject_preview", { motivo });
                }}
                disabled={!!busy}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border px-4 text-[12.5px] font-semibold hover:border-primary hover:text-primary disabled:opacity-60"
              >
                <RefreshCw className={cn("size-3.5", busy === "reject_preview" && "animate-spin")} /> Refazer prévia
              </button>
              <button onClick={() => run("approve_preview")} disabled={!!busy} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-[12.5px] font-semibold text-white hover:bg-primary-strong disabled:opacity-60">
                <Check className="size-3.5" /> Aprovar vídeo
              </button>
            </>
          ) : null}
          {it.stage === "roteiro" ? (
            <button onClick={() => run("approve")} disabled={!!busy} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-[12.5px] font-semibold text-white hover:bg-primary-strong disabled:opacity-60">
              <Check className="size-3.5" /> Aprovar roteiro
            </button>
          ) : null}
        </div>
      ) : null}
    </motion.aside>
  );
}

/** Fila de geração: o que está gerando agora e o que espera vaga (no máximo max_gerando ao mesmo tempo). */
function QueueStrip({ items, fila, onOpen }: { items: Item[] | null; fila: Fila | null; onOpen: (id: string) => void }) {
  const gen = (items || []).filter((i) => i.stage === "gerando");
  const wait = (items || []).filter((i) => i.stage === "aprovado" || i.stage === "previa_aprovada").sort((a, b) => (a.fila_posicao || 99) - (b.fila_posicao || 99));
  return (
    <section className="mb-4 rounded-[26px] bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full border border-border text-foreground/70">
            <Sparkles className="size-[17px]" strokeWidth={1.9} />
          </span>
          <div>
            <h2 className="text-[15px] font-bold">Fila de geração</h2>
            <p className="text-[12px] text-muted-foreground">
              {items ? `${gen.length} gerando${fila ? ` de ${fila.max_gerando}` : ""} · ${wait.length} esperando vaga` : <Skel w={140} h={10} />}
            </p>
          </div>
        </div>
        {fila ? (
          <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold", fila.automatica ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>
            {fila.automatica ? "Geração automática ligada" : "Geração automática desligada"}
          </span>
        ) : null}
      </div>
      <div className="scroll-thin mt-3 flex gap-2 overflow-x-auto pb-1">
        {!items ? (
          [0, 1, 2].map((i) => <Skel key={i} w={220} h={56} round="lg" />)
        ) : gen.length + wait.length ? (
          [...gen, ...wait].map((it) => (
            <button key={it.id} onClick={() => onOpen(it.id)} className="flex w-[240px] shrink-0 items-center gap-3 rounded-[18px] bg-muted/70 p-2.5 text-left hover:bg-muted">
              <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full text-[12px] font-bold", it.stage === "gerando" ? "bg-primary text-white" : "bg-card text-foreground/70")}>
                {it.stage === "gerando" ? <RefreshCw className="size-4 animate-spin" /> : `${it.fila_posicao || "·"}º`}
              </span>
              <div className="min-w-0">
                <div className="truncate text-[12.5px] font-semibold">{it.titulo}</div>
                <div className="truncate text-[11.5px] text-muted-foreground">
                  {stageText(it)} · {label(it.date).wd} {label(it.date).dd}, {it.time}
                </div>
              </div>
            </button>
          ))
        ) : (
          <p className="px-1 py-2 text-[12.5px] text-muted-foreground">Nada na fila. Aprove um roteiro para o vídeo começar a ser gerado.</p>
        )}
      </div>
    </section>
  );
}

export default function VideosPage() {
  const [start, setStart] = React.useState<string | null>(null);
  const [items, setItems] = React.useState<Item[] | null>(null);
  const [missing, setMissing] = React.useState(false);
  const [open, setOpen] = React.useState<Item["id"] | null>(null);
  const [fila, setFila] = React.useState<Fila | null>(null);
  React.useEffect(() => setStart(spDay(new Date())), []);
  const days = start ? Array.from({ length: 7 }, (_, i) => addDays(start, i)) : [];
  const load = React.useCallback(async () => {
    if (!start) return;
    try {
      const r = await api<{ items: Raw[]; fila?: Fila }>(`/api/instagram/plan?from=${start}&to=${addDays(start, 6)}`);
      setItems((r.items || []).map(toItem));
      setFila(r.fila || null);
      setMissing(false);
    } catch {
      setItems([]);
      setMissing(true);
    }
  }, [start]);
  React.useEffect(() => {
    setItems(null);
    load();
  }, [load]);
  const today = start ? spDay(new Date()) : "";
  const cur = (items || []).find((i) => i.id === open) || null;
  const byDay = (d: string) => (items || []).filter((i) => i.date === d).sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  const counts = STAGES.map((s) => (items || []).filter((i) => i.stage === s.key).length);

  async function act(action: string, extra: Record<string, unknown> = {}) {
    if (!cur) return;
    try {
      await api("/api/instagram/plan", { method: "POST", json: { action, id: cur.id, ...extra } });
      toast.success(action === "regenerate" ? "O agente vai refazer o roteiro" : action === "approve" ? "Roteiro aprovado: a prévia sem áudio entrou na fila" : action === "approve_preview" ? "Vídeo aprovado: a voz e o vídeo final entraram na fila" : action === "reject_preview" ? "A prévia vai ser refeita" : "Feito");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="pr-1">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[34px] font-semibold tracking-tight">
            Próximos <span className="text-muted-foreground">vídeos</span>
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-full bg-card p-1">
            <button onClick={() => start && setStart(addDays(start, -7))} aria-label="Semana anterior" className="flex size-8 items-center justify-center rounded-full hover:bg-muted">
              <ChevronLeft className="size-4" />
            </button>
            <span className="flex min-w-[120px] items-center justify-center gap-1.5 text-[12.5px] font-semibold">
              <CalendarDays className="size-3.5 text-muted-foreground" />
              {start ? `${label(start).dd} a ${label(addDays(start, 6)).dd}` : <Skel w={60} h={10} />}
            </span>
            <button onClick={() => start && setStart(addDays(start, 7))} aria-label="Próxima semana" className="flex size-8 items-center justify-center rounded-full hover:bg-muted">
              <ChevronRight className="size-4" />
            </button>
          </div>
          <VideoTabs active="proximos" />
        </div>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {STAGES.map((s, i) => (
          <div key={s.key} className={cn("rounded-[20px] px-3.5 py-3", s.key === "publicado" ? "bg-primary text-white" : "bg-card")}>
            <div className={cn("text-[11.5px]", s.key === "publicado" ? "text-white/75" : "text-muted-foreground")}>{s.label}</div>
            <div className="mt-0.5 text-[22px] font-extrabold tabular-nums">{items ? counts[i] : <Skel w={28} h={20} onGreen={s.key === "publicado"} className="my-[3px] !align-top" />}</div>
          </div>
        ))}
      </div>

      <QueueStrip items={items} fila={fila} onOpen={setOpen} />

      <div className={cn("grid gap-4", cur ? "xl:grid-cols-[1fr_380px]" : "")}>
        <section className="rounded-[26px] bg-card p-4">
          <div className="flex items-center gap-3 px-1 pb-3">
            <span className="flex size-10 items-center justify-center rounded-full border border-border text-foreground/70">
              <Clapperboard className="size-[17px]" strokeWidth={1.9} />
            </span>
            <div>
              <h2 className="text-[15px] font-bold">Calendário da semana</h2>
              <p className="text-[12px] text-muted-foreground">{items ? `${items.length} vídeos planejados` : <Skel w={110} h={10} />}</p>
            </div>
          </div>
          <div className="scroll-thin -mx-1 overflow-x-auto px-1 pb-1">
            <div className="grid min-w-[880px] grid-cols-7 gap-2">
              {(start ? days : Array.from({ length: 7 }, (_, i) => String(i))).map((d, i) => {
                const l = start ? label(d) : null;
                const list = byDay(d);
                return (
                  <div key={d} className={cn("flex min-h-[340px] flex-col gap-2 rounded-[20px] p-2", d === today ? "bg-primary-soft/60" : "bg-muted/40")}>
                    <div className="flex items-baseline justify-between px-1.5 pt-1">
                      {l ? (
                        <>
                          <span className={cn("text-[12px] capitalize", d === today ? "font-bold text-primary" : "text-muted-foreground")}>{d === today ? "Hoje" : l.wd}</span>
                          <span className="text-[18px] font-extrabold tabular-nums">{l.dd}</span>
                        </>
                      ) : (
                        <Skel w="100%" h={20} />
                      )}
                    </div>
                    {!items ? (
                      [0, 1].slice(0, i % 2 ? 1 : 2).map((k) => <Skel key={k} w="100%" h={112} round="lg" className="!block" />)
                    ) : list.length ? (
                      list.map((it) => <VideoCard key={it.id} it={it} selected={open === it.id} onOpen={() => setOpen(open === it.id ? null : it.id)} />)
                    ) : (
                      <div className="flex flex-1 items-center justify-center rounded-[16px] border border-dashed border-border px-2 text-center text-[11.5px] text-muted-foreground">Sem vídeo</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          {missing ? (
            <div className="mt-3 flex items-center gap-2.5 rounded-[18px] bg-accent/40 px-4 py-3 text-[12.5px]">
              <Sparkles className="size-4 shrink-0 text-accent-foreground" />O agente que monta os roteiros todo dia ainda está sendo ligado. Assim que ele estiver no ar, a semana aparece aqui.
            </div>
          ) : null}
        </section>
        {cur ? <Detail key={cur.id} it={cur} onClose={() => setOpen(null)} onAct={act} /> : null}
      </div>
    </div>
  );
}
