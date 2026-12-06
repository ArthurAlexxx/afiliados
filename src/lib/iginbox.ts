import { db } from "./db.ts";
import { graph, ig, igAccount } from "./instagram.ts";

/**
 * Atendimento do Instagram no painel: DMs e comentários dos nossos posts (Graph API, conta conectada).
 * DMs exigem que a conta libere "Permitir acesso às mensagens" no app do Instagram
 * (Configurações > Mensagens e respostas ao story > Controles de mensagens > Ferramentas conectadas).
 */

function acc() {
  const a = igAccount();
  if (!a) throw new Error("Instagram não conectado");
  return a;
}

const q = (o: Record<string, string>) => new URLSearchParams(o).toString();

type Msg = { id: string; message?: string; created_time: string; from?: { id: string; username?: string }; attachments?: { data?: { image_data?: { url: string }; video_data?: { url: string }; file_url?: string }[] } };

function toMsg(m: Msg, me: string) {
  const att = m.attachments?.data?.[0];
  const media = att?.image_data?.url || att?.video_data?.url || att?.file_url || null;
  return {
    id: m.id,
    text: m.message || "",
    ts: m.created_time,
    fromMe: m.from?.id === me,
    media_url: media,
    type: att?.video_data ? "video" : att?.image_data ? "image" : media ? "file" : "text",
  };
}

export async function listThreads() {
  const a = acc();
  const r = (await ig(
    `${graph()}/${a.userId}/conversations?${q({
      platform: "instagram",
      fields: "id,updated_time,participants,messages.limit(1){id,message,created_time,from,attachments}",
      limit: "50",
      access_token: a.token,
    })}`,
  )) as { data?: { id: string; updated_time: string; participants?: { data: { id: string; username?: string; name?: string }[] }; messages?: { data: Msg[] } }[] };
  return (r.data || []).map((c) => {
    const other = c.participants?.data.find((p) => p.id !== a.userId);
    const last = c.messages?.data?.[0];
    return {
      id: c.id,
      kind: "dm" as const,
      user_id: other?.id ?? null,
      username: other?.username ?? null,
      name: other?.name ?? null,
      pic: null, // a API de conversas não devolve a foto
      updated_at: c.updated_time,
      last: last ? { text: last.message || (last.attachments ? "[mídia]" : ""), ts: last.created_time, fromMe: last.from?.id === a.userId } : null,
      unread: null, // a API não informa lidas/não lidas
    };
  });
}

export async function listMessages(thread: string) {
  const a = acc();
  const r = (await ig(`${graph()}/${encodeURIComponent(thread)}?${q({ fields: "messages.limit(50){id,message,created_time,from,attachments}", access_token: a.token })}`)) as {
    messages?: { data: Msg[] };
  };
  return (r.messages?.data || []).map((m) => toMsg(m, a.userId)).reverse();
}

/** Responde uma conversa. Só funciona até 24 h depois da última mensagem da pessoa (regra da Meta). */
export async function sendDm(thread: string, text: string) {
  const a = acc();
  if (!text.trim()) throw new Error("mensagem vazia");
  const r = (await ig(`${graph()}/${encodeURIComponent(thread)}?${q({ fields: "participants", access_token: a.token })}`)) as { participants?: { data: { id: string }[] } };
  const to = r.participants?.data.find((p) => p.id !== a.userId)?.id;
  if (!to) throw new Error("não achei o destinatário da conversa");
  return ig(`${graph()}/${a.userId}/messages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ recipient: { id: to }, message: { text: text.slice(0, 1000) }, access_token: a.token }),
  });
}

type Comment = { id: string; text: string; username?: string; timestamp: string; from?: { id: string; username: string }; replies?: { data: { id: string; username?: string; text: string; timestamp: string }[] } };

/** Comentários dos últimos posts (25 posts, até 50 comentários cada). */
export async function listComments() {
  const a = acc();
  const media = (await ig(`${graph()}/${a.userId}/media?${q({ fields: "id,permalink,thumbnail_url,media_url,media_type,timestamp,comments_count", limit: "25", access_token: a.token })}`)) as {
    data?: { id: string; permalink: string; thumbnail_url?: string; media_url?: string; media_type: string; comments_count?: number }[];
  };
  const privateSent = new Set(
    (db().prepare("SELECT value FROM settings WHERE key LIKE 'igPrivateReply:%'").all() as { value: string }[]).map((r) => r.value),
  );
  const auto = new Map(
    (db().prepare("SELECT comment_id, status, reason FROM ig_autodm").all() as { comment_id: string; status: string; reason: string | null }[]).map((r) => [r.comment_id, r]),
  );
  const out = [];
  for (const m of media.data || []) {
    if (!m.comments_count) continue;
    const c = (await ig(`${graph()}/${m.id}/comments?${q({ fields: "id,text,username,timestamp,from,replies{id,username,text,timestamp}", limit: "50", access_token: a.token })}`)) as { data?: Comment[] };
    for (const x of c.data || []) {
      const username = x.username || x.from?.username || null;
      if (username && username === a.username) continue; // nosso próprio comentário (ex.: o fixado)
      const ours = x.replies?.data.filter((r) => r.username === a.username) || [];
      out.push({
        id: x.id,
        post_id: m.id,
        permalink: m.permalink,
        thumb_url: m.thumbnail_url || (m.media_type === "IMAGE" ? m.media_url : null) || null,
        username,
        text: x.text,
        ts: x.timestamp,
        replied: ours.length > 0,
        replies: (x.replies?.data || []).map((r) => ({ id: r.id, username: r.username ?? null, text: r.text, ts: r.timestamp, fromMe: r.username === a.username })),
        dm_sent: privateSent.has(x.id),
        /** DM automática: sent | skipped | dup | failed (null = ainda não avaliado) */
        auto_reply: auto.get(x.id)?.status ?? null,
        auto_reason: auto.get(x.id)?.reason ?? null,
      });
    }
  }
  return out.sort((x, y) => (x.ts < y.ts ? 1 : -1));
}

export async function replyComment(id: string, text: string) {
  const a = acc();
  if (!text.trim()) throw new Error("resposta vazia");
  return ig(`${graph()}/${encodeURIComponent(id)}/replies`, { method: "POST", body: new URLSearchParams({ message: text.slice(0, 2200), access_token: a.token }) });
}

/** Resposta privada (direct) para quem comentou: 1 por comentário, até 7 dias depois do comentário. */
export async function privateReply(id: string, text: string) {
  const a = acc();
  if (!text.trim()) throw new Error("mensagem vazia");
  const r = await ig(`${graph()}/${a.userId}/messages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ recipient: { comment_id: id }, message: { text: text.slice(0, 1000) }, access_token: a.token }),
  });
  db().prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(`igPrivateReply:${id}`, id);
  return r;
}
