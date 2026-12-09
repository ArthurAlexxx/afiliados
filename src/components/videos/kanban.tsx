"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, Check, CheckCircle2, CircleAlert, Clock, ExternalLink, FileText, Mic, PencilLine, RefreshCw, SkipForward, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";
import { when } from "@/components/videos/showcase";

/** Registro do agente diário (formato em instagram/formato-video-diario.md), servido por GET/POST /api/instagram/plan. */
export type Stage = "ideia" | "aprovado" | "gerando" | "renderizado" | "agendado" | "publicado" | "erro" | "pulado";
type Cena = { ordem: number; lugar?: string; fala: string; acao?: string; texto_tela?: string; duracao_aprox_s?: number };
type Oferta = { mlb?: string; titulo: string; de?: number | null; por: number; link?: string; imagem?: string };
export type PlanItem = {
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
  post_id?: number | null;
  fila_posicao?: number | null;
  aprovado_em?: string | null;
  gerando_desde?: string | null;
};
export type Fila = { automatica: boolean; max_gerando: number; problema?: { erro: string; tenta_de_novo: string | null } | null };
export type Act = (id: string, action: string, extra?: Record<string, unknown>) => Promise<boolean>;

const EASE = [0.23, 1, 0.32, 1] as const;
const TZ = "America/Sao_Paulo";
const brl = (n: number | null | undefined) => (n == null ? "" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const minsSince = (s?: string | null) => (s ? Math.max(0, Math.round((Date.now() - new Date(/[TZ]/.test(s) ? s : s.replace(" ", "T") + "Z").getTime()) / 60000)) : null);
const sai = (iso: string) => (iso && Date.parse(iso) > Date.now() ? `sai ${when(iso).replace(" · ", " às ").toLowerCase()}` : "sai assim que você aceitar");

/** O que o robô está fazendo, da esquerda para a direita. O vídeo pronto sai do kanban e vai para "Para aceitar", no topo. */
const COLS: { key: string; n: number; title: string; hint: string; icon: React.ElementType; match: (it: PlanItem) => boolean }[] = [
  { key: "roteiro", n: 1, title: "Roteiro", hint: "O agente escreve e aprova sozinho", icon: FileText, match: (it) => it.status === "ideia" },
  { key: "video", n: 2, title: "Vídeo com voz", hint: "Voz da Bea e render", icon: Mic, match: (it) => ["aprovado", "gerando", "erro"].includes(it.status) },
  { key: "agendado", n: 3, title: "Agendado", hint: "Você aceitou · sai no horário", icon: CalendarDays, match: (it) => it.status === "agendado" },
];

/** Uma frase do que está acontecendo com o item. */
function statusLine(it: PlanItem): { text: string; spin?: boolean; ok?: boolean } {
  const refazer = it.erro?.startsWith("refazer") ? " · refazendo" : "";
  switch (it.status) {
    case "ideia":
      return { text: "O agente está escrevendo o roteiro", spin: true };
    case "aprovado":
      return { text: (it.fila_posicao ? `${it.fila_posicao}º na fila do vídeo` : "Esperando vaga na fila") + refazer };
    case "gerando": {
      const m = minsSince(it.gerando_desde);
      return { text: (m == null ? "Gravando a voz e montando o vídeo" : `Gravando a voz e montando · há ${m} min`) + refazer, spin: true };
    }
    case "agendado":
      return { text: `Aceito · ${sai(it.data_post)}`, ok: true };
    default:
      return { text: "" };
  }
}

const big = "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors disabled:opacity-60";

/** Aceitar a postagem ou pedir para refazer (com o motivo). Só para o vídeo pronto, esperando o Arthur. */
export function AcceptActions({ it, onAct, size = "card" }: { it: PlanItem; onAct: Act; size?: "card" | "sheet" }) {
  const [busy, setBusy] = React.useState<string | null>(null);
  const [redo, setRedo] = React.useState(false);
  const [motivo, setMotivo] = React.useState("");
  const run = async (a: string, extra?: Record<string, unknown>) => {
    setBusy(a);
    const ok = await onAct(it.id, a, extra);
    setBusy(null);
    if (ok) setRedo(false);
  };
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  if (redo)
    return (
      <div className="flex flex-col gap-2" onClick={stop}>
        <textarea
          autoFocus
          rows={size === "sheet" ? 4 : 3}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="O que precisa mudar? Ex.: a voz está rápida, troque o gancho, o produto não aparece…"
          className="scroll-thin w-full resize-y rounded-[14px] border border-border bg-muted px-3 py-2 text-[13px] leading-relaxed outline-none focus:border-primary"
        />
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setRedo(false)} className={cn(big, "h-11 text-[13px] text-muted-foreground hover:bg-muted")}>
            Voltar
          </button>
          <button onClick={() => run("redo", { motivo })} disabled={!!busy || !motivo.trim()} className={cn(big, "h-11 bg-danger text-[13px] text-white hover:bg-danger/90")}>
            <RefreshCw className={cn("size-4", busy && "animate-spin")} /> Refazer
          </button>
        </div>
      </div>
    );
  return (
    <div className={cn("flex flex-col gap-2", size === "sheet" && "sm:flex-row-reverse")} onClick={stop}>
      <button onClick={() => run("accept")} disabled={!!busy} className={cn(big, "h-12 w-full bg-primary px-4 text-[14.5px] text-white shadow-sm hover:bg-primary-strong", size === "sheet" && "sm:flex-1")}>
        {busy === "accept" ? <RefreshCw className="size-4 animate-spin" /> : <Check className="size-[18px]" strokeWidth={2.6} />}
        {busy === "accept" ? "Aceitando…" : "Aceitar postagem"}
      </button>
      <button onClick={() => setRedo(true)} disabled={!!busy} className={cn(big, "h-11 w-full border border-border px-4 text-[13px] text-foreground/80 hover:border-danger/50 hover:text-danger", size === "sheet" && "sm:h-12 sm:flex-1")}>
        <PencilLine className="size-4" /> Refazer
      </button>
    </div>
  );
}

