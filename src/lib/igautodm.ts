import { trackClaude } from "./costs.ts";
import { db, log } from "./db.ts";
import { graph, ig, igAccount, igConfig } from "./instagram.ts";
import { getSettings, getState, setState } from "./settings.ts";

/**
 * DM automática para quem comenta com interesse nos nossos posts.
 *
 * A cada 2 minutos o robô olha os posts dos últimos 7 dias (a Meta só deixa responder no privado
 * até 7 dias depois do comentário) e, para cada comentário novo:
 *  - palavra-chave (GRUPO, EU QUERO, SAIBA MAIS…) → manda a DM;
 *  - só emoji de carinho (😍❤️🔥👏…) → manda a DM;
 *  - qualquer outro texto → a IA decide se é elogio/interesse ("amei", "que lindo", "preciso disso")
 *    ou não (reclamação, spam, crítica). Sem chave da IA, só palavra e emoji.
 * Regras: 1 DM por comentário (limite da Meta), 1 DM por pessoa por post, e ninguém recebe
 * mais de 1 DM automática a cada 24 h. Sem link configurado o robô não manda nada.
 */

const EVERY_MS = 2 * 60_000;
const WINDOW_MS = 7 * 86400_000 - 3600_000; // margem de 1 h antes do limite de 7 dias
const LOVE = /^[\s\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}!.?]+$/u;
const BAD_EMOJI = /[😡🤬👎😒🙄🤮💩😤😠]/u;

export function norm(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Decide sem IA: "palavra", "emoji" ou null (precisa da IA). */
export function quickMatch(text: string, keywords: string[]): "palavra" | "emoji" | null {
  const t = ` ${norm(text).replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ")} `;
  for (const k of keywords) {
    const kk = norm(k).replace(/[^A-Z0-9 ]/g, " ").trim();
    if (kk && t.includes(` ${kk} `)) return "palavra";
  }
  const raw = text.trim();
  if (raw && LOVE.test(raw) && /\p{Extended_Pictographic}/u.test(raw) && !BAD_EMOJI.test(raw)) return "emoji";
  return null;
}

type C = { id: string; text: string; username: string | null; user_id: string | null; ts: string; media_id: string; permalink: string | null };

/** Pergunta à IA, em lote, quais comentários mostram que a pessoa gostou ou tem interesse. */
async function classify(items: C[]): Promise<Set<string>> {
  const key = getSettings().anthropicApiKey;
  if (!key || !items.length) return new Set();
  const prompt = `Você modera os comentários do Instagram @achadinhos2r (achadinhos e ofertas para mamãe e bebê).
Para cada comentário, diga se vale mandar uma DM com o link do nosso grupo de ofertas.
Responda "sim" quando a pessoa gostou, elogiou, se interessou, perguntou preço/onde comprar/link, marcou uma amiga para ver, ou se identificou com o vídeo (ex.: "amei", "que lindo", "preciso disso", "muito bom", "kkkk verdade", "@fulana olha isso").
Responda "nao" para reclamação, crítica, ofensa, spam, propaganda de outra loja, pedido para parar, ou texto sem relação.

Comentários:
${items.map((c, i) => `${i + 1}. ${JSON.stringify(c.text.slice(0, 300))}`).join("\n")}

Responda APENAS um JSON: [{"n": 1, "dm": "sim"}, ...]`;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: process.env.IG_DM_AI_MODEL || "claude-haiku-5-5", max_tokens: 1000, messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(45000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = (await res.json()) as { content?: { type: string; text?: string }[] };
    trackClaude("instagram-dm", j);
    const text = j.content?.find((c) => c.type === "text")?.text || "";
    const arr = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1)) as { n: number; dm: string }[];
    return new Set(arr.filter((x) => norm(String(x.dm)) === "SIM").map((x) => items[x.n - 1]?.id).filter(Boolean) as string[]);
  } catch (e) {
    log("warn", `Instagram DM automática: IA não respondeu (${(e as Error).message}); fica só palavra e emoji`);
    throw e;
  }
}

function record(c: C, status: string, reason: string | null, error: string | null = null, publicReply: string | null = null) {
  db()
    .prepare(
      `INSERT INTO ig_autodm (comment_id, media_id, permalink, user_id, username, text, reason, status, error, public_reply, commented_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(comment_id) DO UPDATE SET status = excluded.status, reason = excluded.reason, error = excluded.error, public_reply = excluded.public_reply`,
    )
    .run(c.id, c.media_id, c.permalink, c.user_id, c.username, c.text, reason, status, error, publicReply, c.ts);
}

export function dmMessage(username: string | null) {
  const cfg = igConfig();
  return cfg.dmText.replaceAll("{link}", cfg.groupLink).replaceAll("{nome}", username ? `@${username}` : "").replace(/\s+([,!])/g, "$1");
}

let running = false;

