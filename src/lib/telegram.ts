import { sistemaPausado } from "./pausa";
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
import { addCouponLine, buildPost } from "./pipeline.ts";
import { harvestCodes } from "./coupons.ts";

export const DEFAULT_CHANNELS = ["pobres", "urubupromo", "xetdaspromocoes", "cuponsjersu", "promotop"];
/** Canais só de bebê/infantil (Arthur, 05/dez): os que mais postam link do Mercado Livre. */
export const BABY_CHANNELS = ["babyofertas", "promocaozinha", "alebabykids"];

export type TgMessage = { id: number; post: string; text: string; photo: string | null; date: string | null };
export type TgChannel = { username: string; title: string; messages: TgMessage[] };

/**
 * Cada "feed" é um grupo nosso alimentado por canais do Telegram.
 * - general: 2R Promos, recebe tudo dos canais gerais.
 * - baby: 2R Promos Mamãe & Bebê, recebe tudo dos canais de bebê e, dos canais gerais, só o que for do nicho.
 */
export const FEEDS = {
  general: { role: "general", stateKey: "tgChannels", defaults: DEFAULT_CHANNELS, prefix: "tg", label: "Grupo geral" },
  baby: { role: "baby", stateKey: "tgChannels:baby", defaults: BABY_CHANNELS, prefix: "tgb", label: "Mamãe & Bebê" },
} as const;
export type Feed = keyof typeof FEEDS;
export const isFeed = (f: unknown): f is Feed => typeof f === "string" && f in FEEDS;

export function telegramChannels(feed: Feed = "general"): string[] {
  try {
    const v = JSON.parse(getState(FEEDS[feed].stateKey) || "null");
    if (Array.isArray(v)) return v.map(String);
  } catch {
    /* padrão */
  }
  return [...FEEDS[feed].defaults];
}

