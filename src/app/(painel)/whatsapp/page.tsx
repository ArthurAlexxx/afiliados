"use client";

import * as React from "react";
import { toast } from "sonner";
import { ArrowLeft, Check, CheckCheck, FileText, Lock, Mic, Pin, Search, SendHorizontal, Smile, UserRound, Users } from "lucide-react";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";

type Msg = { id: string; fromMe: boolean; ts: number; sender: string | null; senderJid: string | null; type: string; text: string; media: boolean; thumb: string | null; quoted: string | null; status: string | null; w: number | null; h: number | null };
type Chat = { jid: string; name: string; pic: string | null; group: boolean; pinned: boolean; ts: number; unread: number; last: Msg | null; role: string | null; phone?: string | null };

const TZ = "America/Sao_Paulo";
const FILTERS = [
  { key: "todas", label: "Tudo" },
  { key: "naolidas", label: "Não lidas" },
  { key: "privadas", label: "Contatos" },
  { key: "grupos", label: "Grupos" },
] as const;
const isPrivate = (jid: string) => /@(s\.whatsapp\.net|lid)$/.test(jid);
const dayKey = (ts: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(ts * 1000));
const hhmm = (ts: number) => new Date(ts * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
function listTime(ts: number) {
  if (!ts) return "";
  const today = dayKey(Date.now() / 1000);
  const k = dayKey(ts);
  if (k === today) return hhmm(ts);
  if (k === dayKey(Date.now() / 1000 - 86400)) return "Ontem";
  if (Date.now() / 1000 - ts < 6 * 86400) return new Date(ts * 1000).toLocaleDateString("pt-BR", { weekday: "long", timeZone: TZ });
  return new Date(ts * 1000).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: TZ });
}
function dayLabel(ts: number) {
  const k = dayKey(ts);
  if (k === dayKey(Date.now() / 1000)) return "Hoje";
  if (k === dayKey(Date.now() / 1000 - 86400)) return "Ontem";
  return new Date(ts * 1000).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric", timeZone: TZ });
}
const preview = (m: Msg | null) => {
  if (!m) return "";
  const icon: Record<string, string> = { image: "📷 ", video: "🎥 ", audio: "🎤 ", sticker: "💟 ", document: "📄 " };
  const base = m.text || { image: "Foto", video: "Vídeo", audio: "Áudio", sticker: "Figurinha", document: "Documento" }[m.type] || "Mensagem";
  return (icon[m.type] || "") + base;
};

function Avatar({ name, pic, group, size = 44 }: { name: string; pic: string | null; group?: boolean; size?: number }) {
  const [bad, setBad] = React.useState(false);
  const initials = name === "Contato sem nome" ? "" : name.replace(/[^\p{L} ]/gu, "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <span className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-soft text-primary" style={{ width: size, height: size, fontSize: size * 0.34 }}>
      {pic && !bad ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={pic} alt="" onError={() => setBad(true)} className="size-full object-cover" />
      ) : group ? (
        <Users style={{ width: size * 0.45, height: size * 0.45 }} />
      ) : !initials ? (
        <UserRound style={{ width: size * 0.5, height: size * 0.5 }} />
      ) : (
        <span className="font-bold">{initials}</span>
      )}
    </span>
  );
}

/** *negrito*, _itálico_, ~riscado~ e links, como no WhatsApp. */
function WaText({ text }: { text: string }) {
  const parts = text.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|https?:\/\/\S+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^\*.+\*$/.test(p) ? (
          <b key={i}>{p.slice(1, -1)}</b>
        ) : /^_.+_$/.test(p) ? (
          <i key={i}>{p.slice(1, -1)}</i>
        ) : /^~.+~$/.test(p) ? (
          <s key={i}>{p.slice(1, -1)}</s>
        ) : /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noreferrer" className="break-all text-[#027eb5] hover:underline">
            {p}
          </a>
        ) : (
          <React.Fragment key={i}>{p}</React.Fragment>
        ),
      )}
    </>
  );
}

function Ticks({ status }: { status: string | null }) {
  const s = String(status || "").toUpperCase();
  if (/READ|PLAYED/.test(s)) return <CheckCheck className="size-[15px] text-[#53bdeb]" />;
  if (/DELIVERY|DELIVERED/.test(s)) return <CheckCheck className="size-[15px] text-[#8696a0]" />;
  return <Check className="size-[15px] text-[#8696a0]" />;
}

