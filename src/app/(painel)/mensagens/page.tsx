"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { BellRing, MessageCircleHeart, Moon, Phone, Plus, RotateCcw, Save, Send, Sun, Trash2 } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";

type Kind = "morning" | "lead" | "night";
type Msg = { id: string; kind: Kind; time: string; text: string; enabled: boolean; mentionAll?: boolean };
type Daily = { privateNumber: string; groups: Record<string, Msg[]>; list: { jid: string; name: string; role: string }[] };

const EASE = [0.23, 1, 0.32, 1] as const;
const KIND: Record<Kind, { label: string; icon: React.ElementType; tone: string }> = {
  morning: { label: "Bom dia", icon: Sun, tone: "bg-accent text-accent-foreground" },
  lead: { label: "Chamada para o privado", icon: MessageCircleHeart, tone: "bg-primary-soft text-primary" },
  night: { label: "Boa noite", icon: Moon, tone: "bg-foreground text-white" },
};
const ROLE: Record<string, string> = { baby: "Mamãe & Bebê", general: "Geral", destination: "Perfumes" };
const sortMsgs = (l: Msg[]) => [...l].sort((a, b) => a.time.localeCompare(b.time));
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Mostra o texto como no WhatsApp: *negrito*, _itálico_, ~riscado~ e o link do privado. */
function WaText({ text, number }: { text: string; number: string }) {
  const lines = text.split("\n").flatMap((l) => (l.includes("{privado}") ? (number ? [l.replace("{privado}", `👉 wa.me/${number}`)] : []) : [l]));
  const fmt = (s: string, k: number) => {
    const parts = s.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g);
    return parts.map((p, i) =>
      /^\*.+\*$/.test(p) ? (
        <b key={`${k}-${i}`}>{p.slice(1, -1)}</b>
      ) : /^_.+_$/.test(p) ? (
        <i key={`${k}-${i}`}>{p.slice(1, -1)}</i>
      ) : /^~.+~$/.test(p) ? (
        <s key={`${k}-${i}`}>{p.slice(1, -1)}</s>
      ) : (
        <React.Fragment key={`${k}-${i}`}>{p}</React.Fragment>
      ),
    );
  };
  return (
    <>
      {lines.map((l, i) => (
        <React.Fragment key={i}>
          {fmt(l, i)}
          {i < lines.length - 1 ? <br /> : null}
        </React.Fragment>
      ))}
    </>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", on ? "bg-primary" : "bg-border")}
    >
      <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]", on ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

/* ---------------- linha do dia ---------------- */

