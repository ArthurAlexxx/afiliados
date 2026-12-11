/**
 * Stories automáticos do Instagram (Arthur, 11/dez: "100% stories agora deve ser voltado ao grupo masculino" e
 * "o stories é no tipo do que te mandei"): um modelo só, no molde do print de referência, para o grupo
 * 2R Clube de Ofertas · Estilo Masculino.
 *
 * - Arte 9:16 (1080×1920): fundo escuro com a própria foto do produto desfocada, "NO GRUPO 2R CLUBE DE OFERTAS | 03"
 *   espaçado no topo, a foto num cartão de cantos redondos, o nome, o DE riscado ao lado do POR grande, o selo verde
 *   de % OFF e "Link na bio".
 * - Desenhada em SVG e passada para JPG pelo sharp, como as outras artes do painel.
 * - Faixas de cima (~230 px) e de baixo (~220 px) ficam livres: o Instagram põe o perfil e a caixa de resposta ali.
 */
import fs from "node:fs";
import sharp from "sharp";

export const STORY_W = 1080;
export const STORY_H = 1920;

export type StoryOffer = {
  title: string;
  de?: number | null;
  por: number;
  pct?: number | null;
  /** link http(s) da foto, caminho de arquivo, ou o buffer já baixado */
  image?: string | Buffer | null;
  store?: string | null;
};

/** O que vai na arte: a oferta e o número do story no dia (o "| 03" do topo). */
export type StoryInput = { offer: StoryOffer; n?: number | null };

/** Nome do grupo no topo da arte. */
export const STORY_GRUPO = "2R Clube de Ofertas";

const GREEN = "#22C55E";
const FONT = `font-family="Inter, DejaVu Sans, sans-serif"`;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const brl = (n: number) => "R$ " + n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Largura aproximada do texto no Inter (bom o bastante para quebrar linhas e medir caixinhas). */
function textW(s: string, size: number, weight = 800) {
  const k = weight >= 800 ? 0.6 : weight >= 600 ? 0.56 : 0.53;
  let w = 0;
  for (const ch of s) w += /[MWmw]/.test(ch) ? 1.35 : /[A-Z0-9%$]/.test(ch) ? 1.12 : /[il.,:;!|' ]/.test(ch) ? 0.5 : 1;
  return w * size * k;
}

/** Quebra o texto em linhas que cabem na largura; a última leva "…" se sobrar. */
function wrap(text: string, size: number, maxW: number, maxLines: number, weight = 800): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const out: string[] = [];
  let cur = "";
  let i = 0;
  for (; i < words.length; i++) {
    const t = (cur + " " + words[i]).trim();
    if (textW(t, size, weight) > maxW && cur) {
      out.push(cur);
      cur = words[i];
      if (out.length === maxLines) break;
    } else cur = t;
  }
  if (out.length < maxLines) {
    out.push(cur);
    cur = "";
  }
  if (out.length === maxLines && (cur || i < words.length - 1)) {
    let last = out[maxLines - 1];
    while (last.length > 3 && textW(last + "…", size, weight) > maxW) last = last.slice(0, -1);
    out[maxLines - 1] = last.replace(/[\s,.-]+$/, "") + "…";
  }
  return out;
}

