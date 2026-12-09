import { checkApify, apifyFail, tracked } from "./apify.ts";
import { getState, setState } from "./settings.ts";

/**
 * Reels de referência para o agente de vídeos fazer engenharia reversa.
 *
 * O agente roda na nuvem com rede fechada (só o painel e o ElevenLabs), então o painel busca os Reels
 * dos perfis de referência no Apify (robô apify~instagram-reel-scraper) e serve o mp4 por /api/instagram/referencias/video.
 * Cada perfil fica guardado 3 dias, para não gastar o Apify a cada execução do agente (force=1 busca de novo).
 */

export type RefReel = {
  id: string; // shortCode
  perfil: string;
  url: string;
  legenda: string;
  views: number;
  curtidas: number;
  comentarios: number;
  duracao: number | null;
  postado: string | null;
  dias: number | null;
  views_por_dia: number | null;
  video: string; // rota do painel que serve o mp4
  capa: string | null;
};

type Cache = { at: number; items: (RefReel & { src: string })[] };
const TTL = 3 * 86400_000;
const ACTOR = "apify~instagram-reel-scraper";
const clean = (u: string) => u.trim().replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/.*$/, "").toLowerCase();

function readCache(perfil: string): Cache | null {
  try {
    return JSON.parse(getState(`igRefs:${perfil}`) || "null") as Cache | null;
  } catch {
    return null;
  }
}

type Raw = {
  shortCode?: string;
  url?: string;
  caption?: string;
  videoUrl?: string;
  displayUrl?: string;
  videoPlayCount?: number;
  videoViewCount?: number;
  likesCount?: number;
  commentsCount?: number;
  videoDuration?: number;
  timestamp?: string;
  ownerUsername?: string;
};

async function fetchProfiles(perfis: string[], limit: number): Promise<Raw[]> {
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new Error("falta APIFY_TOKEN no Railway");
  checkApify();
  return tracked(
    "ig_reels",
    { label: perfis.join(", ") },
    async () => {
      const r = await fetch(`https://api.apify.com/v2/acts/${ACTOR}/run-sync-get-dataset-items?timeout=240&memory=1024`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ username: perfis, resultsLimit: limit }),
        signal: AbortSignal.timeout(280_000),
      });
      if (!r.ok) throw await apifyFail("Apify Reels", r);
      return (await r.json()) as Raw[];
    },
    (rows) => ({ items: rows.length, result: `${rows.length} Reels` }),
  );
}

function toReel(x: Raw, perfil: string): (RefReel & { src: string }) | null {
  if (!x.shortCode || !x.videoUrl) return null;
  const views = Number(x.videoPlayCount || x.videoViewCount || 0);
  const t = x.timestamp ? Date.parse(x.timestamp) : NaN;
  const dias = Number.isFinite(t) ? Math.max(1, Math.round((Date.now() - t) / 86400_000)) : null;
  return {
    id: x.shortCode,
    perfil: (x.ownerUsername || perfil).toLowerCase(),
    url: x.url || `https://www.instagram.com/reel/${x.shortCode}/`,
    legenda: (x.caption || "").slice(0, 2200),
    views,
    curtidas: Number(x.likesCount || 0),
    comentarios: Number(x.commentsCount || 0),
    duracao: x.videoDuration ? Math.round(x.videoDuration * 10) / 10 : null,
    postado: Number.isFinite(t) ? new Date(t).toISOString() : null,
    dias,
    views_por_dia: dias ? Math.round(views / dias) : null,
    video: `/api/instagram/referencias/video?id=${encodeURIComponent(x.shortCode)}`,
    capa: x.displayUrl || null,
    src: x.videoUrl,
  };
}

/** Reels dos perfis, do mais visto para o menos visto. */
export async function listRefs(perfisIn: string[], opts: { limit?: number; force?: boolean } = {}) {
  const perfis = [...new Set(perfisIn.map(clean).filter(Boolean))].slice(0, 15);
  if (!perfis.length) throw new Error("informe ?perfis=usuario1,usuario2");
  const limit = Math.min(Math.max(opts.limit || 12, 3), 30);
  rememberProfiles(perfis);
  const stale = perfis.filter((p) => opts.force || !readCache(p) || Date.now() - readCache(p)!.at > TTL);
  const erros: string[] = [];
  if (stale.length) {
    try {
      const rows = await fetchProfiles(stale, limit);
      for (const p of stale) {
        const items = rows
          .filter((x) => (x.ownerUsername || "").toLowerCase() === p)
          .map((x) => toReel(x, p))
          .filter((x): x is RefReel & { src: string } => Boolean(x));
        // perfil que voltou vazio (privado, nome errado) também fica guardado, para não pagar de novo
        setState(`igRefs:${p}`, JSON.stringify({ at: Date.now(), items } satisfies Cache));
        if (!items.length) erros.push(`${p}: nenhum Reels (perfil privado ou nome errado?)`);
      }
    } catch (e) {
      erros.push((e as Error).message);
    }
  }
  const reels = perfis
    .flatMap((p) => readCache(p)?.items || [])
    .sort((a, b) => b.views - a.views)
    .map(({ src: _src, ...r }) => r);
  return { reels, erros, atualizado: Object.fromEntries(perfis.map((p) => [p, readCache(p)?.at ? new Date(readCache(p)!.at).toISOString() : null])) };
}

