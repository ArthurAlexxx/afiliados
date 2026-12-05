/**
 * Grupo geral de ofertas (Arthur, 04/dez): copia os maiores canais de ofertas do Telegram.
 *
 * Lê a página pública de cada canal (t.me/s/<canal>, não precisa de login), e cada post novo
 * com link do Mercado Livre vira um post no grupo marcado como "Geral": mesma foto do canal,
 * nosso template e o link trocado pelo nosso. Amazon/Shopee e afins são descartados (não rendem
 * comissão). O mesmo produto vindo de dois canais sai uma vez só.
 */
import fs from "node:fs";
import path from "node:path";
import { db, log, MEDIA_DIR } from "./db.ts";
import { getSettings, getState, setState } from "./settings.ts";
import { UA, fetchHtml } from "./links.ts";
import { formatPrice, manchete, renderTemplate, withSourceNotes } from "./parser.ts";
import { buildPost } from "./pipeline.ts";

export const DEFAULT_CHANNELS = ["pobres", "urubupromo", "xetdaspromocoes", "cuponsjersu", "promotop"];

export type TgMessage = { id: number; post: string; text: string; photo: string | null; date: string | null };
export type TgChannel = { username: string; title: string; messages: TgMessage[] };

export function telegramChannels(): string[] {
  try {
    const v = JSON.parse(getState("tgChannels") || "null");
    if (Array.isArray(v)) return v.map(String);
  } catch {
    /* padrão */
  }
  return DEFAULT_CHANNELS;
}

export function setTelegramChannels(list: string[]) {
  const clean = [...new Set(list.map(normalizeChannel).filter(Boolean))];
  setState("tgChannels", JSON.stringify(clean));
  return clean;
}