/** No kanban: erro tem "gerar de novo"; o resto é uma linha de status (o robô está cuidando). */
function Actions({ it, onAct, size = "card" }: { it: PlanItem; onAct: Act; size?: "card" | "sheet" }) {
  const [busy, setBusy] = React.useState(false);
  if (it.status === "renderizado") return <AcceptActions it={it} onAct={onAct} size={size} />;
  if (it.status === "erro")
    return (
      <div className="flex flex-col gap-2" onClick={(e) => e.stopPropagation()}>
        {it.erro ? <p className="line-clamp-3 rounded-[12px] bg-red-50 px-2.5 py-1.5 text-[11.5px] leading-snug text-danger">{it.erro}</p> : null}
        <button
          onClick={async () => (setBusy(true), await onAct(it.id, "approve"), setBusy(false))}
          disabled={busy}
          className={cn(big, "h-10 border-2 border-danger/30 text-[12.5px] text-danger hover:border-danger hover:bg-red-50")}
        >
          <RefreshCw className={cn("size-3.5", busy && "animate-spin")} /> Gerar o vídeo de novo
        </button>
      </div>
    );
  const s = statusLine(it);
  if (!s.text) return null;
  return (
    <p className={cn("flex items-center gap-1.5 rounded-[12px] px-2.5 py-2 text-[12px] font-semibold leading-snug", s.ok ? "bg-primary-soft text-primary" : "bg-muted text-foreground/70")}>
      {s.spin ? <RefreshCw className="size-3.5 shrink-0 animate-spin" /> : s.ok ? <CheckCircle2 className="size-3.5 shrink-0" /> : <Clock className="size-3.5 shrink-0" />}
      {s.text}
    </p>
  );
}

function DateChip({ it }: { it: PlanItem }) {
  const today = when(it.data_post).startsWith("Hoje");
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums", today ? "bg-primary text-white" : "bg-muted text-foreground/75")}>
      <CalendarDays className="size-3" />
      {when(it.data_post)}
    </span>
  );
}

