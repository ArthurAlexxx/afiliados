"use client";

import * as React from "react";
import { InstagramTabs } from "@/components/instagram/tabs";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { CalendarDays, ChevronLeft, ChevronRight, Check, Clapperboard, Clock, Film, RefreshCw, SkipForward, Sparkles, X } from "lucide-react";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";

/** Registro do agente diário (formato em instagram/formato-video-diario.md), servido por GET/POST /api/instagram/plan. */
type Stage = "ideia" | "roteiro" | "aprovado" | "previa" | "previa_aprovada" | "voz" | "renderizado" | "agendado" | "publicado" | "erro" | "pulado";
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
};
type Item = Raw & { date: string; time: string; stage: Stage };

const EASE = [0.23, 1, 0.32, 1] as const;
const TZ = "America/Sao_Paulo";
const STAGES: { key: Stage; label: string }[] = [
  { key: "ideia", label: "Ideia" },
  { key: "roteiro", label: "Roteiro" },
  { key: "aprovado", label: "Aprovado" },
  { key: "previa", label: "Prévia" },
  { key: "previa_aprovada", label: "Prévia ok" },
  { key: "voz", label: "Voz" },
  { key: "renderizado", label: "Vídeo pronto" },
  { key: "agendado", label: "Agendado" },
  { key: "publicado", label: "Publicado" },
];
const stageIdx = (s: Stage) => STAGES.findIndex((x) => x.key === s);
const STAGE_TONE: Record<Stage, string> = {
  ideia: "bg-muted text-foreground/70",
  roteiro: "bg-accent text-accent-foreground",
  aprovado: "bg-primary-soft text-primary",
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
      <span className={cn("self-start whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-bold", STAGE_TONE[it.stage])}>{it.stage === "erro" ? "Erro" : it.stage === "pulado" ? "Pulado" : STAGES[stageIdx(it.stage)]?.label}</span>
      <Progress stage={it.stage} />
    </button>
  );
}

function Detail({ it, onClose, onAct }: { it: Item; onClose: () => void; onAct: (action: string, extra?: Record<string, unknown>) => Promise<void> }) {
  const [busy, setBusy] = React.useState<string | null>(null);
  const [motivo, setMotivo] = React.useState("");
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
          <span className={it.stage === "erro" ? "text-danger" : "text-primary"}>{it.stage === "erro" ? "Erro" : it.stage === "pulado" ? "Pulado" : STAGES[stageIdx(it.stage)]?.label}</span>
          {stageIdx(it.stage) >= 0 ? <span className="text-muted-foreground">etapa {stageIdx(it.stage) + 1} de {STAGES.length}</span> : null}
        </div>
        <Progress stage={it.stage} />
      </div>
      {it.erro ? <p className="mt-3 rounded-[14px] bg-red-50 px-3 py-2 text-[12px] text-danger">{it.erro}</p> : null}

      {it.stage === "previa" && it.previa_url ? (
        <div className="mt-4 rounded-[20px] bg-accent/60 p-3">
          <div className="text-[12.5px] font-bold text-accent-foreground">Prévia em motion, ainda sem voz</div>
          <p className="text-[11.5px] text-accent-foreground/80">Aprove para gerar a narração no ElevenLabs.</p>
          <video src={it.previa_url} poster={it.thumb_url || undefined} controls muted playsInline preload="metadata" className="mx-auto mt-3 aspect-[9/16] w-[190px] rounded-[18px] bg-foreground object-cover" />
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="O que mudar? (opcional, para refazer)" className="mt-3 h-10 w-full rounded-full border border-border bg-card px-4 text-[12.5px] outline-none focus:border-primary" />
          <div className="mt-2 flex justify-end gap-2">
            <button onClick={() => run("reject_preview", motivo.trim() ? { motivo: motivo.trim() } : {})} disabled={!!busy} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-[12.5px] font-semibold hover:border-primary hover:text-primary disabled:opacity-60">
              <RefreshCw className={cn("size-3.5", busy === "reject_preview" && "animate-spin")} /> Refazer
            </button>
            <button onClick={() => run("approve_preview")} disabled={!!busy} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-[12.5px] font-semibold text-white hover:bg-primary-strong disabled:opacity-60">
              <Check className="size-3.5" /> Aprovar prévia
            </button>
          </div>
        </div>
      ) : !it.reels_url && it.previa_url ? (
        <video src={it.previa_url} poster={it.thumb_url || undefined} controls muted playsInline preload="none" className="mx-auto mt-4 aspect-[9/16] w-[170px] rounded-[18px] bg-foreground object-cover" />
      ) : null}
      {it.reels_url ? (
        <video src={it.reels_url} poster={it.thumb_url || undefined} controls playsInline preload="none" className="mx-auto mt-4 aspect-[9/16] w-[170px] rounded-[18px] bg-foreground object-cover" />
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

export default function VideosPage() {
  const [start, setStart] = React.useState<string | null>(null);
  const [items, setItems] = React.useState<Item[] | null>(null);
  const [missing, setMissing] = React.useState(false);
  const [open, setOpen] = React.useState<Item["id"] | null>(null);
  React.useEffect(() => setStart(spDay(new Date())), []);
  const days = start ? Array.from({ length: 7 }, (_, i) => addDays(start, i)) : [];
  const load = React.useCallback(async () => {
    if (!start) return;
    try {
      const r = await api<{ items: Raw[] }>(`/api/instagram/plan?from=${start}&to=${addDays(start, 6)}`);
      setItems((r.items || []).map(toItem));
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
      toast.success(action === "regenerate" ? "O agente vai refazer o roteiro" : action === "approve" ? "Roteiro aprovado" : action === "approve_preview" ? "Prévia aprovada, agora vem a voz" : action === "reject_preview" ? "O motion vai ser refeito" : "Feito");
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
          <p className="mt-1 text-[13px] text-muted-foreground">O agente monta o roteiro e as cenas todo dia. Aqui fica a semana de vídeos do Instagram.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <InstagramTabs active="videos" />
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
        </div>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-9">
        {STAGES.map((s, i) => (
          <div key={s.key} className={cn("rounded-[20px] px-3.5 py-3", s.key === "publicado" ? "bg-primary text-white" : "bg-card")}>
            <div className={cn("text-[11.5px]", s.key === "publicado" ? "text-white/75" : "text-muted-foreground")}>{s.label}</div>
            <div className="mt-0.5 text-[22px] font-extrabold tabular-nums">{items ? counts[i] : <Skel w={28} h={20} onGreen={s.key === "publicado"} className="my-[3px] !align-top" />}</div>
          </div>
        ))}
      </div>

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
