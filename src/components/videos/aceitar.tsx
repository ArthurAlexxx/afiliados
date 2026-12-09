"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, CircleCheck, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";
import { DownloadButton } from "@/components/videos/download";
import { AcceptActions, sai, type Act, type PlanItem } from "@/components/videos/kanban";

/**
 * Carrossel "Para aceitar" (Arthur, 09/12): a primeira coisa da tela Vídeos.
 * Um vídeo pronto por vez, com a voz da Bea, para assistir com som e "Aceitar postagem", "Refazer" com o motivo ou "Recusar" (descarta de vez).
 * Desliza para o lado (com encaixe) no celular; setas no computador. Nada é postado sem o aceite.
 */
export function ParaAceitar({ items, onAct, onOpen }: { items: PlanItem[] | null; onAct: Act; onOpen: (id: string) => void }) {
  const ready = React.useMemo(() => (items || []).filter((i) => i.status === "renderizado").sort((a, b) => (a.data_post || "").localeCompare(b.data_post || "")), [items]);
  const track = React.useRef<HTMLDivElement>(null);
  const [idx, setIdx] = React.useState(0);
  const n = ready.length;
  const cur = Math.min(idx, Math.max(0, n - 1));

  const go = (i: number) => {
    const el = track.current;
    if (!el) return;
    el.scrollTo({ left: Math.max(0, Math.min(n - 1, i)) * el.clientWidth, behavior: "smooth" });
  };
  const onScroll = () => {
    const el = track.current;
    if (el) setIdx(Math.round(el.scrollLeft / el.clientWidth));
  };
  // só o vídeo da vez toca: ao deslizar, os outros pausam
  React.useEffect(() => {
    track.current?.querySelectorAll("video").forEach((v, i) => i !== cur && !v.paused && v.pause());
  }, [cur]);

  return (
    <section id="aceitar" className="flex scroll-mt-4 flex-col gap-2.5 rounded-[26px] bg-card p-3 sm:gap-3 sm:p-4">
      <header className="flex items-center gap-2.5 px-1">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Sparkles className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-bold leading-tight">Para aceitar</h2>
          <p className="hidden truncate text-[12px] leading-tight text-muted-foreground sm:block">{n ? "Assista com som e decida" : "Nada esperando você"}</p>
        </div>
        {n > 1 ? (
          <div className="flex shrink-0 items-center gap-1">
            <button onClick={() => go(cur - 1)} disabled={cur === 0} aria-label="Anterior" className="hidden size-9 items-center justify-center rounded-full bg-muted hover:bg-border disabled:opacity-40 sm:flex">
              <ChevronLeft className="size-4" />
            </button>
            <span className="min-w-[52px] text-center text-[12.5px] font-bold tabular-nums text-foreground/70">
              {cur + 1} de {n}
            </span>
            <button onClick={() => go(cur + 1)} disabled={cur === n - 1} aria-label="Próximo" className="hidden size-9 items-center justify-center rounded-full bg-muted hover:bg-border disabled:opacity-40 sm:flex">
              <ChevronRight className="size-4" />
            </button>
          </div>
        ) : null}
      </header>

      {!items ? (
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start sm:gap-5 sm:px-1">
          <Skel w="calc(clamp(220px, calc(100dvh - 466px), 500px) * 9 / 16)" h="clamp(220px, calc(100dvh - 466px), 500px)" round="xl" className="!block shrink-0" />
          <div className="flex w-full flex-col gap-2.5 sm:max-w-[420px] sm:pt-2">
            <Skel w="85%" h={20} />
            <Skel w="60%" h={14} />
            <Skel w="100%" h={48} className="mt-1" />
            <div className="flex gap-2">
              <Skel w="50%" h={48} />
              <Skel w="50%" h={48} />
            </div>
          </div>
        </div>
      ) : !n ? (
        <div className="flex items-center gap-3 rounded-[20px] bg-muted px-4 py-4 text-[13px] leading-snug text-muted-foreground">
          <CircleCheck className="size-5 shrink-0 text-primary" />
          Nenhum vídeo esperando o seu aceite. Quando o agente terminar um, ele aparece aqui e chega um aviso no celular.
        </div>
      ) : (
        <>
          <div ref={track} onScroll={onScroll} className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {ready.map((it) => (
              <article key={it.id} className="flex w-full shrink-0 snap-center snap-always flex-col items-center gap-3 sm:flex-row sm:items-start sm:gap-5 sm:px-1">
                {it.reels_url ? (
                  <video
                    src={it.reels_url}
                    poster={it.thumb_url || undefined}
                    controls
                    playsInline
                    preload="metadata"
                    className="aspect-[9/16] h-[clamp(220px,calc(100dvh-466px),500px)] sm:h-[min(60dvh,520px)] w-auto max-w-full shrink-0 rounded-[20px] bg-foreground object-cover"
                  />
                ) : null}
                <div className="flex w-full min-w-0 flex-col gap-2.5 px-1 sm:max-w-[420px] sm:gap-3 sm:px-0 sm:pt-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-[16px] font-bold leading-snug sm:line-clamp-2 sm:whitespace-normal">{it.titulo}</h3>
                    <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                      {sai(it.data_post).replace(/^s/, "S")} ·{" "}
                      <button onClick={() => onOpen(it.id)} className="font-semibold text-primary hover:underline">
                        roteiro e legenda
                      </button>
                      {it.reels_url ? (
                        <span className="whitespace-nowrap">
                          {" · "}
                          <DownloadButton url={it.reels_url} title={it.titulo} label="Baixar" className="align-middle" />
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <AcceptActions key={it.id} it={it} onAct={onAct} size="row" />
                </div>
              </article>
            ))}
          </div>
          {n > 1 ? (
            <div className="flex justify-center gap-1.5 pb-0.5">
              {ready.map((it, i) => (
                <button key={it.id} onClick={() => go(i)} aria-label={`Vídeo ${i + 1}`} className={cn("h-2 rounded-full transition-all", i === cur ? "w-5 bg-primary" : "w-2 bg-border")} />
              ))}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