function Card({ it, onOpen, onAct }: { it: PlanItem; onOpen: () => void; onAct: Act }) {
  const video = it.reels_url;
  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.3, ease: EASE }}
      onClick={onOpen}
      className={cn(
        "flex cursor-pointer flex-col gap-2.5 rounded-[20px] bg-card p-3 shadow-[0_1px_2px_rgba(18,26,22,0.06)] ring-1 transition-shadow hover:shadow-md",
        it.status === "erro" ? "ring-2 ring-danger/40" : "ring-border",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <DateChip it={it} />
        {it.status === "erro" ? <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10.5px] font-bold text-danger">Erro</span> : null}
      </div>
      <div className={cn("grid gap-2.5", video ? "grid-cols-[72px_1fr]" : "")}>
        {video ? (
          <div className="relative aspect-[9/16] w-[72px] overflow-hidden rounded-[12px] bg-foreground">
            <video src={`${video}#t=0.8`} poster={it.thumb_url || undefined} muted playsInline preload="metadata" className="size-full object-cover" />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex size-7 items-center justify-center rounded-full bg-white/90">
                <svg viewBox="0 0 24 24" className="ml-0.5 size-3.5 fill-foreground">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </span>
            </span>
          </div>
        ) : null}
        <div className="min-w-0">
          <h3 className="text-[14px] font-bold leading-snug">{it.titulo}</h3>
          {it.gancho_tela ? <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-muted-foreground">“{it.gancho_tela}”</p> : null}
          {it.ofertas?.length ? (
            <div className="mt-1.5 flex items-center gap-1">
              {it.ofertas.slice(0, 3).map((o, k) =>
                o.imagem ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={k} src={o.imagem} alt="" className="size-7 rounded-[8px] bg-white object-contain p-px ring-1 ring-border" />
                ) : null,
              )}
              <span className="ml-1 truncate text-[11.5px] font-semibold tabular-nums text-foreground/70">{brl(it.ofertas[0]?.por)}</span>
            </div>
          ) : null}
        </div>
      </div>
      <Actions it={it} onAct={onAct} />
    </motion.article>
  );
}

function Column({ col, items, loading, onOpen, onAct }: { col: (typeof COLS)[number]; items: PlanItem[]; loading: boolean; onOpen: (id: string) => void; onAct: Act }) {
  const need = items.some((i) => i.status === "erro");
  const Icon = col.icon;
  return (
    <section className={cn("flex w-[86vw] max-w-[320px] shrink-0 snap-center flex-col rounded-[24px] p-2 sm:w-[290px] lg:w-auto lg:max-w-none lg:shrink", "bg-muted/80")}>
      <header className="flex items-center gap-2 px-1.5 pb-2 pt-1">
        <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full", need ? "bg-danger text-white" : "bg-card text-foreground/60")}>
          <Icon className="size-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[13px] font-bold leading-tight">
            <span className="text-muted-foreground">{col.n}.</span> {col.title}
          </h3>
          <p className={cn("truncate text-[11px] leading-tight", need ? "font-semibold text-danger" : "text-muted-foreground")}>{need ? "Deu erro" : col.hint}</p>
        </div>
        <span className={cn("rounded-full px-2 py-0.5 text-[11.5px] font-bold tabular-nums", "bg-card text-muted-foreground")}>{loading ? "·" : items.length}</span>
      </header>
      <div className="scroll-thin -m-1 flex flex-col gap-2 overflow-y-auto p-1 md:max-h-[calc(100dvh-190px)]">
        {loading ? (
          Array.from({ length: col.n === 1 ? 2 : 1 }, (_, i) => <Skel key={i} w="100%" h={132} round="xl" className="!block shrink-0" />)
        ) : items.length ? (
          <AnimatePresence initial={false}>
            {items.map((it) => (
              <Card key={it.id} it={it} onOpen={() => onOpen(it.id)} onAct={onAct} />
            ))}
          </AnimatePresence>
        ) : (
          <div className="flex min-h-[96px] items-center justify-center rounded-[18px] border border-dashed border-border px-3 text-center text-[12px] text-muted-foreground">Nada aqui agora</div>
        )}
      </div>
    </section>
  );
}

