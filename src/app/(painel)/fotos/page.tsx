"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Check, ExternalLink, Images, ImageOff, RotateCcw, Search, Sparkles, Clock, CheckCircle2, X } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { mlUrl } from "@/lib/ml";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";

type Item = {
  id: number;
  pkey: string;
  title: string;
  category: string | null;
  store: string | null;
  de: number | null;
  por: number | null;
  pct: number | null;
  link: string | null;
  slot_at: string | null;
  sent_at: string | null;
  status: string;
  cover: string | null;
  chosen: { by: string; at: string } | null;
  photos: string[];
  gallery: number;
};

type Data = {
  day: string;
  jid: string;
  group: string;
  groups: { jid: string; name: string; role: string }[];
  days: { day: string; n: number }[];
  stats: { total: number; chosen: number; withGallery: number; sent: number };
  items: Item[];
};

const EASE = [0.23, 1, 0.32, 1] as const;
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const WEEK = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const brl = (n: number | null) => (n == null ? "" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const hhmm = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : "--:--";
const spToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

/** Foto do ML em tamanho menor para as miniaturas (o ML serve -O grande e -V/-I menores). */
const thumb = (u: string) =>
  /mlstatic\.com/.test(u) ? u.replace("D_NQ_NP_2X_", "D_NQ_NP_").replace(/-[OF]\.(webp|jpg|jpeg|png)$/i, "-V.$1") : u;

/** Mesma foto do ML em tamanhos diferentes (-O.webp, 2X_-F.jpg...) tem o mesmo id. */
const picId = (u: string | null) => (u ? u.match(/D_NQ_[A-Z_]*?(\d+-ML[A-Z]\d+_\d+)/)?.[1] || u : "");

/** Galeria sem repetidas; a capa atual fica no lugar dela (ou na frente, se não estiver na galeria). */
function dedupe(it: Item): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const u of it.photos) {
    const id = picId(u);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(u);
  }
  return out;
}

type Filter = "todos" | "faltando" | "escolhidas" | "galeria" | "enviados";

function DayPill({ d, active, onClick }: { d: { day: string; n: number }; active: boolean; onClick: () => void }) {
  const date = new Date(d.day + "T12:00:00Z");
  const today = d.day === spToday();
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex min-w-[76px] flex-col items-center rounded-[20px] px-3 py-2.5 transition-colors",
        active ? "bg-primary text-white" : "bg-card text-foreground hover:bg-primary-soft",
      )}
    >
      <span className={cn("text-[11px] uppercase", active ? "text-white/75" : "text-muted-foreground")}>{today ? "hoje" : WEEK[date.getUTCDay()]}</span>
      <span className="text-[18px] leading-tight font-extrabold">{date.getUTCDate()}</span>
      <span className={cn("text-[11px]", active ? "text-white/75" : "text-muted-foreground")}>
        {MONTHS[date.getUTCMonth()]} · {d.n}
      </span>
    </button>
  );
}

function Stat({ label, value, sub, tone = "plain", loading }: { label: string; value: React.ReactNode; sub?: string; tone?: "plain" | "green"; loading?: boolean }) {
  return (
    <div className={cn("rounded-[26px] p-5", tone === "green" ? "bg-primary text-white" : "bg-card")}>
      <div className={cn("text-[12px]", tone === "green" ? "text-white/75" : "text-muted-foreground")}>{label}</div>
      <div className="mt-1.5 text-[30px] leading-none font-extrabold tracking-tight tabular-nums">{loading ? <Skel onGreen={tone === "green"} w={56} h={28} /> : value}</div>
      {sub ? (
        <div className={cn("mt-2 text-[11.5px]", tone === "green" ? "text-white/75" : "text-muted-foreground")}>
          {loading ? <Skel onGreen={tone === "green"} w={120} h={10} /> : sub}
        </div>
      ) : null}
    </div>
  );
}

function Progress({ done, total, loading }: { done: number; total: number; loading?: boolean }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="rounded-[26px] bg-card p-5">
      <div className="flex items-center justify-between text-[12px] text-muted-foreground">
        <span>Capas escolhidas</span>
        {loading ? <Skel w={38} h={20} /> : <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-bold text-accent-foreground">{pct}%</span>}
      </div>
      <div className="mt-1.5 text-[30px] leading-none font-extrabold tracking-tight tabular-nums">
        {loading ? (
          <Skel w={84} h={28} />
        ) : (
          <>
            {done}
            <span className="text-[18px] text-muted-foreground">/{total}</span>
          </>
        )}
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-muted">
        <motion.div className="bar-hatch-strong h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.6, ease: EASE }} />
      </div>
    </div>
  );
}