function Media({ m }: { m: Msg }) {
  const src = `/api/whatsapp/media?id=${encodeURIComponent(m.id)}`;
  if (m.type === "image" || m.type === "sticker")
    return (
      <a href={src} target="_blank" rel="noreferrer" className={cn("mb-1 block overflow-hidden rounded-[10px]", m.type === "sticker" ? "w-36 bg-transparent" : "bg-black/5")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" loading="lazy" className={cn("max-h-[320px] w-full", m.type === "sticker" ? "object-contain" : "min-h-[120px] min-w-[220px] object-cover")} style={m.w && m.h && m.type !== "sticker" ? { aspectRatio: `${m.w}/${m.h}` } : undefined} />
      </a>
    );
  if (m.type === "video") return <video src={src} controls preload="metadata" poster={m.thumb || undefined} className="mb-1 aspect-video max-h-[320px] w-[260px] max-w-full rounded-[10px] bg-black object-contain" />;
  if (m.type === "audio")
    return (
      <div className="flex items-center gap-2 py-1">
        <Mic className="size-4 shrink-0 text-[#8696a0]" />
        <audio src={src} controls preload="none" className="h-9 w-[230px] max-w-full" />
      </div>
    );
  return (
    <a href={src} target="_blank" rel="noreferrer" className="mb-1 flex items-center gap-2 rounded-[10px] bg-black/5 px-3 py-2.5 text-[13px]">
      <FileText className="size-5 text-[#8696a0]" /> {m.text || "Documento"}
    </a>
  );
}

function Bubble({ m, group, first }: { m: Msg; group: boolean; first: boolean }) {
  const sticker = m.type === "sticker";
  return (
    <div className={cn("flex", m.fromMe ? "justify-end" : "justify-start", first ? "mt-2" : "mt-0.5")}>
      <div
        className={cn(
          "relative max-w-[min(78%,520px)] px-2 pb-1.5 pt-1.5 text-[14.2px] leading-[19px] text-[#111b21]",
          sticker ? "bg-transparent" : m.fromMe ? "bg-[#d9fdd3]" : "bg-white",
          !sticker && "rounded-[8px] shadow-[0_1px_0.5px_rgb(11_20_26/0.13)]",
          first && !sticker && (m.fromMe ? "rounded-tr-none" : "rounded-tl-none"),
        )}
      >
        {first && !sticker ? (
          <span
            className={cn("absolute top-0 size-2", m.fromMe ? "-right-2 bg-[#d9fdd3]" : "-left-2 bg-white")}
            style={{ clipPath: m.fromMe ? "polygon(0 0, 100% 0, 0 100%)" : "polygon(0 0, 100% 0, 100% 100%)" }}
          />
        ) : null}
        {group && !m.fromMe && first && m.sender ? <div className="mb-0.5 text-[12.8px] font-semibold text-primary">{m.sender}</div> : null}
        {m.quoted ? <div className="mb-1 line-clamp-3 rounded-[6px] border-l-4 border-primary bg-black/5 px-2 py-1 text-[12.8px] text-[#667781]">{m.quoted}</div> : null}
        {m.media ? <Media m={m} /> : null}
        {m.text && !(m.type === "document") ? (
          <span className="whitespace-pre-wrap break-words px-1">
            <WaText text={m.text} />
          </span>
        ) : null}
        <span className={cn("float-right ml-2 mt-1 inline-flex translate-y-1 items-center gap-0.5 text-[11px] text-[#667781]", sticker && "rounded-full bg-white/80 px-1.5")}>
          {hhmm(m.ts)}
          {m.fromMe ? <Ticks status={m.status} /> : null}
        </span>
      </div>
    </div>
  );
}

function ChatRow({ c, active, onClick }: { c: Chat; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={cn("flex w-full items-center gap-3 px-3 text-left transition-colors", active ? "bg-[#f0f2f5]" : "hover:bg-[#f5f6f6]")}>
      <Avatar name={c.name} pic={c.pic} group={c.group} size={49} />
      <div className="min-w-0 flex-1 border-b border-[#e9edef] py-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[16px] text-[#111b21]">{c.name}</span>
          <span className={cn("shrink-0 text-[12px]", c.unread ? "font-semibold text-primary" : "text-[#667781]")}>{listTime(c.ts)}</span>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1 text-[14px] text-[#667781]">
            {c.last?.fromMe ? <Ticks status={c.last.status} /> : null}
            <span className="truncate">{preview(c.last)}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            {c.pinned ? <Pin className="size-3.5 rotate-45 text-[#8696a0]" /> : null}
            {c.unread ? <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11.5px] font-bold text-white">{c.unread}</span> : null}
          </span>
        </div>
      </div>
    </button>
  );
}

function Conversation({ chat, onBack }: { chat: Chat; onBack: () => void }) {
  const [msgs, setMsgs] = React.useState<Msg[] | null>(null);
  const [pic, setPic] = React.useState<string | null>(chat.pic);
  const [text, setText] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);
  const stick = React.useRef(true);
  const canSend = isPrivate(chat.jid);

  const load = React.useCallback(async () => {
    try {
      const r = await api<{ messages: Msg[]; pic: string | null }>(`/api/whatsapp/messages?limit=80&jid=${encodeURIComponent(chat.jid)}`);
      setMsgs((old) => {
        const pending = (old || []).filter((m) => m.id.startsWith("tmp-") && !r.messages.some((x) => x.fromMe && x.text === m.text));
        return [...r.messages, ...pending];
      });
      if (r.pic) setPic(r.pic);
    } catch (e) {
      setMsgs((m) => m || []);
      toast.error((e as Error).message);
    }
  }, [chat.jid]);
  React.useEffect(() => {
    setMsgs(null);
    stick.current = true;
    load();
    const t = setInterval(load, 6000);
    return () => clearInterval(t);
  }, [load]);
  // marca como lidas o que chegou
  React.useEffect(() => {
    if (!canSend || !msgs?.length || !chat.unread) return;
    const ids = msgs.filter((m) => !m.fromMe).slice(-chat.unread).map((m) => m.id);
    if (ids.length) api("/api/whatsapp/messages", { method: "POST", json: { jid: chat.jid, action: "read", ids } }).catch(() => {});
  }, [msgs?.length, canSend, chat.jid, chat.unread]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useLayoutEffect(() => {
    if (box.current && stick.current) box.current.scrollTop = box.current.scrollHeight;
  }, [msgs]);

  async function send() {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    setText("");
    stick.current = true;
    const tmp: Msg = { id: `tmp-${Date.now()}`, fromMe: true, ts: Math.floor(Date.now() / 1000), sender: null, senderJid: null, type: "conversation", text: t, media: false, thumb: null, quoted: null, status: "PENDING", w: null, h: null };
    setMsgs((m) => [...(m || []), tmp]);
    try {
      await api("/api/whatsapp/messages", { method: "POST", json: { jid: chat.jid, text: t } });
      setTimeout(load, 1200);
    } catch (e) {
      toast.error((e as Error).message);
      setMsgs((m) => (m || []).filter((x) => x.id !== tmp.id));
      setText(t);
    } finally {
      setSending(false);
    }
  }

  let lastDay = "";
  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      <header className="flex h-[60px] shrink-0 items-center gap-3 border-b border-[#e9edef] bg-[#f0f2f5] px-3">
        <button onClick={onBack} aria-label="Voltar" className="flex size-9 items-center justify-center rounded-full text-[#54656f] hover:bg-black/5 md:hidden">
          <ArrowLeft className="size-5" />
        </button>
        <Avatar name={chat.name} pic={pic} group={chat.group} size={40} />
        <div className="min-w-0">
          <div className="truncate text-[16px] text-[#111b21]">{chat.name}</div>
          <div className="truncate text-[13px] text-[#667781]">{chat.group ? "grupo" : chat.phone ? chat.phone.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, "+55 $1 $2-$3") : chat.jid.endsWith("@lid") ? "número escondido pelo WhatsApp" : chat.jid.split("@")[0].replace(/^55(\d{2})(\d{4,5})(\d{4})$/, "+55 $1 $2-$3")}</div>
        </div>
      </header>
      <div
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        onLoadCapture={() => {
          if (box.current && stick.current) box.current.scrollTop = box.current.scrollHeight;
        }}
        onLoadedMetadataCapture={() => {
          if (box.current && stick.current) box.current.scrollTop = box.current.scrollHeight;
        }}
        className="scroll-thin min-h-0 flex-1 overflow-y-auto bg-[#efeae2] px-[4%] py-3"
        style={{ backgroundImage: "radial-gradient(rgb(0 0 0 / 0.035) 1px, transparent 1px)", backgroundSize: "18px 18px" }}
      >
        {!msgs ? (
          <div className="flex flex-col gap-2">
            {[220, 160, 280, 120, 240, 190].map((w, i) => (
              <div key={i} className={cn("flex", i % 3 === 1 ? "justify-end" : "justify-start")}>
                <Skel w={w} h={i % 2 ? 36 : 54} round="lg" />
              </div>
            ))}
          </div>
        ) : msgs.length ? (
          msgs.map((m, i) => {
            const k = dayKey(m.ts);
            const sep = k !== lastDay;
            lastDay = k;
            const prev = msgs[i - 1];
            const first = sep || !prev || prev.fromMe !== m.fromMe || (chat.group && prev.senderJid !== m.senderJid);
            return (
              <React.Fragment key={m.id}>
                {sep ? (
                  <div className="my-3 flex justify-center">
                    <span className="rounded-[7.5px] bg-white px-3 py-1.5 text-[12.5px] uppercase text-[#54656f] shadow-[0_1px_0.5px_rgb(11_20_26/0.13)]">{dayLabel(m.ts)}</span>
                  </div>
                ) : null}
                <Bubble m={m} group={chat.group} first={first} />
              </React.Fragment>
            );
          })
        ) : (
          <div className="mt-10 flex justify-center">
            <span className="rounded-[7.5px] bg-[#ffeecd] px-3 py-1.5 text-[12.5px] text-[#54656f]">Nenhuma mensagem ainda</span>
          </div>
        )}
      </div>
      {canSend ? (
        <div className="flex shrink-0 items-end gap-2 bg-[#f0f2f5] px-3 py-2.5">
          <span className="flex size-10 shrink-0 items-center justify-center text-[#54656f]">
            <Smile className="size-6" />
          </span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            rows={1}
            placeholder="Digite uma mensagem"
            className="scroll-thin max-h-32 min-h-[42px] flex-1 resize-none rounded-[8px] bg-white px-3 py-[10px] text-[15px] leading-[21px] text-[#111b21] outline-none placeholder:text-[#8696a0] [field-sizing:content]"
          />
          <button onClick={send} disabled={!text.trim() || sending} aria-label="Enviar" className="flex size-10 shrink-0 items-center justify-center rounded-full text-[#54656f] transition-colors enabled:bg-primary enabled:text-white disabled:opacity-60">
            <SendHorizontal className="size-5" />
          </button>
        </div>
      ) : (
        <div className="flex shrink-0 items-center justify-center gap-2 bg-[#f0f2f5] px-4 py-4 text-[13px] text-[#667781]">
          <Lock className="size-3.5" /> Grupos ficam só para leitura aqui. As respostas são pelas conversas privadas.
        </div>
      )}
    </div>
  );
}

