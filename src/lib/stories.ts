/**
 * Stories automáticos (Arthur, 06/dez): ~20 stories por dia no Instagram da Achadinhos 2R · Mamãe & Bebê,
 * com as ofertas da grade do dia. Fase 1: só a prévia das artes e do dia, para o Arthur aprovar.
 * Nada é publicado daqui ainda.
 */
import fs from "node:fs";
import path from "node:path";
import { db } from "./db.ts";
import { todayTz } from "./grade.ts";
import { storyCard, type StoryInput, type StoryModel, type StoryOffer } from "./storycard.ts";

export type DayOffer = StoryOffer & { key: string; link?: string | null };

/** Ofertas do dia: a grade de hoje (todos os grupos, sem repetir produto), as de maior desconto primeiro. */
export function dayOffers(day = todayTz()): { day: string; source: "grade" | "exemplo"; offers: DayOffer[] } {
  type R = { pkey: string; title: string; de: number | null; por: number | null; pct: number | null; image_url: string | null; store: string | null; link: string | null; cover: string | null };
  let use = day;
  let rows = db()
    .prepare(
      `SELECT g.pkey, g.title, g.de, g.por, g.pct, g.image_url, g.store, g.link, c.url AS cover
       FROM grade g LEFT JOIN grade_cover c ON c.pkey = g.pkey WHERE g.day = ? AND g.por > 0 ORDER BY g.id`,
    )
    .all(use) as R[];
  if (!rows.length) {
    const last = db().prepare("SELECT MAX(day) AS d FROM grade WHERE day <= ?").get(day) as { d: string | null };
    if (last?.d) {
      use = last.d;
      rows = db()
        .prepare(`SELECT g.pkey, g.title, g.de, g.por, g.pct, g.image_url, g.store, g.link, c.url AS cover FROM grade g LEFT JOIN grade_cover c ON c.pkey = g.pkey WHERE g.day = ? AND g.por > 0 ORDER BY g.id`)
        .all(use) as R[];
    }
  }
  const seen = new Set<string>();
  let offers: DayOffer[] = [];
  for (const r of rows) {
    if (seen.has(r.pkey) || !r.por) continue;
    seen.add(r.pkey);
    offers.push({ key: r.pkey, title: r.title, de: r.de, por: r.por, pct: r.pct, image: r.cover || r.image_url, store: r.store, link: r.link });
  }
  let source: "grade" | "exemplo" = "grade";
  if (!offers.length) {
    // painel sem grade (ex.: rodando local): a lista da mineração que vem junto do código
    source = "exemplo";
    const dir = path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "grade-seed");
    const f = fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith(".json")).sort().pop() : null;
    const list = f ? (JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as { key?: string; title: string; de?: number; por?: number; pct?: number; image?: string; store?: string; link?: string }[]) : [];
    offers = list.filter((x) => x.por).map((x, i) => ({ key: x.key || String(i), title: x.title, de: x.de, por: x.por!, pct: x.pct, image: x.image, store: x.store, link: x.link }));
    use = f ? f.replace(".json", "") : day;
  }
  // com foto e desconto de verdade primeiro; o mesmo produto em outra cor/estampa sai uma vez só
  offers.sort((a, b) => Number(Boolean(b.image)) - Number(Boolean(a.image)) || (b.pct || 0) - (a.pct || 0));
  const base = new Set<string>();
  offers = offers.filter((o) => {
    const k = o.title.toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]/g, "").split(" ").slice(0, 5).join(" ");
    if (base.has(k)) return false;
    base.add(k);
    return true;
  });
  return { day: use, source, offers };
}

export type PlanItem = { n: number; time: string; model: StoryModel; offers: number[] };

/** Ordem dos modelos ao longo do dia (20 stories): convite de manhã e à noite, top 3 e "preço caiu" quebrando a sequência. */
const SEQ: StoryModel[] = [
  "convite", "oferta", "oferta", "relampago", "oferta", "oferta", "top3", "oferta", "oferta", "relampago",
  "oferta", "convite", "oferta", "oferta", "relampago", "top3", "oferta", "oferta", "relampago", "convite",
];

/** Horários: das 8h às 22h, espalhados, com um pouco mais no almoço e no fim da tarde. */
const TIMES = ["08:10", "08:55", "09:40", "10:30", "11:15", "11:50", "12:20", "12:50", "13:35", "14:30", "15:20", "16:10", "16:45", "17:15", "17:50", "18:40", "19:30", "20:20", "21:10", "21:50"];

export function dayPlan(nOffers: number, total = 20): PlanItem[] {
  const out: PlanItem[] = [];
  let next = 0;
  const take = () => (nOffers ? next++ % nOffers : 0);
  for (let i = 0; i < Math.min(total, SEQ.length); i++) {
    const m = SEQ[i];
    const offers = m === "convite" || !nOffers ? [] : m === "top3" ? [take(), take(), take()] : [take()];
    out.push({ n: i + 1, time: TIMES[i], model: nOffers ? m : "convite", offers });
  }
  return out;
}

export function storyInput(item: PlanItem, offers: DayOffer[]): StoryInput {
  if (item.model === "convite") {
    // quantas já saíram no grupo até o horário do story (a grade vai das 8h às 22h); de manhã cedo, a versão sem número
    const [h, m] = item.time.split(":").map(Number);
    const frac = Math.min(1, Math.max(0, (h + m / 60 - 8) / 14));
    const sent = Math.floor((offers.length * frac) / 10) * 10;
    return { model: "convite", count: sent >= 10 ? sent : null, best: offers.reduce((mx, o) => Math.max(mx, o.pct || 0), 0) || null };
  }
  if (item.model === "top3") return { model: "top3", offers: item.offers.map((i) => offers[i]) };
  return { model: item.model, offer: offers[item.offers[0]] };
}

/** Arte de um story do plano do dia (guarda em memória por 30 min, para a tela abrir rápido). */
const cache = new Map<string, { at: number; buf: Buffer }>();
export async function planImage(n: number, day?: string): Promise<Buffer | null> {
  const d = dayOffers(day);
  const plan = dayPlan(d.offers.length);
  const item = plan.find((p) => p.n === n);
  if (!item) return null;
  const k = `${d.day}:${n}:${item.offers.map((i) => d.offers[i]?.key).join(",")}`;
  const hit = cache.get(k);
  if (hit && Date.now() - hit.at < 30 * 60e3) return hit.buf;
  const buf = await storyCard(storyInput(item, d.offers));
  if (cache.size > 80) cache.clear();
  cache.set(k, { at: Date.now(), buf });
  return buf;
}
