/**
 * Cupons com código do Mercado Livre (Arthur, 05/dez): "só coloque cupom MUNDOINFANTIL no produto que aplica".
 *
 * 1. Os canais do Telegram que já lemos soltam códigos ("Cupom: MUNDOINFANTIL") o tempo todo. Cada código
 *    novo é guardado aqui como "novo".
 * 2. Ativar o código na conta é manual (o "Inserir código" do ML tem reCAPTCHA). Depois de ativado, a página
 *    "Meus cupons" (cupons/active) traz, com o cookie da sessão, o código em texto, a campanha, o mínimo e a validade.
 * 3. Na montagem do post, a página do produto (também com o cookie) lista os cupons que valem nele
 *    ("coupons":[{"id":"<campanha>",...,"status":"applied"}]). Se uma campanha de código ativo bater, o post
 *    ganha a linha do cupom.
 */
import { db, log } from "./db.ts";
import { getSettings, getState, setState, type Settings } from "./settings.ts";
import { UA } from "./links.ts";

export type Coupon = {
  code: string;
  status: "novo" | "ativo" | "expirado";
  campaign_id: string | null;
  title: string | null;
  min_amount: string | null;
  cap: string | null;
  expires_at: string | null;
  channels: string;
  seen: number;
  first_seen: string;
  last_seen: string;
  synced_at: string | null;
};

function ensureTable() {
  db().exec(`
    CREATE TABLE IF NOT EXISTS coupons (
      code        TEXT PRIMARY KEY,
      status      TEXT NOT NULL DEFAULT 'novo',
      campaign_id TEXT,
      title       TEXT,
      min_amount  TEXT,
      cap         TEXT,
      expires_at  TEXT,
      channels    TEXT NOT NULL DEFAULT '',
      seen        INTEGER NOT NULL DEFAULT 0,
      first_seen  TEXT NOT NULL DEFAULT (datetime('now')),
      last_seen   TEXT NOT NULL DEFAULT (datetime('now')),
      synced_at   TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_coupons_campaign ON coupons(campaign_id);
  `);
}
let ready = false;
function t() {
  if (!ready) {
    ensureTable();
    ready = true;
  }
  return db();
}

/** Palavras que aparecem depois de "cupom" e não são código. */
const NOT_CODE = /^(DE|DO|DA|NA|NO|EM|OFF|PARA|PRA|NA|VALIDO|VÁLIDO|DESCONTO|APLICADO|ATIVO|ATIVE|RESGATE|AQUI|LINK|ABAIXO|NOVO|MELI|ML|PIX|FRETE|GRATIS|GRÁTIS|LOJA|PRODUTO|PAGINA|PÁGINA)$/;

