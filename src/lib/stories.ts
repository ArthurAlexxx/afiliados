/**
 * Stories automáticos (Arthur, 06/dez; refeito em 11/dez: "100% stories agora deve ser voltado ao grupo masculino"):
 * 20 stories por dia no Instagram, todos com ofertas que já saíram no grupo 2R Clube de Ofertas · Estilo Masculino,
 * das 8h às 22h, um de cada vez no seu horário (nunca vários juntos). Um modelo só, o Neon (storycard).
 *
 * - Só relógios e perfumes (Arthur, 11/dez: "sem roupas, meias, bonés e etc"; tênis fora por enquanto).
 * - O plano do dia (os 20 horários) é gravado na tabela ig_stories na primeira volta do dia. A oferta de cada story é
 *   escolhida na hora de publicar: a mais recente do grupo que ainda não virou story, então o story acompanha o grupo
 *   (as ofertas vão ao grupo pela Biblioteca, ao longo do dia).
 * - No dia em que o robô foi ligado, os horários que já tinham passado ficam como "marcado".
 * - Publicação pela API oficial (media_type=STORIES, image_url com link assinado do domínio do painel).
 * - Horários sorteados com pelo menos 25 min entre dois; painel fora do ar: horário que passou de 30 min é pulado
 *   e, mesmo atrasado, nunca saem dois com menos de 20 min.
 * - A API não põe figurinha de link: a arte manda tocar no link da bio.
 */
import fs from "node:fs";
import path from "node:path";
import { fotoDoBanco } from "./bancofotos.ts";
import { db, log } from "./db.ts";
import { getState, setState } from "./settings.ts";
import { localToDate, todayTz } from "./grade.ts";
import { masculinoTenisLigado, TENIS } from "./nichofiltro.ts";
import { motivoNacional } from "./origemperfume.ts";
import { grupoDoNicho, NICHOS_FONTE } from "./nichosfonte.ts";
import { overlayCard, storyCard, type OverlaySpot, type StoryInput, type StoryOffer } from "./storycard.ts";

export type DayOffer = StoryOffer & { key: string; link?: string | null; image?: string | null };

const LATE_MAX_MS = 30 * 60e3;
const MIN_GAP_MS = 20 * 60e3;
export const STORIES_POR_DIA = 20;
/** Ofertas do grupo que podem virar story: as que saíram nos últimos dias. */
const JANELA_DIAS = 3;
/** Só o que o grupo masculino tem agora (Arthur, 11/dez): relógio e perfume; tênis só com a chave "Aceitar tênis" ligada. */
const TEMA = /rel[óo]gio|smart ?watch|smart ?band|perfume|parfum|col[ôo]nia|eau de (parfum|toilette)|body splash|\bedp\b|\bedt\b/i;
const temaDoStory = (titulo: string) => TEMA.test(titulo) || (masculinoTenisLigado() && TENIS.test(titulo));

function ensure() {
  db().exec(`CREATE TABLE IF NOT EXISTS ig_stories (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    day          TEXT NOT NULL,
    n            INTEGER NOT NULL,
    time         TEXT NOT NULL,
    at           TEXT NOT NULL,
    model        TEXT NOT NULL,
    offers_json  TEXT NOT NULL DEFAULT '[]',
    status       TEXT NOT NULL DEFAULT 'queued', -- queued | publishing | published | marked | missed | failed
    container_id TEXT,
    media_id     TEXT,
    simulated    INTEGER NOT NULL DEFAULT 0,
    error        TEXT,
    published_at TEXT,
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(day, n)
  )`);
}

/* ---------------- ofertas ---------------- */

/** O grupo dos stories: o nosso grupo do nicho masculino. */
export const storiesGrupo = () => grupoDoNicho(NICHOS_FONTE.masculino);

/**
 * Ofertas que já saíram no grupo masculino nos últimos dias (as mais recentes primeiro), só do tema do grupo,
 * sem repetir o produto. Arthur, 11/dez: "os stories só devem sair com os produtos que alterei a foto" e "a foto do
 * RP PROMOS passa por cima da manual": só entra produto com foto do banco do RP PROMOS (vale mais) ou com a foto que ele
 * deixou à mão na Biblioteca (grade_cover by 'arthur' ou 'cena'), e a story usa essa foto.
 */
