"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Camera, CalendarClock, Check, CircleAlert, ExternalLink, Film, Pencil, Upload, X } from "lucide-react";
import { api } from "@/lib/client";
import { InstagramTabs } from "@/components/instagram/tabs";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";

/** Contrato combinado com a conversa "Instagram automático" (rotas /api/instagram/*). */
type Status = "draft" | "scheduled" | "publishing" | "published" | "held" | "rejected" | "failed";
type Post = {
  id: number;
  video_title?: string | null;
  status: Status;
  video_url: string | null;
  thumb_url: string | null;
  caption: string;
  first_comment?: string | null;
  hashtags?: string[] | null;
  variants?: { angle: string; caption: string; firstComment?: string }[] | null;
  scheduled_at: string | null;
  published_at?: string | null;
  error?: string | null;
  permalink?: string | null;
  reject_reason?: string | null;
  simulated?: number;
};
type Account = { account?: { connected: boolean; username?: string | null; expiresAt?: string | null; mode?: string }; config?: { dryRun?: boolean } };

const EASE = [0.23, 1, 0.32, 1] as const;
const TZ = "America/Sao_Paulo";
const ST: Record<Status, { label: string; cls: string }> = {
  draft: { label: "Para aprovar", cls: "bg-accent text-accent-foreground" },
  scheduled: { label: "Aprovado", cls: "bg-primary-soft text-primary" },
  publishing: { label: "Publicando", cls: "bg-primary text-white" },
  published: { label: "Publicado", cls: "bg-primary text-white" },
  held: { label: "Segurado", cls: "bg-amber-50 text-warning" },
  rejected: { label: "Recusado", cls: "bg-muted text-muted-foreground" },
  failed: { label: "Erro", cls: "bg-red-50 text-danger" },
};
const TABS: { key: string; label: string; match: (s: Status) => boolean }[] = [
  { key: "aprovar", label: "Para aprovar", match: (s) => s === "draft" },
  { key: "agenda", label: "Agendados", match: (s) => s === "scheduled" || s === "publishing" },
  { key: "feitos", label: "Publicados", match: (s) => s === "published" },
  { key: "outros", label: "Segurados, recusados e erros", match: (s) => s === "held" || s === "rejected" || s === "failed" },
];
const parse = (v: string) => new Date(/[TZ]/.test(v) ? v : v.replace(" ", "T") + "Z");
const fmt = (iso: string | null | undefined) =>
  iso ? parse(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ }).replace(/\./g, "") : "Sem horário";
/** ISO → valor do <input type="datetime-local"> no fuso de SP. */
const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const g = (t: string) => p.find((x) => x.type === t)?.value;
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
};
const fromLocal = (v: string) => (v ? new Date(`${v}:00-03:00`).toISOString() : null);

function Video({ p }: { p: Post }) {
  return (
    <div className="relative aspect-[9/16] w-full overflow-hidden rounded-[20px] bg-foreground">
      {p.video_url ? (
        <video src={p.video_url} poster={p.thumb_url || undefined} controls playsInline preload="none" className="size-full object-cover" />
      ) : p.thumb_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.thumb_url} alt="" className="size-full object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center text-white/50">
          <Film className="size-8" />
        </span>
      )}
      <span className={cn("absolute left-2.5 top-2.5 rounded-full px-2.5 py-1 text-[11px] font-bold", ST[p.status]?.cls)}>{ST[p.status]?.label || p.status}</span>
    </div>
  );
}

