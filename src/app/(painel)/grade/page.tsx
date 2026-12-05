"use client";

import * as React from "react";
import { toast } from "sonner";
import { Bot, CalendarClock, Dices, Send, Shuffle, Trash2, Undo2, Upload } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { api, useApi } from "@/lib/client";
import { cn } from "@/lib/utils";

/**
 * Grade do dia (Arthur, 05/dez): a lista de produtos que o robô posta sozinho no grupo,
 * em horários sorteados entre o bom dia e o boa noite, sem repetir produto.
 */
type Row = {
  id: number;
  slot_at: string | null;
  pkey: string;
  title: string;
  category: string | null;
  source: string | null;
  store: string | null;
  de: number | null;
  por: number | null;
  pct: number | null;
  link: string | null;
  image_url: string | null;
  text: string;
  status: string;
  error: string | null;
};
type Data = {
  day: string;
  jid: string;
  groups: { jid: string; name: string; role: string; on: boolean }[];
  on: boolean;
  window: { morning: string; night: string; start: string; end: string } | null;
  config: { minGapSec: number; marginMin: number; repeatDays: number; lateMaxMin: number };
  stats: { total: number; queued: number; sent: number; failed: number; missed: number; extra: number };
  next: { id: number; slot_at: string; title: string } | null;
  rows: Row[];
};

const ST: Record<string, { label: string; tone: "info" | "success" | "danger" | "neutral" | "warning" }> = {
  queued: { label: "Agendado", tone: "info" },
  sending: { label: "Enviando", tone: "info" },
  sent: { label: "Enviado", tone: "success" },
  failed: { label: "Falhou", tone: "danger" },
  missed: { label: "Pulou o horário", tone: "warning" },
  removed: { label: "Tirado", tone: "neutral" },
  extra: { label: "Não coube no dia", tone: "neutral" },
};