export default function WhatsAppPage() {
  const [chats, setChats] = React.useState<Chat[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [q, setQ] = React.useState("");
  const [filter, setFilter] = React.useState<(typeof FILTERS)[number]["key"]>("privadas");
  const [open, setOpen] = React.useState<string | null>(null);
  const load = React.useCallback(async () => {
    try {
      const r = await api<{ chats: Chat[] }>("/api/whatsapp");
      // conversa sem nome salvo: usa o nome do perfil de quem mandou (pushName) ou o número formatado
      setChats(
        r.chats.map((c) => {
          if (!/^\d+$/.test(c.name)) return c;
          const pushed = c.last && !c.last.fromMe && c.last.sender && !/^\d+$/.test(c.last.sender) ? c.last.sender : null;
          const phone = (c.phone || (c.jid.endsWith("@s.whatsapp.net") ? c.jid.split("@")[0] : "")).replace(/^55(\d{2})(\d{4,5})(\d{4})$/, "+55 $1 $2-$3") || null;
          return { ...c, name: pushed || phone || "Contato sem nome" };
        }),
      );
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
      setChats((c) => c || []);
    }
  }, []);
  React.useEffect(() => {
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);
  const list = (chats || []).filter(
    (c) =>
      (filter === "todas" || (filter === "naolidas" && c.unread > 0) || (filter === "privadas" && !c.group) || (filter === "grupos" && c.group)) &&
      (!q || c.name.toLowerCase().includes(q.toLowerCase()) || c.jid.includes(q.replace(/\D/g, "") || "§")),
  );
  const cur = (chats || []).find((c) => c.jid === open) || null;
  const unreadPriv = (chats || []).filter((c) => !c.group && c.unread).length;

  return (
    <div className="pr-1">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[34px] font-semibold tracking-tight">
            WhatsApp <span className="text-muted-foreground">atendimento</span>
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">As conversas do nosso número. Leia e responda quem chamou no privado.</p>
        </div>
        {chats ? (
          <span className="inline-flex h-10 items-center gap-2 rounded-full bg-card px-4 text-[13px] font-semibold">
            <span className={cn("size-2 rounded-full", unreadPriv ? "bg-accent" : "bg-primary")} />
            {unreadPriv ? `${unreadPriv} ${unreadPriv === 1 ? "conversa esperando" : "conversas esperando"}` : "Tudo respondido"}
          </span>
        ) : (
          <Skel w={170} h={40} />
        )}
      </div>

      <div
        className={cn(
          "flex overflow-hidden rounded-[22px] bg-white shadow-[0_1px_3px_rgb(11_20_26/0.08)] md:h-[calc(100dvh-262px)] md:min-h-[440px] lg:h-[calc(100dvh-220px)]",
          cur && "max-md:fixed max-md:inset-0 max-md:z-50 max-md:h-dvh max-md:rounded-none",
        )}
      >
        <aside className={cn("flex w-full shrink-0 flex-col border-r border-[#e9edef] md:h-full md:w-[360px] lg:w-[400px]", cur && "hidden md:flex")}>
          <div className="shrink-0 px-3 pb-2 pt-3">
            <label className="flex h-9 items-center gap-3 rounded-[8px] bg-[#f0f2f5] px-3">
              <Search className="size-4 text-[#54656f]" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Pesquisar ou começar uma nova conversa" className="w-full bg-transparent text-[14px] text-[#111b21] outline-none placeholder:text-[#667781]" />
            </label>
            <div className="scroll-thin mt-2.5 flex gap-2 overflow-x-auto">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  onClick={() => setFilter(f.key)}
                  className={cn("h-8 shrink-0 rounded-full px-3 text-[14px] transition-colors", filter === f.key ? "bg-primary-soft font-semibold text-primary" : "bg-[#f0f2f5] text-[#54656f] hover:bg-[#e9edef]")}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <div className="scroll-thin min-h-0 flex-1 md:overflow-y-auto">
            {!chats ? (
              Array.from({ length: 9 }, (_, i) => (
                <div key={i} className="flex items-center gap-3 px-3">
                  <Skel w={49} h={49} />
                  <div className="flex flex-1 flex-col gap-2 border-b border-[#e9edef] py-3.5">
                    <div className="flex justify-between">
                      <Skel w={[140, 110, 170, 120, 150, 100, 160, 130, 115][i]} h={12} />
                      <Skel w={34} h={10} />
                    </div>
                    <Skel w={[220, 180, 200, 160, 230, 190, 170, 210, 150][i]} h={10} />
                  </div>
                </div>
              ))
            ) : list.length ? (
              list.map((c) => <ChatRow key={c.jid} c={c} active={c.jid === open} onClick={() => setOpen(c.jid)} />)
            ) : (
              <p className="px-6 py-10 text-center text-[13.5px] text-[#667781]">{err ? `Não consegui ler as conversas: ${err}` : "Nenhuma conversa aqui."}</p>
            )}
          </div>
        </aside>
        {cur ? (
          <Conversation key={cur.jid} chat={cur} onBack={() => setOpen(null)} />
        ) : (
          <div className="hidden flex-1 flex-col items-center justify-center gap-3 border-b-[6px] border-primary bg-[#f0f2f5] px-8 text-center md:flex">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/2r-tag.png" alt="" className="h-14 w-auto opacity-90" />
            <h2 className="mt-2 text-[28px] font-light text-[#41525d]">Atendimento Achadinhos 2R</h2>
            <p className="max-w-md text-[14px] text-[#667781]">Escolha uma conversa à esquerda para ler e responder. As mensagens saem pelo nosso número, como se fossem do celular.</p>
            <p className="mt-6 flex items-center gap-1.5 text-[13px] text-[#8696a0]">
              <Lock className="size-3.5" /> Responder grupo fica desligado aqui
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

