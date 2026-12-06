"use client";

import * as React from "react";
import { toast } from "sonner";

/**
 * Contador de mensagens no privado (WhatsApp e Instagram) para a barra lateral e o sino.
 * WhatsApp: soma o "unread" das conversas com pessoas (grupos ficam de fora).
 * Instagram: a Meta não manda contagem de não lidas, então conta as conversas cuja última
 * mensagem é da pessoa e chegou depois da última vez que abrimos aquela conversa no painel.
 */
export type UnreadChat = { key: string; app: "whatsapp" | "instagram"; name: string; text: string; count: number; ts: number };
type Ctx = { wa: number; ig: number; total: number; chats: UnreadChat[]; markIgSeen: (thread: string, ts: number) => void; refresh: () => void };

const UnreadCtx = React.createContext<Ctx>({ wa: 0, ig: 0, total: 0, chats: [], markIgSeen: () => {}, refresh: () => {} });
export const useUnread = () => React.useContext(UnreadCtx);

const SEEN_KEY = "ig-seen";
const readSeen = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) || "{}");
  } catch {
    return {};
  }
};
const tsOf = (v: unknown) => {
  if (typeof v === "number") return v > 1e12 ? Math.round(v / 1000) : v;
  if (typeof v === "string") return /^\d+$/.test(v) ? Number(v) : Math.round(new Date(v).getTime() / 1000) || 0;
  return 0;
};
const quiet = async <T,>(url: string): Promise<T | null> => {
  try {
    const r = await fetch(url);
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
};

type WaRow = { jid: string; name: string; group: boolean; unread: number; ts: number; last: { text?: string; fromMe?: boolean; sender?: string | null } | null };
type IgRow = { id: string; username?: string; name?: string; updated_at?: string; last?: { text?: string; ts?: string | number; fromMe?: boolean } | null };

function notify(c: UnreadChat) {
  const title = `${c.app === "whatsapp" ? "WhatsApp" : "Instagram"} · ${c.name}`;
  toast(title, {
    id: `msg-${c.key}`,
    description: c.text || "Nova mensagem",
    action: { label: "Abrir", onClick: () => (window.location.href = `/atendimento?aba=${c.app}`) },
  });
  if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState !== "visible") {
    try {
      const n = new Notification(title, { body: c.text || "Nova mensagem", icon: "/icon.png", tag: c.key });
      n.onclick = () => {
        window.focus();
        window.location.href = `/atendimento?aba=${c.app}`;
      };
    } catch {
      /* navegador sem suporte */
    }
  }
}

export function UnreadProvider({ children }: { children: React.ReactNode }) {
  const [chats, setChats] = React.useState<UnreadChat[]>([]);
  const prev = React.useRef<Map<string, number> | null>(null);
  const seenTick = React.useRef(0);

  const load = React.useCallback(async () => {
    // Instagram Direct fica de fora por enquanto (só WhatsApp)
    const [wa, ig] = await Promise.all([quiet<{ chats: WaRow[] }>("/api/whatsapp"), Promise.resolve(null as { threads: IgRow[] } | null)]);
    const seen = readSeen();
    const rows: UnreadChat[] = [];
    for (const c of wa?.chats || [])
      if (!c.group && c.unread > 0)
        rows.push({ key: `wa:${c.jid}`, app: "whatsapp", name: /^\d+$/.test(c.name) ? c.last?.sender && !/^\d+$/.test(c.last.sender) ? c.last.sender : "Contato" : c.name, text: c.last?.text || "", count: c.unread, ts: c.ts });
    for (const t of ig?.threads || []) {
      const ts = tsOf(t.last?.ts ?? t.updated_at);
      if (t.last && !t.last.fromMe && ts > (seen[t.id] || 0)) rows.push({ key: `ig:${t.id}`, app: "instagram", name: t.username ? `@${t.username}` : t.name || "Instagram", text: t.last.text || "", count: 1, ts });
    }
    rows.sort((a, b) => b.ts - a.ts);
    // avisa só o que chegou depois da primeira leitura (abrir o painel não dispara aviso de tudo)
    const now = new Map(rows.map((r) => [r.key, r.ts * 1000 + r.count]));
    if (prev.current) for (const r of rows) if ((prev.current.get(r.key) || 0) < (now.get(r.key) || 0)) notify(r);
    prev.current = now;
    setChats(rows);
  }, []);

  React.useEffect(() => {
    load();
    const t = setInterval(load, 20000);
    const vis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [load]);

  const markIgSeen = React.useCallback((thread: string, ts: number) => {
    const s = readSeen();
    if ((s[thread] || 0) >= ts) return;
    s[thread] = ts;
    localStorage.setItem(SEEN_KEY, JSON.stringify(s));
    seenTick.current++;
    setChats((c) => c.filter((x) => x.key !== `ig:${thread}`));
  }, []);

  const wa = chats.filter((c) => c.app === "whatsapp").reduce((s, c) => s + c.count, 0);
  const ig = chats.filter((c) => c.app === "instagram").length;
  const value = React.useMemo(() => ({ wa, ig, total: wa + ig, chats, markIgSeen, refresh: load }), [wa, ig, chats, markIgSeen, load]);
  return <UnreadCtx.Provider value={value}>{children}</UnreadCtx.Provider>;
}

/** Bolinha com o número, por cima de um ícone. */
export function CountBadge({ n, className }: { n: number; className?: string }) {
  if (!n) return null;
  return (
    <span className={"pointer-events-none absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#25d366] px-1 text-[10px] font-bold text-white ring-2 ring-card " + (className || "")}>
      {n > 99 ? "99+" : n}
    </span>
  );
}
