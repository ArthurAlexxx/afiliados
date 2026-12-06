"use client";

import * as React from "react";
import { toast } from "sonner";
import { ArrowLeft, CircleAlert, ExternalLink, Heart, MessageCircle, Send, Smile } from "lucide-react";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";
import { useUnread } from "@/components/inbox/unread";

type Thread = { id: string; username: string | null; name: string | null; pic: string | null; updated_at: string; last: { text: string; ts: string; fromMe: boolean } | null };
type DM = { id: string; text: string; ts: string; fromMe: boolean; media_url: string | null; type: string; link?: string | null };
type Reply = { id: string; username: string | null; text: string; ts: string; fromMe: boolean };
type Comment = { id: string; post_id: string; permalink: string; thumb_url: string | null; username: string | null; text: string; ts: string; replied: boolean; replies: Reply[]; dm_sent: boolean; auto_reply: string | null; auto_reason?: string | null };

const TZ = "America/Sao_Paulo";
const ago = (iso: string) => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return "agora";
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d`;
  return `${Math.floor(s / (7 * 86400))} sem`;
};
const hhmm = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ }).replace(".", "");

function ApiError({ error }: { error: string }) {
  const dmOff = /Direct Messaging Outside|disabled access/i.test(error);
  return (
    <div className="m-4 flex gap-3 rounded-[18px] bg-red-50 p-4 text-[13px] text-danger">
      <CircleAlert className="mt-0.5 size-4 shrink-0" />
      <div>
        <div className="font-semibold">{dmOff ? "O direct ainda não está liberado para o painel" : /servidor está reiniciando|Sem conexão/i.test(error) ? "O painel está reiniciando, tentando de novo" : "A Meta devolveu um erro"}</div>
        <div className="mt-1 text-[12.5px] text-danger/80">{error}</div>
        {dmOff ? (
          <div className="mt-2 text-[12.5px] text-foreground">
            Libere no celular: <b>Instagram &gt; Configurações &gt; Mensagens e respostas ao story &gt; Controles de mensagens &gt; Ferramentas conectadas</b> e ative “Permitir acesso às mensagens”.
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Avatar({ name, size = 56 }: { name: string; size?: number }) {
  const ch = (name || "?").replace(/^@/, "").slice(0, 1).toUpperCase();
  return (
    <span className="flex shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-[#feda75] via-[#d62976] to-[#4f5bd5] p-[2px]" style={{ width: size, height: size }}>
      <span className="flex size-full items-center justify-center rounded-full border-2 border-white bg-[#efefef] font-semibold text-[#737373]" style={{ fontSize: size * 0.36 }}>
        {ch}
      </span>
    </span>
  );
}

/* ---------------- direct ---------------- */

function Conversation({ t, onBack }: { t: Thread; onBack: () => void }) {
  const [msgs, setMsgs] = React.useState<DM[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [text, setText] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);
  const load = React.useCallback(async () => {
    try {
      const r = await api<{ messages: DM[] }>(`/api/instagram/inbox/messages?thread=${encodeURIComponent(t.id)}`);
      setMsgs(r.messages);
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
      setMsgs((m) => m || []);
    }
  }, [t.id]);
  React.useEffect(() => {
    setMsgs(null);
    load();
    const i = setInterval(load, 8000);
    return () => clearInterval(i);
  }, [load]);
  React.useLayoutEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [msgs?.length]);
  async function send() {
    const v = text.trim();
    if (!v || sending) return;
    setSending(true);
    try {
      await api("/api/instagram/inbox", { method: "POST", json: { thread: t.id, text: v } });
      setText("");
      load();
    } catch (e) {
      toast.error((e as Error).message, { duration: 8000 });
    } finally {
      setSending(false);
    }
  }
  const who = t.username ? `@${t.username}` : t.name || "Conversa";
  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      <header className="flex h-[75px] shrink-0 items-center gap-3 border-b border-[#dbdbdb] px-4">
        <button onClick={onBack} aria-label="Voltar" className="flex size-9 items-center justify-center rounded-full hover:bg-black/5 md:hidden">
          <ArrowLeft className="size-5" />
        </button>
        <Avatar name={who} size={44} />
        <div className="min-w-0">
          <div className="truncate text-[16px] font-semibold text-[#000]">{t.name || t.username}</div>
          <div className="truncate text-[12px] text-[#737373]">{who}</div>
        </div>
      </header>
      <div ref={box} className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {err ? <ApiError error={err} /> : null}
        {!msgs ? (
          <div className="flex flex-col gap-2">
            {[200, 140, 260, 120, 220].map((w, i) => (
              <div key={i} className={cn("flex", i % 2 ? "justify-end" : "justify-start")}>
                <Skel w={w} h={40} round="lg" />
              </div>
            ))}
          </div>
        ) : (
          msgs.map((m, i) => {
            const prev = msgs[i - 1];
            const gap = !prev || Date.parse(m.ts) - Date.parse(prev.ts) > 3600e3;
            return (
              <React.Fragment key={m.id}>
                {gap ? <div className="my-4 text-center text-[12px] text-[#737373]">{hhmm(m.ts)}</div> : null}
                <div className={cn("mt-0.5 flex", m.fromMe ? "justify-end" : "justify-start")}>
                  <div className={cn("max-w-[70%] overflow-hidden rounded-[22px] text-[15px] leading-[20px]", m.fromMe ? "bg-[#3797f0] text-white" : "bg-[#efefef] text-[#000]", m.media_url ? "p-0" : "px-3.5 py-2")}>
                    {m.type === "story" ? <div className={cn("text-[12px] opacity-75", m.media_url ? "px-3.5 pt-2 pb-1" : "")}>{m.fromMe ? "Você respondeu ao story" : "Respondeu ao seu story"}</div> : null}
                    {m.type === "share" ? (
                      <a href={m.link || undefined} target="_blank" rel="noreferrer" className={cn("flex items-center gap-2 font-semibold", m.link && "hover:underline", m.media_url && "px-3.5 pt-2")}>
                        <ExternalLink className="size-4 shrink-0" /> Post compartilhado
                      </a>
                    ) : null}
                    {m.media_url ? (
                      m.type === "video" ? (
                        <video src={m.media_url} controls className="max-h-[300px]" />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.media_url} alt="" className="max-h-[300px] object-cover" />
                      )
                    ) : null}
                    {m.text && !/^\[(post compartilhado|story|mensagem não suportada)\]$/.test(m.text) ? (
                      <div className={cn("whitespace-pre-wrap break-words", m.media_url && "px-3.5 py-2")}>{m.text}</div>
                    ) : !m.media_url && m.type !== "share" && m.type !== "story" ? (
                      <div className="italic opacity-70">{m.type === "unsupported" ? "Mensagem que a API não mostra. Abra no app." : "Mensagem sem texto. Abra no app para ver."}</div>
                    ) : null}
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
      </div>
      <div className="shrink-0 px-4 pb-4">
        <div className="flex items-center gap-2 rounded-full border border-[#dbdbdb] px-4 py-1.5">
          <Smile className="size-6 shrink-0 text-[#000]" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder="Mensagem..."
            className="h-9 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#737373]"
          />
          {text.trim() ? (
            <button onClick={send} disabled={sending} className="text-[15px] font-semibold text-[#0095f6] hover:text-[#00376b] disabled:opacity-50">
              Enviar
            </button>
          ) : (
            <Heart className="size-6 text-[#000]" />
          )}
        </div>
        <p className="mt-1.5 text-center text-[11px] text-[#737373]">A Meta só deixa responder até 24 h depois da última mensagem da pessoa.</p>
      </div>
    </div>
  );
}

function Direct() {
  const [threads, setThreads] = React.useState<Thread[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState<string | null>(null);
  const load = React.useCallback(async () => {
    try {
      const r = await api<{ threads: Thread[] }>("/api/instagram/inbox");
      setThreads(r.threads);
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
      setThreads((t) => t || []);
    }
  }, []);
  React.useEffect(() => {
    load();
    const i = setInterval(load, 15000);
    return () => clearInterval(i);
  }, [load]);
  const cur = (threads || []).find((t) => t.id === open) || null;
  const { markIgSeen } = useUnread();
  React.useEffect(() => {
    if (cur?.last) markIgSeen(cur.id, Math.round(Date.parse(cur.last.ts) / 1000) || 0);
  }, [cur?.id, cur?.last?.ts]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div
      className={cn(
        "flex overflow-hidden rounded-[22px] border border-[#dbdbdb] bg-white md:h-[calc(100dvh-366px)] md:min-h-[440px] lg:h-[calc(100dvh-324px)]",
        cur && "max-md:fixed max-md:inset-0 max-md:z-50 max-md:h-dvh max-md:rounded-none max-md:border-0",
      )}
    >
      <aside className={cn("flex w-full shrink-0 flex-col border-r border-[#dbdbdb] md:h-full md:w-[360px]", cur && "hidden md:flex")}>
        <div className="flex h-[75px] shrink-0 items-center px-5 text-[20px] font-bold">achadinhos2r</div>
        <div className="px-5 pb-2 text-[16px] font-bold">Mensagens</div>
        <div className="scroll-thin min-h-0 flex-1 md:overflow-y-auto">
          {err ? <ApiError error={err} /> : null}
          {!threads
            ? Array.from({ length: 7 }, (_, i) => (
                <div key={i} className="flex items-center gap-3 px-5 py-2">
                  <Skel w={56} h={56} />
                  <div className="flex flex-col gap-2">
                    <Skel w={[130, 100, 150, 120, 90, 140, 110][i]} h={12} />
                    <Skel w={[180, 150, 200, 160, 140, 170, 190][i]} h={10} />
                  </div>
                </div>
              ))
            : threads.map((t) => (
                <button key={t.id} onClick={() => setOpen(t.id)} className={cn("flex w-full items-center gap-3 px-5 py-2 text-left", t.id === open ? "bg-[#efefef]" : "hover:bg-[#fafafa]")}>
                  <Avatar name={t.username || t.name || "?"} />
                  <div className="min-w-0">
                    <div className="truncate text-[14px] text-[#000]">{t.name || t.username}</div>
                    <div className="truncate text-[12px] text-[#737373]">
                      {t.last ? `${t.last.fromMe ? "Você: " : ""}${t.last.text || "Mídia"}` : ""} {t.last ? `· ${ago(t.last.ts)}` : ""}
                    </div>
                  </div>
                </button>
              ))}
          {threads && !threads.length && !err ? <p className="px-6 py-10 text-center text-[13.5px] text-[#737373]">Nenhuma conversa no direct ainda.</p> : null}
        </div>
      </aside>
      {cur ? (
        <Conversation key={cur.id} t={cur} onBack={() => setOpen(null)} />
      ) : (
        <div className="hidden flex-1 flex-col items-center justify-center gap-3 text-center md:flex">
          <span className="flex size-24 items-center justify-center rounded-full border-2 border-[#000]">
            <MessageCircle className="size-12" strokeWidth={1.3} />
          </span>
          <h2 className="text-[20px]">Suas mensagens</h2>
          <p className="text-[14px] text-[#737373]">Escolha uma conversa para ler e responder.</p>
        </div>
      )}
    </div>
  );
}

/* ---------------- comentários ---------------- */

function CommentRow({ c, onDone }: { c: Comment; onDone: () => void }) {
  const [text, setText] = React.useState("");
  const [dm, setDm] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  async function send() {
    const v = text.trim();
    if (!v) return;
    setBusy(true);
    try {
      await api("/api/instagram/comments", { method: "POST", json: { id: c.id, text: v, ...(dm ? { dm: true } : {}) } });
      toast.success(dm ? "Mandado no direct" : "Comentário respondido");
      setText("");
      onDone();
    } catch (e) {
      toast.error((e as Error).message, { duration: 8000 });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex gap-3 border-b border-[#efefef] px-4 py-3.5 last:border-0">
      <a href={c.permalink} target="_blank" rel="noreferrer" className="shrink-0" title="Abrir o post">
        {c.thumb_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c.thumb_url} alt="" className="h-[72px] w-[54px] rounded-[8px] object-cover" />
        ) : (
          <span className="flex h-[72px] w-[54px] items-center justify-center rounded-[8px] bg-[#efefef] text-[#737373]">
            <ExternalLink className="size-4" />
          </span>
        )}
      </a>
      <div className="min-w-0 flex-1">
        <div className="text-[14px] leading-[18px] text-[#000]">
          <b className="font-semibold">{c.username || "alguém"}</b> {c.text}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#737373]">
          <span>{ago(c.ts)}</span>
          {c.replied ? <span className="font-semibold text-primary">Respondido</span> : <span className="font-semibold text-[#ed4956]">Sem resposta</span>}
          {c.dm_sent ? <span className="font-semibold text-[#0095f6]">Direct enviado</span> : null}
          {c.auto_reply === "sent" ? <span className="font-semibold text-primary">DM automática{c.auto_reason && c.auto_reason !== "ignorado" ? ` (${c.auto_reason})` : ""}</span> : c.auto_reply === "failed" ? <span className="font-semibold text-danger">DM automática falhou</span> : null}
        </div>
        {c.replies.length ? (
          <div className="mt-2 flex flex-col gap-1.5 border-l-2 border-[#efefef] pl-3">
            {c.replies.map((r) => (
              <div key={r.id} className="text-[13px] leading-[17px]">
                <b className={cn("font-semibold", r.fromMe && "text-primary")}>{r.fromMe ? "achadinhos2r" : r.username}</b> {r.text}
              </div>
            ))}
          </div>
        ) : null}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <div className="flex h-9 min-w-[220px] flex-1 items-center gap-2 rounded-full border border-[#dbdbdb] pl-3.5 pr-1.5">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder={dm ? `Mensagem no direct de ${c.username || "quem comentou"}…` : `Responder ${c.username || ""}…`}
              className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-[#737373]"
            />
            <button onClick={send} disabled={busy || !text.trim()} className="flex h-7 items-center gap-1 rounded-full px-2 text-[13px] font-semibold text-[#0095f6] disabled:opacity-40">
              <Send className="size-3.5" /> {dm ? "Direct" : "Publicar"}
            </button>
          </div>
          <div className="flex rounded-full bg-[#efefef] p-0.5 text-[12px] font-semibold">
            <button onClick={() => setDm(false)} className={cn("h-8 rounded-full px-3", !dm ? "bg-white shadow-sm" : "text-[#737373]")}>
              Público
            </button>
            <button onClick={() => setDm(true)} disabled={c.dm_sent} className={cn("h-8 rounded-full px-3 disabled:opacity-40", dm ? "bg-white shadow-sm" : "text-[#737373]")} title={c.dm_sent ? "A Meta só deixa 1 direct por comentário" : "Responder no direct (1 vez, até 7 dias)"}>
              No direct
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Comments() {
  const [list, setList] = React.useState<Comment[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [only, setOnly] = React.useState(true);
  const load = React.useCallback(async () => {
    try {
      const r = await api<{ comments: Comment[] }>("/api/instagram/comments");
      setList(r.comments);
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
      setList((l) => l || []);
    }
  }, []);
  React.useEffect(() => {
    load();
    const i = setInterval(load, 30000);
    return () => clearInterval(i);
  }, [load]);
  const shown = (list || []).filter((c) => !only || !c.replied);
  const pending = (list || []).filter((c) => !c.replied).length;
  return (
    <div className="overflow-hidden rounded-[22px] border border-[#dbdbdb] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#efefef] px-4 py-3">
        <div className="text-[16px] font-bold">Comentários dos posts</div>
        <div className="flex rounded-full bg-[#efefef] p-0.5 text-[12.5px] font-semibold">
          <button onClick={() => setOnly(true)} className={cn("h-8 rounded-full px-3", only ? "bg-white shadow-sm" : "text-[#737373]")}>
            Sem resposta {list ? `(${pending})` : ""}
          </button>
          <button onClick={() => setOnly(false)} className={cn("h-8 rounded-full px-3", !only ? "bg-white shadow-sm" : "text-[#737373]")}>
            Todos
          </button>
        </div>
      </div>
      {err ? <ApiError error={err} /> : null}
      {!list
        ? Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex gap-3 border-b border-[#efefef] px-4 py-3.5">
              <Skel w={54} h={72} round="lg" />
              <div className="flex flex-1 flex-col gap-2 pt-1">
                <Skel w={[260, 200, 300, 180][i]} h={12} />
                <Skel w={90} h={10} />
                <Skel w="70%" h={34} />
              </div>
            </div>
          ))
        : shown.map((c) => <CommentRow key={c.id} c={c} onDone={load} />)}
      {list && !shown.length && !err ? <p className="px-6 py-10 text-center text-[13.5px] text-[#737373]">{only ? "Todos os comentários já foram respondidos." : "Nenhum comentário ainda."}</p> : null}
    </div>
  );
}

export default function InstagramInbox() {
  const [tab, setTab] = React.useState<"direct" | "comentarios">("direct");
  return (
    <div className="pr-1">
      <div className="mb-3 flex gap-2">
        {(
          [
            ["direct", "Direct"],
            ["comentarios", "Comentários"],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={cn("h-8 rounded-full px-3.5 text-[12.5px] font-semibold transition-colors", tab === k ? "bg-foreground text-white" : "bg-card hover:text-primary")}>
            {l}
          </button>
        ))}
      </div>
      {tab === "direct" ? <Direct /> : <Comments />}
    </div>
  );
}