function StatusTag({ it }: { it: Item }) {
  if (it.status === "sent")
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-[11px] font-semibold text-primary">
        <CheckCircle2 className="size-3.5" /> Enviado {hhmm(it.sent_at)}
      </span>
    );
  if (it.status === "extra") return <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">Fora do horário</span>;
  if (it.status === "failed" || it.status === "missed")
    return <span className="rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-danger">{it.status === "failed" ? "Falhou" : "Perdeu o horário"}</span>;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-foreground/80">
      <Clock className="size-3.5" /> Sai às {hhmm(it.slot_at)}
    </span>
  );
}

function Photo({
  url,
  selected,
  locked,
  onPick,
  onZoom,
  index,
}: {
  url: string;
  selected: boolean;
  locked: boolean;
  onPick: () => void;
  onZoom: () => void;
  index: number;
}) {
  const [bad, setBad] = React.useState(false);
  const [full, setFull] = React.useState(false);
  return (
    <div className="group relative shrink-0">
      <button
        onClick={onPick}
        disabled={locked}
        title={locked ? "Esse post já saiu" : selected ? "Capa atual" : "Usar como capa"}
        className={cn(
          "relative block size-[118px] overflow-hidden rounded-[18px] bg-white ring-1 ring-border transition-all",
          selected ? "ring-[3px] ring-primary" : !locked && "hover:ring-2 hover:ring-primary/50",
          locked && !selected && "opacity-50",
        )}
      >
        {bad ? (
          <span className="flex size-full items-center justify-center text-muted-foreground">
            <ImageOff className="size-5" />
          </span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={full ? url : thumb(url)}
            alt=""
            loading="lazy"
            onError={() => (full ? setBad(true) : setFull(true))}
            className="size-full object-contain p-1.5"
          />
        )}
        <span className="absolute top-1.5 left-1.5 rounded-full bg-white/90 px-1.5 text-[10px] font-semibold text-muted-foreground tabular-nums">{index + 1}</span>
        {selected && (
          <span className="absolute right-1.5 bottom-1.5 flex size-6 items-center justify-center rounded-full bg-primary text-white">
            <Check className="size-3.5" strokeWidth={3} />
          </span>
        )}
      </button>
      <button
        onClick={onZoom}
        className="absolute top-1.5 right-1.5 hidden size-6 items-center justify-center rounded-full bg-white/95 text-foreground/70 shadow-sm group-hover:flex"
        aria-label="Ver grande"
        title="Ver grande"
      >
        <Search className="size-3.5" />
      </button>
    </div>
  );
}