export function normalizeChannel(s: string) {
  return String(s || "")
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/^(www\.)?t\.me\/(s\/)?/, "")
    .replace(/^@/, "")
    .split(/[/?#]/)[0]
    .replace(/[^\w]/g, "");
}

export function generalGroup() {
  return db().prepare("SELECT jid, name FROM groups WHERE role = 'general' ORDER BY name LIMIT 1").get() as
    | { jid: string; name: string }
    | undefined;
}

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#039;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");

/** HTML do texto do post → texto do WhatsApp (links pelo href, que nunca vem cortado). */
export function htmlToText(html: string) {
  let t = html.replace(/<br\s*\/?>/gi, "\n");
  t = t.replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, inner: string) => {
    const label = decode(inner.replace(/<[^>]+>/g, "")).trim();
    const url = decode(href);
    if (/^https?:\/\/t\.me\//.test(url) || url.startsWith("?q=")) return label; // hashtag/menção
    if (!label || /^https?:\/\/|^[\w-]+\.[\w.-]+\//.test(label)) return url;
    return `${label} ${url}`;
  });
  t = t.replace(/<i class="emoji"[^>]*><b>([\s\S]*?)<\/b><\/i>/gi, "$1");
  t = t.replace(/<(b|strong)>([\s\S]*?)<\/\1>/gi, "*$2*");
  t = t.replace(/<(i|em)>([\s\S]*?)<\/\1>/gi, "_$2_");
  t = t.replace(/<(s|del|strike)>([\s\S]*?)<\/\1>/gi, "~$2~");
  t = t.replace(/<[^>]+>/g, "");
  return decode(t)
    .replace(/\*\s*\*/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Nome do produto no padrão dos canais: 1º bloco em CAIXA ALTA é chamada ("HOJE NAO DENGOSO",
 * "BAIXOU!"), o nome vem depois, às vezes com "- " na frente. Pula preço, link, loja, cupom e frete.
 */
export function telegramTitle(text: string): string {
  const plain = text.replace(/[*_~]/g, "");
  const paras = plain.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const isHook = (l: string) => {
    const letters = l.replace(/[^\p{L}]/gu, "");
    return letters.length > 0 && letters.replace(/[^\p{Lu}]/gu, "").length / letters.length >= 0.6;
  };
  const start = paras.length > 1 && isHook(paras[0].split("\n")[0]) ? 1 : 0;
  const BAD = /https?:\/\/|R\$|^\s*(de|por|ou)\b.*\d|\d+x\b|\bloja\b|vendido|cupom|frete|link|oferta regional|selecione|programe e poupe|à vista|no pix|menor valor/i;
  for (const para of paras.slice(start)) {
    for (const raw of para.split("\n")) {
      const l = raw.replace(/^[\s\-–•▪️➡️👉🔥]+/u, "").replace(/^[^\p{L}\p{N}]+/u, "").trim();
      if (l.length < 8 || !/\p{Ll}/u.test(l) || BAD.test(l)) continue;
      return l;
    }
  }
  return "";
}

export function parseChannelPage(html: string, username: string): TgChannel {
  const title = decode((html.match(/<div class="tgme_channel_info_header_title"[^>]*>([\s\S]*?)<\/div>/)?.[1] || username).replace(/<[^>]+>/g, "")).trim();
  const messages: TgMessage[] = [];
  const blocks = html.split(/<div class="tgme_widget_message_wrap/).slice(1);
  for (const b of blocks) {
    const post = b.match(/data-post="([^"]+)"/)?.[1];
    if (!post) continue;
    const id = Number(post.split("/").pop());
    if (!Number.isFinite(id)) continue;
    const textHtml = b.match(/<div class="tgme_widget_message_text js-message_text"[^>]*>([\s\S]*?)<\/div>/)?.[1] || "";
    const photo = b.match(/tgme_widget_message_photo_wrap[^"]*"[^>]*background-image:url\('([^']+)'\)/)?.[1] || null;
    const date = b.match(/<time[^>]*datetime="([^"]+)"/)?.[1] || null;
    messages.push({ id, post, text: htmlToText(textHtml), photo: photo ? decode(photo) : null, date });
  }
  messages.sort((a, b) => a.id - b.id);
  return { username, title, messages };
}

export async function fetchChannel(username: string): Promise<TgChannel> {
  const r = await fetch(`https://t.me/s/${username}`, {
    headers: { "user-agent": UA, accept: "text/html", "accept-language": "pt-BR,pt;q=0.9" },
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`t.me/s/${username} respondeu ${r.status}`);
  return parseChannelPage(await r.text(), username);
}

function saveMedia(id: string, buf: Buffer, mime: string) {
  const ext = mime.includes("png") ? "png" : "jpg";
  const file = path.join(/*turbopackIgnore: true*/ MEDIA_DIR, `${id.replace(/[^\w-]/g, "")}.${ext}`);
  fs.writeFileSync(file, buf);
  return file;
}

const num = (x: string) => Number(String(x || "").replace(/\./g, "").replace(",", "."));

/**
 * Preço riscado real do anúncio no Mercado Livre (o canal às vezes não escreve o "DE").
 * Só vale se o preço atual do anúncio bate com o do post (±3%). Nunca inventa desconto.
 */
export async function meliPrices(url: string): Promise<{ price: number; original: number | null } | null> {
  const html = await fetchHtml(url, 15000);
  if (!html) return null;
  const price = Number(html.match(/<meta[^>]+itemprop=["']price["'][^>]+content=["']([\d.]+)["']/i)?.[1] || NaN);
  if (!Number.isFinite(price) || price <= 0) return null;
  const original = Number(html.match(/"original_price":\s*([\d.]+)/)?.[1] || NaN);
  return { price, original: Number.isFinite(original) && original > price ? original : null };
}

/** Um post do canal → post na fila do grupo geral. */
async function ingest(ch: TgChannel, m: TgMessage, dest: { jid: string; name: string }): Promise<string> {
  const messageId = `tg-${m.post.replace("/", "-")}`;
  if (db().prepare("SELECT 1 FROM posts WHERE message_id = ?").get(messageId)) return "repetida";
  if (!m.text) return "sem texto";
  // aviso de cupom/lista (não é produto): o link abre uma lista e o 1º item dela vira um produto aleatório
  // (Arthur, 04/dez: "Válido na Lista" virou um travesseiro)
  if (/produtos selecionados|v[áa]lido (na|em) (lista|produtos)|limite de R\$\s*[\d.]+\s*(de\s*)?OFF|resgate o cupom/i.test(m.text)) {
    db()
      .prepare(
        `INSERT OR IGNORE INTO posts (message_id, source_jid, source_name, original_text, formatted_text, origin, status, reason, dest)
         VALUES (?, ?, ?, ?, '', 'telegram', 'skipped', 'Aviso de cupom/lista, não é um produto', ?)`,
      )
      .run(messageId, `tg:${ch.username}`, ch.title, m.text, dest.jid);
    return "skipped (cupom/lista)";
  }
  // oferta velha (canal voltou a responder depois de um tempo): não posta
  if (m.date && Date.now() - Date.parse(m.date) > 90 * 60_000) return "velha";

  const s = getSettings();
  const built = await buildPost(m.text, s, { groupName: ch.title, wantImage: s.sendImage && !m.photo, titulo: telegramTitle(m.text) || undefined });
  let status: string = built.status === "pending" ? "queued" : built.status;
  let reason = built.reason;
  const ml = built.conversions.filter((c) => c.ok && c.affiliateUrl);
  if (status === "queued" && !ml.length) {
    status = "skipped";
    reason = "Sem link do Mercado Livre (Amazon, Shopee etc. não rendem comissão)";
  }
  if (status === "queued" && built.productKey) {
    const hours = Math.max(12, s.dedupHours || 0);
    const dup = db()
      .prepare(
        `SELECT id FROM posts WHERE product_key = ? AND dest = ? AND status IN ('queued','sending','sent')
         AND created_at >= datetime('now', ?) LIMIT 1`,
      )
      .get(built.productKey, dest.jid, `-${hours * 60} minutes`) as { id: number } | undefined;
    if (dup) {
      status = "duplicate";
      reason = `Mesmo produto já postado/na fila (#${dup.id}) nas últimas ${hours}h`;
    }
  }

  // sem "DE" no post: procura o preço riscado no próprio anúncio do ML (desconto real, nunca inventado)
  if (status === "queued" && !built.data.preco_antigo && ml[0]?.canonical) {
    try {
      const mp = await meliPrices(ml[0].canonical);
      const postPrice = num(built.data.preco);
      const same = mp && (!postPrice || Math.abs(mp.price - postPrice) / mp.price <= 0.03);
      if (mp?.original && same) {
        const pct = Math.round((1 - mp.price / mp.original) * 100);
        if (pct >= 5) {
          const d = built.data as typeof built.data & Record<string, string>;
          d.preco_antigo = formatPrice(mp.original);
          if (!d.preco) d.preco = formatPrice(mp.price);
          d.desconto_pct = String(pct);
          d.desconto = `(-${pct}%)`;
          d.manchete = manchete(d);
          built.formatted = withSourceNotes(renderTemplate(s.template, d), m.text, d.cupom);
          log("info", `Telegram: desconto real do anúncio ML para "${d.titulo}": de R$ ${d.preco_antigo} por R$ ${d.preco} (-${pct}%)`);
        }
      }
    } catch (e) {
      log("warn", `Telegram: não li o preço do anúncio ML: ${(e as Error).message}`);
    }
  }

  let mediaPath: string | null = null;
  let mediaMime: string | null = null;
  const img = m.photo || built.productImage;
  if (status === "queued" && s.sendImage && img) {
    try {
      const r = await fetch(img, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20000) });
      const mime = (r.headers.get("content-type") || "image/jpeg").split(";")[0];
      if (r.ok && mime.startsWith("image/")) {
        // mesma identidade do grupo de perfumes: marca 2R PROMOS + etiqueta "BAIXOU -X%" (Arthur, 04/dez)
        const raw = Buffer.from(await r.arrayBuffer());
        const pct = Number(built.data.desconto_pct) || null;
        const { brand } = await import("./curation.ts");
        // Arthur (04/dez): sem "OFERTA R$ x". Card só com desconto real; sem desconto, só a marca.
        const out = await brand(raw, pct, s, "bold").catch((e) => {
          log("warn", `Telegram: não consegui pôr a marca na foto de ${m.post}: ${(e as Error).message}`);
          return null;
        });
        if (out) {
          mediaPath = saveMedia(messageId, out, "image/jpeg");
          mediaMime = "image/jpeg";
        } else if (!mime.includes("webp")) {
          mediaPath = saveMedia(messageId, raw, mime);
          mediaMime = mime;
        }
      }
    } catch (e) {
      log("warn", `Telegram: não consegui baixar a foto de ${m.post}: ${(e as Error).message}`);
    }
  }

  const info = db()
    .prepare(
      `INSERT INTO posts (message_id, source_jid, source_name, original_text, formatted_text, data_json,
        media_path, media_mime, product_key, origin, status, reason, dest)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'telegram', ?, ?, ?)`,
    )
    .run(
      messageId,
      `tg:${ch.username}`,
      ch.title,
      m.text,
      built.formatted,
      JSON.stringify({ data: built.data, conversions: built.conversions, telegram: `https://t.me/${m.post}` }),
      mediaPath,
      mediaMime,
      built.productKey,
      status,
      reason,
      dest.jid,
    );
  return `${status} #${info.lastInsertRowid}`;
}

type G = typeof globalThis & { __tgRunning?: boolean };

/** Uma rodada: olha todos os canais e põe os posts novos na fila do grupo geral. */
export async function pollTelegram(): Promise<string> {
  const g = globalThis as G;
  if (g.__tgRunning) return "ocupado";
  g.__tgRunning = true;
  try {
    const dest = generalGroup();
    if (!dest) return "sem grupo geral";
    const out: string[] = [];
    for (const u of telegramChannels()) {
      try {
        const ch = await fetchChannel(u);
        setState(`tg:title:${u}`, ch.title);
        setState(`tg:checked:${u}`, new Date().toISOString().slice(0, 19).replace("T", " "));
        const last = Number(getState(`tg:last:${u}`) || 0);
        const maxId = ch.messages.at(-1)?.id || last;
        if (!last) {
          // primeira vez: só marca onde está, não despeja o histórico no grupo
          setState(`tg:last:${u}`, String(maxId));
          out.push(`${u}: começou a acompanhar (#${maxId})`);
          continue;
        }
        const fresh = ch.messages.filter((m) => m.id > last);
        for (const m of fresh) {
          const r = await ingest(ch, m, dest).catch((e) => `erro: ${(e as Error).message}`);
          setState(`tg:last:${u}`, String(m.id));
          if (r !== "repetida") log("info", `Telegram ${ch.title} #${m.id} → ${r}`);
        }
        if (fresh.length) out.push(`${u}: ${fresh.length} novo(s)`);
      } catch (e) {
        log("warn", `Telegram ${u}: ${(e as Error).message}`);
      }
    }
    return out.join("; ") || "nada novo";
  } finally {
    g.__tgRunning = false;
  }
}

export function startTelegram() {
  const w = globalThis as typeof globalThis & { __tgWorker?: NodeJS.Timeout };
  if (w.__tgWorker) return;
  w.__tgWorker = setInterval(() => {
    pollTelegram().catch((e) => log("error", `Telegram: ${(e as Error).message}`));
  }, 60_000);
  setTimeout(() => pollTelegram().catch(() => {}), 20_000);
}