/** Códigos escritos no texto: "Cupom: MUNDOINFANTIL", "🎟 CUPOM: ECONOMIZAMELI", "use o cupom `MODODIVA`". */
export function extractCodes(text: string): string[] {
  const out = new Set<string>();
  const re = /(?:cupom|cupon|c[óo]digo)(?:\s+de\s+desconto)?\s*[:\-–]?\s*[*_`"'“”]*\s*([A-Z0-9][A-Z0-9_-]{3,24})\b/gi;
  for (const m of text.matchAll(re)) {
    const c = m[1].toUpperCase();
    // código de verdade vem em maiúsculas no texto e tem letra
    if (m[1] !== c || !/[A-Z]/.test(c) || NOT_CODE.test(c)) continue;
    out.add(c);
  }
  return [...out];
}

/** Guarda os códigos de uma mensagem de canal (só quando a mensagem é do Mercado Livre). */
export function harvestCodes(text: string, channel: string): string[] {
  if (!/meli\.la|mercadoli[vb]re|\bmeli\b|mercado livre/i.test(text)) return [];
  const codes = extractCodes(text);
  if (!codes.length) return [];
  const get = t().prepare("SELECT channels FROM coupons WHERE code = ?");
  const ins = t().prepare("INSERT INTO coupons (code, channels, seen) VALUES (?, ?, 1)");
  const upd = t().prepare("UPDATE coupons SET seen = seen + 1, last_seen = datetime('now'), channels = ? WHERE code = ?");
  for (const code of codes) {
    const row = get.get(code) as { channels: string } | undefined;
    if (!row) {
      ins.run(code, channel);
      log("info", `Cupom novo nos canais: ${code} (${channel}). Ative em Cupons para ele entrar nos posts.`);
    } else {
      const set = new Set(row.channels.split(",").filter(Boolean));
      set.add(channel);
      upd.run([...set].join(","), code);
    }
  }
  return codes;
}

function meliHeaders(s: Settings) {
  return { "user-agent": UA, "accept-language": "pt-BR,pt;q=0.9", accept: "text/html", cookie: s.meliCookie };
}

/** Os objetos {"campaignId":...} da página de cupons. */
function couponCards(html: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  let p = -1;
  while ((p = html.indexOf('{"campaignId":"', p + 1)) >= 0) {
    let d = 0;
    let e = p;
    let str = false;
    for (; e < html.length; e++) {
      const ch = html[e];
      if (str) {
        if (ch === "\\") e++;
        else if (ch === '"') str = false;
      } else if (ch === '"') str = true;
      else if (ch === "{") d++;
      else if (ch === "}") {
        d--;
        if (!d) break;
      }
    }
    try {
      out.push(JSON.parse(html.slice(p, e + 1)));
    } catch {
      /* card quebrado */
    }
  }
  return out;
}

/**
 * Lê "Meus cupons" do ML com o cookie e atualiza os códigos ativados (campanha, mínimo, limite, validade).
 * Códigos que sumiram de lá viram "expirado".
 */
export async function syncMyCoupons(s: Settings = getSettings()): Promise<{ ok: boolean; active: number; error?: string }> {
  if (!s.meliCookie) return { ok: false, active: 0, error: "Cookie do Mercado Livre não configurado" };
  const r = await fetch("https://www.mercadolivre.com.br/cupons/active", { headers: meliHeaders(s), signal: AbortSignal.timeout(20000) });
  const html = await r.text();
  if (!r.ok) return { ok: false, active: 0, error: `Meus cupons respondeu ${r.status}` };
  if (!/Meus cupons/i.test(html)) return { ok: false, active: 0, error: "Meus cupons não abriu (sessão do ML expirada?)" };
  const cards = couponCards(html).filter((c) => c.activationType === "INPUT_CODE" && typeof c.code === "string" && c.code);
  const up = t().prepare(
    `INSERT INTO coupons (code, status, campaign_id, title, min_amount, cap, expires_at, synced_at)
     VALUES (?, 'ativo', ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(code) DO UPDATE SET status = 'ativo', campaign_id = excluded.campaign_id, title = excluded.title,
       min_amount = excluded.min_amount, cap = excluded.cap, expires_at = excluded.expires_at, synced_at = excluded.synced_at`,
  );
  const codes: string[] = [];
  for (const c of cards) {
    const code = String(c.code).toUpperCase();
    const title = (c.title as { text?: string } | undefined)?.text || null;
    const amount = c.amount as { minAmount?: string; capAmount?: string } | undefined;
    const exp = (c.futureCouponInfo as { expiration_date?: string } | undefined)?.expiration_date || null;
    up.run(code, String(c.campaignId), title, amount?.minAmount || null, amount?.capAmount || null, exp);
    codes.push(code);
  }
  // ativos que não estão mais em "Meus cupons": usados, vencidos ou esgotados
  const gone = t().prepare(`SELECT code FROM coupons WHERE status = 'ativo'`).all() as { code: string }[];
  const exp = t().prepare(`UPDATE coupons SET status = 'expirado', synced_at = datetime('now') WHERE code = ?`);
  for (const g of gone) if (!codes.includes(g.code)) exp.run(g.code);
  setState("couponsSyncedAt", new Date().toISOString());
  return { ok: true, active: codes.length };
}

/** Sincroniza "Meus cupons" no máximo a cada `minutes`. */
export async function syncIfStale(minutes = 30) {
  const last = Date.parse(getState("couponsSyncedAt") || "") || 0;
  if (Date.now() - last < minutes * 60_000) return;
  setState("couponsSyncedAt", new Date().toISOString());
  const r = await syncMyCoupons().catch((e) => ({ ok: false, active: 0, error: (e as Error).message }));
  if (!r.ok) log("warn", `Cupons: ${r.error}`);
}

function activeCoupons(): Coupon[] {
  return t()
    .prepare(
      `SELECT * FROM coupons WHERE status = 'ativo' AND campaign_id IS NOT NULL
       AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%MZ','now'))`,
    )
    .all() as Coupon[];
}

/** IDs das campanhas de cupom que a página do produto diz que valem nele. */
export function productCouponCampaigns(html: string): Set<string> {
  const ids = new Set<string>();
  for (const m of html.matchAll(/"coupons":\[([^\]]*)\]/g)) for (const x of m[1].matchAll(/"id":"(\d{5,12})"/g)) ids.add(x[1]);
  for (const m of html.matchAll(/"campaigns":\[([^\]]*)\]/g)) for (const x of m[1].matchAll(/"id":"(\d{5,12})","type":"MELI_COUPON"/g)) ids.add(x[1]);
  return ids;
}

/**
 * O código de cupom ativo que vale para o produto, ou "" se nenhum vale.
 * Abre a página do produto com o cookie (os cupons ativados na conta aparecem nela).
 */
export async function couponForProduct(productUrl: string, s: Settings = getSettings()): Promise<string> {
  if (!s.meliCookie || !productUrl) return "";
  await syncIfStale().catch(() => {});
  const list = activeCoupons();
  if (!list.length) return "";
  try {
    const r = await fetch(productUrl, { headers: meliHeaders(s), signal: AbortSignal.timeout(15000) });
    const html = await r.text();
    const ids = productCouponCampaigns(html);
    const hit = list.find((c) => c.campaign_id && ids.has(c.campaign_id));
    return hit?.code || "";
  } catch (e) {
    log("warn", `Cupons: não abri ${productUrl.split("?")[0]}: ${(e as Error).message}`);
    return "";
  }
}

export function listCoupons(): Coupon[] {
  return t()
    .prepare(
      `SELECT * FROM coupons ORDER BY CASE status WHEN 'novo' THEN 0 WHEN 'ativo' THEN 1 ELSE 2 END, last_seen DESC LIMIT 300`,
    )
    .all() as Coupon[];
}

export function setCouponStatus(code: string, status: Coupon["status"]) {
  t().prepare("UPDATE coupons SET status = ? WHERE code = ?").run(status, code.toUpperCase());
}

export function deleteCoupon(code: string) {
  t().prepare("DELETE FROM coupons WHERE code = ?").run(code.toUpperCase());
}