function ProductRow({ it, onPick, onClear, onZoom, i }: { it: Item; onPick: (url: string) => void; onClear: () => void; onZoom: (url: string) => void; i: number }) {
  const locked = it.status === "sent";
  const photos = dedupe(it);
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(i, 8) * 0.03, duration: 0.3, ease: EASE }}
      className="flex flex-col gap-4 rounded-[26px] bg-card p-4 lg:flex-row lg:items-center"
    >
      <div className="flex min-w-0 items-center gap-4 lg:w-[360px] lg:shrink-0">
        <div className="relative size-[104px] shrink-0 overflow-hidden rounded-[20px] bg-muted">
          {it.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={it.cover} alt="" className="size-full object-contain p-1.5" />
          ) : (
            <span className="flex size-full items-center justify-center text-muted-foreground">
              <ImageOff className="size-6" />
            </span>
          )}
          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/45 to-transparent px-2 pt-4 pb-1.5 text-center text-[10px] font-semibold text-white">
            capa
          </span>
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusTag it={it} />
            {it.chosen ? (
              <span className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-foreground">{it.chosen.by === "agente" ? "agente" : it.chosen.by === "cena" ? "cena" : "escolhida"}</span>
            ) : null}
          </div>
          <a href={mlUrl(it.pkey, it.link) || undefined} target="_blank" rel="noreferrer" className="mt-1.5 line-clamp-2 text-[14px] leading-snug font-bold hover:text-primary hover:underline" title={`${it.title} · abrir no Mercado Livre`}>
            {it.title}
          </a>
          <div className="mt-1 flex items-center gap-2 text-[12.5px]">
            <span className="font-bold tabular-nums">{brl(it.por)}</span>
            {it.de ? <span className="text-muted-foreground line-through tabular-nums">{brl(it.de)}</span> : null}
            {it.pct ? <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10.5px] font-bold text-primary">-{it.pct}%</span> : null}
          </div>
          <div className="mt-1 flex items-center gap-3 text-[11.5px] text-muted-foreground">
            <span className="truncate">{[it.category, it.store].filter(Boolean).join(" · ") || "Mercado Livre"}</span>
            {it.link ? (
              <a href={it.link} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 hover:text-primary">
                anúncio <ExternalLink className="size-3" />
              </a>
            ) : null}
            {it.chosen && !locked ? (
              <button onClick={onClear} className="inline-flex shrink-0 items-center gap-1 hover:text-primary" title="Voltar para a capa do anúncio">
                <RotateCcw className="size-3" /> desfazer
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="min-w-0 flex-1">
        {photos.length ? (
          <div className="scroll-thin -m-1 flex gap-2.5 overflow-x-auto p-1 pb-2">
            {photos.map((u, idx) => (
              <Photo key={u} url={u} index={idx} selected={picId(u) === picId(it.cover)} locked={locked} onPick={() => onPick(u)} onZoom={() => onZoom(u)} />
            ))}
          </div>
        ) : (
          <div className="flex h-[118px] items-center justify-center rounded-[18px] border border-dashed text-[12.5px] text-muted-foreground">
            Sem galeria ainda: a mineração do ML traz as fotos deste anúncio.
          </div>
        )}
        {photos.length === 1 ? (
          <p className="mt-1.5 text-[11.5px] text-muted-foreground">Só a capa do anúncio por enquanto; a galeria completa chega com a mineração.</p>
        ) : null}
      </div>
    </motion.li>
  );
}

function RowSkeleton({ i }: { i: number }) {
  return (
    <li className="flex flex-col gap-4 rounded-[26px] bg-card p-4 lg:flex-row lg:items-center">
      <div className="flex min-w-0 items-center gap-4 lg:w-[360px] lg:shrink-0">
        <Skel w={104} h={104} round="xl" className="shrink-0" />
        <div className="flex min-w-0 flex-col gap-2.5">
          <Skel w={110} h={24} />
          <Skel w={[200, 170, 220, 185, 160][i]} h={12} />
          <Skel w={[150, 120, 170, 140, 110][i]} h={12} />
          <div className="flex gap-2">
            <Skel w={64} h={11} />
            <Skel w={52} h={11} />
            <Skel w={36} h={16} />
          </div>
          <Skel w={130} h={9} />
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex gap-2.5 overflow-hidden p-1 pb-2">
          {Array.from({ length: [6, 4, 7, 5, 3][i] }).map((_, k) => (
            <Skel key={k} w={118} h={118} round="lg" className="shrink-0" />
          ))}
        </div>
      </div>
    </li>
  );
}

function Lightbox({ url, onClose }: { url: string; onClose: () => void }) {
  React.useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-8 backdrop-blur-sm" onClick={onClose}>
      <div className="relative rounded-[28px] bg-white p-4" onClick={(e) => e.stopPropagation()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" className="max-h-[80vh] max-w-[80vw] rounded-[20px] object-contain" />
        <button onClick={onClose} className="absolute -top-3 -right-3 flex size-9 items-center justify-center rounded-full bg-white shadow" aria-label="Fechar">
          <X className="size-4" />
        </button>
      </div>
    </motion.div>
  );
}