const POST_ACTOR = "apify~instagram-scraper";
const shortOf = (u: string) => (u.match(/instagram\.com\/(?:reel|reels|p)\/([A-Za-z0-9_-]+)/) || [])[1] || "";

/**
 * Reels avulsos pelo link (o Arthur manda o link de um Reels como referência): ?links=url1,url2.
 * Cada um fica guardado 3 dias com a chave "@shortCode" e o mp4 sai pela mesma rota /api/instagram/referencias/video.
 */
export async function refsByLinks(linksIn: string[], opts: { force?: boolean } = {}) {
  const links = [...new Set(linksIn.map((l) => l.trim()).filter((l) => shortOf(l)))].slice(0, 15);
  if (!links.length) throw new Error("informe ?links=https://www.instagram.com/reel/XXXX/");
  const keys = links.map((l) => "@" + shortOf(l).toLowerCase());
  rememberProfiles(keys);
  const stale = links.filter((l, i) => opts.force || !readCache(keys[i]) || Date.now() - readCache(keys[i])!.at > TTL);
  const erros: string[] = [];
  if (stale.length) {
    try {
      const token = process.env.APIFY_TOKEN;
      if (!token) throw new Error("falta APIFY_TOKEN no Railway");
      checkApify();
      const rows = await tracked(
        "ig_reels",
        { label: stale.map(shortOf).join(", ") },
        async () => {
          const r = await fetch(`https://api.apify.com/v2/acts/${POST_ACTOR}/run-sync-get-dataset-items?timeout=240&memory=1024`, {
            method: "POST",
            headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
            body: JSON.stringify({ directUrls: stale.map((l) => `https://www.instagram.com/reel/${shortOf(l)}/`), resultsType: "posts", resultsLimit: 1 }),
            signal: AbortSignal.timeout(280_000),
          });
          if (!r.ok) throw await apifyFail("Apify Reels", r);
          return (await r.json()) as Raw[];
        },
        (rows) => ({ items: rows.length, result: `${rows.length} Reels` }),
      );
      for (const l of stale) {
        const sc = shortOf(l);
        const items = rows
          .filter((x) => x.shortCode === sc)
          .map((x) => toReel(x, x.ownerUsername || ""))
          .filter((x): x is RefReel & { src: string } => Boolean(x));
        setState(`igRefs:@${sc.toLowerCase()}`, JSON.stringify({ at: Date.now(), items } satisfies Cache));
        if (!items.length) erros.push(`${sc}: o Apify não trouxe o vídeo (privado, apagado ou bloqueado)`);
      }
    } catch (e) {
      erros.push((e as Error).message);
    }
  }
  const reels = keys.flatMap((k) => readCache(k)?.items || []).map(({ src: _src, ...r }) => r);
  return { reels, erros };
}

/** URL original do mp4 de um Reels já buscado (só hosts do Instagram/Facebook). */
export function refSource(id: string): string | null {
  for (const key of allProfilesInCache()) {
    const hit = readCache(key)?.items.find((x) => x.id === id);
    if (hit) {
      const h = new URL(hit.src).hostname;
      return /(^|\.)(cdninstagram\.com|fbcdn\.net)$/.test(h) ? hit.src : null;
    }
  }
  return null;
}

/** Perfis já buscados (a lista fica no estado, para achar o vídeo pelo id). */
function allProfilesInCache(): string[] {
  try {
    return JSON.parse(getState("igRefsProfiles") || "[]") as string[];
  } catch {
    return [];
  }
}

function rememberProfiles(perfis: string[]) {
  const all = new Set([...allProfilesInCache(), ...perfis.map((p) => (p.startsWith("@") ? p : clean(p))).filter(Boolean)]);
  setState("igRefsProfiles", JSON.stringify([...all].slice(-200)));
}