function PostCard({ p, i, onDone }: { p: Post; i: number; onDone: () => void }) {
  const [edit, setEdit] = React.useState(false);
  const [legenda, setLegenda] = React.useState(p.caption);
  const [quando, setQuando] = React.useState(toLocal(p.scheduled_at));
  const [rejecting, setRejecting] = React.useState(false);
  const [motivo, setMotivo] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const pending = p.status === "draft";
  const [comment, setComment] = React.useState(p.first_comment || "");
  const changed = legenda !== p.caption || quando !== toLocal(p.scheduled_at);

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    try {
      await api("/api/instagram/posts", { method: "POST", json: { action, id: p.id, ...extra } });
      toast.success(action === "approve" ? "Post aprovado" : action === "reject" ? "Post recusado" : "Post salvo");
      setEdit(false);
      setRejecting(false);
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const approve = async () => {
    if (!quando) return toast.error("Escolha o horário antes de aprovar");
    if (changed || comment !== (p.first_comment || "")) await act("edit", { caption: legenda, firstComment: comment, scheduledAt: fromLocal(quando) });
    await act("approve", { scheduledAt: fromLocal(quando) });
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.04, duration: 0.35, ease: EASE }}
      className="grid gap-4 rounded-[26px] bg-card p-4 sm:grid-cols-[180px_1fr]"
    >
      <div className="mx-auto w-[180px]">
        <Video p={p} />
      </div>
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[13px] font-bold">
            <CalendarClock className="size-4 text-primary" /> {p.status === "published" ? `Publicado ${fmt(p.published_at)}${p.simulated ? " (teste)" : ""}` : fmt(p.scheduled_at)}
          </span>
          {p.permalink ? (
            <a href={p.permalink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-primary hover:underline">
              Ver no Instagram <ExternalLink className="size-3" />
            </a>
          ) : null}
        </div>
        {p.error ? (
          <p className="mt-2 flex items-start gap-1.5 rounded-[14px] bg-red-50 px-3 py-2 text-[12px] text-danger">
            <CircleAlert className="mt-px size-3.5 shrink-0" /> {p.error}
          </p>
        ) : null}
        {p.reject_reason ? <p className="mt-2 text-[12px] text-muted-foreground">Recusado: {p.reject_reason}</p> : null}
        {p.video_title ? <p className="mt-1 text-[12px] font-semibold text-muted-foreground">{p.video_title}</p> : null}

        {edit ? (
          <div className="mt-3 flex flex-1 flex-col gap-2">
            <textarea
              value={legenda}
              onChange={(e) => setLegenda(e.target.value)}
              rows={9}
              maxLength={2200}
              className="scroll-thin min-h-[180px] w-full flex-1 resize-y rounded-[18px] border border-border bg-muted px-3.5 py-3 text-[13px] leading-relaxed outline-none focus:border-primary"
              aria-label="Legenda"
            />
            {p.variants?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {p.variants.map((v, k) => (
                  <button key={k} type="button" onClick={() => { setLegenda(v.caption); if (v.firstComment) setComment(v.firstComment); }} className="rounded-full border border-border px-3 py-1 text-[11.5px] font-semibold capitalize hover:border-primary hover:text-primary">
                    Versão {k + 1}: {v.angle}
                  </button>
                ))}
              </div>
            ) : null}
            <input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Primeiro comentário" className="h-10 w-full rounded-full border border-border bg-muted px-4 text-[12.5px] outline-none focus:border-primary" aria-label="Primeiro comentário" />
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted-foreground">
              <label className="flex items-center gap-2">
                Horário
                <input type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} className="h-9 rounded-full border border-border bg-muted px-3 text-[12.5px] text-foreground outline-none focus:border-primary" />
              </label>
              <span className="tabular-nums">{legenda.length}/2200</span>
            </div>
          </div>
        ) : (
          <div className="scroll-thin mt-3 max-h-[260px] flex-1 overflow-y-auto whitespace-pre-line rounded-[18px] bg-muted/70 px-3.5 py-3 text-[13px] leading-relaxed">
            {p.caption || <span className="text-muted-foreground">Sem legenda</span>}
            {p.first_comment ? <span className="mt-3 block border-t border-border pt-2 text-[12px] text-muted-foreground">💬 1º comentário: {p.first_comment}</span> : null}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
          {rejecting ? (
            <div className="flex w-full flex-wrap items-center gap-2">
              <input
                autoFocus
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Por que recusar? (ajuda a IA a acertar)"
                className="h-10 min-w-0 flex-1 rounded-full border border-border bg-muted px-4 text-[12.5px] outline-none focus:border-primary"
              />
              <button onClick={() => setRejecting(false)} className="h-10 rounded-full px-3 text-[12.5px] font-semibold text-muted-foreground hover:bg-muted">
                Voltar
              </button>
              <button onClick={() => act("reject", { reason: motivo })} disabled={busy} className="h-10 rounded-full bg-foreground px-4 text-[12.5px] font-semibold text-white disabled:opacity-60">
                Recusar
              </button>
            </div>
          ) : (
            <>
              {p.status !== "published" && p.status !== "publishing" ? (
                edit ? (
                  <>
                    <button onClick={() => { setEdit(false); setLegenda(p.caption); setComment(p.first_comment || ""); setQuando(toLocal(p.scheduled_at)); }} className="h-10 rounded-full px-3 text-[12.5px] font-semibold text-muted-foreground hover:bg-muted">
                      Cancelar
                    </button>
                    {!pending ? (
                      <button onClick={() => act("edit", { caption: legenda, firstComment: comment, scheduledAt: fromLocal(quando) })} disabled={!changed || busy} className="h-10 rounded-full border border-border px-4 text-[12.5px] font-semibold hover:border-primary hover:text-primary disabled:opacity-50">
                        Salvar
                      </button>
                    ) : null}
                  </>
                ) : (
                  <button onClick={() => setEdit(true)} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border px-4 text-[12.5px] font-semibold hover:border-primary hover:text-primary">
                    <Pencil className="size-3.5" /> Editar
                  </button>
                )
              ) : null}
              {p.status === "failed" || p.status === "held" ? (
                <button onClick={async () => { setBusy(true); try { await api(`/api/instagram/posts/${p.id}`, { method: "PATCH", json: { action: "retry" } }); toast.success("Vai tentar de novo"); onDone(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } }} disabled={busy} className="h-10 rounded-full bg-primary px-4 text-[12.5px] font-semibold text-white hover:bg-primary-strong disabled:opacity-60">
                  Tentar de novo
                </button>
              ) : null}
              {pending ? (
                <>
                  <button onClick={() => setRejecting(true)} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border px-4 text-[12.5px] font-semibold hover:text-danger">
                    <X className="size-3.5" /> Recusar
                  </button>
                  <button onClick={approve} disabled={busy} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-[12.5px] font-semibold text-white hover:bg-primary-strong disabled:opacity-60">
                    <Check className="size-3.5" /> {busy ? "Aprovando…" : edit && changed ? "Salvar e aprovar" : "Aprovar"}
                  </button>
                </>
              ) : null}
            </>
          )}
        </div>
      </div>
    </motion.article>
  );
}

function PostSkeleton() {
  return (
    <div className="grid gap-4 rounded-[26px] bg-card p-4 sm:grid-cols-[180px_1fr]">
      <div className="mx-auto w-[180px]">
        <Skel w={180} h={320} round="lg" className="!block" />
      </div>
      <div className="flex flex-col">
        <Skel w={160} h={13} />
        <Skel w="100%" h={220} round="lg" className="mt-3 !block flex-1" />
        <div className="mt-3 flex justify-end gap-2 border-t border-border pt-3">
          <Skel w={90} h={40} />
          <Skel w={100} h={40} />
          <Skel w={100} h={40} />
        </div>
      </div>
    </div>
  );
}

/** Semana: quantos posts por dia (aprovados/agendados/publicados). */
function Week({ posts }: { posts: Post[] | null }) {
  const [now, setNow] = React.useState<number | null>(null);
  React.useEffect(() => setNow(Date.now()), []);
  if (now === null)
    return (
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 7 }, (_, i) => (
          <Skel key={i} w="100%" h={89} round="lg" className="!block" />
        ))}
      </div>
    );
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now + i * 86400e3);
    const key = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
    return { key, wd: d.toLocaleDateString("pt-BR", { weekday: "short", timeZone: TZ }).replace(".", ""), dd: d.toLocaleDateString("pt-BR", { day: "2-digit", timeZone: TZ }) };
  });
  const by = (k: string) => (posts || []).filter((p) => p.scheduled_at && new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(parse(p.scheduled_at)) === k);
  return (
    <div className="grid grid-cols-7 gap-2">
      {days.map((d, i) => {
        const l = by(d.key);
        const ok = l.filter((p) => ["scheduled", "publishing", "published"].includes(p.status)).length;
        const wait = l.filter((p) => p.status === "draft").length;
        return (
          <div key={d.key} className={cn("rounded-[20px] px-2 py-3 text-center", i === 0 ? "bg-primary text-white" : "bg-card")}>
            <div className={cn("text-[11px] capitalize", i === 0 ? "text-white/75" : "text-muted-foreground")}>{d.wd}</div>
            <div className="text-[18px] font-extrabold tabular-nums">{d.dd}</div>
            <div className="mt-1.5 flex justify-center gap-1">
              {!posts ? (
                <Skel w={26} h={16} onGreen={i === 0} />
              ) : (
                <>
                  {ok ? <span className={cn("rounded-full px-1.5 text-[10.5px] font-bold", i === 0 ? "bg-white/20" : "bg-primary-soft text-primary")}>{ok}</span> : null}
                  {wait ? <span className="rounded-full bg-accent px-1.5 text-[10.5px] font-bold text-accent-foreground">{wait}</span> : null}
                  {!ok && !wait ? <span className={cn("text-[10.5px]", i === 0 ? "text-white/60" : "text-muted-foreground")}>—</span> : null}
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function UploadCard({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const [title, setTitle] = React.useState("");
  const [script, setScript] = React.useState("");
  const [reels, setReels] = React.useState<File | null>(null);
  const [cover, setCover] = React.useState<File | null>(null);
  const [quando, setQuando] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  async function send() {
    if (!title.trim() || !reels) return toast.error("Coloque o título e o vídeo 9:16");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("title", title.trim());
      fd.set("script", script);
      fd.set("reels", reels);
      if (cover) fd.set("cover", cover);
      const res = await fetch("/api/instagram/videos", { method: "POST", body: fd });
      const j = (await res.json().catch(() => ({}))) as { ok?: boolean; id?: number; error?: string };
      if (!res.ok || !j.ok || !j.id) throw new Error(j.error || "Não consegui enviar o vídeo");
      await api("/api/instagram/posts", { method: "POST", json: { action: "create", videoId: j.id, ...(quando ? { scheduledAt: fromLocal(quando) } : {}) } });
      toast.success("Vídeo enviado. A IA escreveu a legenda, é só aprovar.");
      onDone();
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const pick = (label: string, file: File | null, set: (f: File | null) => void, accept: string) => (
    <label className="flex h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-full border border-dashed border-border bg-muted px-4 text-[12.5px] hover:border-primary">
      <Upload className="size-4 shrink-0 text-muted-foreground" />
      <span className={cn("truncate", file ? "font-semibold" : "text-muted-foreground")}>{file ? file.name : label}</span>
      <input type="file" accept={accept} className="hidden" onChange={(e) => set(e.target.files?.[0] || null)} />
    </label>
  );
  return (
    <motion.section initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }} className="mb-4 rounded-[26px] bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold">Enviar vídeo</h2>
          <p className="text-[12px] text-muted-foreground">A IA escreve a legenda e o post entra em “Para aprovar”.</p>
        </div>
        <button onClick={onClose} aria-label="Fechar" className="flex size-8 items-center justify-center rounded-full hover:bg-muted">
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título do vídeo (ex.: O segredo da Júlia)" className="h-11 rounded-full border border-border bg-muted px-4 text-[13px] outline-none focus:border-primary" />
          <div className="flex flex-wrap gap-2">
            {pick("Vídeo Reels 9:16 (mp4)", reels, setReels, "video/mp4,video/*")}
            {pick("Capa (opcional)", cover, setCover, "image/*")}
          </div>
          <label className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
            Horário
            <input type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} className="h-10 rounded-full border border-border bg-muted px-3 text-foreground outline-none focus:border-primary" />
            <span className="text-[11.5px]">(pode escolher depois)</span>
          </label>
        </div>
        <textarea value={script} onChange={(e) => setScript(e.target.value)} rows={5} placeholder="Roteiro ou narração (ajuda a IA a escrever a legenda)" className="scroll-thin min-h-[128px] resize-y rounded-[20px] border border-border bg-muted px-4 py-3 text-[13px] outline-none focus:border-primary" />
      </div>
      <div className="mt-4 flex justify-end">
        <button onClick={send} disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-[13px] font-semibold text-white hover:bg-primary-strong disabled:opacity-60">
          <Upload className="size-4" /> {busy ? "Enviando e escrevendo a legenda…" : "Enviar vídeo"}
        </button>
      </div>
    </motion.section>
  );
}

function TestMode({ on, onChange }: { on: boolean | undefined; onChange: (v: boolean) => Promise<void> }) {
  const [confirm, setConfirm] = React.useState(false);
  if (on === undefined) return <Skel w={150} h={40} />;
  if (confirm)
    return (
      <div className="flex items-center gap-1.5 rounded-full bg-card p-1 pl-4 text-[12.5px]">
        <span className="font-semibold">Publicar de verdade no Instagram?</span>
        <button onClick={() => setConfirm(false)} className="h-8 rounded-full px-3 font-semibold text-muted-foreground hover:bg-muted">
          Não
        </button>
        <button
          onClick={async () => {
            await onChange(false);
            setConfirm(false);
          }}
          className="h-8 rounded-full bg-primary px-3.5 font-semibold text-white hover:bg-primary-strong"
        >
          Sim, publicar
        </button>
      </div>
    );
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => (on ? setConfirm(true) : onChange(true))}
      className={cn("inline-flex h-10 items-center gap-2.5 rounded-full px-4 text-[12.5px] font-semibold", on ? "bg-accent text-accent-foreground" : "bg-card")}
      title={on ? "O robô só simula as publicações" : "O robô publica de verdade"}
    >
      <span className={cn("relative h-5 w-9 rounded-full transition-colors", on ? "bg-accent-foreground/80" : "bg-primary")}>
        <span className={cn("absolute top-0.5 size-4 rounded-full bg-white transition-[left]", on ? "left-[18px]" : "left-0.5")} />
      </span>
      {on ? "Modo teste" : "Publicando de verdade"}
    </button>
  );
}

export default function InstagramPage() {
  const [posts, setPosts] = React.useState<Post[] | null>(null);
  const [missing, setMissing] = React.useState(false);
  const [tab, setTab] = React.useState("aprovar");
  const load = React.useCallback(async () => {
    try {
      const r = await api<{ posts?: Post[]; rows?: Post[] } | Post[]>("/api/instagram/posts");
      setPosts(Array.isArray(r) ? r : r.posts || r.rows || []);
      setMissing(false);
    } catch {
      setMissing(true);
      setPosts([]);
    }
  }, []);
  React.useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);
  const [acc, setAcc] = React.useState<Account["account"] | null | undefined>(undefined);
  const [dry, setDry] = React.useState<boolean | undefined>(undefined);
  const [uploading, setUploading] = React.useState(false);
  async function setDryRun(v: boolean) {
    try {
      await api("/api/instagram", { method: "PUT", json: { dryRun: v } });
      setDry(v);
      toast.success(v ? "Modo teste ligado: o robô só simula" : "Agora o robô publica de verdade no horário");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  React.useEffect(() => {
    api<Account>("/api/instagram")
      .then((r) => {
        setAcc(r.account || null);
        setDry(r.config?.dryRun !== false);
      })
      .catch(() => {
        setAcc(null);
        setDry(true);
      });
    const c = new URLSearchParams(window.location.search).get("conexao");
    if (c) {
      if (c.startsWith("ok")) toast.success(`Instagram conectado ${c.slice(3)}`);
      else toast.error(`Não conectou: ${c.slice(5)}`);
      window.history.replaceState(null, "", "/instagram");
    }
  }, []);
  const cur = TABS.find((t) => t.key === tab)!;
  const list = (posts || []).filter((p) => cur.match(p.status)).sort((a, b) => (a.scheduled_at || "").localeCompare(b.scheduled_at || "") * (tab === "feitos" ? -1 : 1));

  return (
    <div className="pr-1">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[34px] font-semibold tracking-tight">
            Instagram <span className="text-muted-foreground">para aprovar</span>
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">Nada é publicado sem você aprovar. Confira o vídeo, ajuste a legenda e o horário.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <InstagramTabs active="posts" />
        {acc === undefined ? (
          <Skel w={190} h={40} />
        ) : acc?.connected ? (
          <span className="inline-flex h-10 items-center gap-2 rounded-full bg-card px-4 text-[13px] font-semibold">
            <span className="size-2 rounded-full bg-primary" /> {acc.username ? `@${acc.username}` : "Instagram"} conectado
          </span>
        ) : (
          <span className="inline-flex h-10 items-center gap-2 rounded-full bg-card px-4 text-[13px] font-semibold text-danger">
            <span className="size-2 rounded-full bg-danger" /> Instagram desconectado
          </span>
        )}
        <TestMode on={dry} onChange={setDryRun} />
        <button onClick={() => setUploading((v) => !v)} className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold text-white hover:bg-primary-strong">
          <Upload className="size-4" /> Enviar vídeo
        </button>
        </div>
      </div>

      {uploading ? <UploadCard onDone={load} onClose={() => setUploading(false)} /> : null}
      <Week posts={posts} />

      <div className="scroll-thin -m-1 mt-4 flex max-w-full gap-2 overflow-x-auto p-1">
        {TABS.map((t) => {
          const n = (posts || []).filter((p) => t.match(p.status)).length;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={cn("flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors", t.key === tab ? "bg-primary text-white" : "bg-card hover:text-primary")}
            >
              {t.label}
              <span className={cn("rounded-full px-2 py-0.5 text-[11px] tabular-nums", t.key === tab ? "bg-white/20" : t.key === "aprovar" && n ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>
                {posts ? n : "·"}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        {!posts ? (
          [0, 1].map((i) => <PostSkeleton key={i} />)
        ) : list.length ? (
          list.map((p, i) => <PostCard key={p.id} p={p} i={i} onDone={load} />)
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-[26px] bg-card px-6 py-14 text-center xl:col-span-2">
            <span className="flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
              <Camera className="size-5" />
            </span>
            <p className="text-[14px] font-bold">{missing ? "O robô do Instagram ainda está sendo montado" : tab === "aprovar" ? "Nada para aprovar agora" : "Nenhum post aqui"}</p>
            <p className="max-w-sm text-[12.5px] text-muted-foreground">
              {missing ? "Assim que ele estiver no ar, os vídeos com legenda aparecem aqui para você aprovar." : "Quando a IA preparar um vídeo novo com legenda, ele aparece nesta lista."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