const hhmm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }) : "--:--");
const brl = (n: number | null) => (n == null ? "" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const hourOf = (iso: string) => Number(new Date(iso).toLocaleString("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }));

export default function GradePage() {
  const [jid, setJid] = React.useState("");
  const { data, reload } = useApi<Data>(`/api/grade${jid ? `?jid=${encodeURIComponent(jid)}` : ""}`, 20000);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<"all" | "queued" | "sent" | "other">("all");
  const file = React.useRef<HTMLInputElement>(null);

  const act = async (key: string, json: Record<string, unknown>, ok?: (r: Record<string, unknown>) => string) => {
    setBusy(key);
    try {
      const r = await api<Record<string, unknown>>("/api/grade", { method: "POST", json: { jid: data?.jid, ...json } });
      if (ok) toast.success(ok(r));
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const onFile = async (f: File | undefined) => {
    if (!f || !data) return;
    try {
      const j = JSON.parse(await f.text());
      const items = Array.isArray(j) ? j : j.items;
      if (!Array.isArray(items)) throw new Error("o arquivo precisa ter uma lista de produtos");
      await act("import", { action: "import", items }, (r) => {
        const x = r.result as { added: number; repeated: number; duplicated: number; first: string; last: string; extra: number };
        return `${x.added} produtos agendados de ${x.first} a ${x.last}${x.repeated ? ` · ${x.repeated} repetidos fora` : ""}${x.extra ? ` · ${x.extra} não couberam` : ""}`;
      });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      if (file.current) file.current.value = "";
    }
  };

  const rows = (data?.rows || []).filter((r) =>
    filter === "all" ? true : filter === "queued" ? r.status === "queued" : filter === "sent" ? r.status === "sent" : !["queued", "sent"].includes(r.status),
  );

  // posts por hora (o que está agendado ou saiu)
  const perHour = React.useMemo(() => {
    const m = new Map<number, number>();
    for (const r of data?.rows || []) if (r.slot_at && ["queued", "sent", "sending"].includes(r.status)) m.set(hourOf(r.slot_at), (m.get(hourOf(r.slot_at)) || 0) + 1);
    const hours = Array.from({ length: 24 }, (_, h) => h).filter((h) => m.has(h));
    const max = Math.max(1, ...m.values());
    return { hours, m, max };
  }, [data]);

  // intervalos entre posts, para mostrar que não há ritmo fixo
  const gaps = React.useMemo(() => {
    const t = (data?.rows || []).filter((r) => r.slot_at && ["queued", "sent"].includes(r.status)).map((r) => new Date(r.slot_at!).getTime());
    const g = t.slice(1).map((x, i) => (x - t[i]) / 60e3);
    if (!g.length) return null;
    return { min: Math.min(...g), max: Math.max(...g), avg: g.reduce((a, b) => a + b, 0) / g.length };
  }, [data]);

  return (
    <>
      <PageHeader
        title="Grade do dia"
        description="A lista de produtos que o robô posta sozinho no grupo, em horários sorteados entre o bom dia e o boa noite, sem repetir produto."
        actions={
          <>
            <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            <Button size="sm" variant="outline" onClick={() => file.current?.click()} loading={busy === "import"}>
              {busy !== "import" && <Upload className="size-3.5" />} Importar lista
            </Button>
            <Button size="sm" variant="outline" onClick={() => act("reshuffle", { action: "reshuffle" }, (r) => `${(r.result as { scheduled: number }).scheduled} horários sorteados de novo`)} loading={busy === "reshuffle"}>
              {busy !== "reshuffle" && <Shuffle className="size-3.5" />} Sortear horários
            </Button>
          </>
        }
      />

      {!data ? (
        <div className="text-sm text-muted-foreground">Carregando…</div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            <Card>
              <CardHeader
                title={
                  <span className="flex items-center gap-2">
                    <Bot className="size-4 text-violet-500" /> Robô da grade
                  </span>
                }
                description={
                  data.window
                    ? `Posta das ${addMin(data.window.morning, data.config.marginMin)} às ${addMin(data.window.night, -data.config.marginMin)} (${data.config.marginMin} min depois do bom dia e antes do boa noite).`
                    : "Nenhum grupo nosso marcado em Grupos."
                }
                action={
                  data.groups.length > 1 ? (
                    <select value={data.jid} onChange={(e) => setJid(e.target.value)} className="h-8 max-w-56 rounded-lg border bg-background px-2 text-[12.5px]">
                      {data.groups.map((g) => (
                        <option key={g.jid} value={g.jid}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  ) : null
                }
              />
              <CardContent className="flex flex-col gap-4">
                <Switch
                  checked={data.on}
                  onChange={(v) => act("robot", { action: "robot", on: v }, () => (v ? "Robô ligado: os posts saem nos horários da grade" : "Robô desligado"))}
                  label={data.on ? "Ligado: postando sozinho" : "Desligado"}
                  description={
                    data.on
                      ? data.next
                        ? `Próximo às ${hhmm(data.next.slot_at)}: ${data.next.title}`
                        : "Nada mais agendado para hoje."
                      : "Com o robô desligado nada sai. A grade continua montada e os horários que passarem viram “pulou o horário”."
                  }
                />
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                  <Stat label="Na grade" value={data.stats.total} />
                  <Stat label="Agendados" value={data.stats.queued} tone="text-sky-600" />
                  <Stat label="Enviados" value={data.stats.sent} tone="text-green-600" />
                  <Stat label="Falharam" value={data.stats.failed} tone="text-red-600" />
                  <Stat label="Pularam" value={data.stats.missed + data.stats.extra} tone="text-amber-600" />
                </div>
                <div className="text-[12px] text-muted-foreground">
                  Não repete produto postado nos últimos {data.config.repeatDays} dias · pelo menos {data.config.minGapSec}s entre dois posts · se o painel ficar fora do ar, o que
                  passar {data.config.lateMaxMin} min do horário é pulado.
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader
                title={
                  <span className="flex items-center gap-2">
                    <Dices className="size-4 text-violet-500" /> Horários sorteados
                  </span>
                }
                description={gaps ? `Intervalo entre posts vai de ${fmtGap(gaps.min)} a ${fmtGap(gaps.max)} (média ${fmtGap(gaps.avg)}), sem ritmo fixo.` : "Importe a lista do dia para sortear os horários."}
              />
              <CardContent>
                {perHour.hours.length ? (
                  <div className="flex h-36 items-end gap-1">
                    {perHour.hours.map((h) => {
                      const n = perHour.m.get(h) || 0;
                      return (
                        <div key={h} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                          <span className="text-[10.5px] tabular-nums text-muted-foreground">{n}</span>
                          <div className="w-full rounded-t bg-violet-500/80" style={{ height: `${(n / perHour.max) * 96}px` }} />
                          <span className="text-[10.5px] tabular-nums text-muted-foreground">{String(h).padStart(2, "0")}h</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex h-36 items-center justify-center text-[13px] text-muted-foreground">Sem grade para hoje.</div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-2">
                  <CalendarClock className="size-4 text-violet-500" /> Lista de {fmtDay(data.day)}
                </span>
              }
              description="Na ordem em que vão sair. Tire um produto da grade ou mande na hora."
              action={
                <div className="flex gap-1">
                  {(
                    [
                      ["all", "Todos"],
                      ["queued", "Agendados"],
                      ["sent", "Enviados"],
                      ["other", "Outros"],
                    ] as const
                  ).map(([k, l]) => (
                    <Button key={k} size="sm" variant={filter === k ? "default" : "ghost"} onClick={() => setFilter(k)}>
                      {l}
                    </Button>
                  ))}
                </div>
              }
            />
            <CardContent className="px-0 pb-2">
              {rows.length === 0 ? (
                <div className="px-5 pb-4 text-[13px] text-muted-foreground">Nada aqui.</div>
              ) : (
                <ul className="divide-y divide-border-soft">
                  {rows.map((r) => {
                    const st = ST[r.status] || { label: r.status, tone: "neutral" as const };
                    return (
                      <li key={r.id} className={cn("flex items-center gap-3 px-5 py-2.5", r.status === "removed" && "opacity-50")}>
                        <span className="w-12 shrink-0 font-mono text-[13px] tabular-nums">{hhmm(r.slot_at)}</span>
                        {r.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={r.image_url} alt="" className="size-10 shrink-0 rounded-md bg-white object-contain" loading="lazy" />
                        ) : (
                          <div className="size-10 shrink-0 rounded-md bg-muted" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13.5px] font-medium">{r.title}</div>
                          <div className="flex flex-wrap items-center gap-x-2 text-[12px] text-muted-foreground">
                            {r.category && <span>{r.category}</span>}
                            {r.de && r.de > (r.por || 0) ? <s>{brl(r.de)}</s> : null}
                            {r.por != null && <span className="font-medium text-foreground">{brl(r.por)}</span>}
                            {r.pct ? <span className="text-green-600">{r.pct}% OFF</span> : null}
                            {r.source && <span>· {r.source}</span>}
                            {r.error && <span className="text-red-600">· {r.error}</span>}
                          </div>
                        </div>
                        <Badge tone={st.tone} dot>
                          {st.label}
                        </Badge>
                        <div className="flex w-16 shrink-0 justify-end gap-1">
                          {["queued", "failed", "missed", "extra"].includes(r.status) && (
                            <Button size="icon" variant="ghost" aria-label="Mandar agora" title="Mandar agora no grupo" loading={busy === `send${r.id}`} onClick={() => act(`send${r.id}`, { action: "sendNow", id: r.id }, () => "Enviado no grupo")}>
                              {busy !== `send${r.id}` && <Send className="size-3.5" />}
                            </Button>
                          )}
                          {r.status === "queued" && (
                            <Button size="icon" variant="ghost" aria-label="Tirar da grade" title="Tirar da grade" onClick={() => act(`rm${r.id}`, { action: "remove", id: r.id })}>
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                          {r.status === "removed" && (
                            <Button size="icon" variant="ghost" aria-label="Voltar para a grade" title="Voltar para a grade" onClick={() => act(`rs${r.id}`, { action: "restore", id: r.id })}>
                              <Undo2 className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-lg border p-3">
      <div className={cn("text-xl font-semibold tabular-nums", tone)}>{value}</div>
      <div className="text-[11.5px] text-muted-foreground">{label}</div>
    </div>
  );
}

function addMin(hm: string, d: number) {
  const [h, m] = hm.split(":").map(Number);
  const t = (h * 60 + m + d + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}
const fmtGap = (min: number) => (min < 1 ? `${Math.round(min * 60)}s` : `${min.toFixed(1).replace(".", ",")} min`);
const fmtDay = (d: string) => d.split("-").reverse().join("/");