/** Título do anúncio do ML mais curto e legível (tira cor, tamanho e excesso). */
export function shortTitle(t: string) {
  return t
    .replace(/\s+-\s+.*$/, "")
    .replace(/\b(com|c\/)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function loadImage(src: StoryOffer["image"]): Promise<Buffer | null> {
  if (!src) return null;
  if (Buffer.isBuffer(src)) return src;
  try {
    if (/^https?:\/\//i.test(src)) {
      const r = await fetch(src, { signal: AbortSignal.timeout(20000), headers: { "user-agent": "Mozilla/5.0" } });
      if (!r.ok) return null;
      return Buffer.from(await r.arrayBuffer());
    }
    return fs.readFileSync(src);
  } catch {
    return null;
  }
}

type Layer = { input: Buffer; left: number; top: number };

const pctOf = (o: StoryOffer) => o.pct ?? (o.de && o.de > o.por ? Math.round((1 - o.por / o.de) * 100) : 0);

/** Fundo: a própria foto ampliada, bem desfocada e escurecida (como no print); sem foto, grafite liso. */
async function backdrop(photo: Buffer | null): Promise<Buffer> {
  const W = STORY_W, H = STORY_H;
  const shade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0B0B0D" stop-opacity="0.62"/><stop offset="0.45" stop-color="#0B0B0D" stop-opacity="0.5"/><stop offset="1" stop-color="#0B0B0D" stop-opacity="0.82"/>
    </linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/></svg>`);
  let base: ReturnType<typeof sharp>;
  try {
    base = photo
      ? sharp(await sharp(photo).rotate().resize(W, H, { fit: "cover" }).blur(70).modulate({ brightness: 0.55, saturation: 0.8 }).toBuffer())
      : sharp({ create: { width: W, height: H, channels: 3, background: "#1A1A1D" } });
  } catch {
    base = sharp({ create: { width: W, height: H, channels: 3, background: "#1A1A1D" } });
  }
  return base.composite([{ input: shade, left: 0, top: 0 }]).png().toBuffer();
}

/** Foto do produto num cartão de cantos redondos, preenchendo o cartão (foto de fundo branco fica inteira, sem corte). */
async function photoCard(photo: Buffer | null, w: number, h: number, radius: number): Promise<Buffer> {
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${radius}" fill="#fff"/></svg>`);
  let ph: Buffer;
  try {
    if (!photo) throw new Error("sem foto");
    const m = await sharp(photo).rotate().metadata();
    const ratio = (m.width || 1) / (m.height || 1);
    // quase quadrada: preenche o cartão; muito larga ou alta: inteira, sobre branco
    ph =
      ratio > 0.8 && ratio < 1.25
        ? await sharp(photo).rotate().resize(w, h, { fit: "cover" }).flatten({ background: "#ffffff" }).png().toBuffer()
        : await sharp(photo).rotate().resize(w, h, { fit: "contain", background: "#ffffff" }).flatten({ background: "#ffffff" }).png().toBuffer();
  } catch {
    ph = await sharp({ create: { width: w, height: h, channels: 3, background: "#2A2A2E" } }).png().toBuffer();
  }
  return sharp(ph).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
}

/** A arte do story: uma oferta do grupo masculino. */
export async function storyCard({ offer: o, n }: StoryInput): Promise<Buffer> {
  const W = STORY_W, H = STORY_H;
  const photo = await loadImage(o.image);
  const pct = pctOf(o);
  const cardW = 800, cardH = 800, cardX = (W - cardW) / 2, cardY = 430;
  const [bg, card] = await Promise.all([backdrop(photo), photoCard(photo, cardW, cardH, 44)]);

  const head = `NO GRUPO ${STORY_GRUPO.toUpperCase()}${n ? ` | ${String(n).padStart(2, "0")}` : ""}`;
  const title = wrap(shortTitle(o.title), 50, 940, 2, 800);
  const ty = cardY + cardH + 100;
  const py = ty + (title.length - 1) * 62 + 150;
  const porTxt = brl(o.por);
  const deTxt = o.de && o.de > o.por ? brl(o.de) : "";
  const deW = deTxt ? textW(deTxt, 42, 600) : 0;
  const gap = deTxt ? 34 : 0;
  // preço de quatro dígitos com DE ao lado: o POR diminui para a linha caber
  const porSize = Math.min(112, Math.floor(((940 - deW - gap) / textW(porTxt, 100, 900)) * 100));
  const porW = textW(porTxt, porSize, 900);
  const x0 = (W - (deW + gap + porW)) / 2;
  const pillTxt = `${pct}% OFF`;
  const pillW = textW(pillTxt, 44, 900) + 64;
  const pillY = py + 40;
  const linkY = pct >= 5 ? pillY + 76 + 112 : py + 130;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs><filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="22" stdDeviation="28" flood-color="#000" flood-opacity="0.45"/></filter></defs>
    <text x="${W / 2}" y="${cardY - 70}" text-anchor="middle" ${FONT} font-size="34" font-weight="600" fill="#fff" fill-opacity="0.78" letter-spacing="9">${esc(head)}</text>
    <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="44" fill="#000" fill-opacity="0.35" filter="url(#sh)"/>
  </svg>`;
  const front = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    ${title.map((l, i) => `<text x="${W / 2}" y="${ty + i * 62}" text-anchor="middle" ${FONT} font-size="50" font-weight="800" fill="#fff">${esc(l)}</text>`).join("")}
    ${deTxt ? `<text x="${x0}" y="${py - 8}" ${FONT} font-size="42" font-weight="600" fill="#fff" fill-opacity="0.6" text-decoration="line-through">${esc(deTxt)}</text>` : ""}
    <text x="${x0 + deW + gap}" y="${py}" ${FONT} font-size="${porSize}" font-weight="900" fill="#fff">${esc(porTxt)}</text>
    ${pct >= 5 ? `<rect x="${(W - pillW) / 2}" y="${pillY}" width="${pillW}" height="76" rx="38" fill="${GREEN}"/>
    <text x="${W / 2}" y="${pillY + 54}" text-anchor="middle" ${FONT} font-size="44" font-weight="900" fill="#0B3B1E">${esc(pillTxt)}</text>` : ""}
    <text x="${W / 2}" y="${linkY}" text-anchor="middle" ${FONT} font-size="42" font-weight="700" fill="#fff">Link na bio ↑</text>
  </svg>`;
  const layers: Layer[] = [
    { input: Buffer.from(svg), left: 0, top: 0 },
    { input: card, left: cardX, top: cardY },
    { input: Buffer.from(front), left: 0, top: 0 },
  ];
  return sharp(bg).composite(layers).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}

/* ---------------- arte pronta com fotos por cima ---------------- */

export type OverlaySpot = { image: string; cx: number; cy: number; r: number };

/** Põe a foto de cada produto num quadrado de cantos redondos por cima de uma arte pronta (ex.: no lugar do selo de %). */
export async function overlayCard(base: Buffer, spots: OverlaySpot[]): Promise<Buffer> {
  const layers: Layer[] = [];
  for (const s of spots) {
    const d = Math.round(s.r * 2);
    const ring = 2;
    const inner = d - ring * 2;
    const rad = Math.round(d * 0.2);
    const disc = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${d}" height="${d}"><rect width="${d}" height="${d}" rx="${rad}" fill="#EDEDED"/></svg>`);
    const buf = await loadImage(s.image);
    let photo: Buffer | null = null;
    if (buf) {
      try {
        const pad = Math.round(inner * 0.05);
        const ph = await sharp(buf).rotate().trim({ threshold: 12 }).resize(inner - pad * 2, inner - pad * 2, { fit: "contain", background: "#ffffff" }).flatten({ background: "#ffffff" }).toBuffer();
        const m = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${inner}" height="${inner}"><rect width="${inner}" height="${inner}" rx="${rad - ring}" fill="#fff"/></svg>`);
        photo = await sharp({ create: { width: inner, height: inner, channels: 3, background: "#ffffff" } })
          .composite([{ input: ph, gravity: "center" }, { input: m, blend: "dest-in" }])
          .png()
          .toBuffer();
      } catch {
        photo = null;
      }
    }
    if (!photo) throw new Error(`não consegui baixar a foto ${s.image}`);
    const round = await sharp(disc).composite([{ input: photo, left: ring, top: ring }]).png().toBuffer();
    layers.push({ input: round, left: Math.round(s.cx - d / 2), top: Math.round(s.cy - d / 2) });
  }
  return sharp(base).composite(layers).jpeg({ quality: 92, mozjpeg: true }).toBuffer();
}
