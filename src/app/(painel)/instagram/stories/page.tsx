"use client";

import * as React from "react";
import { X, Eye, CalendarClock, MessageCircleHeart } from "lucide-react";
import { useApi } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";
import { InstagramTabs } from "@/components/instagram/tabs";

type Model = { id: "oferta" | "relampago" | "top3" | "convite"; name: string; about: string };
type Item = { n: number; time: string; model: Model["id"]; offers: number[]; titles: string[] };
type Data = { day: string; source: "grade" | "exemplo"; offers: number; models: Model[]; plan: Item[] };

const dayLabel = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "UTC" }).replace(".", "");

/** Arte do story com o skeleton até a imagem chegar. */
function Story({ n, onOpen, className }: { n: number; onOpen?: () => void; className?: string }) {
  const [ok, setOk] = React.useState(false);
  return (
    <button onClick={onOpen} className={cn("relative block aspect-[9/16] w-full overflow-hidden rounded-[18px] bg-muted", onOpen && "cursor-zoom-in", className)}>
      {!ok ? <Skel w="100%" h="100%" round="lg" className="absolute inset-0" /> : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/instagram/stories/${n}`} alt="" loading="lazy" onLoad={() => setOk(true)} className={cn("absolute inset-0 size-full object-cover transition-opacity duration-300", ok ? "opacity-100" : "opacity-0")} />
    </button>
  );
}

export default function InstagramStories() {
  const { data } = useApi<Data>("/api/instagram/stories");
  const [open, setOpen] = React.useState<number | null>(null);
  const names = Object.fromEntries((data?.models || []).map((m) => [m.id, m.name])) as Record<string, string>;
  const firstOf = (id: string) => data?.plan.find((p) => p.model === id)?.n;
  const count = (id: string) => data?.plan.filter((p) => p.model === id).length || 0;

  React.useEffect(() => {
    if (open == null) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((o) => (o != null && o < (data?.plan.length || 0) ? o + 1 : o));
      if (e.key === "ArrowLeft") setOpen((o) => (o != null && o > 1 ? o - 1 : o));
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, data]);

  return (
    <div className="pr-1 pb-24">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-[34px] font-semibold tracking-tight">
          Stories <span className="text-muted-foreground">automáticos</span>
        </h1>
        <InstagramTabs active="stories" />
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[22px] bg-primary-soft px-5 py-3.5 text-[13px]">
        <span className="inline-flex items-center gap-1.5 font-bold text-primary">
          <Eye className="size-4" /> Prévia para aprovar: nada é publicado ainda
        </span>
        <span className="text-foreground/70">
          {data ? (
            <>
              Ofertas {data.source === "grade" ? "da grade de" : "de exemplo de"} {dayLabel(data.day)} · {data.offers} produtos · {data.plan.length} stories no dia
            </>
          ) : (
            <Skel w={260} h={12} />
          )}
        </span>
      </div>

      <section className="mb-10">
        <h2 className="mb-1 text-[17px] font-bold">Os 4 modelos</h2>
        <p className="mb-4 text-[12.5px] text-muted-foreground">Com ofertas reais da grade. O Instagram não deixa colocar a figurinha de link pela API, então a arte pede para responder GRUPO e o robô manda o link no direct.</p>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {(data?.models || Array.from({ length: 4 }, (_, i) => ({ id: String(i), name: "", about: "" }) as unknown as Model)).map((m) => {
            const n = data ? firstOf(m.id) : undefined;
            return (
              <div key={m.id} className="flex min-w-0 flex-col gap-3 rounded-[24px] bg-card p-3">
                {n ? <Story n={n} onOpen={() => setOpen(n)} /> : <Skel w="100%" h="auto" round="lg" className="aspect-[9/16]" />}
                <div className="px-1 pb-1">
                  {data ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                        <h3 className="text-[14px] font-bold leading-tight">{m.name}</h3>
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold">{count(m.id)}× por dia</span>
                      </div>
                      <p className="mt-1 text-[12px] leading-snug text-muted-foreground">{m.about}</p>
                    </>
                  ) : (
                    <>
                      <Skel w="60%" h={14} />
                      <Skel w="90%" h={10} className="mt-2" />
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="mb-1 flex items-center gap-2 text-[17px] font-bold">
          <CalendarClock className="size-[18px]" /> Como fica um dia
        </h2>
        <p className="mb-4 text-[12.5px] text-muted-foreground">20 stories das 8h às 22h, mais perto do almoço e do fim da tarde. Toque para ver grande.</p>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-10">
          {(data?.plan || Array.from({ length: 20 }, (_, i) => ({ n: i + 1 }) as Item)).map((p) => (
            <div key={p.n} className="min-w-0">
              {data ? <Story n={p.n} onOpen={() => setOpen(p.n)} /> : <Skel w="100%" h="auto" round="lg" className="aspect-[9/16]" />}
              <div className="mt-1.5 flex items-center justify-between gap-1 px-0.5 text-[11px]">
                {data ? (
                  <>
                    <span className="font-bold tabular-nums">{p.time}</span>
                    <span className="truncate text-muted-foreground">{names[p.model]}</span>
                  </>
                ) : (
                  <Skel w="70%" h={9} />
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-8 flex items-start gap-3 rounded-[22px] bg-card px-5 py-4 text-[12.5px] text-foreground/75">
        <MessageCircleHeart className="mt-0.5 size-4 shrink-0 text-primary" />
        <p>Depois da aprovação: o robô gera as artes com a grade do dia, publica nos horários acima pela API oficial e responde no direct quem mandar GRUPO no story, com o link do grupo.</p>
      </div>

      {open != null ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setOpen(null)}>
          <div className="relative h-[min(88vh,900px)] aspect-[9/16]" onClick={(e) => e.stopPropagation()}>
            <Story n={open} className="h-full rounded-[22px]" />
            <div className="absolute -top-9 left-0 text-[13px] font-semibold text-white">
              {data?.plan[open - 1]?.time} · {names[data?.plan[open - 1]?.model || ""]}
            </div>
            <button onClick={() => setOpen(null)} aria-label="Fechar" className="absolute -top-10 right-0 flex size-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25">
              <X className="size-4" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
