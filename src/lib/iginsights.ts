import { db } from "./db.ts";
import { graph, ig, igAccount } from "./instagram.ts";
import { getState, setState } from "./settings.ts";

/**
 * Resultados do Instagram para a tela /instagram/resultados.
 *
 * Junta, numa resposta só: perfil (seguidores, posts), insights da conta no período (views, alcance,
 * interações, seguiu/deixou de seguir, toques no link), série diária de alcance e seguidores, cada post
 * com os insights dele, os comentários recentes com o que a DM automática fez em cada um, e o público
 * (idade, gênero, cidade) quando a Meta libera (a partir de 100 seguidores).
 *
 * Cada métrica é pedida de forma que uma recusa da Meta (permissão, conta pequena, métrica nova)
 * não derruba o resto: o motivo vai em `errors` e a tela mostra "sem dado".
 * A resposta fica guardada 10 min por período; ?force=1 busca de novo.
 */

const TTL = 10 * 60_000;
const SP = "America/Sao_Paulo";

type Q = Record<string, string>;
type InsightRow = { name: string; period?: string; values?: { value: number | Record<string, number>; end_time?: string }[]; total_value?: { value?: number; breakdowns?: { results?: { dimension_values: string[]; value: number }[] }[] } };

const dayKey = (d: Date | string | number) => new Intl.DateTimeFormat("en-CA", { timeZone: SP }).format(new Date(d));

/** Até `n` promessas ao mesmo tempo, para não estourar o limite da Meta. */
async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    }),
  );
  return out;
}

/* ---------------- histórico de seguidores (nosso, 1 foto por hora) ---------------- */

type Hist = Record<string, number>;
function readHist(): Hist {
  try {
    return JSON.parse(getState("igFollowersHist") || "{}") as Hist;
  } catch {
    return {};
  }
}

function saveFollowers(n: number) {
  const h = readHist();
  h[dayKey(Date.now())] = n;
  const keys = Object.keys(h).sort().slice(-400);
  setState("igFollowersHist", JSON.stringify(Object.fromEntries(keys.map((k) => [k, h[k]]))));
}

/** Chamado pelo igTick: guarda o número de seguidores do dia (no máximo 1 vez por hora). */
export async function snapshotFollowers() {
  const acc = igAccount();
  if (!acc) return;
  if (Date.now() - Number(getState("igFollowersAt") || 0) < 3600_000) return;
  setState("igFollowersAt", String(Date.now()));
  const p = (await ig(`${graph()}/${acc.userId}?${new URLSearchParams({ fields: "followers_count", access_token: acc.token })}`)) as { followers_count?: number };
  if (typeof p.followers_count === "number") saveFollowers(p.followers_count);
}

/* ---------------- leitura ---------------- */

export type Period = 1 | 7 | 30;

const ACCOUNT_TOTALS = ["views", "reach", "accounts_engaged", "total_interactions", "likes", "comments", "shares", "saves", "replies", "profile_links_taps"];
const REELS_METRICS = ["views", "reach", "likes", "comments", "shares", "saved", "total_interactions", "ig_reels_avg_watch_time", "ig_reels_video_view_total_time"];
const FEED_METRICS = ["views", "reach", "likes", "comments", "shares", "saved", "total_interactions", "profile_visits", "follows"];