export function setTelegramChannels(list: string[], feed: Feed = "general") {
  const clean = [...new Set(list.map(normalizeChannel).filter(Boolean))];
  setState(FEEDS[feed].stateKey, JSON.stringify(clean));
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

export function feedGroup(feed: Feed = "general") {
  return db().prepare("SELECT jid, name FROM groups WHERE role = ? ORDER BY name LIMIT 1").get(FEEDS[feed].role) as
    | { jid: string; name: string }
    | undefined;
}

export function generalGroup() {
  return feedGroup("general");
}

// fronteira de palavra que entende acento: "FÔLEGO" não pode virar "LEGO" (Arthur, 05/dez: placa de vídeo no grupo de bebê)
const BABY_KW =
  /(?<![\p{L}\p{N}])(beb[êe]s?|baby|rec[ée]m[- ]nascid[oa]s?|infantil|infantis|infanto|crian[çc]as?|kids|fraldas?|len[çc]os? umedecidos?|mamadeiras?|chupetas?|mordedor|ber[çc]os?|carrinhos? de beb[êe]|cadeirinhas?|beb[êe] conforto|moises|enxoval|maternidade|gestantes?|amamenta\w*|andador(es)?|banheiras?|babador(es)?|bodies|body infantil|macac[ãa]o|sling|canguru|trocador|fraldário|manta|cueiros?|aspirador nasal|assaduras?|talco|pomada|sabonete infantil|col[ôo]nia infantil|tapete de atividades?|cercadinho|cadeira de alimenta[çc][ãa]o|copo de transi[çc][ãa]o|gravidez|gr[áa]vidas?|m[ãa]es?|mam[ãa]e|bomba extratora|tira[- ]leite|bab[áa] eletr[ôo]nica|brinquedos?|lego|hot ?wheels|barbie|bonecas?|bonecos?|pel[úu]cias?|quebra[- ]cabe[çc]as?|massinha|play-?doh|nerf|velotrol|triciclo|fisher[- ]?price|chicco|pampers|huggies|mamypoko|turma da m[ôo]nica|patrulha canina|peppa|galinha pintadinha)(?![\p{L}\p{N}])/iu;
const BABY_NOT = /(?<![\p{L}\p{N}])(baby ?doll|pet|pets|c[ãa]es|cachorros?|gatos?|caninos?)(?![\p{L}\p{N}])/iu;

/** Oferta de maternidade, bebê ou brinquedo? (filtra os canais gerais para o grupo Mamãe & Bebê) */
export function isBabyNiche(text: string, title = "") {
  // olha o nome do produto; a chamada do canal ("ATÉ O PC ANTIGO GANHA FÔLEGO") só quando não achamos o nome
  const t = (title || text).replace(/https?:\/\/\S+/g, " ");
  return BABY_KW.test(t) && !BABY_NOT.test(t);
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

/** Nome na marca d'água do Mamãe & Bebê (Arthur, 05/dez: o grupo agora é "Achadinhos 2R"). */
export const BABY_BRAND = "Achadinhos 2R";

/** Um post do canal → post na fila do grupo do feed (geral ou Mamãe & Bebê). */
let babyLogoCache: Buffer | null | undefined;
/** Logo oficial do 2R Promos Mamãe & Bebê (public/brand/2r-mamae-bebe-640.jpg). */
export function babyLogo(): Buffer | null {
  if (babyLogoCache === undefined) {
    try {
      babyLogoCache = fs.readFileSync(path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "brand", "2r-mamae-bebe-640.jpg"));
    } catch {
      babyLogoCache = null;
    }
  }
  return babyLogoCache;
}

type IngestOpts = { messageId?: string; sourceJid?: string; photoBuf?: Buffer | null; origin?: "telegram" | "whatsapp" };

async function ingest(ch: TgChannel, m: TgMessage, dest: { jid: string; name: string }, feed: Feed = "general", o: IngestOpts = {}): Promise<string> {
  const messageId = o.messageId || `${FEEDS[feed].prefix}-${m.post.replace("/", "-")}`;
  const sourceJid = o.sourceJid || `tg:${ch.username}`;
  const origin = o.origin || "telegram";
  if (db().prepare("SELECT 1 FROM posts WHERE message_id = ?").get(messageId)) return "repetida";
  if (!m.text) return "sem texto";
  // códigos de cupom do ML que o canal soltou (até nos avisos que não viram post)
  try {
    harvestCodes(m.text, ch.username);
  } catch (e) {
    log("warn", `Cupons: ${(e as Error).message}`);
  }
  // aviso de cupom/lista (não é produto): o link abre uma lista e o 1º item dela vira um produto aleatório
  // (Arthur, 04/dez: "Válido na Lista" virou um travesseiro)
  if (/produtos selecionados|v[áa]lido (na|em) (lista|produtos)|limite de R\$\s*[\d.]+\s*(de\s*)?OFF|resgate o cupom/i.test(m.text)) {
    db()
      .prepare(
        `INSERT OR IGNORE INTO posts (message_id, source_jid, source_name, original_text, formatted_text, origin, status, reason, dest)
         VALUES (?, ?, ?, ?, '', ?, 'skipped', 'Aviso de cupom/lista, não é um produto', ?)`,
      )
      .run(messageId, sourceJid, ch.title, m.text, origin, dest.jid);
    return "skipped (cupom/lista)";
  }
  // oferta velha (canal voltou a responder depois de um tempo): não posta
  if (m.date && Date.now() - Date.parse(m.date) > 90 * 60_000) return "velha";

  const s = getSettings();
  const built = await buildPost(m.text, s, { groupName: ch.title, wantImage: s.sendImage && !m.photo && !o.photoBuf, titulo: telegramTitle(m.text) || undefined });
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
          if (d.cupom && !built.formatted.includes(d.cupom)) built.formatted = addCouponLine(built.formatted, d.cupom);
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
  if (status === "queued" && s.sendImage && (o.photoBuf || img)) {
    try {
      let raw: Buffer | null = o.photoBuf || null;
      let mime = "image/jpeg";
      if (!raw && img) {
        const r = await fetch(img, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20000) });
        mime = (r.headers.get("content-type") || "image/jpeg").split(";")[0];
        if (r.ok && mime.startsWith("image/")) raw = Buffer.from(await r.arrayBuffer());
      }
      if (raw) {
        // mesma identidade do grupo de perfumes: marca 2R PROMOS + etiqueta "BAIXOU -X%" (Arthur, 04/dez)
        const pct = Number(built.data.desconto_pct) || null;
        const { brand } = await import("./curation.ts");
        // Arthur (04/dez): sem "OFERTA R$ x". Card só com desconto real; sem desconto, só a marca.
        // Mamãe & Bebê usa a logo própria na marca d'água (Arthur, 05/dez)
        const avatar = feed === "baby" ? babyLogo() : null;
        const out = await brand(raw, pct, s, "bold", null, avatar, feed === "baby" ? BABY_BRAND : null).catch((e) => {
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
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      messageId,
      sourceJid,
      ch.title,
      m.text,
      built.formatted,
      JSON.stringify({ data: built.data, conversions: built.conversions, ...(origin === "telegram" ? { telegram: `https://t.me/${m.post}` } : {}) }),
      mediaPath,
      mediaMime,
      built.productKey,
      origin,
      status,
      reason,
      dest.jid,
    );
  return `${status} #${info.lastInsertRowid}`;
}

/**
 * Grupos de WhatsApp de bebê (papel "Fonte bebê", Arthur 05/dez): cada promoção com link do Mercado Livre
 * vai para o Mamãe & Bebê, com a foto deles, a nossa marca e o nosso link. Não entra no banco de preços de perfumes.
 */
export async function ingestBabyWhatsApp(g: { jid: string; name: string }, messageId: string, text: string, photo: Buffer | null): Promise<string> {
  const dest = feedGroup("baby");
  if (!dest) return "sem grupo Mamãe & Bebê";
  const id = `wab-${messageId || Date.now()}`;
  // grupo de bebê também posta outras coisas (Arthur, 05/dez: cascata de Natal no Mamãe & Bebê): só entra o que for do nicho
  if (!isBabyNiche(text, telegramTitle(text))) {
    db()
      .prepare(
        `INSERT OR IGNORE INTO posts (message_id, source_jid, source_name, original_text, formatted_text, origin, status, reason, dest)
         VALUES (?, ?, ?, ?, '', 'whatsapp', 'skipped', 'Fora do nicho de bebê', ?)`,
      )
      .run(id, g.jid, g.name, text, dest.jid);
    return "skipped (fora do nicho)";
  }
  const ch: TgChannel = { username: g.jid, title: g.name, messages: [] };
  const m: TgMessage = { id: 0, post: id, text, photo: null, date: null };
  return ingest(ch, m, dest, "baby", { messageId: id, sourceJid: g.jid, photoBuf: photo, origin: "whatsapp" });
}

type G = typeof globalThis & { __tgRunning?: boolean };

/** Uma rodada: olha todos os canais e põe os posts novos na fila do grupo geral e do Mamãe & Bebê. */
export async function pollTelegram(): Promise<string> {
  if (sistemaPausado()) return "sistema pausado";
  const g = globalThis as G;
  if (g.__tgRunning) return "ocupado";
  g.__tgRunning = true;
  try {
    const general = generalGroup();
    const baby = feedGroup("baby");
    if (!general && !baby) return "sem grupo geral";
    const generalList = new Set(telegramChannels("general"));
    const babyList = new Set(telegramChannels("baby"));
    const out: string[] = [];
    for (const u of new Set([...generalList, ...babyList])) {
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
          if (general && generalList.has(u)) {
            const r = await ingest(ch, m, general, "general").catch((e) => `erro: ${(e as Error).message}`);
            if (r !== "repetida") log("info", `Telegram ${ch.title} #${m.id} → ${r}`);
          }
          // Mamãe & Bebê: tudo dos canais de bebê; dos gerais, só o que for do nicho
          if (baby && getState("babyLive") === "1" && (babyList.has(u) || (m.text && isBabyNiche(m.text, telegramTitle(m.text))))) {
            const r = await ingest(ch, m, baby, "baby").catch((e) => `erro: ${(e as Error).message}`);
            if (r !== "repetida") log("info", `Telegram ${ch.title} #${m.id} → Mamãe & Bebê: ${r}`);
          }
          setState(`tg:last:${u}`, String(m.id));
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