/** Chamado pelo igTick (a cada 15 s); trabalha no máximo a cada 2 min. */
export async function autoDmTick(force = false) {
  const cfg = igConfig();
  const acc = igAccount();
  if (!cfg.autoDm || !acc || running) return { ok: false, skipped: "desligado ou sem conta" };
  if (!cfg.groupLink.trim()) return { ok: false, skipped: "sem link configurado" };
  const last = Number(getState("igAutoDmAt") || 0);
  if (!force && Date.now() - last < EVERY_MS) return { ok: true, skipped: "cedo" };
  running = true;
  setState("igAutoDmAt", String(Date.now()));
  try {
    const q = (o: Record<string, string>) => new URLSearchParams({ ...o, access_token: acc.token }).toString();
    const media = (await ig(`${graph()}/${acc.userId}/media?${q({ fields: "id,permalink,timestamp,comments_count", limit: "20" })}`)) as {
      data?: { id: string; permalink: string; timestamp: string; comments_count?: number }[];
    };
    const counts = JSON.parse(getState("igAutoDmCounts") || "{}") as Record<string, number>;
    const fresh: C[] = [];
    const seen = db().prepare("SELECT 1 FROM ig_autodm WHERE comment_id = ?");
    for (const m of media.data || []) {
      if (!m.comments_count || (!force && counts[m.id] === m.comments_count)) continue;
      // posts muito antigos só têm comentários fora da janela de 7 dias? Ainda pode haver comentários novos; a janela é por comentário.
      const r = (await ig(`${graph()}/${m.id}/comments?${q({ fields: "id,text,username,timestamp,from", limit: "100" })}`)) as {
        data?: { id: string; text: string; username?: string; timestamp: string; from?: { id: string; username: string } }[];
      };
      for (const x of r.data || []) {
        const username = x.username || x.from?.username || null;
        if (username === acc.username) continue;
        if (Date.now() - Date.parse(x.timestamp) > WINDOW_MS) continue;
        if (seen.get(x.id)) continue;
        fresh.push({ id: x.id, text: x.text || "", username, user_id: x.from?.id ?? null, ts: x.timestamp, media_id: m.id, permalink: m.permalink });
      }
      counts[m.id] = m.comments_count;
    }
    if (!fresh.length) {
      setState("igAutoDmCounts", JSON.stringify(counts));
      return { ok: true, sent: 0 };
    }

    const keywords = [cfg.keyword, ...cfg.dmKeywords].filter(Boolean);
    const reason = new Map<string, string>();
    const ask: C[] = [];
    for (const c of fresh) {
      const m = quickMatch(c.text, keywords);
      if (m) reason.set(c.id, m);
      else if (cfg.dmUseAi && c.text.trim()) ask.push(c);
    }
    if (ask.length) {
      try {
        for (let i = 0; i < ask.length; i += 40) for (const id of await classify(ask.slice(i, i + 40))) reason.set(id, "ia");
      } catch {
        // IA falhou: não marca esses comentários como vistos, tenta de novo na próxima rodada
        for (const c of ask) {
          fresh.splice(fresh.indexOf(c), 1);
          delete counts[c.media_id];
        }
      }
    }

    let sent = 0;
    for (const c of fresh.sort((a, b) => (a.ts < b.ts ? -1 : 1))) {
      const why = reason.get(c.id);
      if (!why) {
        record(c, "skipped", "ignorado");
        continue;
      }
      const dupPost = c.username && db().prepare("SELECT 1 FROM ig_autodm WHERE username = ? AND media_id = ? AND status = 'sent'").get(c.username, c.media_id);
      const dupDay =
        c.username && db().prepare("SELECT 1 FROM ig_autodm WHERE username = ? AND status = 'sent' AND created_at > datetime('now', '-1 day')").get(c.username);
      if (dupPost || dupDay) {
        record(c, "dup", why);
        continue;
      }
      try {
        await ig(`${graph()}/${acc.userId}/messages`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ recipient: { comment_id: c.id }, message: { text: dmMessage(c.username).slice(0, 1000) }, access_token: acc.token }),
        });
        db().prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(`igPrivateReply:${c.id}`, c.id);
        let pub: string | null = null;
        if (cfg.publicReply && cfg.publicReplyTexts.length) {
          pub = cfg.publicReplyTexts[Math.floor(Math.random() * cfg.publicReplyTexts.length)];
          await ig(`${graph()}/${encodeURIComponent(c.id)}/replies`, { method: "POST", body: new URLSearchParams({ message: pub, access_token: acc.token }) }).catch(() => {
            pub = null;
          });
        }
        record(c, "sent", why, null, pub);
        sent++;
      } catch (e) {
        record(c, "failed", why, (e as Error).message);
        log("warn", `Instagram DM automática para @${c.username}: ${(e as Error).message}`);
      }
    }
    setState("igAutoDmCounts", JSON.stringify(counts));
    if (sent) log("info", `Instagram: ${sent} DM(s) automática(s) enviada(s)`);
    return { ok: true, sent, checked: fresh.length };
  } finally {
    running = false;
  }
}

