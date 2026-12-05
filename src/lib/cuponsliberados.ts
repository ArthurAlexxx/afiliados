/**
 * Post "Cupons liberados" no Mamãe & Bebê (Arthur, 05/dez):
 * imagem de etiqueta amarela + "saíram cupons para Bebês, até X% OFF, ative em Cupons no app" + link (meli.la)
 * da lista de produtos do cupom. Marca todo mundo do grupo. Sem código de cupom.
 *
 * Fonte: página de Cupons do ML, seção "Brinquedos, Hobbies e Bebês" (cupons/filter?all=true&tb_vertical=true).
 * Cada cupom do ML ("created_by":"meli") traz a lista onde vale ("containers":[{"name":"1p Baby 4"}]), que é
 * lista.mercadolivre.com.br/_Container_1p-baby-4.
 */
import fs from "node:fs";
import path from "node:path";
import { db, log, MEDIA_DIR } from "./db.ts";
import { getSettings, getState, setState, type Settings } from "./settings.ts";
import { UA } from "./links.ts";

export type BabyCoupon = {
  campaignId: string;
  title: string;
  discountType: "PERCENT" | "FIXED";
  value: number;
  minAmount: number | null;
  cap: string | null;
  expires: string | null;
  container: string;
  listUrl: string;
};

const PAGE = "https://www.mercadolivre.com.br/cupons/filter?all=true&tb_vertical=true";
const BABY = /beb[êe]|baby|infantil|fralda|mam[ãa]e|kids|crian/i;

function headers(s: Settings) {
  return { "user-agent": UA, "accept-language": "pt-BR,pt;q=0.9", accept: "text/html", ...(s.meliCookie ? { cookie: s.meliCookie } : {}) };
}