function DayLine({ msgs }: { msgs: Msg[] | null }) {
  const start = 6 * 60;
  const end = 24 * 60;
  const pos = (t: string) => ((Math.min(Math.max(toMin(t), start), end) - start) / (end - start)) * 100;
  const on = (msgs || []).filter((m) => m.enabled);
  const morning = on.find((m) => m.kind === "morning")?.time;
  const night = on.find((m) => m.kind === "night")?.time;
  return (
    <div className="rounded-[26px] bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold">Como fica o dia do grupo</h2>
          <p className="text-[12px] text-muted-foreground">Os produtos só saem entre o bom dia e o boa noite</p>
        </div>
        <div className="text-[12.5px] font-semibold text-primary">
          {msgs ? (morning && night ? `Grupo aberto das ${morning} às ${night}` : "Sem bom dia/boa noite: vale a janela geral") : <Skel w={180} h={11} />}
        </div>
      </div>
      <div className="relative mt-9 h-3 rounded-full bg-muted">
        {msgs && morning && night ? (
          <motion.div
            className="bar-hatch absolute inset-y-0 rounded-full"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            style={{ left: `${pos(morning)}%`, width: `${pos(night) - pos(morning)}%` }}
          />
        ) : null}
        {!msgs
          ? [12, 28, 55, 88].map((l) => <span key={l} className="skel absolute -top-1.5 size-6 -translate-x-1/2 rounded-full" style={{ left: `${l}%` }} />)
          : on.map((m) => {
              const K = KIND[m.kind];
              return (
                <div key={m.id} className="absolute -top-[30px] flex -translate-x-1/2 flex-col items-center" style={{ left: `${pos(m.time)}%` }}>
                  <span className="whitespace-nowrap text-[10.5px] font-bold tabular-nums">{m.time}</span>
                  <span className={cn("mt-1 flex size-6 items-center justify-center rounded-full ring-[3px] ring-card", K.tone)} title={K.label}>
                    <K.icon className="size-3" />
                  </span>
                </div>
              );
            })}
      </div>
      <div className="mt-3 flex justify-between text-[10.5px] text-muted-foreground tabular-nums">
        {["06h", "09h", "12h", "15h", "18h", "21h", "24h"].map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
    </div>
  );
}

/* ---------------- mensagem ---------------- */

function MsgCard({ m, number, jid, onChange, onRemove, i }: { m: Msg; number: string; jid: string; onChange: (m: Msg) => void; onRemove: () => void; i: number }) {
  const K = KIND[m.kind];
  const [confirm, setConfirm] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  async function test() {
    setSending(true);
    try {
      await api("/api/daily", { method: "POST", json: { action: "test", jid, message: m } });
      toast.success("Mensagem enviada no grupo");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSending(false);
      setConfirm(false);
    }
  }
  return (
    <motion.section
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.04, duration: 0.35, ease: EASE }}
      className={cn("rounded-[26px] bg-card p-5 transition-opacity", !m.enabled && "opacity-70")}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className={cn("flex size-10 items-center justify-center rounded-full", K.tone)}>
            <K.icon className="size-[17px]" />
          </span>
          <div>
            <h3 className="text-[15px] font-bold">{K.label}</h3>
            <p className="text-[12px] text-muted-foreground">{m.enabled ? "Ligada" : "Desligada"}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="time"
            value={m.time}
            onChange={(e) => onChange({ ...m, time: e.target.value })}
            className="h-10 rounded-full border border-border bg-muted px-3 text-[13px] font-bold tabular-nums outline-none focus:border-primary"
            aria-label="Horário"
          />
          <Toggle on={m.enabled} onChange={(v) => onChange({ ...m, enabled: v })} label="Ligar mensagem" />
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <textarea
          value={m.text}
          onChange={(e) => onChange({ ...m, text: e.target.value })}
          rows={9}
          className="scroll-thin min-h-[210px] w-full resize-y rounded-[20px] border border-border bg-muted px-4 py-3 text-[13px] leading-relaxed outline-none focus:border-primary"
          aria-label="Texto da mensagem"
        />
        <div className="flex min-h-[210px] flex-col rounded-[20px] bg-[#e7efe9] p-3">
          <span className="mb-2 text-[11px] font-semibold text-muted-foreground">Como aparece no grupo</span>
          <div className="relative max-w-[92%] self-start rounded-[14px] rounded-tl-[4px] bg-white px-3 py-2 text-[13px] leading-[1.45] text-[#111b21] shadow-sm">
            {m.mentionAll ? <span className="mb-1 block text-[12px] font-semibold text-[#027eb5]">@todos</span> : null}
            <WaText text={m.text} number={number} />
            <span className="mt-1 block text-right text-[10.5px] text-[#667781] tabular-nums">{m.time}</span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px]">
          <Toggle on={Boolean(m.mentionAll)} onChange={(v) => onChange({ ...m, mentionAll: v })} label="Marcar todos" />
          <span>
            <b className="font-semibold">Marcar todos</b>
            <span className="text-muted-foreground"> · notifica no celular de quem está no grupo</span>
          </span>
        </label>
        <div className="flex items-center gap-2">
          {m.kind === "lead" ? (
            <button onClick={onRemove} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3.5 text-[12.5px] font-semibold text-foreground/70 hover:text-danger">
              <Trash2 className="size-3.5" /> Apagar
            </button>
          ) : null}
          {confirm ? (
            <div className="flex items-center gap-1.5 rounded-full bg-muted p-1 pl-3.5 text-[12.5px]">
              <span className="font-semibold">Mandar agora no grupo?</span>
              <button onClick={() => setConfirm(false)} className="h-8 rounded-full px-3 font-semibold text-muted-foreground hover:bg-card">
                Não
              </button>
              <button onClick={test} disabled={sending} className="h-8 rounded-full bg-primary px-3.5 font-semibold text-white hover:bg-primary-strong disabled:opacity-60">
                {sending ? "Enviando…" : "Mandar"}
              </button>
            </div>
          ) : (
            <button onClick={() => setConfirm(true)} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3.5 text-[12.5px] font-semibold hover:border-primary hover:text-primary">
              <Send className="size-3.5" /> Testar no grupo
            </button>
          )}
        </div>
      </div>
    </motion.section>
  );
}

function MsgSkeleton() {
  return (
    <section className="rounded-[26px] bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Skel w={40} h={40} />
          <div className="flex flex-col gap-1.5">
            <Skel w={120} h={13} />
            <Skel w={60} h={10} />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skel w={96} h={40} />
          <Skel w={44} h={24} />
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Skel w="100%" h={210} round="lg" className="!block" />
        <Skel w="100%" h={210} round="lg" className="!block" />
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
        <Skel w={260} h={24} />
        <Skel w={140} h={36} />
      </div>
    </section>
  );
}

/* ---------------- página ---------------- */

