"use client";

import * as React from "react";
import { X, Eye, CalendarClock, MessageCircleHeart, Radio } from "lucide-react";
import { toast } from "sonner";
import { api, useApi } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";
import { InstagramTabs } from "@/components/instagram/tabs";

type Item = { n: number; time: string; titles: string[]; status: string; error: string | null; simulated: boolean };
type Data = { day: string; grupo: string | null; offers: number; on: boolean; minGap: number; plan: Item[] };

const STATUS: Record<string, [string, string]> = {
  preview: ["Prévia", "bg-muted text-foreground/60"],
  queued: ["Agendado", "bg-accent text-accent-foreground"],
  publishing: ["Publicando", "bg-primary-soft text-primary"],
  published: ["Postado", "bg-primary text-white"],
  marked: ["Postado", "bg-primary/70 text-white"],
  missed: ["Pulado", "bg-muted text-muted-foreground"],
  failed: ["Falhou", "bg-red-50 text-danger"],
};

const dayLabel = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "UTC" }).replace(".", "");

/** Arte do story com o skeleton até a imagem chegar (sem oferta no grupo: cartão vazio). */
function Story({ n, onOpen, className, empty }: { n: number; onOpen?: () => void; className?: string; empty?: boolean }) {
  const [ok, setOk] = React.useState(false);
  if (empty) return <div className={cn("flex aspect-[9/16] w-full items-center justify-center rounded-[18px] bg-muted p-2 text-center text-[11px] text-muted-foreground", className)}>Sem oferta no grupo</div>;
  return (
    <button onClick={onOpen} className={cn("relative block aspect-[9/16] w-full overflow-hidden rounded-[18px] bg-muted", onOpen && "cursor-zoom-in", className)}>
      {!ok ? <Skel w="100%" h="100%" round="lg" className="absolute inset-0" /> : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/instagram/stories/${n}`} alt="" loading="lazy" onLoad={() => setOk(true)} className={cn("absolute inset-0 size-full object-cover transition-opacity duration-300", ok ? "opacity-100" : "opacity-0")} />
    </button>
  );
}

export default function InstagramStories() {
  const { data, reload } = useApi<Data>("/api/instagram/stories", 60_000);
  const [saving, setSaving] = React.useState(false);
  const toggle = async () => {
    if (!data) return;
    setSaving(true);
    try {
      await api("/api/instagram/stories", { method: "POST", json: { on: !data.on } });
      toast.success(data.on ? "Stories automáticos desligados" : "Stories automáticos ligados");
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const [open, setOpen] = React.useState<number | null>(null);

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

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[22px] bg-primary-soft px-5 py-3.5 text-[13px]">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          {data ? (
            <span className="inline-flex items-center gap-1.5 font-bold text-primary">
              {data.on ? <Radio className="size-4" /> : <Eye className="size-4" />}
              {data.on ? "Robô ligado: posta sozinho nos horários abaixo" : "Robô desligado: só prévia, nada é publicado"}
            </span>
          ) : (
            <Skel w={220} h={12} />
          )}
          <span className="text-foreground/70">
            {data ? (
              <>
                {dayLabel(data.day)} · {data.grupo || "Grupo masculino não encontrado"} · {data.offers} ofertas do grupo nos últimos 3 dias · {data.plan.length} stories no dia
              </>
            ) : (
              <Skel w={260} h={12} />
            )}
          </span>
        </div>
        {data ? (
          <button
            onClick={toggle}
            disabled={saving}
            className={cn(
              "inline-flex h-9 shrink-0 items-center rounded-full px-4 text-[12.5px] font-semibold transition-colors disabled:opacity-60",
              data.on ? "border border-border bg-card hover:border-danger hover:text-danger" : "bg-primary text-white hover:opacity-90",
            )}
          >
            {data.on ? "Desligar" : "Ligar stories automáticos"}
          </button>
        ) : (
          <Skel w={150} h={36} />
        )}
      </div>

      <section>
        <h2 className="mb-1 flex items-center gap-2 text-[17px] font-bold">
          <CalendarClock className="size-[18px]" /> Como fica um dia
        </h2>
        <p className="mb-4 text-[12.5px] text-muted-foreground">
          20 stories das 8h às 22h, em horários sorteados a cada dia, sempre com pelo menos {data?.minGap ?? 25} min entre um e outro. Cada um mostra uma oferta que já saiu no grupo (só relógio, perfume e tênis); o que ainda não saiu mostra a que sairia agora. Toque para ver grande.
        </p>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-10">
          {(data?.plan || Array.from({ length: 20 }, (_, i) => ({ n: i + 1 }) as Item)).map((p) => (
            <div key={p.n} className="min-w-0">
              {data ? <Story n={p.n} empty={!p.titles.length && !["published", "publishing"].includes(p.status)} onOpen={() => setOpen(p.n)} /> : <Skel w="100%" h="auto" round="lg" className="aspect-[9/16]" />}
              <div className="mt-1 truncate px-0.5 text-[11px] text-muted-foreground" title={p.titles?.[0]}>{data ? p.titles[0] || "—" : <Skel w="80%" h={9} />}</div>
              <div className="mt-0.5 flex items-center justify-between gap-1 px-0.5 text-[11px]">
                {data ? (
                  <>
                    <span className="font-bold tabular-nums">{p.time}</span>
                    <span title={p.error || undefined} className={cn("truncate rounded-full px-1.5 py-px text-[10.5px] font-semibold", (STATUS[p.status] || STATUS.preview)[1])}>
                      {(STATUS[p.status] || STATUS.preview)[0]}
                      {p.simulated ? " (teste)" : ""}
                    </span>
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
        <p>Com o robô ligado, ele grava os horários do dia, escolhe na hora de cada story a oferta mais recente do grupo que ainda não virou story, publica pela API oficial e responde no direct quem mandar GRUPO, com o link configurado em Comentários e DMs (uma vez por pessoa a cada 24 h). Se o painel ficar fora do ar, o horário que passou é pulado, nunca saem vários juntos.</p>
      </div>

      {open != null ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setOpen(null)}>
          <div className="relative h-[min(88vh,900px)] aspect-[9/16]" onClick={(e) => e.stopPropagation()}>
            <Story n={open} className="h-full rounded-[22px]" />
            <div className="absolute -top-9 left-0 text-[13px] font-semibold text-white">
              {data?.plan[open - 1]?.time} · story {String(open).padStart(2, "0")}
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
