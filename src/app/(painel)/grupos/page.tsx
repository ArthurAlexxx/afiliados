"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Camera, Crown, Lock, Megaphone, Save, Stamp, UsersRound } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";

type Group = { jid: string; name: string; size: number | null; role: string; watermark: number; promo: number; follow: number; photo_priority: number; offers: number; photos: number; captured: number; sent: number };
type Info = { ok: boolean; subject?: string; description?: string; announce?: boolean; restrict?: boolean; size?: number; admins?: number; error?: string };

const EASE = [0.23, 1, 0.32, 1] as const;
const OURS = ["baby", "men", "general", "destination", "deals"];
/** perfume desligado (Arthur, 06/dez): só dá para marcar fonte de bebê; promoções e cópia de posts eram só de perfume */
const ROLE: Record<string, string> = {
  baby: "Mamãe & Bebê",
  general: "Geral",
  destination: "Perfumes",
  deals: "Ofertas boas",
  source: "Fonte de perfumes",
  babysource: "Fonte de bebê",
  men: "Acessórios masculinos",
  mensource: "Fonte de acessórios masculinos",
  none: "Sem uso",
};

function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50", on ? "bg-primary" : "bg-border")}
    >
      <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]", on ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

/** Reduz a foto para 640×640 JPEG (o WhatsApp corta em quadrado). */
async function toJpeg640(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const s = Math.min(img.width, img.height);
  const c = document.createElement("canvas");
  c.width = c.height = 640;
  c.getContext("2d")!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 640, 640);
  return c.toDataURL("image/jpeg", 0.9).split(",")[1];
}

/* ---------------- nosso grupo ---------------- */

function OurGroup({ g, onSaved }: { g: Group; onSaved: () => void }) {
  const [info, setInfo] = React.useState<Info | null>(null);
  const [pic, setPic] = React.useState<string | null | undefined>(undefined);
  const [form, setForm] = React.useState({ subject: "", description: "", announce: false, locked: false });
  const [newPic, setNewPic] = React.useState<string | null>(null);
  const [confirm, setConfirm] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [wm, setWm] = React.useState(Boolean(g.watermark));
  const file = React.useRef<HTMLInputElement>(null);

  const load = React.useCallback(async () => {
    try {
      const i = await api<Info>(`/api/groups/config?jid=${encodeURIComponent(g.jid)}`);
      setInfo(i);
      setForm({ subject: i.subject || "", description: i.description || "", announce: Boolean(i.announce), locked: Boolean(i.restrict) });
    } catch (e) {
      setInfo({ ok: false, error: (e as Error).message });
    }
    api<{ pic: string | null }>(`/api/whatsapp/messages?limit=1&jid=${encodeURIComponent(g.jid)}`)
      .then((r) => setPic(r.pic || null))
      .catch(() => setPic(null));
  }, [g.jid]);
  React.useEffect(() => {
    load();
  }, [load]);

  const changed = info
    ? {
        ...(form.subject !== (info.subject || "") ? { subject: form.subject } : {}),
        ...(form.description !== (info.description || "") ? { description: form.description } : {}),
        ...(form.announce !== Boolean(info.announce) ? { announce: form.announce } : {}),
        ...(form.locked !== Boolean(info.restrict) ? { locked: form.locked } : {}),
        ...(newPic ? { picture: newPic } : {}),
      }
    : {};
  const dirty = Object.keys(changed).length > 0;

  async function save() {
    setSaving(true);
    try {
      const r = await api<{ ok: boolean; done: string[]; failed: string[] }>("/api/groups/config", { method: "POST", json: { jid: g.jid, ...changed } });
      if (r.failed?.length) toast.error(`Não deu: ${r.failed.join("; ")}`);
      else toast.success(`Grupo atualizado: ${r.done.join(", ")}`);
      setNewPic(null);
      setConfirm(false);
      await load();
      onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  async function toggleWm(v: boolean) {
    setWm(v);
    try {
      await api("/api/groups", { method: "PATCH", json: { jid: g.jid, watermark: v } });
    } catch (e) {
      setWm(!v);
      toast.error((e as Error).message);
    }
  }

  const shownPic = newPic ? `data:image/jpeg;base64,${newPic}` : pic;
  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }} className="rounded-[26px] bg-card p-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[220px_1fr]">
        <div className="flex flex-col items-center gap-3 rounded-[22px] bg-muted/70 p-4">
          <button onClick={() => file.current?.click()} className="group relative size-36 overflow-hidden rounded-full bg-card ring-4 ring-card" aria-label="Trocar foto do grupo">
            {shownPic === undefined ? (
              <Skel w="100%" h="100%" className="!block" />
            ) : shownPic ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shownPic} alt="" className="size-full object-cover" />
            ) : (
              <span className="flex size-full items-center justify-center text-muted-foreground">
                <UsersRound className="size-10" />
              </span>
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100">
              <Camera className="size-6" />
            </span>
          </button>
          <input
            ref={file}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setNewPic(await toJpeg640(f));
              e.target.value = "";
            }}
          />
          <div className="text-center">
            <div className="text-[12px] font-semibold text-primary">{ROLE[g.role] || g.role}</div>
          </div>
          {newPic ? <span className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-foreground">Foto nova, falta salvar</span> : null}
          <div className="mt-auto grid w-full grid-cols-2 gap-2 text-center">
            <div className="rounded-[16px] bg-card px-2 py-2">
              <div className="text-[16px] font-extrabold tabular-nums">{info ? info.size ?? g.size ?? 0 : <Skel w={24} h={14} />}</div>
              <div className="text-[10.5px] text-muted-foreground">pessoas</div>
            </div>
            <div className="rounded-[16px] bg-card px-2 py-2">
              <div className="text-[16px] font-extrabold tabular-nums">{info ? info.admins ?? 0 : <Skel w={24} h={14} />}</div>
              <div className="text-[10.5px] text-muted-foreground">admins</div>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {info?.error ? <p className="rounded-[16px] bg-red-50 px-4 py-3 text-[12.5px] text-danger">Não consegui ler o grupo no WhatsApp: {info.error}</p> : null}
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-semibold text-muted-foreground">Nome do grupo</span>
            {info ? (
              <input
                value={form.subject}
                maxLength={100}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                className="h-11 w-full rounded-full border border-border bg-muted px-4 text-[14px] font-semibold outline-none focus:border-primary"
              />
            ) : (
              <Skel w="100%" h={44} className="!block" />
            )}
          </label>
          <label className="block">
            <span className="mb-1.5 flex justify-between text-[12px] font-semibold text-muted-foreground">
              Descrição <span className="font-normal tabular-nums">{form.description.length}/2048</span>
            </span>
            {info ? (
              <textarea
                value={form.description}
                maxLength={2048}
                rows={8}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="scroll-thin w-full resize-y rounded-[20px] border border-border bg-muted px-4 py-3 text-[13px] leading-relaxed outline-none focus:border-primary"
              />
            ) : (
              <Skel w="100%" h={190} round="lg" className="!block" />
            )}
          </label>
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                ["Só admins mandam mensagem", Megaphone, form.announce, (v: boolean) => setForm({ ...form, announce: v })],
                ["Só admins editam o grupo", Lock, form.locked, (v: boolean) => setForm({ ...form, locked: v })],
                ["Marca d'água nas fotos", Stamp, wm, toggleWm],
              ] as const
            ).map(([label, Icon, on, set]) => (
              <div key={label} className="flex items-center justify-between gap-3 rounded-[18px] bg-muted/70 px-3.5 py-3">
                <span className="flex min-w-0 items-center gap-2 text-[12.5px] font-semibold">
                  <Icon className="size-4 shrink-0 text-muted-foreground" />
                  {label}
                </span>
                {info ? <Toggle on={on} onChange={set} label={label} /> : <Skel w={44} h={24} />}
              </div>
            ))}
          </div>
          <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
            {dirty && !confirm ? (
              <button
                onClick={() => {
                  setNewPic(null);
                  if (info) setForm({ subject: info.subject || "", description: info.description || "", announce: Boolean(info.announce), locked: Boolean(info.restrict) });
                }}
                className="h-10 rounded-full px-4 text-[13px] font-semibold text-muted-foreground hover:bg-muted"
              >
                Descartar
              </button>
            ) : null}
            {confirm ? (
              <div className="flex items-center gap-1.5 rounded-full bg-muted p-1 pl-4 text-[12.5px]">
                <span className="font-semibold">Mudar no WhatsApp agora? Todo mundo do grupo vê.</span>
                <button onClick={() => setConfirm(false)} className="h-8 rounded-full px-3 font-semibold text-muted-foreground hover:bg-card">
                  Não
                </button>
                <button onClick={save} disabled={saving} className="h-8 rounded-full bg-primary px-3.5 font-semibold text-white hover:bg-primary-strong disabled:opacity-60">
                  {saving ? "Salvando…" : "Mudar"}
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirm(true)}
                disabled={!dirty}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold text-white transition-colors hover:bg-primary-strong disabled:opacity-50"
              >
                <Save className="size-4" /> Salvar no WhatsApp
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.section>
  );
}