export default function MensagensPage() {
  const { data, setData } = useApi<Daily>("/api/daily");
  const [jid, setJid] = React.useState<string | null>(null);
  const [dirty, setDirty] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const groups = data?.list || [];
  const cur = jid || groups.find((g) => g.role === "baby")?.jid || groups[0]?.jid || "";
  const msgs = data ? sortMsgs(data.groups[cur] || []) : null;

  function edit(next: Msg[]) {
    if (!data) return;
    setData({ ...data, groups: { ...data.groups, [cur]: next } });
    setDirty(true);
  }
  async function save() {
    if (!data) return;
    setSaving(true);
    try {
      const r = await api<Daily>("/api/daily", { method: "PUT", json: { privateNumber: data.privateNumber, groups: data.groups } });
      setData(r);
      setDirty(false);
      toast.success("Mensagens salvas");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  async function defaults() {
    try {
      const r = await api<{ messages: Msg[] }>("/api/daily", { method: "POST", json: { action: "defaults", jid: cur } });
      edit(r.messages);
      toast("Textos padrão carregados. Salve para valer.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  const addLead = () =>
    msgs && edit([...msgs, { id: Math.random().toString(36).slice(2, 10), kind: "lead", time: "14:00", enabled: true, mentionAll: true, text: "💬 *Procurando algum produto?*\n\nChama a gente no privado!\n{privado}" }]);

  return (
    <div className="pr-1 pb-4">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[34px] font-semibold tracking-tight">
            Mensagens <span className="text-muted-foreground">do dia</span>
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">Bom dia, chamadas para o privado e boa noite de cada grupo.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={defaults} disabled={!data} className="inline-flex h-10 items-center gap-2 rounded-full bg-card px-4 text-[13px] font-semibold hover:text-primary disabled:opacity-60">
            <RotateCcw className="size-4" /> Textos padrão
          </button>
          <button
            onClick={save}
            disabled={!dirty || saving}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold text-white transition-colors hover:bg-primary-strong disabled:opacity-50"
          >
            <Save className="size-4" /> {saving ? "Salvando…" : dirty ? "Salvar mudanças" : "Salvo"}
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="scroll-thin -m-1 flex max-w-full gap-2 overflow-x-auto p-1">
          {!data
            ? [150, 190].map((w) => <Skel key={w} w={w} h={40} />)
            : groups.map((g) => (
                <button
                  key={g.jid}
                  onClick={() => setJid(g.jid)}
                  className={cn(
                    "flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors",
                    g.jid === cur ? "bg-primary text-white" : "bg-card hover:text-primary",
                  )}
                >
                  {g.name}
                  <span className={cn("rounded-full px-2 py-0.5 text-[10.5px]", g.jid === cur ? "bg-white/20" : "bg-muted text-muted-foreground")}>{ROLE[g.role] || g.role}</span>
                </button>
              ))}
        </div>
        <label className="flex h-10 items-center gap-2 rounded-full bg-card px-4 text-[12.5px]">
          <Phone className="size-4 text-muted-foreground" />
          <span className="whitespace-nowrap text-muted-foreground">WhatsApp do privado</span>
          {data ? (
            <input
              value={data.privateNumber}
              onChange={(e) => {
                setData({ ...data, privateNumber: e.target.value.replace(/\D/g, "") });
                setDirty(true);
              }}
              inputMode="numeric"
              placeholder="5511999999999"
              className="w-[130px] bg-transparent font-semibold tabular-nums outline-none"
            />
          ) : (
            <Skel w={110} h={11} />
          )}
        </label>
      </div>

      <DayLine msgs={msgs} />

      <div className="mt-4 flex flex-col gap-4">
        {!msgs ? (
          [0, 1, 2].map((i) => <MsgSkeleton key={i} />)
        ) : msgs.length ? (
          msgs.map((m, i) => (
            <MsgCard
              key={m.id}
              i={i}
              m={m}
              jid={cur}
              number={data?.privateNumber || ""}
              onChange={(n) => edit(msgs.map((x) => (x.id === m.id ? n : x)))}
              onRemove={() => edit(msgs.filter((x) => x.id !== m.id))}
            />
          ))
        ) : (
          <div className="rounded-[26px] bg-card p-10 text-center text-[13px] text-muted-foreground">Nenhuma mensagem neste grupo. Use “Textos padrão”.</div>
        )}
        {msgs ? (
          <button
            onClick={addLead}
            className="flex h-14 items-center justify-center gap-2 rounded-[26px] border border-dashed border-border text-[13px] font-semibold text-muted-foreground transition-colors hover:border-primary hover:bg-primary-soft/40 hover:text-primary"
          >
            <Plus className="size-4" /> Nova chamada para o privado
          </button>
        ) : (
          <Skel w="100%" h={56} round="xl" className="!block" />
        )}
      </div>
      {dirty ? (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="fixed bottom-24 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full bg-foreground py-2 pl-5 pr-2 text-[13px] text-white shadow-lg lg:bottom-6"
        >
          <BellRing className="size-4 text-accent" />
          Mudanças não salvas
          <button onClick={save} disabled={saving} className="h-9 rounded-full bg-accent px-4 font-semibold text-accent-foreground">
            {saving ? "Salvando…" : "Salvar"}
          </button>
        </motion.div>
      ) : null}
    </div>
  );
}