export function groupOffers(): DayOffer[] {
  const g = storiesGrupo();
  if (!g) return [];
  type R = { pkey: string; title: string; de: number | null; por: number | null; pct: number | null; store: string | null; link: string | null; cover: string | null };
  const rows = db()
    .prepare(
      `SELECT g.pkey, g.title, g.de, g.por, g.pct, g.store, g.link, c.url AS cover
         FROM grade g LEFT JOIN grade_cover c ON c.pkey = g.pkey AND c.by IN ('arthur', 'cena')
        WHERE g.jid = ? AND g.status = 'sent' AND g.por > 0 AND g.sent_at >= datetime('now', ?)
        ORDER BY g.sent_at DESC`,
    )
    .all(g.jid, `-${JANELA_DIAS} days`) as R[];
  const seen = new Set<string>();
  const out: DayOffer[] = [];
  for (const r of rows) {
    const image = fotoDoBanco(r.title) || r.cover;
    if (!r.por || !image || !temaDoStory(r.title) || motivoNacional(r.pkey, r.title)) continue;
    const k = r.title.toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]/g, "").split(" ").slice(0, 5).join(" ");
    if (seen.has(r.pkey) || seen.has(k)) continue;
    seen.add(r.pkey);
    seen.add(k);
    out.push({ key: r.pkey, title: r.title, de: r.de, por: r.por, pct: r.pct, image, store: r.store, link: r.link });
  }
  return out;
}

/** Produtos que já viraram story nos últimos dias, do mais recente ao mais antigo. */
function storiedKeys(): string[] {
  const rows = db()
    .prepare(`SELECT offers_json FROM ig_stories WHERE model != 'fixo' AND status IN ('published','publishing','marked') AND day >= date('now', ?) ORDER BY at DESC`)
    .all(`-${JANELA_DIAS} days`) as { offers_json: string }[];
  return rows.flatMap((r) => (JSON.parse(r.offers_json || "[]") as DayOffer[]).map((o) => o.key));
}

/**
 * As próximas `qtd` ofertas para story: primeiro as do grupo que ainda não viraram story (a mais nova antes); acabando,
 * volta às que viraram story há mais tempo, sem repetir o produto do story anterior.
 */
function nextOffers(qtd: number, already: string[] = storiedKeys()): DayOffer[] {
  const pool = groupOffers();
  if (!pool.length) return [];
  const out: DayOffer[] = [];
  const used = [...already];
  for (let i = 0; i < qtd; i++) {
    const fresh = pool.find((o) => !used.includes(o.key));
    // todas já foram: a que virou story há mais tempo
    const pick = fresh || [...pool].sort((a, b) => used.indexOf(a.key) - used.indexOf(b.key)).reverse().find((o) => o.key !== used[0]) || pool[0];
    out.push(pick);
    used.unshift(pick.key);
  }
  return out;
}

/* ---------------- plano do dia ---------------- */

/**
 * Horários sorteados (Arthur): aleatórios a cada dia, mas com segurança contra spam:
 * entre 8h e 22h, pelo menos 25 min entre dois stories, nunca no minuto redondo.
 * O sorteio usa o dia como semente, então a prévia mostra os mesmos horários que o robô vai usar.
 */
const DAY_START = 8 * 60;
const DAY_END = 22 * 60;
export const MIN_GAP_MIN = 25;

