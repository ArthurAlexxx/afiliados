/**
 * Stories automáticos do Instagram: um modelo só, "Neon" (11/dez, escolhido pelo Arthur), para o grupo
 * 2R Clube de Ofertas · Estilo Masculino.
 *
 * - Arte 9:16 (1080×1920): grafite com verde-limão, nome do grupo no topo, foto num cartão inclinado com sombra dura,
 *   nome do produto, "-XX%" gigante ao lado do preço POR (DE riscado em cima) e barra "Link na bio".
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

export const FONT = `font-family="Inter, DejaVu Sans, sans-serif"`;
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const brl = (n: number) => "R$ " + n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Largura aproximada do texto no Inter (bom o bastante para quebrar linhas e medir caixinhas). */
export function textW(s: string, size: number, weight = 800) {
  const k = weight >= 800 ? 0.6 : weight >= 600 ? 0.56 : 0.53;
  let w = 0;
  for (const ch of s) w += /[MWmw]/.test(ch) ? 1.35 : /[A-Z0-9%$]/.test(ch) ? 1.12 : /[il.,:;!|' ]/.test(ch) ? 0.5 : 1;
  return w * size * k;
}

/** Quebra o texto em linhas que cabem na largura; a última leva "…" se sobrar. */
export function wrap(text: string, size: number, maxW: number, maxLines: number, weight = 800): string[] {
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

export async function loadImage(src: StoryOffer["image"]): Promise<Buffer | null> {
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

export const pctOf = (o: StoryOffer) => o.pct ?? (o.de && o.de > o.por ? Math.round((1 - o.por / o.de) * 100) : 0);

/** Foto do produto num cartão de cantos redondos, preenchendo o cartão (foto de fundo branco fica inteira, sem corte). */
export async function photoCard(photo: Buffer | null, w: number, h: number, radius: number): Promise<Buffer> {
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

const W = STORY_W, H = STORY_H;
const svgBuf = (b: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${b}</svg>`);
const T = (x: number, y: number, size: number, weight: number, fill: string, txt: string, extra = "") =>
  `<text x="${x}" y="${y}" ${FONT} font-size="${size}" font-weight="${weight}" fill="${fill}" ${extra}>${esc(txt)}</text>`;
const out = (base: Buffer, layers: Layer[]) => sharp(base).composite(layers).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
const nn = (n?: number | null) => (n ? ` · ${String(n).padStart(2, "0")}` : "");

/** A arte do story: uma oferta do grupo masculino. Grafite com verde-limão, cartão inclinado com sombra dura e percentual gigante. */
export async function storyCard({ offer: o, n }: StoryInput) {
  const photo = await loadImage(o.image);
  const pct = pctOf(o);
  const LIME = "#C6F432";
  const cw = 780, ch = 780, cx = 150, cy = 380;
  const card = await photoCard(photo, cw, ch, 28);
  const rot = await sharp(card).rotate(-4, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  const m = await sharp(rot).metadata();
  const rl = Math.round(cx + cw / 2 - (m.width || cw) / 2), rt = Math.round(cy + ch / 2 - (m.height || ch) / 2);
  const title = wrap(shortTitle(o.title), 46, 860, 2, 800);
  const ty = cy + ch + 130;
  const porTxt = brl(o.por), deTxt = o.de && o.de > o.por ? brl(o.de) : "";
  const rowY = ty + (title.length - 1) * 56 + 170;
  const porSize = Math.min(104, Math.floor((500 / textW(porTxt, 100, 900)) * 100));
  const bg = await sharp({ create: { width: W, height: H, channels: 3, background: "#0E1116" } }).png().toBuffer();
  const back = svgBuf(`
    <rect x="0" y="${rowY - 200}" width="${W}" height="3" fill="${LIME}" fill-opacity="0"/>
    ${T(70, 292, 32, 800, "#fff", `${STORY_GRUPO.toUpperCase()}${nn(n)}`, 'letter-spacing="4"')}
    ${T(70, 330, 24, 600, LIME, "ESTILO MASCULINO", 'letter-spacing="7"')}
    <g transform="rotate(-4 ${cx + cw / 2} ${cy + ch / 2})"><rect x="${cx + 22}" y="${cy + 22}" width="${cw}" height="${ch}" rx="28" fill="${LIME}"/></g>`);
  const front = svgBuf(`
    ${title.map((l, i) => T(70, ty + i * 56, 46, 800, "#fff", l)).join("")}
    ${pct >= 5 ? `${T(66, rowY + 50, 150, 900, LIME, `-${pct}%`, 'letter-spacing="-4"')}` : ""}
    ${deTxt ? T(W - 70, rowY - 70, 34, 600, "#ffffff80", deTxt, 'text-anchor="end" text-decoration="line-through"') : ""}
    ${T(W - 70, rowY + 36, porSize, 900, "#fff", porTxt, 'text-anchor="end"')}
    <rect x="70" y="${rowY + 110}" width="${W - 140}" height="84" rx="14" fill="${LIME}"/>
    ${T(W / 2, rowY + 166, 38, 900, "#0E1116", "LINK NA BIO ↑", 'text-anchor="middle" letter-spacing="6"')}`);
  return out(bg, [{ input: back, left: 0, top: 0 }, { input: rot, left: rl, top: rt }, { input: front, left: 0, top: 0 }]);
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
