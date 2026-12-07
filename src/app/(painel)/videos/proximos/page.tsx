"use client";

import * as React from "react";
import { VideoTabs } from "@/components/videos/tabs";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { CalendarDays, CircleAlert, ChevronLeft, ChevronRight, Check, Clapperboard, Clock, RefreshCw, SkipForward, Sparkles, X } from "lucide-react";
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
type Fila = { automatica: boolean; max_gerando: number; problema?: { erro: string; tenta_de_novo: string | null } | null };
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

/** O que espera uma decisão do Arthur: roteiro para aprovar ou prévia para aprovar. */
const needsMe = (s: Stage) => s === "roteiro" || s === "previa";
const actionLabel = (s: Stage) => (s === "previa" ? "Aprovar vídeo" : s === "roteiro" ? "Aprovar roteiro" : null);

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
  const mine = needsMe(it.stage);
  return (
    <button
      onClick={onOpen}
      className={cn(
        "flex w-full shrink-0 flex-col gap-1.5 rounded-[16px] p-2 text-left ring-2 transition-[box-shadow,background-color]",
        selected ? "bg-card ring-primary" : mine ? "bg-card ring-accent-strong hover:ring-primary/60" : "bg-muted/70 ring-transparent hover:bg-muted",
      )}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1 text-[11.5px] font-bold tabular-nums">
          <Clock className="size-3 text-muted-foreground" />
          {it.time || "--:--"}
        </span>
        {it.stage === "gerando" ? <RefreshCw className="size-3 animate-spin text-primary" /> : null}
      </div>
      <div className="line-clamp-2 text-[12px] font-semibold leading-snug">{it.titulo}</div>
      <span className={cn("self-start whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-bold", mine ? "bg-accent text-accent-foreground" : STAGE_TONE[it.stage])}>
        {mine ? `${actionLabel(it.stage)} →` : stageText(it)}
      </span>
    </button>
  );
}

const btn = "inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold disabled:opacity-60";

/** Botões da etapa atual, logo abaixo do título: aprovar (verde) e refazer (contorno vermelho). */
function Actions({ it, busy, run }: { it: Item; busy: string | null; run: (a: string, extra?: Record<string, unknown>) => Promise<void> }) {
  const [redo, setRedo] = React.useState(false);
  const [motivo, setMotivo] = React.useState("");
  if (it.stage === "previa" || it.stage === "roteiro") {
    const isPrev = it.stage === "previa";
    if (redo)
      return (
        <div className="flex flex-col gap-2 rounded-[18px] bg-muted/70 p-2.5">
          <textarea
            autoFocus
            rows={5}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder={isPrev ? "O que precisa mudar na prévia? Pode listar várias coisas, uma por linha (ex.: cena 2: o pai segura o bebê no colo)." : "O que precisa mudar no roteiro? (opcional)"}
            className="scroll-thin w-full resize-y rounded-[14px] border border-border bg-card px-3.5 py-2.5 text-[12.5px] leading-relaxed outline-none focus:border-primary"
          />
          <div className="flex gap-2">
            <button onClick={() => setRedo(false)} className={cn(btn, "flex-1 text-muted-foreground hover:bg-card")}>
              Voltar
            </button>
            <button onClick={() => run(isPrev ? "reject_preview" : "regenerate", { motivo })} disabled={!!busy || (isPrev && !motivo.trim())} className={cn(btn, "flex-1 bg-danger text-white hover:bg-danger/90")}>
              <RefreshCw className={cn("size-3.5", busy && "animate-spin")} /> {isPrev ? "Refazer prévia" : "Refazer roteiro"}
            </button>
          </div>
        </div>
      );
    return (
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => setRedo(true)} disabled={!!busy} className={cn(btn, "border-2 border-danger/30 text-danger hover:border-danger hover:bg-red-50")}>
          <X className="size-4" /> {isPrev ? "Refazer prévia" : "Refazer roteiro"}
        </button>
        <button onClick={() => run(isPrev ? "approve_preview" : "approve")} disabled={!!busy} className={cn(btn, "bg-primary text-white hover:bg-primary-strong")}>
          <Check className="size-4" /> {busy === "approve" || busy === "approve_preview" ? "Aprovando…" : isPrev ? "Aprovar vídeo" : "Aprovar roteiro"}
        </button>
      </div>
    );
  }
  const info: Partial<Record<Stage, string>> = {
    aprovado: "Roteiro aprovado. A prévia sem áudio começa assim que abrir vaga na fila.",
    gerando: it.etapa === "final" ? "Gravando a voz da Bea e montando o vídeo final." : "Montando a prévia em motion, sem áudio. Ela aparece aqui para você aprovar.",
    previa_aprovada: "Vídeo aprovado. A voz e o vídeo final entram assim que abrir vaga na fila.",
    renderizado: "Vídeo final pronto. O post já está agendado em Aprovar vídeos.",
    agendado: "Post agendado. Ele sai sozinho no horário.",
    erro: "Algo falhou. Você pode refazer o roteiro para tentar de novo.",
  };
  return info[it.stage] ? <p className="rounded-[16px] bg-primary-soft/60 px-3.5 py-2.5 text-[12.5px] font-medium text-primary">{info[it.stage]}</p> : null;
}