/** Painel lateral (computador) ou de baixo (celular) com tudo do vídeo: vídeo grande, roteiro, cenas e legenda. */
function Sheet({ it, onClose, onAct }: { it: PlanItem; onClose: () => void; onAct: Act }) {
  React.useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const total = Math.round((it.cenas || []).reduce((s, x) => s + (x.duracao_aprox_s || 0), 0));
  const video = it.reels_url;
  const canMore = !["publicado", "pulado", "gerando"].includes(it.status);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-end justify-end bg-black/40 backdrop-blur-[2px] md:items-stretch md:p-3" onClick={onClose}>
      <motion.aside
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ duration: 0.3, ease: EASE }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-card md:max-h-none md:w-[460px] md:rounded-[28px]"
      >
        <div className="flex flex-col gap-3 border-b border-border p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <DateChip it={it} />
              <h2 className="mt-1.5 text-[19px] font-bold leading-snug">{it.titulo}</h2>
              {it.estrutura || it.narrador ? <p className="mt-0.5 text-[12px] text-muted-foreground">{[it.estrutura, it.narrador].filter(Boolean).join(" · ")}</p> : null}
            </div>
            <button onClick={onClose} aria-label="Fechar" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-border">
              <X className="size-4" />
            </button>
          </div>
          <Actions key={it.id + it.status} it={it} onAct={onAct} size="sheet" />
        </div>

        <div className="scroll-thin flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          {video ? (
            <div className="flex flex-col items-center gap-1">
              <video key={video} src={video} poster={it.thumb_url || undefined} controls playsInline preload="metadata" className="aspect-[9/16] max-h-[52dvh] w-auto rounded-[18px] bg-foreground object-cover" />
              <span className="text-[11px] text-muted-foreground">Vídeo com a voz da Bea · {sai(it.data_post)}</span>
            </div>
          ) : null}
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
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <h3 className="text-[13px] font-bold">Roteiro, cena a cena</h3>
              {total ? <span className="text-[11.5px] tabular-nums text-muted-foreground">{total}s no total</span> : null}
            </div>
            {it.cenas?.length ? (
              <ol className="flex flex-col gap-1.5">
                {it.cenas.map((c) => (
                  <li key={c.ordem} className="flex gap-2.5 rounded-[14px] border border-border p-2.5">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[10.5px] font-bold text-primary">{c.ordem}</span>
                    <div className="min-w-0 flex-1 text-[12.5px] leading-relaxed">
                      <div>“{c.fala}”</div>
                      {c.texto_tela ? <div className="mt-0.5 inline-block rounded-md bg-accent/60 px-1.5 text-[11px] font-semibold">{c.texto_tela}</div> : null}
                      {c.acao ? <div className="mt-0.5 text-[11px] text-muted-foreground">🎬 {c.acao}</div> : null}
                    </div>
                    {c.duracao_aprox_s ? <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{c.duracao_aprox_s}s</span> : null}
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
            <a href={it.permalink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-primary hover:underline">
              Ver no Instagram <ExternalLink className="size-3" />
            </a>
          ) : null}
          {canMore ? (
            <div className="mt-auto flex flex-wrap justify-center gap-x-5 gap-y-1 border-t border-border pt-3 text-[12px] font-semibold text-muted-foreground">
              {it.status !== "ideia" ? (
                <button onClick={() => onAct(it.id, "regenerate")} className="inline-flex items-center gap-1 hover:text-primary">
                  <RefreshCw className="size-3" /> Escrever outro roteiro
                </button>
              ) : null}
              <button onClick={() => onAct(it.id, "skip").then((ok) => ok && onClose())} className="inline-flex items-center gap-1 hover:text-danger">
                <SkipForward className="size-3" /> Pular este horário
              </button>
            </div>
          ) : null}
        </div>
      </motion.aside>
    </motion.div>
  );
}

/** Kanban dos próximos vídeos: o que o agente está fazendo, uma coluna por etapa. */
export function Kanban({ items, fila, missing, onAct, openId, setOpenId }: { items: PlanItem[] | null; fila: Fila | null; missing: boolean; onAct: Act; openId: string | null; setOpenId: (id: string | null) => void }) {
  const sorted = (items || []).slice().sort((a, b) => (a.data_post || "").localeCompare(b.data_post || ""));
  const open = sorted.find((i) => i.id === openId) || null;
  const working = sorted.filter((i) => ["ideia", "aprovado", "gerando"].includes(i.status)).length;
  const queued = sorted.some((i) => i.status === "aprovado");
  return (
    <section id="proximos" className="flex scroll-mt-4 flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1.5">
        <div>
          <h2 className="text-[22px] font-semibold tracking-tight">
            Próximos <span className="text-muted-foreground">vídeos</span>
          </h2>
          <p className="text-[12.5px] text-muted-foreground">
            {!items ? <Skel w={180} h={10} /> : working ? `O agente está cuidando de ${working} ${working === 1 ? "vídeo" : "vídeos"}. Quando ficar pronto, chega em "Para aceitar".` : "Nada sendo feito agora."}
          </p>
        </div>
        {fila ? (
          <span className={cn("flex h-8 items-center gap-1.5 rounded-full bg-card px-3 text-[11.5px] font-semibold", fila.automatica ? "text-primary" : "text-muted-foreground")}>
            <span className={cn("size-2 rounded-full", fila.automatica ? "bg-primary" : "bg-muted-foreground")} />
            {fila.automatica ? `Geração automática ligada · até ${fila.max_gerando} por vez` : "Geração automática desligada"}
          </span>
        ) : null}
      </div>

      {fila?.problema && queued ? (
        <div className="flex items-start gap-2.5 rounded-[18px] bg-red-50 px-4 py-2.5 text-[12.5px] text-danger">
          <CircleAlert className="mt-px size-4 shrink-0" />
          <span>
            <b>A geração do vídeo não conseguiu começar.</b> {/paused/i.test(fila.problema.erro) ? "O projeto da chave do Claude usada pelo painel está pausado no Console da Anthropic." : fila.problema.erro}
            {fila.problema.tenta_de_novo ? ` Tento de novo às ${new Date(fila.problema.tenta_de_novo).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ })}.` : " Tento de novo no próximo ciclo."}
          </span>
        </div>
      ) : null}
      {missing ? (
        <div className="flex items-center gap-2.5 rounded-[18px] bg-accent/40 px-4 py-3 text-[12.5px]">
          <Sparkles className="size-4 shrink-0 text-accent-foreground" />
          Não consegui carregar a pauta dos vídeos agora. Tento de novo em instantes.
        </div>
      ) : null}

      <div className="scroll-thin -mx-4 snap-x snap-mandatory overflow-x-auto px-4 pb-2 sm:-mx-0 sm:px-0">
        <div className="flex items-start gap-2.5 lg:grid lg:grid-cols-3">
          {COLS.map((c) => (
            <Column key={c.key} col={c} items={sorted.filter(c.match)} loading={!items} onOpen={setOpenId} onAct={onAct} />
          ))}
        </div>
      </div>

      <AnimatePresence>{open ? <Sheet key="sheet" it={open} onClose={() => setOpenId(null)} onAct={onAct} /> : null}</AnimatePresence>
    </section>
  );
}

/**
 * Topo da página: vídeos prontos, com a voz da Bea, esperando o aceite do Arthur (Arthur, 08/12).
 * Vídeo grande para assistir com som, "Aceitar postagem" ou "Refazer" com o motivo. Nada sai sem o aceite.
 */
export function ParaAceitar({ items, onAct, onOpen }: { items: PlanItem[] | null; onAct: Act; onOpen: (id: string) => void }) {
  const ready = (items || []).filter((i) => i.status === "renderizado").sort((a, b) => (a.data_post || "").localeCompare(b.data_post || ""));
  if (items && !ready.length) return null;
  return (
    <section id="aceitar" className="flex scroll-mt-4 flex-col gap-3 rounded-[26px] bg-accent/35 p-4">
      <div className="flex items-center gap-2">
        <span className="flex size-8 items-center justify-center rounded-full bg-accent-foreground text-accent">
          <Sparkles className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-bold leading-tight">Para aceitar</h2>
          <p className="text-[12px] leading-tight text-accent-foreground/80">Assista com som e aceite a postagem ou peça para refazer.</p>
        </div>
        <span className="rounded-full bg-accent-foreground px-2 py-0.5 text-[11.5px] font-bold tabular-nums text-accent">{items ? ready.length : "·"}</span>
      </div>
      <div className="scroll-thin -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">
        {!items
          ? Array.from({ length: 2 }, (_, i) => <Skel key={i} w={290} h={560} round="xl" className="!block shrink-0" />)
          : ready.map((it) => (
              <motion.article
                key={it.id}
                layout="position"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, ease: EASE }}
                className="flex w-[min(80vw,290px)] shrink-0 snap-center flex-col gap-3 rounded-[22px] bg-card p-3 shadow-[0_1px_2px_rgba(18,26,22,0.06)]"
              >
                {it.reels_url ? (
                  <video src={it.reels_url} poster={it.thumb_url || undefined} controls playsInline preload="metadata" className="mx-auto aspect-[9/16] h-[min(42dvh,440px)] w-auto max-w-full rounded-[16px] bg-foreground object-cover" />
                ) : null}
                <div className="min-w-0">
                  <DateChip it={it} />
                  <h3 className="mt-1.5 line-clamp-2 text-[14.5px] font-bold leading-snug">{it.titulo}</h3>
                  <p className="text-[12px] text-muted-foreground">{sai(it.data_post).replace(/^s/, "S")}</p>
                  <button onClick={() => onOpen(it.id)} className="mt-0.5 text-[12px] font-semibold text-primary hover:underline">
                    Ver roteiro e legenda
                  </button>
                </div>
                <AcceptActions it={it} onAct={onAct} />
              </motion.article>
            ))}
      </div>
    </section>
  );
}