/** Objeto JSON que começa em `start` (respeita strings). */
function jsonAt(html: string, start: number): unknown {
  let d = 0;
  let str = false;
  for (let e = start; e < html.length; e++) {
    const ch = html[e];
    if (str) {
      if (ch === "\\") e++;
      else if (ch === '"') str = false;
    } else if (ch === '"') str = true;
    else if (ch === "{") d++;
    else if (ch === "}" && --d === 0) {
      try {
        return JSON.parse(html.slice(start, e + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

function allObjects(html: string, marker: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  let p = -1;
  while ((p = html.indexOf(marker, p + 1)) >= 0) {
    const o = jsonAt(html, p);
    if (o && typeof o === "object") out.push(o as Record<string, unknown>);
  }
  return out;
}

/** Os cupons do ML para bebês que estão liberados agora (maior desconto primeiro). */
export function parseBabyCoupons(html: string): BabyCoupon[] {
  // cards (o que aparece na tela): título, tipo de ativação, subtítulo
  const cards = new Map<string, Record<string, unknown>>();
  for (const c of allObjects(html, '{"campaignId":"')) cards.set(String(c.campaignId), c);
  const out = new Map<string, BabyCoupon>();
  for (const o of allObjects(html, '{"campaign_id":"')) {
    const id = String(o.campaign_id);
    if (o.created_by !== "meli" || out.has(id)) continue;
    const card = cards.get(id);
    if (!card || card.activationType === "INPUT_CODE") continue; // sem código (Arthur, 05/dez)
    const title = String((card.title as { text?: string } | undefined)?.text || "");
    const containers = ((o.segmentations as { containers?: { name?: string }[] } | undefined)?.containers || []).map((c) => String(c.name || ""));
    const container = containers.find(Boolean);
    if (!container || !BABY.test(title + " " + container)) continue;
    // cupom internacional/de marca específica não é "cupom para bebês"
    if (/internacional|cbt/i.test(title + " " + container)) continue;
    const exp = (card.futureCouponInfo as { expiration_date?: string } | undefined)?.expiration_date || null;
    if (exp && Date.parse(exp) < Date.now()) continue;
    const amount = card.amount as { capAmount?: string } | undefined;
    out.set(id, {
      campaignId: id,
      title,
      discountType: o.discount_type === "FIXED" ? "FIXED" : "PERCENT",
      value: Number(o.discount_value) || 0,
      minAmount: Number(o.min_amount) || null,
      cap: amount?.capAmount || null,
      expires: exp,
      container,
      listUrl: `https://lista.mercadolivre.com.br/_Container_${container.trim().replace(/\s+/g, "-")}`,
    });
  }
  return [...out.values()].sort((a, b) => (b.discountType === "PERCENT" ? b.value : 0) - (a.discountType === "PERCENT" ? a.value : 0));
}

export async function fetchBabyCoupons(s: Settings = getSettings()): Promise<BabyCoupon[]> {
  const all: BabyCoupon[] = [];
  for (let page = 1; page <= 3; page++) {
    const r = await fetch(page === 1 ? PAGE : `${PAGE}&page=${page}`, { headers: headers(s), signal: AbortSignal.timeout(20000) });
    if (!r.ok) {
      if (page === 1) throw new Error(`Cupons do ML responderam ${r.status}`);
      break;
    }
    const got = parseBabyCoupons(await r.text());
    const before = all.length;
    for (const c of got) if (!all.some((x) => x.campaignId === c.campaignId)) all.push(c);
    if (all.length === before && page > 1) break;
  }
  return all.sort((a, b) => (b.discountType === "PERCENT" ? b.value : 0) - (a.discountType === "PERCENT" ? a.value : 0));
}

export function destaque(c: BabyCoupon) {
  return c.discountType === "PERCENT" ? `até ${c.value}% OFF` : `R$ ${c.value} OFF`;
}
export function categoria(c: BabyCoupon) {
  return /brinquedo|toys/i.test(c.title + c.container) && !/beb[êe]|baby/i.test(c.title) ? "Brinquedos e Bebês" : "Bebês";
}

export function couponText(c: BabyCoupon, link: string) {
  return [
    `🎟️ *CUPONS LIBERADOS NO MERCADO LIVRE*`,
    `Saíram cupons novos para *${categoria(c)}*, com *${destaque(c)}* em produtos selecionados.`,
    ``,
    `📲 *Onde ativar:* no app do Mercado Livre, abra *Cupons*, escolha *Brinquedos, Hobbies e Bebês* e toque em *Aplicar*. O desconto aparece sozinho na compra.`,
    ``,
    link ? `🛒 Produtos com cupom: ${link}` : "",
    `⚠️ Corre que esgota!`,
  ]
    .filter((l, i, a) => l !== "" || a[i - 1] !== "")
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}

export function babyGroups() {
  return db().prepare("SELECT jid, name FROM groups WHERE role = 'baby'").all() as { jid: string; name: string }[];
}

/**
 * Monta e põe na fila o post de cupons para o grupo (marcando todos).
 * force: manda mesmo que esse cupom já tenha sido anunciado.
 */
export async function queueCouponPost(opts: { force?: boolean; jid?: string } = {}): Promise<string> {
  const s = getSettings();
  const groups = babyGroups().filter((g) => !opts.jid || g.jid === opts.jid);
  if (!groups.length) return "sem grupo Mamãe & Bebê";
  const list = await fetchBabyCoupons(s);
  const results: string[] = [];
  for (const g of groups) {
    const c = list.find((x) => opts.force || !getState(`cuponsLiberados:${g.jid}:${x.campaignId}`));
    if (!c) {
      results.push(`${g.name}: nenhum cupom novo`);
      continue;
    }
    const { generatorLink } = await import("./affiliate.ts");
    let link = "";
    try {
      link = await generatorLink(`${c.listUrl}?coupon_campaign_id=${c.campaignId}`, s);
    } catch (e) {
      log("warn", `Cupons liberados: não gerei o meli.la da lista ${c.container}: ${(e as Error).message}`);
      results.push(`${g.name}: sem meli.la (${(e as Error).message})`);
      continue; // nunca posta sem o nosso link
    }
    const text = couponText(c, link);
    const { couponCard } = await import("./couponcard.ts");
    const img = await couponCard({ categoria: categoria(c), destaque: destaque(c), logo: "baby" });
    const messageId = `cupons-${g.jid.split("@")[0]}-${c.campaignId}-${Date.now()}`;
    const file = path.join(/*turbopackIgnore: true*/ MEDIA_DIR, `${messageId.replace(/[^\w-]/g, "")}.jpg`);
    fs.writeFileSync(file, img);
    db()
      .prepare(
        `INSERT INTO posts (message_id, source_jid, source_name, original_text, formatted_text, data_json, media_path, media_mime, origin, status, reason, dest)
         VALUES (?, 'ml:cupons', 'Cupons do Mercado Livre', ?, ?, ?, ?, 'image/jpeg', 'cupons', 'queued', 'Liberado por você', ?)`,
      )
      .run(messageId, c.title, text, JSON.stringify({ mentionAll: true, coupon: c, data: { titulo: c.title, link } }), file, g.jid);
    setState(`cuponsLiberados:${g.jid}:${c.campaignId}`, new Date().toISOString());
    setState(`cuponsLiberadosDay:${g.jid}`, today());
    log("info", `Cupons liberados na fila de ${g.name}: ${c.title} (${destaque(c)})`);
    results.push(`${g.name}: ${c.title} na fila`);
  }
  return results.join(" · ");
}

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: getSettings().timezone || "America/Sao_Paulo" }).format(new Date());
const hourNow = () =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: getSettings().timezone || "America/Sao_Paulo", hour: "2-digit", hour12: false }).format(new Date()));

/**
 * Roda com o worker: no máximo um post de cupons por dia por grupo, entre 10h e 20h,
 * e só quando há um cupom de bebê que ainda não anunciamos.
 */
export async function couponTick(): Promise<string> {
  if (getState("cuponsLiberadosOff") === "1") return "desligado";
  const h = hourNow();
  if (h < 10 || h >= 20) return "fora do horário";
  const last = Number(getState("cuponsLiberadosCheck") || 0);
  if (Date.now() - last < 60 * 60_000) return "aguardando";
  setState("cuponsLiberadosCheck", String(Date.now()));
  const t = today();
  const pending = babyGroups().filter((g) => getState(`cuponsLiberadosDay:${g.jid}`) !== t);
  if (!pending.length) return "já postou hoje";
  const out: string[] = [];
  for (const g of pending) out.push(await queueCouponPost({ jid: g.jid }).catch((e) => `erro: ${(e as Error).message}`));
  return out.join(" · ");
}
