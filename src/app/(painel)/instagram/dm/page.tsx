"use client";

import * as React from "react";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { Bot, ExternalLink, Link2, MessageCircleHeart, Plus, RefreshCw, Save, Send, X } from "lucide-react";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { InstagramTabs } from "@/components/instagram/tabs";

/** DM automática por comentário: GET/POST /api/instagram/autodm e config no PUT /api/instagram. */
type Cfg = { autoDm?: boolean; groupLink?: string; keyword?: string; dmKeywords?: string[]; dmUseAi?: boolean; dmText?: string; publicReply?: boolean; publicReplyTexts?: string[] };
type Reason = "palavra" | "emoji" | "ia" | "ignorado";
type Status = "sent" | "skipped" | "dup" | "failed";
type Row = { comment_id: string; media_id?: string; permalink?: string | null; username: string; text: string; reason: Reason; status: Status; error?: string | null; public_reply?: string | null; commented_at?: string | null; created_at?: string | null };
type Data = { config: Cfg; preview?: string | null; stats?: { last7d?: Partial<Record<Status, number>>; lastSent?: { username: string; created_at: string } | string | null; checkedAt?: string | number | null }; items: Row[] };

const REASON: Record<Reason, string> = { palavra: "Palavra-chave", emoji: "Emoji", ia: "IA", ignorado: "Ignorado" };
const STATUS: Record<Status, [string, string]> = {
  sent: ["Enviada", "bg-primary-soft text-primary"],
  skipped: ["Não enviou", "bg-muted text-muted-foreground"],
  dup: ["Já recebeu", "bg-muted text-muted-foreground"],
  failed: ["Falhou", "bg-red-50 text-danger"],
};
// aceita ISO, "AAAA-MM-DD HH:MM:SS" (UTC do SQLite) ou milissegundos
const toDate = (v: string | number) => (typeof v === "number" ? new Date(v) : /^\d+$/.test(v) ? new Date(Number(v)) : new Date(/[TZ]/.test(v) ? v : v.replace(" ", "T") + "Z"));
const when = (iso?: string | number | null) =>
  iso ? toDate(iso).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).replace(".", "") : "—";