function OurSkeleton() {
  return (
    <section className="rounded-[26px] bg-card p-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[220px_1fr]">
        <div className="flex flex-col items-center gap-3 rounded-[22px] bg-muted/70 p-4">
          <Skel w={144} h={144} />
          <Skel w={90} h={10} />
          <div className="mt-auto grid w-full grid-cols-2 gap-2">
            <Skel w="100%" h={50} round="lg" className="!block" />
            <Skel w="100%" h={50} round="lg" className="!block" />
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <Skel w="100%" h={44} className="!block" />
          <Skel w="100%" h={190} round="lg" className="!block" />
          <div className="grid gap-2 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skel key={i} w="100%" h={48} round="lg" className="!block" />
            ))}
          </div>
          <div className="flex justify-end border-t border-border pt-4">
            <Skel w={170} h={40} />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- grupos de origem ---------------- */

export default function GruposPage() {
  const { data, reload } = useApi<{ rows: Group[] }>("/api/groups");
  const ours = (data?.rows || []).filter((g) => OURS.includes(g.role));
  const [jid, setJid] = React.useState<string | null>(null);
  const cur = ours.find((g) => g.jid === jid) || ours[0];
  return (
    <div className="pr-1">
      <div className="mb-6">
        <h1 className="text-[34px] font-semibold tracking-tight">
          Grupos <span className="text-muted-foreground">do WhatsApp</span>
        </h1>
      </div>
      <div className="scroll-thin -m-1 mb-3 flex max-w-full gap-2 overflow-x-auto p-1">
        {!data
          ? [220].map((w) => <Skel key={w} w={w} h={40} />)
          : ours.map((g) => (
              <button
                key={g.jid}
                onClick={() => setJid(g.jid)}
                className={cn("flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors", g.jid === cur?.jid ? "bg-primary text-white" : "bg-card hover:text-primary")}
              >
                <Crown className="size-3.5" />
                {g.name}
              </button>
            ))}
      </div>
      {cur ? <OurGroup key={cur.jid} g={cur} onSaved={reload} /> : data ? <p className="rounded-[26px] bg-card p-10 text-center text-[13px] text-muted-foreground">Nenhum grupo nosso marcado.</p> : <OurSkeleton />}
    </div>
  );
}
