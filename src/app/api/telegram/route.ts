import { db } from "@/lib/db";
import { getState } from "@/lib/settings";
import { type Feed, feedGroup, fetchChannel, isFeed, normalizeChannel, pollTelegram, setTelegramChannels, telegramChannels } from "@/lib/telegram";

export const dynamic = "force-dynamic";

const feedOf = (req: Request): Feed => {
  const f = new URL(req.url).searchParams.get("feed");
  return isFeed(f) ? f : "general";
};

/** Grupo de um feed (geral ou Mamãe & Bebê): canais do Telegram copiados e os últimos posts. ?feed=baby */
export function GET(req: Request) {
  const feed = feedOf(req);
  const group = feedGroup(feed) || null;
  const channels = telegramChannels(feed).map((u) => {
    const c = db()
      .prepare(
        `SELECT COUNT(*) total, SUM(status='sent') sent, SUM(status IN ('queued','sending')) queued
         FROM posts WHERE source_jid = ? AND dest = ? AND created_at >= datetime('now','-24 hours')`,
      )
      .get(`tg:${u}`, group?.jid || "") as { total: number; sent: number | null; queued: number | null };
    return { username: u, title: getState(`tg:title:${u}`) || u, checkedAt: getState(`tg:checked:${u}`), ...c };
  });
  const posts = group
    ? db()
        .prepare(
          `SELECT id, status, reason, source_name, created_at, sent_at, data_json FROM posts
           WHERE dest = ? AND origin IN ('telegram','whatsapp') ORDER BY id DESC LIMIT 25`,
        )
        .all(group.jid)
        .map((p) => {
          const r = p as { id: number; status: string; reason: string | null; source_name: string; created_at: string; sent_at: string | null; data_json: string };
          let title = "";
          try {
            title = JSON.parse(r.data_json).data?.titulo || "";
          } catch {
            /* ignora */
          }
          return { id: r.id, status: r.status, reason: r.reason, source: r.source_name, title, created_at: r.created_at };
        })
    : [];
  return Response.json({ feed, group, channels, posts });
}

/** Adiciona/remove canal. { add: "t.me/canal" } ou { remove: "canal" } ou { poll: true } (?feed=baby para o Mamãe & Bebê) */
export async function PATCH(req: Request) {
  const feed = feedOf(req);
  const b = (await req.json().catch(() => ({}))) as { add?: string; remove?: string; poll?: boolean };
  if (b.poll) return Response.json({ ok: true, info: await pollTelegram() });
  let list = telegramChannels(feed);
  if (b.add) {
    const u = normalizeChannel(b.add);
    if (!u) return Response.json({ error: "canal inválido" }, { status: 400 });
    try {
      const ch = await fetchChannel(u);
      if (!ch.messages.length) return Response.json({ error: "não achei posts públicos nesse canal" }, { status: 400 });
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: 400 });
    }
    list = setTelegramChannels([...list, u], feed);
  }
  if (b.remove) list = setTelegramChannels(list.filter((x) => x !== b.remove), feed);
  return Response.json({ ok: true, channels: list });
}