function Chips({ value, onChange, placeholder }: { value: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [t, setT] = React.useState("");
  const add = () => {
    const v = t.trim();
    if (v && !value.includes(v)) onChange([...value, v]);
    setT("");
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-[18px] border border-border bg-card p-2">
      {value.map((w) => (
        <span key={w} className="inline-flex h-7 items-center gap-1 rounded-full bg-muted pl-3 pr-1 text-[12px] font-semibold">
          {w}
          <button onClick={() => onChange(value.filter((x) => x !== w))} aria-label={`Tirar ${w}`} className="flex size-5 items-center justify-center rounded-full hover:bg-white">
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        value={t}
        onChange={(e) => setT(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add();
          }
        }}
        onBlur={add}
        placeholder={placeholder}
        className="h-7 min-w-[140px] flex-1 bg-transparent px-1.5 text-[12.5px] outline-none"
      />
    </div>
  );
}

function Lines({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      {value.map((l, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <input
            value={l}
            onChange={(e) => onChange(value.map((x, k) => (k === i ? e.target.value : x)))}
            className="h-10 min-w-0 flex-1 rounded-full border border-border bg-card px-4 text-[12.5px] outline-none focus:border-primary"
          />
          <button onClick={() => onChange(value.filter((_, k) => k !== i))} aria-label="Tirar frase" className="flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-muted">
            <X className="size-4" />
          </button>
        </div>
      ))}
      <button onClick={() => onChange([...value, ""])} className="inline-flex h-9 items-center gap-1.5 self-start rounded-full px-3 text-[12.5px] font-semibold text-primary hover:bg-primary-soft">
        <Plus className="size-3.5" /> Nova frase
      </button>
    </div>
  );
}

export default function AutoDmPage() {
  const [d, setD] = React.useState<Data | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [cfg, setCfg] = React.useState<Cfg>({});
  const [dirty, setDirty] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);

  const load = React.useCallback(async (keepCfg = false) => {
    try {
      const r = await api<Data>("/api/instagram/autodm?limit=100");
      setD(r);
      if (!keepCfg) setCfg(r.config || {});
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
      setD((x) => x || { config: {}, items: [] });
    }
  }, []);
  React.useEffect(() => {
    load();
  }, [load]);

  const set = (p: Partial<Cfg>) => {
    setCfg((c) => ({ ...c, ...p }));
    setDirty(true);
  };
  async function save() {
    setSaving(true);
    try {
      await api("/api/instagram", {
        method: "PUT",
        json: { ...cfg, dmKeywords: cfg.dmKeywords || [], publicReplyTexts: (cfg.publicReplyTexts || []).map((s) => s.trim()).filter(Boolean) },
      });
      toast.success("DM automática salva");
      setDirty(false);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  async function act(action: "run" | "retry", id?: string) {
    setBusy(id || action);
    try {
      await api("/api/instagram/autodm", { method: "POST", json: id ? { action, id } : { action } });
      toast.success(action === "run" ? "Comentários verificados" : "Comentário avaliado de novo");
      load(true);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const s7 = d?.stats?.last7d || {};
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const dayOf = (iso?: string | null) => (iso ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(/[TZ]/.test(iso) ? iso : iso.replace(" ", "T") + "Z")) : "");
  const items = d?.items || [];
  const sentToday = items.filter((r) => r.status === "sent" && dayOf(r.created_at || r.commented_at) === todayKey).length;
  const answered = items.filter((r) => r.status === "sent" || r.status === "dup" || r.public_reply).length;
  const preview = (cfg.dmText || "").replaceAll("{link}", cfg.groupLink || "{link}").replaceAll("{nome}", "Maria");
  const ready = !!d;

  return (
    <div className="pr-1 pb-24">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[34px] font-semibold tracking-tight">
            Comentários <span className="text-muted-foreground">e DMs</span>
          </h1>
        </div>
        <InstagramTabs active="dm" />
      </div>

      {err ? <p className="mb-4 rounded-[18px] bg-red-50 px-4 py-3 text-[12.5px] text-danger">{err}</p> : null}

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {(
          [
            ["DMs hoje", sentToday, true],
            ["DMs em 7 dias", s7.sent ?? 0, false],
            ["Comentários", items.length, false],
            ["Respondidos", `${answered} de ${items.length}`, false],
            ["Falharam", s7.failed ?? 0, false],
            ["Última DM", when(typeof d?.stats?.lastSent === "object" ? d?.stats?.lastSent?.created_at : d?.stats?.lastSent), false],
          ] as const
        ).map(([l, v, hi]) => (
          <div key={l} className={cn("rounded-[20px] px-4 py-3", hi ? "bg-primary text-white" : "bg-card")}>
            <div className={cn("text-[11.5px]", hi ? "text-white/75" : "text-muted-foreground")}>{l}</div>
            <div className="mt-0.5 truncate text-[22px] font-extrabold tabular-nums">{ready ? v : <Skel w={40} h={20} onGreen={hi} className="my-[3px] !align-top" />}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[420px_1fr]">
        <section className="flex flex-col gap-4 self-start rounded-[26px] bg-card p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-full border border-border text-foreground/70">
                <MessageCircleHeart className="size-[17px]" strokeWidth={1.9} />
              </span>
              <div>
                <h2 className="text-[15px] font-bold">Configuração</h2>
                <p className="text-[12px] text-muted-foreground">{ready ? (cfg.autoDm ? "Ligada" : "Desligada") : <Skel w={60} h={10} />}</p>
              </div>
            </div>
            {ready ? <Switch checked={!!cfg.autoDm} onChange={(v) => set({ autoDm: v })} /> : <Skel w={36} h={20} />}
          </div>

          {!ready ? (
            <div className="flex flex-col gap-3">
              {[44, 70, 44, 120, 44].map((h, i) => (
                <Skel key={i} w="100%" h={h} round="lg" />
              ))}
            </div>
          ) : (
            <>
              <label className="flex flex-col gap-1.5">
                <span className="flex items-center gap-1.5 text-[12.5px] font-semibold">
                  <Link2 className="size-3.5" /> Link que vai na DM
                </span>
                <input
                  value={cfg.groupLink || ""}
                  onChange={(e) => set({ groupLink: e.target.value })}
                  placeholder="https://... (landing page ou convite do grupo)"
                  className="h-10 rounded-full border border-border bg-card px-4 text-[12.5px] outline-none focus:border-primary"
                />
                {!cfg.groupLink ? <span className="text-[11.5px] text-danger">Sem link, nenhuma DM é enviada.</span> : null}
              </label>

              <div className="flex flex-col gap-1.5">
                <span className="text-[12.5px] font-semibold">Palavras-chave</span>
                <Chips value={cfg.dmKeywords || []} onChange={(v) => set({ dmKeywords: v })} placeholder="Digite e aperte Enter" />
                <span className="text-[11.5px] text-muted-foreground">
                  {cfg.keyword ? `A palavra principal "${cfg.keyword}" já conta. ` : ""}Acento e maiúscula não fazem diferença. Comentário só com emoji de carinho também recebe.
                </span>
              </div>

              <Switch checked={!!cfg.dmUseAi} onChange={(v) => set({ dmUseAi: v })} label="Usar IA nos outros comentários" description={'Manda quando a pessoa mostra interesse: "amei", "que lindo", marcou uma amiga.'} />

              <div className="flex flex-col gap-1.5">
                <span className="text-[12.5px] font-semibold">Texto da DM</span>
                <textarea
                  value={cfg.dmText || ""}
                  onChange={(e) => set({ dmText: e.target.value })}
                  rows={5}
                  className="resize-y rounded-[18px] border border-border bg-card px-4 py-3 text-[12.5px] leading-relaxed outline-none focus:border-primary"
                />
                <span className="text-[11.5px] text-muted-foreground">
                  Use <b>{"{nome}"}</b> para o nome da pessoa e <b>{"{link}"}</b> para o link.
                </span>
                <div className="mt-1 rounded-[20px] bg-muted/70 p-3">
                  <div className="mb-2 text-[11px] font-semibold text-muted-foreground">Como a pessoa recebe</div>
                  <div className="ml-auto max-w-[85%] whitespace-pre-wrap break-words rounded-[20px] rounded-br-[6px] bg-[#3797f0] px-3.5 py-2 text-[13px] leading-snug text-white">
                    {dirty ? preview || "…" : d?.preview || preview || "…"}
                  </div>
                </div>
              </div>

              <Switch checked={!!cfg.publicReply} onChange={(v) => set({ publicReply: v })} label="Responder o comentário em público" description="Sorteia uma das frases abaixo." />
              {cfg.publicReply ? <Lines value={cfg.publicReplyTexts || []} onChange={(v) => set({ publicReplyTexts: v })} /> : null}

              <button onClick={save} disabled={!dirty || saving} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-[13px] font-semibold text-white hover:bg-primary-strong disabled:opacity-50">
                <Save className="size-4" /> {saving ? "Salvando…" : dirty ? "Salvar" : "Salvo"}
              </button>
            </>
          )}
        </section>

        <section className="min-w-0 rounded-[26px] bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-3">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-full border border-border text-foreground/70">
                <Bot className="size-[17px]" strokeWidth={1.9} />
              </span>
              <div>
                <h2 className="text-[15px] font-bold">Histórico</h2>
                <p className="text-[12px] text-muted-foreground">{ready ? `Conferido ${when(d?.stats?.checkedAt)}` : <Skel w={110} h={10} />}</p>
              </div>
            </div>
            <button onClick={() => act("run")} disabled={!!busy} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3.5 text-[12.5px] font-semibold hover:border-primary hover:text-primary disabled:opacity-60">
              <RefreshCw className={cn("size-3.5", busy === "run" && "animate-spin")} /> Verificar agora
            </button>
          </div>
          <div className="flex flex-col">
            {!ready ? (
              Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="flex items-center gap-3 border-t border-border px-1 py-3">
                  <Skel w={36} h={36} round="full" />
                  <div className="flex flex-1 flex-col gap-1.5">
                    <Skel w={120} h={10} />
                    <Skel w="70%" h={10} />
                  </div>
                  <Skel w={70} h={22} />
                </div>
              ))
            ) : !d?.items.length ? (
              <p className="border-t border-border px-1 py-10 text-center text-[12.5px] text-muted-foreground">Nenhum comentário avaliado ainda.</p>
            ) : (
              d.items.map((r, i) => (
                <motion.div
                  key={r.comment_id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(i, 10) * 0.02 }}
                  className="flex items-start gap-3 border-t border-border px-1 py-3"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-[#feda75] via-[#d62976] to-[#4f5bd5] text-[13px] font-bold text-white">{(r.username || "?")[0].toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px]">
                      <span className="font-bold">@{r.username}</span>
                      <span className="text-muted-foreground">{when(r.commented_at || r.created_at)}</span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-semibold text-foreground/70">{REASON[r.reason] || r.reason}</span>
                    </div>
                    <p className="mt-0.5 break-words text-[13px]">{r.text}</p>
                    {r.public_reply ? <p className="mt-1 text-[12px] text-muted-foreground">Respondido em público: {r.public_reply}</p> : null}
                    {r.error ? <p className="mt-1 text-[12px] text-danger">{r.error}</p> : null}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold", STATUS[r.status]?.[1])}>
                      {r.status === "sent" ? <Send className="size-3" /> : null}
                      {STATUS[r.status]?.[0] || r.status}
                    </span>
                    <div className="flex items-center gap-1">
                      {r.status === "failed" || r.status === "skipped" ? (
                        <button onClick={() => act("retry", r.comment_id)} disabled={!!busy} className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11.5px] font-semibold text-primary hover:bg-primary-soft disabled:opacity-60">
                          <RefreshCw className={cn("size-3", busy === r.comment_id && "animate-spin")} /> Tentar de novo
                        </button>
                      ) : null}
                      {r.permalink ? (
                        <a href={r.permalink} target="_blank" rel="noreferrer" aria-label="Ver post" className="flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
                          <ExternalLink className="size-3.5" />
                        </a>
                      ) : null}
                    </div>
                  </div>
                </motion.div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