/** Histórico para o painel. */
export function listAutoDm(limit = 100) {
  return db().prepare("SELECT * FROM ig_autodm ORDER BY created_at DESC LIMIT ?").all(Math.min(limit, 500));
}

export function autoDmStats() {
  const rows = db()
    .prepare("SELECT status, COUNT(*) AS n FROM ig_autodm WHERE created_at > datetime('now', '-7 day') GROUP BY status")
    .all() as { status: string; n: number }[];
  const last = db().prepare("SELECT username, created_at FROM ig_autodm WHERE status = 'sent' ORDER BY created_at DESC LIMIT 1").get() as
    | { username: string; created_at: string }
    | undefined;
  return { last7d: Object.fromEntries(rows.map((r) => [r.status, r.n])), lastSent: last ?? null, checkedAt: Number(getState("igAutoDmAt") || 0) || null };
}

/** Retenta um comentário que falhou (ex.: link estava vazio). */
export function retryAutoDm(commentId: string) {
  db().prepare("DELETE FROM ig_autodm WHERE comment_id = ? AND status IN ('failed','skipped')").run(commentId);
  setState("igAutoDmCounts", "{}");
}

/**
 * Respostas aos stories (Arthur, 06/dez): o story pede "Responde GRUPO"; a resposta chega como DM.
 * A cada 2 min o robô olha as últimas conversas e, quando a última mensagem é da pessoa, tem uma das
 * palavras-chave (GRUPO, QUERO, LINK…) e chegou depois de os stories serem ligados, manda o link do grupo.
 * Uma resposta por mensagem e no máximo 1 por pessoa a cada 24 h (a Meta só deixa responder em até 24 h).
 */
export async function storyReplyTick(force = false) {
  const { storiesOn } = await import("./stories.ts");
  const cfg = igConfig();
  const acc = igAccount();
  if (!storiesOn() || !cfg.autoDm || !acc || !cfg.groupLink.trim()) return { ok: false, skipped: "desligado" };
  const last = Number(getState("igStoryReplyAt") || 0);
  if (!force && Date.now() - last < EVERY_MS) return { ok: true, skipped: "cedo" };
  setState("igStoryReplyAt", String(Date.now()));
  const since = Math.max(Date.parse(getState("storiesStartAt") || "") || 0, Date.now() - 23 * 3600_000);
  type M = { id: string; message?: string; created_time: string; from?: { id: string; username?: string }; story?: unknown };
  let r: { data?: { id: string; messages?: { data: M[] } }[] };
  const url = (f: string) =>
    `${graph()}/${acc.userId}/conversations?${new URLSearchParams({ platform: "instagram", fields: `id,updated_time,messages.limit(1){${f}}`, limit: "30", access_token: acc.token })}`;
  try {
    r = (await ig(url("id,message,created_time,from,story"))) as typeof r;
  } catch {
    r = (await ig(url("id,message,created_time,from"))) as typeof r;
  }
  const keywords = [cfg.keyword, ...cfg.dmKeywords].filter(Boolean);
  let sent = 0;
  for (const c of r.data || []) {
    const m = c.messages?.data?.[0];
    if (!m?.from?.id || m.from.id === acc.userId || !m.message) continue;
    if (Date.parse(m.created_time) < since) continue;
    const key = `dm:${m.id}`;
    if (db().prepare("SELECT 1 FROM ig_autodm WHERE comment_id = ?").get(key)) continue;
    const row: C = { id: key, text: m.message, username: m.from.username || null, user_id: m.from.id, ts: m.created_time, media_id: m.story ? "story" : "dm", permalink: null };
    if (quickMatch(m.message, keywords) !== "palavra") {
      record(row, "skipped", "ignorado");
      continue;
    }
    const dup = db()
      .prepare("SELECT 1 FROM ig_autodm WHERE (user_id = ? OR (username IS NOT NULL AND username = ?)) AND status = 'sent' AND media_id IN ('story','dm') AND created_at > datetime('now', '-1 day')")
      .get(m.from.id, row.username);
    if (dup) {
      record(row, "dup", "palavra");
      continue;
    }
    try {
      await ig(`${graph()}/${acc.userId}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ recipient: { id: m.from.id }, message: { text: dmMessage(row.username).slice(0, 1000) }, access_token: acc.token }),
      });
      record(row, "sent", "palavra");
      sent++;
    } catch (e) {
      record(row, "failed", "palavra", (e as Error).message);
      log("warn", `Instagram resposta de story para @${row.username}: ${(e as Error).message}`);
    }
  }
  if (sent) log("info", `Instagram: ${sent} link(s) do grupo mandados para quem respondeu GRUPO no direct`);
  return { ok: true, sent };
}