function rng(seedText: string) {
  let h = 2166136261;
  for (const ch of seedText) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

export function dayTimes(day: string, total = STORIES_POR_DIA): string[] {
  const r = rng(`${day}:${getState("storiesSeed") || "2r"}`);
  const slack = DAY_END - DAY_START - (total - 1) * MIN_GAP_MIN;
  const pts = Array.from({ length: total }, () => Math.floor(r() * slack)).sort((a, b) => a - b);
  return pts.map((p, i) => {
    let m = DAY_START + p + i * MIN_GAP_MIN;
    if (m % 5 === 0) m += 1 + Math.floor(r() * 3); // fora do minuto redondo, sem encostar no próximo
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  });
}

export type StoryItem = {
  id: number | null;
  n: number;
  time: string;
  offers: DayOffer[];
  status: string;
  error: string | null;
  simulated: boolean;
  published_at: string | null;
};

type Row = { id: number; day: string; n: number; time: string; at: string; model: string; offers_json: string; status: string; container_id: string | null; error: string | null; simulated: number; published_at: string | null };

const rowItem = (r: Row): StoryItem => ({
  id: r.id,
  n: r.n,
  time: r.time,
  offers: r.model === "grupo" || r.status !== "queued" ? JSON.parse(r.offers_json || "[]") : [],
  status: r.status,
  error: r.error,
  simulated: Boolean(r.simulated),
  published_at: r.published_at,
});

/**
 * Os 20 stories do dia: os gravados (robô ligado) ou a prévia. O que ainda não saiu mostra a oferta que sairia se fosse
 * agora (a escolha de verdade é na hora de publicar).
 */
export function dayItems(day = todayTz()): { day: string; grupo: string | null; offers: number; items: StoryItem[] } {
  ensure();
  const rows = db().prepare("SELECT * FROM ig_stories WHERE day = ? AND model != 'fixo' ORDER BY n").all(day) as Row[];
  const base: StoryItem[] = rows.length
    ? rows.map(rowItem)
    : dayTimes(day).map((time, i) => ({ id: null, n: i + 1, time, offers: [], status: "preview", error: null, simulated: false, published_at: null }));
  const pend = base.filter((it) => !it.offers.length && ["preview", "queued"].includes(it.status));
  const prox = nextOffers(pend.length);
  pend.forEach((it, i) => (it.offers = prox[i] ? [prox[i]] : []));
  return { day, grupo: storiesGrupo()?.name || null, offers: groupOffers().length, items: base };
}

/** Arte de um story do dia (guarda em memória por 30 min, para a tela abrir rápido). */
const cache = new Map<string, { at: number; buf: Buffer }>();
export async function itemImage(n: number): Promise<Buffer | null> {
  const d = dayItems();
  const item = d.items.find((p) => p.n === n);
  if (!item) return null;
  // já saiu: a arte que foi publicada de verdade
  if (item.id && ["published", "publishing"].includes(item.status)) {
    const f = await storyFile(item.id);
    if (fs.existsSync(f)) return fs.readFileSync(f);
  }
  if (!item.offers[0]) return null;
  const k = `${d.day}:${n}:${item.offers[0].key}`;
  const hit = cache.get(k);
  if (hit && Date.now() - hit.at < 30 * 60e3) return hit.buf;
  const buf = await storyCard({ offer: item.offers[0], n });
  if (cache.size > 80) cache.clear();
  cache.set(k, { at: Date.now(), buf });
  return buf;
}

/* ---------------- liga/desliga ---------------- */

export const storiesOn = () => getState("storiesOn") === "1";

export function setStoriesOn(on: boolean) {
  setState("storiesOn", on ? "1" : "0");
  if (on) setState("storiesStartAt", new Date().toISOString());
  log("info", `Stories automáticos ${on ? "ligados" : "desligados"}`);
}

/** Grava os 20 horários do dia. No dia em que o robô foi ligado, o que já passou fica "marcado". */
function materialize(day: string) {
  ensure();
  const has = db().prepare("SELECT 1 FROM ig_stories WHERE day = ? AND model != 'fixo' LIMIT 1").get(day);
  if (has) return;
  const start = Date.parse(getState("storiesStartAt") || "") || 0;
  const ins = db().prepare("INSERT OR IGNORE INTO ig_stories (day, n, time, at, model, offers_json, status, error) VALUES (?, ?, ?, ?, 'grupo', '[]', ?, ?)");
  dayTimes(day).forEach((time, i) => {
    const at = localToDate(day, time);
    const past = at.getTime() < start;
    ins.run(day, i + 1, time, at.toISOString(), past ? "marked" : "queued", past ? "Antes de ligar o robô: marcado como postado" : null);
  });
  log("info", `Stories: plano de ${day} gravado (${STORIES_POR_DIA} stories do grupo masculino)`);
}

/* ---------------- publicação ---------------- */

const STORY_DIR = async () => {
  const { IG_DIR } = await import("./instagram.ts");
  const dir = path.join(IG_DIR, "stories");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

export async function storyFile(id: number) {
  return path.join(await STORY_DIR(), `${id}.jpg`);
}

let busy = false;

/** Chamado pelo igTick (a cada 15 s). */
export async function storiesTick() {
  if (busy || !storiesOn()) return;
  busy = true;
  try {
    const day = todayTz();
    materialize(day);
    const d = db();
    // 1) story já enviado à Meta: confere e publica
    const pub = d.prepare("SELECT * FROM ig_stories WHERE status = 'publishing' ORDER BY at LIMIT 1").get() as Row | undefined;
    if (pub) {
      await finishPublish(pub).catch((e) => fail(pub, e));
      return;
    }
    // 2) o que passou muito da hora (painel fora do ar) é pulado, não sai atrasado
    const cut = new Date(Date.now() - LATE_MAX_MS).toISOString();
    const missed = d.prepare("UPDATE ig_stories SET status = 'missed', error = 'Passou do horário (painel fora do ar)' WHERE status = 'queued' AND model != 'fixo' AND at < ?").run(cut);
    if (missed.changes) log("warn", `Stories: ${missed.changes} story(s) pularam o horário`);
    // 3) o próximo que chegou a hora, um por vez e com respiro entre dois
    const now = new Date().toISOString();
    // stories fixos (para os destaques do perfil): saem logo, com 2 min entre eles
    const lastAny = d.prepare("SELECT MAX(published_at) AS t FROM ig_stories WHERE status = 'published'").get() as { t: string | null };
    const fixo = d.prepare("SELECT * FROM ig_stories WHERE status = 'queued' AND model = 'fixo' AND at <= ? ORDER BY at LIMIT 1").get(now) as Row | undefined;
    if (fixo) {
      if (!lastAny?.t || Date.now() - Date.parse(lastAny.t + "Z") >= 2 * 60e3) await startPublish(fixo).catch((e) => fail(fixo, e));
      return;
    }
    const last = d.prepare("SELECT MAX(published_at) AS t FROM ig_stories WHERE status = 'published' AND model != 'fixo'").get() as { t: string | null };
    if (last?.t && Date.now() - Date.parse(last.t + "Z") < MIN_GAP_MS) return;
    const due = d.prepare("SELECT * FROM ig_stories WHERE status = 'queued' AND model != 'fixo' AND at <= ? ORDER BY at LIMIT 1").get(now) as Row | undefined;
    if (due) await startPublish(due).catch((e) => fail(due, e));
  } finally {
    busy = false;
  }
}

function fail(r: Row, e: unknown) {
  const msg = (e as Error).message || String(e);
  db().prepare("UPDATE ig_stories SET status = 'failed', error = ? WHERE id = ?").run(msg.slice(0, 300), r.id);
  log("warn", `Stories: o das ${r.time} falhou (${msg})`);
}

/** A oferta do story: a gravada (plano antigo) ou a escolhida agora, gravada na linha. */
function offerOf(r: Row): DayOffer {
  // linha do plano de antes (modelos de bebê) ainda na fila: ganha oferta do grupo masculino
  const gravada = r.model === "grupo" ? (JSON.parse(r.offers_json || "[]") as DayOffer[])[0] : undefined;
  if (gravada) return gravada;
  const o = nextOffers(1)[0];
  if (!o) throw new Error("o grupo masculino não tem oferta de relógio ou perfume nos últimos dias");
  db().prepare("UPDATE ig_stories SET offers_json = ? WHERE id = ?").run(JSON.stringify([o]), r.id);
  return o;
}

async function startPublish(r: Row) {
  const { igAccount, igConfig, graph, ig, publicMediaUrl } = await import("./instagram.ts");
  const buf =
    r.model === "fixo"
      ? JSON.parse(r.offers_json)[0]?.repost
        ? fs.readFileSync(await storyFile(Number(JSON.parse(r.offers_json)[0].repost)))
        : JSON.parse(r.offers_json)[0]?.overlay
        ? await overlayFixo(JSON.parse(r.offers_json)[0].overlay)
        : JSON.parse(r.offers_json)[0]?.card
        ? await storyCard(JSON.parse(r.offers_json)[0].card as StoryInput)
        : fs.readFileSync(fixoPath(JSON.parse(r.offers_json)[0]?.file))
      : await storyCard({ offer: offerOf(r), n: r.n });
  fs.writeFileSync(await storyFile(r.id), buf);
  const acc = igAccount();
  if (igConfig().dryRun || !acc) {
    db().prepare("UPDATE ig_stories SET status = 'published', simulated = 1, published_at = datetime('now') WHERE id = ?").run(r.id);
    log("info", `Stories (modo teste): o das ${r.time} seria publicado agora`);
    return;
  }
  const q = new URLSearchParams({ media_type: "STORIES", image_url: publicMediaUrl(r.id, "story"), access_token: acc.token });
  const c = (await ig(`${graph()}/${acc.userId}/media`, { method: "POST", body: q })) as { id: string };
  db().prepare("UPDATE ig_stories SET status = 'publishing', container_id = ?, error = NULL WHERE id = ?").run(c.id, r.id);
  log("info", `Stories: o das ${r.time} foi enviado para a Meta`);
}

async function finishPublish(r: Row) {
  const { igAccount, graph, ig } = await import("./instagram.ts");
  const acc = igAccount();
  if (!acc || !r.container_id) throw new Error("sem conta ou sem contêiner");
  const st = (await ig(`${graph()}/${r.container_id}?${new URLSearchParams({ fields: "status_code,status", access_token: acc.token })}`)) as { status_code: string; status?: string };
  if (st.status_code === "IN_PROGRESS") {
    if (Date.now() - Date.parse(r.at) > LATE_MAX_MS) throw new Error("a Meta não terminou de processar a imagem");
    return;
  }
  if (st.status_code !== "FINISHED") throw new Error(`processamento: ${st.status_code} ${st.status || ""}`.trim());
  const p = (await ig(`${graph()}/${acc.userId}/media_publish`, { method: "POST", body: new URLSearchParams({ creation_id: r.container_id, access_token: acc.token }) })) as { id: string };
  db().prepare("UPDATE ig_stories SET status = 'published', media_id = ?, published_at = datetime('now') WHERE id = ?").run(p.id, r.id);
  log("info", `Stories: o das ${r.time} foi publicado (${p.id})`);
}

/* ---------------- stories fixos (destaques do perfil) ---------------- */

/** Artes fixas que ficam em public/brand/stories (ex.: "grupos", "duvidas"), para os destaques do perfil. */
export function fixoPath(name: string) {
  if (!/^[a-z0-9-]+$/.test(name || "")) throw new Error("nome inválido");
  const f = path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "brand", "stories", `${name}.jpg`);
  if (!fs.existsSync(f)) throw new Error(`arte ${name} não existe`);
  return f;
}

/** Põe artes fixas na fila para sair agora, uma por vez (uma vez só cada; repetir o pedido não duplica). */
export function queueFixos(names: string[]) {
  ensure();
  const day = todayTz();
  const out: { name: string; queued: boolean }[] = [];
  for (const name of names) {
    fixoPath(name);
    const dup = db().prepare("SELECT 1 FROM ig_stories WHERE model = 'fixo' AND offers_json = ? AND status IN ('queued','publishing','published')").get(JSON.stringify([{ file: name }]));
    if (dup) {
      out.push({ name, queued: false });
      continue;
    }
    const n = 100 + ((db().prepare("SELECT COUNT(*) AS c FROM ig_stories WHERE day = ? AND n >= 100").get(day) as { c: number }).c || 0);
    const now = new Date();
    const hhmm = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
    db().prepare("INSERT INTO ig_stories (day, n, time, at, model, offers_json, status) VALUES (?, ?, ?, ?, 'fixo', ?, 'queued')").run(day, n, hhmm, now.toISOString(), JSON.stringify([{ file: name }]));
    out.push({ name, queued: true });
  }
  log("info", `Stories fixos na fila: ${out.filter((o) => o.queued).map((o) => o.name).join(", ") || "nenhum novo"}`);
  return out;
}

export function fixosStatus() {
  ensure();
  return db().prepare("SELECT id, time, offers_json, status, error, media_id, published_at FROM ig_stories WHERE model = 'fixo' ORDER BY id").all();
}

/** Story fixo montado com um dos modelos (ex.: top3 com ofertas escolhidas), uma vez só. */
export function queueCard(card: StoryInput, label: string) {
  ensure();
  const day = todayTz();
  const key = JSON.stringify([{ label, card }]);
  const dup = db().prepare("SELECT 1 FROM ig_stories WHERE model = 'fixo' AND offers_json = ? AND status IN ('queued','publishing','published')").get(key);
  if (dup) return { queued: false };
  const n = 100 + ((db().prepare("SELECT COUNT(*) AS c FROM ig_stories WHERE day = ? AND n >= 100").get(day) as { c: number }).c || 0);
  const now = new Date();
  const hhmm = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  db().prepare("INSERT INTO ig_stories (day, n, time, at, model, offers_json, status) VALUES (?, ?, ?, ?, 'fixo', ?, 'queued')").run(day, n, hhmm, now.toISOString(), key);
  log("info", `Story fixo na fila: ${label}`);
  return { queued: true };
}

export type OverlayReq = { file: string; spots: OverlaySpot[] };

/** Arte fixa de public/brand/stories com as fotos dos produtos por cima. */
export async function overlayFixo(o: OverlayReq) {
  return overlayCard(fs.readFileSync(fixoPath(o.file)), (o.spots || []).slice(0, 6));
}

export function queueOverlay(o: OverlayReq, label: string) {
  fixoPath(o.file);
  ensure();
  const day = todayTz();
  const key = JSON.stringify([{ label, overlay: o }]);
  const dup = db().prepare("SELECT 1 FROM ig_stories WHERE model = 'fixo' AND offers_json = ? AND status IN ('queued','publishing','published')").get(key);
  if (dup) return { queued: false };
  const n = 100 + ((db().prepare("SELECT COUNT(*) AS c FROM ig_stories WHERE day = ? AND n >= 100").get(day) as { c: number }).c || 0);
  const now = new Date();
  const hhmm = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  db().prepare("INSERT INTO ig_stories (day, n, time, at, model, offers_json, status) VALUES (?, ?, ?, ?, 'fixo', ?, 'queued')").run(day, n, hhmm, now.toISOString(), key);
  log("info", `Story fixo na fila: ${label}`);
  return { queued: true };
}

/** Publica de novo, uma vez só, a mesma arte de um story que já saiu (ex.: apagado por engano). */
export async function queueRepost(id: number) {
  if (!fs.existsSync(await storyFile(id))) throw new Error("arte desse story não existe");
  ensure();
  const day = todayTz();
  const key = JSON.stringify([{ repost: id, at: day }]);
  const dup = db().prepare("SELECT 1 FROM ig_stories WHERE model = 'fixo' AND offers_json = ? AND status IN ('queued','publishing','published')").get(key);
  if (dup) return { queued: false };
  const n = 100 + ((db().prepare("SELECT COUNT(*) AS c FROM ig_stories WHERE day = ? AND n >= 100").get(day) as { c: number }).c || 0);
  const now = new Date();
  const hhmm = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  db().prepare("INSERT INTO ig_stories (day, n, time, at, model, offers_json, status) VALUES (?, ?, ?, ?, 'fixo', ?, 'queued')").run(day, n, hhmm, now.toISOString(), key);
  log("info", `Story #${id} na fila para sair de novo`);
  return { queued: true };
}

export function storiesOfDay(day = todayTz()) {
  ensure();
  return db().prepare("SELECT id, n, time, model, status, media_id, published_at FROM ig_stories WHERE day = ? ORDER BY at").all(day);
}
