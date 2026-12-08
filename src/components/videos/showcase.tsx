"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { CalendarCheck2, CircleAlert, ExternalLink, Film, Play, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";

const EASE = [0.23, 1, 0.32, 1] as const;
const TZ = "America/Sao_Paulo";
const parse = (v: string) => new Date(/[TZ]/.test(v) ? v : v.replace(" ", "T") + "Z");
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);

/** "Hoje · 12:00", "Amanhã · 17:30", "Ontem · 17:30", "qua, 10 · 12:00". */
export function when(iso: string | null | undefined) {
  if (!iso) return "Sem horário";
  const d = parse(iso);
  const hm = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
  const k = dayKey(d);
  const now = Date.now();
  if (k === dayKey(new Date(now))) return `Hoje · ${hm}`;
  if (k === dayKey(new Date(now + 86400e3))) return `Amanhã · ${hm}`;
  if (k === dayKey(new Date(now - 86400e3))) return `Ontem · ${hm}`;
  const wd = d.toLocaleDateString("pt-BR", { weekday: "short", timeZone: TZ }).replace(".", "");
  const dd = d.toLocaleDateString("pt-BR", { day: "numeric", timeZone: TZ });
  return `${wd}, ${dd} · ${hm}`;
}

export type Tile = {
  key: string;
  title: string;
  when: string;
  badge: { label: string; cls: string };
  video?: string | null;
  poster?: string | null;
  permalink?: string | null;
  alert?: boolean;
  onOpen: () => void;
};

/** Miniatura 9:16 de um vídeo: o primeiro quadro do mp4 serve de capa quando não há capa. */
function VideoTile({ t, i }: { t: Tile; i: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(i, 8) * 0.03, duration: 0.35, ease: EASE }}
      className="group relative w-[148px] shrink-0 snap-start sm:w-[156px]"
    >
      <button onClick={t.onOpen} className="block w-full text-left" aria-label={`Abrir ${t.title}`}>
        <div className={cn("relative aspect-[9/16] w-full overflow-hidden rounded-[20px] bg-foreground ring-2 transition-shadow", t.alert ? "ring-danger" : "ring-transparent group-hover:ring-primary/50")}>
          {t.video ? (
            <video src={`${t.video}#t=0.8`} poster={t.poster || undefined} muted playsInline preload="metadata" className="pointer-events-none size-full object-cover" />
          ) : t.poster ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={t.poster} alt="" className="size-full object-cover" />
          ) : (
            <span className="flex size-full items-center justify-center text-white/40">
              <Film className="size-7" />
            </span>
          )}
          <span className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/75 to-transparent" />
          <span className={cn("absolute left-2 top-2 max-w-[calc(100%-16px)] truncate rounded-full px-2 py-0.5 text-[10.5px] font-bold", t.badge.cls)}>{t.badge.label}</span>
          <span className="absolute right-2 top-2 hidden size-7 items-center justify-center rounded-full bg-white/90 text-foreground group-hover:flex">
            <Play className="size-3.5 fill-current" />
          </span>
          <span className="absolute inset-x-2.5 bottom-2.5 text-white">
            <span className="block text-[11px] font-semibold tabular-nums text-white/80">{t.when}</span>
            <span className="line-clamp-2 text-[12.5px] font-bold leading-snug">{t.title}</span>
          </span>
        </div>
      </button>
      {t.permalink ? (
        <a href={t.permalink} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex items-center gap-1 px-1 text-[11.5px] font-semibold text-primary hover:underline">
          Ver no Instagram <ExternalLink className="size-3" />
        </a>
      ) : null}
    </motion.div>
  );
}

function Rail({ title, icon, count, tiles, empty, tone, skels = 4 }: { skels?: number; title: string; icon: React.ReactNode; count: number | null; tiles: Tile[] | null; empty: string; tone: "primary" | "muted" }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-[26px] bg-card p-4">
      <div className="flex items-center gap-2">
        <span className={cn("flex size-8 items-center justify-center rounded-full", tone === "primary" ? "bg-primary text-white" : "bg-primary-soft text-primary")}>{icon}</span>
        <h2 className="text-[15px] font-bold">{title}</h2>
        <span className="rounded-full bg-muted px-2 py-0.5 text-[11.5px] font-bold tabular-nums text-muted-foreground">{count ?? <Skel w={12} h={10} />}</span>
      </div>
      <div className="scroll-thin -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
        {!tiles ? (
          Array.from({ length: skels }, (_, i) => <Skel key={i} w={148} h={263} round="xl" className="!block shrink-0" />)
        ) : tiles.length ? (
          tiles.map((t, i) => <VideoTile key={t.key} t={t} i={i} />)
        ) : (
          <div className="flex h-[150px] w-full flex-col items-center justify-center gap-1.5 rounded-[20px] border border-dashed border-border px-4 text-center text-[12.5px] text-muted-foreground">
            <Film className="size-5" />
            {empty}
          </div>
        )}
      </div>
    </section>
  );
}

/** Topo da página: o que vai sair (aprovado/agendado) e o que já saiu no Instagram. */
export function Showcase({ upcoming, published, problems }: { upcoming: Tile[] | null; published: Tile[] | null; problems: number }) {
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Rail
        title="Vão ser postados"
        icon={<CalendarCheck2 className="size-4" />}
        count={upcoming ? upcoming.length : null}
        tiles={upcoming}
        tone="primary"
        skels={3}
        empty="Nenhum vídeo aprovado esperando a hora de sair. Aprove os roteiros e prévias lá embaixo."
      />
      <Rail title="Já postados" icon={<Send className="size-4" />} count={published ? published.length : null} tiles={published} tone="muted" empty="Os vídeos publicados no Instagram aparecem aqui." />
      {problems ? (
        <p className="flex items-center gap-2 rounded-[18px] bg-red-50 px-4 py-2.5 text-[12.5px] font-semibold text-danger lg:col-span-2">
          <CircleAlert className="size-4 shrink-0" /> {problems === 1 ? "1 post não conseguiu sair." : `${problems} posts não conseguiram sair.`} Abra o vídeo marcado em vermelho para tentar de novo.
        </p>
      ) : null}
    </div>
  );
}
