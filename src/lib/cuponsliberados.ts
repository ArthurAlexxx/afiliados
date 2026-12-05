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

export const COUPONS_PAGE = "https://www.mercadolivre.com.br/cupons/filter?all=true&tb_vertical=true";
const BABY = /beb[êe]|baby|infantil|fralda|mam[ãa]e|kids|crian/i;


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

/**
 * O servidor não consegue abrir a página de Cupons do ML (captcha "web-risk-verification"). Os cupons chegam
 * pelo favorito "Mandar cupons pro painel", clicado na página de Cupons do ML no navegador do Arthur.
 */
export function saveBabyCoupons(rows: BabyCoupon[]) {
  const clean = rows
    .filter((c) => c && /^\d{5,12}$/.test(String(c.campaignId)) && c.title && c.container)
    .map((c) => ({
      campaignId: String(c.campaignId),
      title: String(c.title).slice(0, 120),
      discountType: c.discountType === "FIXED" ? ("FIXED" as const) : ("PERCENT" as const),
      value: Number(c.value) || 0,
      minAmount: Number(c.minAmount) || null,
      cap: c.cap ? String(c.cap).slice(0, 60) : null,
      expires: c.expires ? String(c.expires).slice(0, 40) : null,
      container: String(c.container).slice(0, 80),
      listUrl: `https://lista.mercadolivre.com.br/_Container_${String(c.container).trim().replace(/\s+/g, "-")}`,
    }));
  setState("babyCoupons", JSON.stringify({ at: new Date().toISOString(), rows: clean }));
  return clean.length;
}

export function storedBabyCoupons(): { at: string | null; rows: BabyCoupon[] } {
  try {
    const v = JSON.parse(getState("babyCoupons") || "null");
    if (v && Array.isArray(v.rows)) {
      const rows = (v.rows as BabyCoupon[]).filter((c) => !c.expires || Date.parse(c.expires) > Date.now());
      rows.sort((a, b) => (b.discountType === "PERCENT" ? b.value : 0) - (a.discountType === "PERCENT" ? a.value : 0));
      return { at: v.at || null, rows };
    }
  } catch {
    /* nada guardado */
  }
  return { at: null, rows: [] };
}

export async function fetchBabyCoupons(): Promise<BabyCoupon[]> {
  return storedBabyCoupons().rows;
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
  const list = await fetchBabyCoupons();
  if (!list.length) return "nenhum cupom guardado (use o favorito na página de Cupons do ML)";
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
export async function couponTick(opts: { now?: boolean } = {}): Promise<string> {
  if (getState("cuponsLiberadosOff") === "1") return "desligado";
  const h = hourNow();
  if (h < 10 || h >= 20) return "fora do horário";
  const last = Number(getState("cuponsLiberadosCheck") || 0);
  if (!opts.now && Date.now() - last < 15 * 60_000) return "aguardando";
  // cupons lidos há mais de 36h podem ter acabado
  const at = Date.parse(storedBabyCoupons().at || "") || 0;
  if (Date.now() - at > 36 * 3600_000) return "cupons desatualizados";
  setState("cuponsLiberadosCheck", String(Date.now()));
  const t = today();
  const pending = babyGroups().filter((g) => getState(`cuponsLiberadosDay:${g.jid}`) !== t);
  if (!pending.length) return "já postou hoje";
  const out: string[] = [];
  for (const g of pending) out.push(await queueCouponPost({ jid: g.jid }).catch((e) => `erro: ${(e as Error).message}`));
  return out.join(" · ");
}

/**
 * Código do favorito (bookmarklet). Clicado em qualquer página do mercadolivre.com.br com a conta logada:
 * lê até 5 páginas de Cupons > Brinquedos, Hobbies e Bebês (mesma lógica de parseBabyCoupons) e manda pro painel.
 */
export function bookmarklet(ingestUrl: string): string {
  const js = `(async()=>{const U=${JSON.stringify(ingestUrl)};const P=${JSON.stringify(COUPONS_PAGE)};
const toast=t=>{let d=document.getElementById('__2r');if(!d){d=document.createElement('div');d.id='__2r';d.style.cssText='position:fixed;z-index:2147483647;top:16px;left:50%;transform:translateX(-50%);background:#2D3277;color:#fff;padding:12px 18px;border-radius:10px;font:600 14px sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3)';document.body.appendChild(d)}d.textContent=t};
const at=(h,st)=>{let d=0,s=false;for(let e=st;e<h.length;e++){const c=h[e];if(s){if(c==='\\\\')e++;else if(c==='"')s=false}else if(c==='"')s=true;else if(c==='{')d++;else if(c==='}'&&--d===0){try{return JSON.parse(h.slice(st,e+1))}catch(x){return null}}}return null};
const all=(h,m)=>{const o=[];let p=-1;while((p=h.indexOf(m,p+1))>=0){const x=at(h,p);if(x)o.push(x)}return o};
const B=/beb[êe]|baby|infantil|fralda|mam[ãa]e|kids|crian/i;const out=new Map();
try{toast('2R: lendo cupons de bebê…');for(let pg=1;pg<=5;pg++){const r=await fetch(pg===1?P:P+'&page='+pg,{credentials:'include'});const h=await r.text();
if(/captcha|login\\/identification/.test(r.url)){toast('2R: entre na sua conta do ML e tente de novo');return}
const cards=new Map();for(const c of all(h,'{"campaignId":"'))cards.set(String(c.campaignId),c);const before=out.size;
for(const o of all(h,'{"campaign_id":"')){const id=String(o.campaign_id);if(o.created_by!=='meli'||out.has(id))continue;const c=cards.get(id);if(!c||c.activationType==='INPUT_CODE')continue;
const title=(c.title&&c.title.text)||'';const cont=((o.segmentations||{}).containers||[]).map(x=>x.name).find(Boolean);if(!cont||!B.test(title+' '+cont)||/internacional|cbt/i.test(title+' '+cont))continue;
out.set(id,{campaignId:id,title,discountType:o.discount_type,value:o.discount_value,minAmount:o.min_amount,cap:c.amount&&c.amount.capAmount,expires:c.futureCouponInfo&&c.futureCouponInfo.expiration_date,container:cont})}
if(pg>1&&out.size===before)break}
await fetch(U,{method:'POST',mode:'no-cors',headers:{'content-type':'text/plain'},body:JSON.stringify({rows:[...out.values()]})});
toast('2R: '+out.size+' cupom(ns) de bebê enviados pro painel ✓');setTimeout(()=>{const d=document.getElementById('__2r');d&&d.remove()},6000)}catch(e){toast('2R: erro '+e.message)}})()`;
  return "javascript:" + encodeURIComponent(js.replace(/\n/g, ""));
}