export async function igInsights(period: Period = 7, force = false) {
  const cacheKey = `igInsights:${period}`;
  if (!force) {
    try {
      const c = JSON.parse(getState(cacheKey) || "null") as { at: number } | null;
      if (c && Date.now() - c.at < TTL) return c;
    } catch {
      /* busca de novo */
    }
  }
  const acc = igAccount();
  if (!acc) return { ok: false, error: "Instagram não conectado" };

  const errors: Record<string, string> = {};
  const get = (path: string, q: Q) => ig(`${graph()}/${path}?${new URLSearchParams({ ...q, access_token: acc.token })}`);

  // janela do período: de meia-noite (SP) de N dias atrás até agora
  const until = Math.floor(Date.now() / 1000);
  const startDay = new Date(`${dayKey(Date.now() - (period - 1) * 86400_000)}T00:00:00-03:00`);
  const since = Math.floor(startDay.getTime() / 1000);

  /* perfil */
  let profile: Record<string, unknown> = {};
  try {
    profile = await get(acc.userId, { fields: "username,name,biography,profile_picture_url,followers_count,follows_count,media_count,website" });
    if (typeof profile.followers_count === "number") saveFollowers(profile.followers_count);
  } catch (e) {
    errors.profile = (e as Error).message;
  }

  /* totais da conta no período: tenta tudo junto; se a Meta recusar, um por um para saber qual */
  const totals: Record<string, number | null> = Object.fromEntries(ACCOUNT_TOTALS.map((m) => [m, null]));
  const readTotals = (rows: InsightRow[]) => {
    for (const r of rows) totals[r.name] = r.total_value?.value ?? null;
  };
  try {
    const r = (await get(`${acc.userId}/insights`, { metric: ACCOUNT_TOTALS.join(","), metric_type: "total_value", period: "day", since: String(since), until: String(until) })) as { data?: InsightRow[] };
    readTotals(r.data || []);
  } catch {
    await pool(ACCOUNT_TOTALS, 4, async (m) => {
      try {
        const r = (await get(`${acc.userId}/insights`, { metric: m, metric_type: "total_value", period: "day", since: String(since), until: String(until) })) as { data?: InsightRow[] };
        readTotals(r.data || []);
      } catch (e) {
        errors[`conta.${m}`] = (e as Error).message;
      }
    });
  }

  /* seguiu x deixou de seguir */
  let follows: { follows: number | null; unfollows: number | null } = { follows: null, unfollows: null };
  try {
    const r = (await get(`${acc.userId}/insights`, { metric: "follows_and_unfollows", metric_type: "total_value", period: "day", breakdown: "follow_type", since: String(since), until: String(until) })) as { data?: InsightRow[] };
    const res = r.data?.[0]?.total_value?.breakdowns?.[0]?.results || [];
    const pick = (k: string) => res.find((x) => x.dimension_values[0] === k)?.value ?? 0;
    follows = { follows: pick("FOLLOWER"), unfollows: pick("NON_FOLLOWER") };
  } catch (e) {
    errors["conta.follows_and_unfollows"] = (e as Error).message;
  }

  /* série diária (sempre 30 dias, para o gráfico): alcance e novos seguidores */
  const series: Record<string, { reach?: number; newFollowers?: number; followers?: number }> = {};
  const since30 = Math.floor(new Date(`${dayKey(Date.now() - 29 * 86400_000)}T00:00:00-03:00`).getTime() / 1000);
  for (const m of ["reach", "follower_count"]) {
    try {
      const r = (await get(`${acc.userId}/insights`, { metric: m, period: "day", since: String(since30), until: String(until) })) as { data?: InsightRow[] };
      for (const v of r.data?.[0]?.values || []) {
        if (!v.end_time || typeof v.value !== "number") continue;
        // end_time marca o fim do dia (meia-noite UTC-7 da Meta); o dia é o anterior
        const k = dayKey(new Date(v.end_time).getTime() - 12 * 3600_000);
        (series[k] ||= {})[m === "reach" ? "reach" : "newFollowers"] = v.value;
      }
    } catch (e) {
      errors[`serie.${m}`] = (e as Error).message;
    }
  }
  for (const [k, n] of Object.entries(readHist())) (series[k] ||= {}).followers = n;
  const days = Array.from({ length: 30 }, (_, i) => dayKey(Date.now() - (29 - i) * 86400_000)).map((d) => ({ day: d, ...series[d] }));

  /* posts + insights de cada um */
  type Media = {
    id: string;
    caption?: string;
    media_type: string;
    media_product_type?: string;
    permalink?: string;
    thumbnail_url?: string;
    media_url?: string;
    timestamp: string;
    like_count?: number;
    comments_count?: number;
  };
  let list: Media[] = [];
  try {
    const r = (await get(`${acc.userId}/media`, {
      fields: "id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count",
      limit: "30",
    })) as { data?: Media[] };
    list = r.data || [];
  } catch (e) {
    errors.media = (e as Error).message;
  }

  const dmRows = db()
    .prepare("SELECT comment_id, media_id, username, text, reason, status, error, public_reply, commented_at, created_at FROM ig_autodm ORDER BY COALESCE(commented_at, created_at) DESC LIMIT 1000")
    .all() as { comment_id: string; media_id: string; username: string | null; text: string; reason: string | null; status: string; error: string | null; public_reply: string | null; commented_at: string | null; created_at: string }[];
  const dmByComment = new Map(dmRows.map((r) => [r.comment_id, r]));
  const dmByMedia = new Map<string, { sent: number; total: number }>();
  for (const r of dmRows) {
    const x = dmByMedia.get(r.media_id) || { sent: 0, total: 0 };
    x.total++;
    if (r.status === "sent") x.sent++;
    dmByMedia.set(r.media_id, x);
  }

  // títulos dos vídeos que o painel publicou (mais legível que a legenda)
  const titles = new Map(
    (db().prepare("SELECT p.media_id AS mid, v.title FROM ig_posts p JOIN ig_videos v ON v.id = p.video_id WHERE p.media_id IS NOT NULL").all() as { mid: string; title: string }[]).map((r) => [r.mid, r.title]),
  );

  const media = await pool(list, 4, async (m) => {
    const isReel = m.media_product_type === "REELS" || m.media_type === "VIDEO";
    const metrics = isReel ? REELS_METRICS : FEED_METRICS;
    const ins: Record<string, number | null> = {};
    const read = (rows: InsightRow[]) => {
      for (const r of rows) {
        const v = r.values?.[0]?.value ?? r.total_value?.value;
        ins[r.name] = typeof v === "number" ? v : null;
      }
    };
    try {
      read(((await get(`${m.id}/insights`, { metric: metrics.join(",") })) as { data?: InsightRow[] }).data || []);
    } catch {
      for (const k of metrics) {
        try {
          read(((await get(`${m.id}/insights`, { metric: k })) as { data?: InsightRow[] }).data || []);
        } catch (e) {
          errors[`post.${k}`] ||= (e as Error).message;
        }
      }
    }
    if (isReel) {
      try {
        read(((await get(`${m.id}/insights`, { metric: "reels_skip_rate" })) as { data?: InsightRow[] }).data || []);
      } catch {
        /* métrica nova, nem toda versão da API tem */
      }
    }
    const views = ins.views ?? null;
    const reach = ins.reach ?? null;
    const inter = ins.total_interactions ?? null;
    return {
      id: m.id,
      title: titles.get(m.id) || null,
      caption: m.caption || "",
      type: isReel ? "reels" : m.media_type === "CAROUSEL_ALBUM" ? "carrossel" : "foto",
      permalink: m.permalink || null,
      thumb: m.thumbnail_url || (m.media_type === "IMAGE" ? m.media_url : null) || null,
      at: m.timestamp,
      likes: ins.likes ?? m.like_count ?? 0,
      comments: ins.comments ?? m.comments_count ?? 0,
      views,
      reach,
      shares: ins.shares ?? null,
      saved: ins.saved ?? null,
      interactions: inter,
      avgWatchMs: ins.ig_reels_avg_watch_time ?? null,
      totalWatchMs: ins.ig_reels_video_view_total_time ?? null,
      skipRate: ins.reels_skip_rate ?? null,
      profileVisits: ins.profile_visits ?? null,
      follows: ins.follows ?? null,
      engagement: reach && inter != null ? inter / reach : null,
      dm: dmByMedia.get(m.id) || { sent: 0, total: 0 },
    };
  });

  /* comentários dos posts recentes (com o que a DM automática fez) */
  const withComments = list.filter((m) => (m.comments_count || 0) > 0).slice(0, 12);
  const comments = (
    await pool(withComments, 4, async (m) => {
      try {
        const r = (await get(`${m.id}/comments`, { fields: "id,text,username,timestamp,like_count,from,replies{id,text,username,timestamp}", limit: "50" })) as {
          data?: { id: string; text?: string; username?: string; timestamp: string; like_count?: number; from?: { username: string }; replies?: { data?: { id: string; text?: string; username?: string; timestamp: string }[] } }[];
        };
        return (r.data || []).map((c) => {
          const dm = dmByComment.get(c.id);
          return {
            id: c.id,
            mediaId: m.id,
            permalink: m.permalink || null,
            username: c.username || c.from?.username || null,
            text: c.text || "",
            at: c.timestamp,
            likes: c.like_count ?? 0,
            mine: (c.username || c.from?.username) === acc.username,
            replies: (c.replies?.data || []).map((x) => ({ username: x.username || null, text: x.text || "", at: x.timestamp })),
            dm: dm ? { status: dm.status, reason: dm.reason, error: dm.error, publicReply: dm.public_reply, at: dm.created_at } : null,
          };
        });
      } catch (e) {
        errors.comments = (e as Error).message;
        return [];
      }
    })
  )
    .flat()
    .sort((a, b) => (a.at < b.at ? 1 : -1));

  /* público (só com 100+ seguidores) */
  const audience: Record<string, { key: string; value: number }[]> = {};
  for (const b of ["age", "gender", "city"]) {
    try {
      const r = (await get(`${acc.userId}/insights`, { metric: "follower_demographics", period: "lifetime", metric_type: "total_value", timeframe: "this_month", breakdown: b })) as { data?: InsightRow[] };
      const res = r.data?.[0]?.total_value?.breakdowns?.[0]?.results || [];
      audience[b] = res.map((x) => ({ key: x.dimension_values[0], value: x.value })).sort((a, c) => c.value - a.value).slice(0, 8);
    } catch (e) {
      errors[`publico.${b}`] = (e as Error).message;
    }
  }

  /* DM automática no período */
  const sinceSql = new Date(since * 1000).toISOString().replace("T", " ").slice(0, 19);
  const dmStats = db()
    .prepare("SELECT status, COUNT(*) AS n FROM ig_autodm WHERE created_at >= ? GROUP BY status")
    .all(sinceSql) as { status: string; n: number }[];
  const dmSent = db()
    .prepare("SELECT username, text, reason, media_id, permalink, created_at FROM ig_autodm WHERE status = 'sent' ORDER BY created_at DESC LIMIT 50")
    .all() as { username: string | null; text: string; reason: string | null; media_id: string; permalink: string | null; created_at: string }[];

  const out = {
    ok: true,
    at: Date.now(),
    period,
    account: {
      username: (profile.username as string) || acc.username,
      name: (profile.name as string) || null,
      bio: (profile.biography as string) || null,
      picture: (profile.profile_picture_url as string) || null,
      followers: (profile.followers_count as number) ?? null,
      following: (profile.follows_count as number) ?? null,
      posts: (profile.media_count as number) ?? null,
      website: (profile.website as string) || null,
    },
    totals: { ...totals, ...follows },
    days,
    media,
    comments,
    audience,
    autoDm: {
      period: Object.fromEntries(dmStats.map((r) => [r.status, r.n])),
      recent: dmSent.map((r) => ({ ...r, title: titles.get(r.media_id) || null })),
    },
    errors,
  };
  setState(cacheKey, JSON.stringify(out));
  return out;
}