export default function FotosPage() {
  const [day, setDay] = React.useState<string | null>(null);
  const url = `/api/fotos-dia${day ? `?day=${day}` : ""}`;
  const { data, setData, reload } = useApi<Data>(url);
  const [filter, setFilter] = React.useState<Filter>("todos");
  const [q, setQ] = React.useState("");
  const [zoom, setZoom] = React.useState<string | null>(null);

  async function pick(it: Item, photo: string) {
    if (picId(photo) === picId(it.cover) || it.status === "sent") return;
    const prev = data;
    setData((d) =>
      d
        ? {
            ...d,
            stats: { ...d.stats, chosen: d.stats.chosen + (it.chosen ? 0 : 1) },
            items: d.items.map((x) => (x.pkey === it.pkey && x.status !== "sent" ? { ...x, cover: photo, chosen: { by: "arthur", at: "" } } : x)),
          }
        : d,
    );
    try {
      await api("/api/fotos-dia", { method: "POST", json: { action: "cover", pkey: it.pkey, url: photo } });
    } catch (e) {
      setData(prev);
      toast.error((e as Error).message);
    }
  }

  async function clear(it: Item) {
    try {
      await api("/api/fotos-dia", { method: "POST", json: { action: "clear", pkey: it.pkey } });
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const items = (data?.items || []).filter((it) => {
    if (q && !it.title.toLowerCase().includes(q.toLowerCase())) return false;
    if (filter === "faltando") return !it.chosen && it.status !== "sent";
    if (filter === "escolhidas") return !!it.chosen;
    if (filter === "enviados") return it.status === "sent";
    if (filter === "galeria") return dedupe(it).length > 1;
    return true;
  });
  const s = data?.stats;
  const missing = (data?.items || []).filter((it) => !it.chosen && it.status !== "sent").length;

  return (
    <div className="pr-1">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[34px] font-semibold tracking-tight">
            Fotos dos <span className="text-muted-foreground">produtos</span>
          </h1>
        </div>
        <span className="flex items-center gap-2 rounded-full bg-card px-4 py-2.5 text-[13px] font-medium text-muted-foreground" title="Em breve: o agente escolhe sozinho">
          <Sparkles className="size-4 text-primary" /> Agente de fotos · em breve
        </span>
      </div>

      <div className="scroll-thin -mx-1 mb-5 flex gap-2 overflow-x-auto px-1 pb-1">
        {!data &&
          [0, 1, 2].map((i) => (
            <span key={i} className="flex min-w-[76px] flex-col items-center gap-[7px] rounded-[20px] bg-card px-3 py-[13px]">
              <Skel w={30} h={9} />
              <Skel w={22} h={16} />
              <Skel w={44} h={9} />
            </span>
          ))}
        {(data?.days || []).map((d) => (
          <DayPill key={d.day} d={d} active={d.day === data?.day} onClick={() => setDay(d.day)} />
        ))}
        {data && !data.days.length ? <span className="text-[13px] text-muted-foreground">Nenhuma grade montada ainda.</span> : null}
      </div>

      <div className="mb-5 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat loading={!data} label="Posts do dia" value={s?.total} sub={`${s?.sent ?? 0} já enviados`} tone="green" />
        <Progress loading={!data} done={s?.chosen ?? 0} total={s?.total ?? 0} />
        <Stat loading={!data} label="Faltando escolher" value={missing} sub="posts que ainda não saíram" />
        <Stat loading={!data} label="Com galeria completa" value={s?.withGallery} sub="mais de uma foto do anúncio" />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full overflow-x-auto rounded-full bg-card p-1 [scrollbar-width:none]">
          {(
            [
              ["todos", "Todos"],
              ["faltando", "Faltando"],
              ["escolhidas", "Escolhidas"],
              ["galeria", "Com galeria"],
              ["enviados", "Enviados"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={cn("shrink-0 rounded-full px-3.5 py-2 text-[13px] font-medium whitespace-nowrap transition-colors sm:px-4", filter === k ? "bg-primary text-white" : "text-gray-600 hover:text-foreground")}
            >
              {l}
            </button>
          ))}
        </div>
        <label className="flex w-full items-center gap-2 rounded-full bg-card px-4 py-2.5 sm:max-w-xs">
          <Search className="size-4 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar produto" className="w-full bg-transparent text-[13px] outline-none placeholder:text-muted-foreground" />
        </label>
      </div>

      {!data ? (
        <ul className="flex flex-col gap-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <RowSkeleton key={i} i={i} />
          ))}
        </ul>
      ) : items.length ? (
        <ul className="flex flex-col gap-3">
          {items.map((it, i) => (
            <ProductRow key={it.id} it={it} i={i} onPick={(u) => pick(it, u)} onClear={() => clear(it)} onZoom={setZoom} />
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center rounded-[26px] bg-card px-4 py-14 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
            <Images className="size-5" />
          </span>
          <div className="mt-3 text-[15px] font-bold">Nada por aqui</div>
          <p className="mt-1 text-[13px] text-muted-foreground">{filter === "faltando" ? "Todas as capas desse dia já foram escolhidas." : "Nenhum produto nesse filtro."}</p>
        </div>
      )}

      {zoom && <Lightbox url={zoom} onClose={() => setZoom(null)} />}
    </div>
  );
}