function Detail({ it, onAct }: { it: Item; onAct: (action: string, extra?: Record<string, unknown>) => Promise<void> }) {
  const [busy, setBusy] = React.useState<string | null>(null);
  const run = async (a: string, extra?: Record<string, unknown>) => {
    setBusy(a);
    await onAct(a, extra);
    setBusy(null);
  };
  const total = Math.round((it.cenas || []).reduce((s, x) => s + (x.duracao_aprox_s || 0), 0));
  const video = it.reels_url || it.previa_url;
  const canMore = it.stage !== "publicado" && it.stage !== "pulado" && it.stage !== "gerando";
  return (
    <motion.aside
      key={it.id}
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, ease: EASE }}
      className="flex min-h-0 min-w-0 flex-col rounded-[26px] bg-card"
    >
      <div className="flex flex-col gap-3 border-b border-border p-4">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-primary">
              {label(it.date).wd}, {label(it.date).dd} · {it.time || "sem horário"}
            </span>
            <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-bold", STAGE_TONE[it.stage])}>{stageText(it)}</span>
          </div>
          <h2 className="mt-0.5 text-[17px] font-bold leading-snug">{it.titulo}</h2>
          {it.estrutura || it.narrador ? <p className="text-[12px] text-muted-foreground">{[it.estrutura, it.narrador].filter(Boolean).join(" · ")}</p> : null}
        </div>
        <Progress stage={it.stage} />
        {it.erro ? <p className="rounded-[14px] bg-red-50 px-3 py-2 text-[12px] text-danger">{it.erro}</p> : null}
        <Actions key={it.id + it.stage} it={it} busy={busy} run={run} />
      </div>

      <div className="scroll-thin flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
        <div className={cn("grid gap-3", video ? "grid-cols-[132px_1fr]" : "")}>
          {video ? (
            <div className="flex flex-col items-center gap-1">
              <video src={video} poster={it.thumb_url || undefined} controls playsInline preload="metadata" className="aspect-[9/16] w-[132px] rounded-[16px] bg-foreground object-cover" />
              {!it.reels_url ? <span className="text-center text-[10.5px] leading-tight text-muted-foreground">Prévia sem voz</span> : null}
            </div>
          ) : null}
          <div className="flex min-w-0 flex-col gap-2">
            {it.gancho_tela ? (
              <div className="rounded-[16px] bg-accent/40 px-3 py-2 text-[12.5px]">
                <span className="text-[10.5px] font-bold uppercase tracking-wide text-accent-foreground/70">Gancho</span>
                <div className="font-semibold leading-snug">{it.gancho_tela}</div>
              </div>
            ) : null}
            {(it.ofertas || []).map((o, k) => (
              <a key={k} href={o.link || undefined} target="_blank" rel="noreferrer" className="flex items-center gap-2.5 rounded-[16px] bg-muted/70 p-2 hover:bg-muted">
                {o.imagem ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={o.imagem} alt="" className="size-10 shrink-0 rounded-[10px] bg-white object-contain p-0.5" />
                ) : null}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-semibold">{o.titulo}</div>
                  <div className="text-[12px] tabular-nums">
                    {o.de ? <s className="mr-1.5 text-muted-foreground">{brl(o.de)}</s> : null}
                    <b>{brl(o.por)}</b>
                  </div>
                </div>
              </a>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <h3 className="text-[13px] font-bold">Cenas</h3>
            {total ? <span className="text-[11.5px] text-muted-foreground tabular-nums">{total}s no total</span> : null}
          </div>
          {it.cenas?.length ? (
            <ol className="flex flex-col gap-1.5">
              {it.cenas.map((c) => (
                <li key={c.ordem} className="flex gap-2.5 rounded-[14px] border border-border p-2">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[10.5px] font-bold text-primary">{c.ordem}</span>
                  <div className="min-w-0 flex-1 text-[12px] leading-relaxed">
                    <div>“{c.fala}”</div>
                    {c.texto_tela ? <div className="mt-0.5 inline-block rounded-md bg-accent/60 px-1.5 text-[11px] font-semibold">{c.texto_tela}</div> : null}
                    {c.acao ? <div className="mt-0.5 text-[11px] text-muted-foreground">🎬 {c.acao}</div> : null}
                  </div>
                  {c.duracao_aprox_s ? <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">{c.duracao_aprox_s}s</span> : null}
                </li>
              ))}
            </ol>
          ) : (
            <p className="rounded-[14px] bg-muted/70 px-3 py-3 text-center text-[12px] text-muted-foreground">As cenas aparecem quando o agente terminar o roteiro.</p>
          )}
        </div>

        {it.legenda_post ? (
          <details className="rounded-[14px] bg-muted/70 px-3 py-2 text-[12px]">
            <summary className="cursor-pointer font-semibold">Legenda do post</summary>
            <p className="mt-2 whitespace-pre-line leading-relaxed">{it.legenda_post}</p>
          </details>
        ) : null}
        {it.permalink ? (
          <a href={it.permalink} target="_blank" rel="noreferrer" className="text-[12.5px] font-semibold text-primary hover:underline">
            Ver no Instagram ↗
          </a>
        ) : null}
        {canMore ? (
          <div className="mt-auto flex flex-wrap justify-center gap-x-4 gap-y-1 pt-1 text-[12px] font-semibold text-muted-foreground">
            {it.stage !== "roteiro" ? (
              <button onClick={() => run("regenerate")} disabled={!!busy} className="inline-flex items-center gap-1 hover:text-primary disabled:opacity-60">
                <RefreshCw className="size-3" /> Refazer roteiro do zero
              </button>
            ) : null}
            <button onClick={() => run("skip")} disabled={!!busy} className="inline-flex items-center gap-1 hover:text-danger disabled:opacity-60">
              <SkipForward className="size-3" /> Pular este dia
            </button>
          </div>
        ) : null}
      </div>
    </motion.aside>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-[26px] bg-card p-4">
      <Skel w={120} h={11} />
      <Skel w="85%" h={18} />
      <Skel w="100%" h={6} />
      <div className="grid grid-cols-2 gap-2">
        <Skel w="100%" h={40} className="!block" />
        <Skel w="100%" h={40} className="!block" />
      </div>
      <div className="grid grid-cols-[132px_1fr] gap-3">
        <Skel w={132} h={234} round="lg" className="!block" />
        <div className="flex flex-col gap-2">
          <Skel w="100%" h={56} round="lg" className="!block" />
          <Skel w="100%" h={56} round="lg" className="!block" />
        </div>
      </div>
    </div>
  );
}

/** Resumo numa linha: o que espera você, o que está gerando e o que já está agendado. */
function Summary({ items, fila, onPick }: { items: Item[] | null; fila: Fila | null; onPick: (s: Stage) => void }) {
  const n = (f: (s: Stage) => boolean) => (items || []).filter((i) => f(i.stage)).length;
  const chip = (txt: string, v: number, tone: string, s?: Stage) => (
    <button
      key={txt}
      onClick={() => s && v && onPick(s)}
      disabled={!s || !v}
      className={cn("flex h-9 shrink-0 items-center gap-2 rounded-full px-3.5 text-[12.5px] font-semibold", v ? tone : "bg-card text-muted-foreground", s && v ? "hover:ring-2 hover:ring-primary/40" : "")}
    >
      {txt}
      <span className="tabular-nums">{items ? v : <Skel w={14} h={10} />}</span>
    </button>
  );
  const gen = n((s) => s === "gerando");
  return (
    <div className="scroll-thin -m-1 flex max-w-full items-center gap-2 overflow-x-auto p-1">
      {chip("Roteiros para aprovar", n((s) => s === "roteiro"), "bg-accent text-accent-foreground", "roteiro")}
      {chip("Prévias para aprovar", n((s) => s === "previa"), "bg-accent text-accent-foreground", "previa")}
      {chip(`Gerando${fila ? ` (máx. ${fila.max_gerando})` : ""}`, gen, "bg-primary-soft text-primary", "gerando")}
      {chip("Na fila", n((s) => s === "aprovado" || s === "previa_aprovada"), "bg-primary-soft text-primary", "aprovado")}
      {chip("Agendados", n((s) => s === "renderizado" || s === "agendado"), "bg-primary-soft text-primary", "agendado")}
      {chip("Publicados", n((s) => s === "publicado"), "bg-primary text-white", "publicado")}
      {n((s) => s === "erro") ? chip("Com erro", n((s) => s === "erro"), "bg-red-50 text-danger", "erro") : null}
      {fila ? (
        <span className={cn("ml-auto flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-semibold", fila.automatica ? "text-primary" : "text-muted-foreground")}>
          <span className={cn("size-2 rounded-full", fila.automatica ? "bg-primary" : "bg-muted-foreground")} />
          {fila.automatica ? "Geração automática ligada" : "Geração automática desligada"}
        </span>
      ) : null}
    </div>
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
      setItems((r.items || []).map(toItem).filter((i) => i.stage !== "pulado")); // pulados somem da tela (Arthur, 07/12)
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
  // Atualiza sozinho enquanto algo está gerando ou na fila.
  const busyQueue = (items || []).some((i) => ["aprovado", "gerando", "previa_aprovada"].includes(i.stage));
  React.useEffect(() => {
    if (!busyQueue) return;
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [busyQueue, load]);
  const today = start ? spDay(new Date()) : "";
  const sorted = (items || []).slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  // Abre direto o que precisa de você: primeiro as prévias, depois os roteiros.
  const cur = sorted.find((i) => i.id === open) || sorted.find((i) => i.stage === "previa") || sorted.find((i) => i.stage === "roteiro") || sorted[0] || null;
  const byDay = (d: string) => sorted.filter((i) => i.date === d);
  const pick = (s: Stage) => {
    const f = sorted.find((i) => (s === "aprovado" ? i.stage === "aprovado" || i.stage === "previa_aprovada" : s === "agendado" ? i.stage === "agendado" || i.stage === "renderizado" : i.stage === s));
    if (f) setOpen(f.id);
  };

  async function act(action: string, extra: Record<string, unknown> = {}) {
    if (!cur) return;
    try {
      await api("/api/instagram/plan", { method: "POST", json: { action, id: cur.id, ...extra } });
      toast.success(action === "regenerate" ? "O agente vai refazer o roteiro" : action === "approve" ? "Roteiro aprovado: a prévia sem áudio entrou na fila" : action === "approve_preview" ? "Vídeo aprovado: a voz e o vídeo final entraram na fila" : action === "reject_preview" ? "A prévia vai ser refeita" : "Feito");
      // Depois de decidir, pula para o próximo que espera você.
      const next = sorted.find((i) => i.id !== cur.id && needsMe(i.stage));
      setOpen(next ? next.id : cur.id);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-3 pr-1 xl:h-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-semibold tracking-tight">
          Próximos <span className="text-muted-foreground">vídeos</span>
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-full bg-card p-1">
            <button onClick={() => start && setStart(addDays(start, -7))} aria-label="Semana anterior" className="flex size-8 items-center justify-center rounded-full hover:bg-muted">
              <ChevronLeft className="size-4" />
            </button>
            <span className="flex min-w-[110px] items-center justify-center gap-1.5 text-[12.5px] font-semibold">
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

      <Summary items={items} fila={fila} onPick={pick} />

      {fila?.problema && (items || []).some((i) => i.stage === "aprovado" || i.stage === "previa_aprovada") ? (
        <div className="flex items-start gap-2.5 rounded-[18px] bg-red-50 px-4 py-2.5 text-[12.5px] text-danger">
          <CircleAlert className="mt-px size-4 shrink-0" />
          <span>
            <b>A geração não conseguiu começar.</b> {/paused/i.test(fila.problema.erro) ? "O Claude respondeu que o projeto está pausado." : fila.problema.erro}
            {fila.problema.tenta_de_novo ? ` Tento de novo às ${new Date(fila.problema.tenta_de_novo).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ })}.` : " Tento de novo no próximo ciclo."}
          </span>
        </div>
      ) : null}
      {missing ? (
        <div className="flex items-center gap-2.5 rounded-[18px] bg-accent/40 px-4 py-3 text-[12.5px]">
          <Sparkles className="size-4 shrink-0 text-accent-foreground" />O agente que monta os roteiros todo dia ainda está sendo ligado. Assim que ele estiver no ar, a semana aparece aqui.
        </div>
      ) : null}

      <div className="grid gap-3 xl:min-h-0 xl:flex-1 xl:grid-cols-[1fr_400px]">
        <section className="flex min-h-0 min-w-0 flex-col rounded-[26px] bg-card p-3">
          <div className="scroll-thin -mx-1 min-h-0 flex-1 overflow-x-auto px-1">
            <div className="grid h-full min-w-[760px] grid-cols-7 gap-2">
              {(start ? days : Array.from({ length: 7 }, (_, i) => String(i))).map((d, i) => {
                const l = start ? label(d) : null;
                const list = byDay(d);
                return (
                  <div key={d} className={cn("flex min-h-[220px] min-w-0 flex-col gap-1.5 rounded-[18px] p-1.5", d === today ? "bg-primary-soft/60" : "bg-muted/40")}>
                    <div className="flex items-baseline justify-between px-1.5 pt-0.5">
                      {l ? (
                        <>
                          <span className={cn("text-[12px] capitalize", d === today ? "font-bold text-primary" : "text-muted-foreground")}>{d === today ? "Hoje" : l.wd}</span>
                          <span className="text-[16px] font-extrabold tabular-nums">{l.dd}</span>
                        </>
                      ) : (
                        <Skel w="100%" h={18} />
                      )}
                    </div>
                    <div className="scroll-thin -m-0.5 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-0.5">
                      {!items ? (
                        [0, 1].slice(0, i % 2 ? 1 : 2).map((k) => <Skel key={k} w="100%" h={84} round="lg" className="!block shrink-0" />)
                      ) : list.length ? (
                        list.map((it) => <VideoCard key={it.id} it={it} selected={cur?.id === it.id} onOpen={() => setOpen(it.id)} />)
                      ) : (
                        <div className="flex flex-1 items-center justify-center rounded-[14px] border border-dashed border-border px-2 text-center text-[11.5px] text-muted-foreground">Sem vídeo</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
        {!items ? (
          <DetailSkeleton />
        ) : cur ? (
          <Detail key={cur.id} it={cur} onAct={act} />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 rounded-[26px] bg-card p-6 text-center">
            <Clapperboard className="size-6 text-muted-foreground" />
            <p className="text-[13px] font-semibold">Nenhum vídeo nesta semana</p>
          </div>
        )}
      </div>
    </div>
  );
}
