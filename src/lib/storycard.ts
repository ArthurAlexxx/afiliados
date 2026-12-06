/**
 * Stories automáticos do Instagram (Arthur, 06/dez): artes 9:16 (1080×1920) com as ofertas do dia.
 *
 * - Desenhadas em SVG e passadas para JPG pelo sharp, como as outras artes do painel.
 * - Paleta e logo do Achadinhos 2R · Mamãe & Bebê (a mesma da landing): creme/blush, ameixa nos textos,
 *   rosa #E0475B no destaque, lavanda.
 * - A API do Instagram não coloca figurinha de link no story, então o caminho para o grupo é escrito
 *   na arte: "Responde GRUPO" (a resposta do story chega como DM e o robô de DM manda o link) ou "link na bio".
 * - Faixas de cima (~230 px) e de baixo (~300 px) ficam livres: o Instagram põe o perfil e a caixa de resposta ali.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

export const STORY_W = 1080;
export const STORY_H = 1920;
/** topo da chamada "Responde GRUPO": termina antes da caixa de resposta do Instagram */
const CTA_Y = 1540;

export type StoryOffer = {
  title: string;
  de?: number | null;
  por: number;
  pct?: number | null;
  /** link http(s) da foto, caminho de arquivo, ou o buffer já baixado */
  image?: string | Buffer | null;
  store?: string | null;
};

export type StoryModel = "oferta" | "relampago" | "top3" | "convite";

export const STORY_MODELS: { id: StoryModel; name: string; about: string }[] = [
  { id: "oferta", name: "Achadinho do dia", about: "Uma oferta, foto grande, De/Por e o selo do desconto. É o story que mais vai sair." },
  { id: "relampago", name: "Preço caiu", about: "Fundo escuro para quebrar a sequência: desconto gigante e quanto a mãe economiza." },
  { id: "top3", name: "Top 3 de hoje", about: "As três melhores do dia num story só, para quem passa rápido." },
  { id: "convite", name: "Convite do grupo", about: "Sem produto: chama para o grupo com quantas ofertas já saíram hoje." },
];

const C = {
  bg: "#FCEEEB",
  cream: "#FFF6EC",
  plum: "#2B1F2E",
  plum2: "#4A2333",
  pink: "#E0475B",
  blush: "#F8C8D4",
  lav: "#ECE0F6",
  lav2: "#A283BE",
  green: "#25D366",
  grey: "#8A7A80",
};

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

const heart = (x: number, y: number, s: number, fill: string, op = 1, rot = 0) =>
  `<path transform="translate(${x} ${y}) rotate(${rot}) scale(${s / 100})" d="M0 30 C0 -5 45 -10 50 20 C55 -10 100 -5 100 30 C100 60 60 80 50 95 C40 80 0 60 0 30 Z" fill="${fill}" fill-opacity="${op}"/>`;

const sparkle = (x: number, y: number, s: number, fill: string, op = 1) =>
  `<path transform="translate(${x} ${y}) scale(${s / 100})" d="M50 0 C55 35 65 45 100 50 C65 55 55 65 50 100 C45 65 35 55 0 50 C35 45 45 35 50 0 Z" fill="${fill}" fill-opacity="${op}"/>`;

/** Selo redondo com o desconto. */
function pctBadge(cx: number, cy: number, r: number, pct: number, fill = C.pink, color = "#fff") {
  return `<g filter="url(#sh)">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>
    <circle cx="${cx}" cy="${cy}" r="${r - 12}" fill="none" stroke="${color}" stroke-opacity="0.45" stroke-width="4" stroke-dasharray="10 9"/>
    <text x="${cx}" y="${cy + r * 0.2}" text-anchor="middle" ${FONT} font-size="${r * 0.68}" font-weight="900" fill="${color}">-${pct}%</text>
    <text x="${cx}" y="${cy + r * 0.56}" text-anchor="middle" ${FONT} font-size="${r * 0.2}" font-weight="800" fill="${color}" letter-spacing="3">OFF</text>
  </g>`;
}

/** Caixinha colorida atrás da palavra (como nos vídeos e na landing). */
function tag(cx: number, y: number, text: string, size: number, fill: string, color: string, rot = -2) {
  const w = textW(text, size, 900) + size * 1.1;
  const h = size * 1.55;
  return `<g transform="rotate(${rot} ${cx} ${y})">
    <rect x="${cx - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="${h * 0.28}" fill="${fill}"/>
    <text x="${cx}" y="${y + size * 0.36}" text-anchor="middle" ${FONT} font-size="${size}" font-weight="900" fill="${color}" letter-spacing="1">${esc(text)}</text>
  </g>`;
}

/** Chamada para o grupo, logo acima da caixa de resposta do Instagram. */
function cta(y: number, dark = false, line2 = "que eu te mando o link do grupo") {
  const w = 900;
  const x = (STORY_W - w) / 2;
  const bg = dark ? "#fff" : C.plum;
  const fg = dark ? C.plum : "#fff";
  return `<g filter="url(#sh)">
    <rect x="${x}" y="${y}" width="${w}" height="190" rx="95" fill="${bg}"/>
    <circle cx="${x + 95}" cy="${y + 95}" r="62" fill="${C.green}"/>
    <path transform="translate(${x + 62} ${y + 62})" d="M33 4 C16 4 4 16 4 31 C4 37 6 42 9 47 L5 62 L21 58 C25 60 29 61 33 61 C50 61 62 49 62 33 C62 16 50 4 33 4 Z" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>
    <path transform="translate(${x + 62} ${y + 62})" d="M23 21 C25 19 27 19 28 21 L30 26 C30 28 29 29 28 30 C29 34 33 38 37 39 C38 38 39 37 41 37 L46 39 C48 40 48 42 46 44 C43 47 38 47 32 43 C27 40 24 36 22 31 C21 27 21 23 23 21 Z" fill="#fff"/>
    <text x="${x + 190}" y="${y + 86}" ${FONT} font-size="50" font-weight="900" fill="${fg}">Responde <tspan fill="${dark ? C.pink : C.blush}">GRUPO</tspan></text>
    <text x="${x + 190}" y="${y + 140}" ${FONT} font-size="33" font-weight="600" fill="${fg}" fill-opacity="0.85">${esc(line2)}</text>
  </g>`;
}

function defs() {
  return `<defs>
    <filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="16" stdDeviation="20" flood-color="#4A2333" flood-opacity="0.18"/></filter>
    <filter id="sh2" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#4A2333" flood-opacity="0.14"/></filter>
    <pattern id="dots" width="44" height="44" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="3.2" fill="${C.pink}" fill-opacity="0.07"/></pattern>
    <pattern id="dotsW" width="44" height="44" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="3.2" fill="#fff" fill-opacity="0.06"/></pattern>
  </defs>`;
}

/* ---------------- imagens ---------------- */

const BRAND_DIR = () => path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "brand");

async function logoRound(size: number, ring = "#fff") {
  const raw = fs.readFileSync(path.join(BRAND_DIR(), "achadinhos-2r-mamae-bebe-640.jpg"));
  const inner = size - 16;
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${inner}" height="${inner}"><circle cx="${inner / 2}" cy="${inner / 2}" r="${inner / 2}" fill="#fff"/></svg>`);
  const round = await sharp(raw).resize(inner, inner).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  const base = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="${ring}"/></svg>`);
  return sharp(base).composite([{ input: round, left: 8, top: 8 }]).png().toBuffer();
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

/** Foto do produto dentro de um cartão branco de cantos redondos. */
async function photoCard(src: StoryOffer["image"], w: number, h: number, radius: number, pad = 40) {
  const card = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${radius}" fill="#fff"/></svg>`);
  const buf = await loadImage(src);
  if (!buf) return sharp(card).png().toBuffer();
  try {
    const ph = await sharp(buf)
      .rotate()
      .trim({ threshold: 12 })
      .resize(w - pad * 2, h - pad * 2, { fit: "contain", background: "#ffffff" })
      .flatten({ background: "#ffffff" })
      .png()
      .toBuffer();
    const m = await sharp(ph).metadata();
    return sharp(card)
      .composite([{ input: ph, left: Math.round((w - (m.width || 0)) / 2), top: Math.round((h - (m.height || 0)) / 2) }])
      .png()
      .toBuffer();
  } catch {
    return sharp(card).png().toBuffer();
  }
}

type Layer = { input: Buffer; left: number; top: number };

async function render(svgBack: string, layers: Layer[], svgFront: string) {
  const W = STORY_W, H = STORY_H;
  const back = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${defs()}${svgBack}</svg>`;
  const front = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${defs()}${svgFront}</svg>`;
  return sharp(Buffer.from(back))
    .composite([...layers, { input: Buffer.from(front), left: 0, top: 0 }])
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
}

/** Cabeçalho com a logo e o nome do grupo (abaixo da faixa do perfil do Instagram). */
async function header(dark = false): Promise<{ svg: string; layer: Layer }> {
  const size = 118;
  const layer = { input: await logoRound(size, dark ? C.plum2 : "#fff"), left: 70, top: 236 };
  const fg = dark ? "#fff" : C.plum;
  const svg = `<text x="${70 + size + 26}" y="${236 + 54}" ${FONT} font-size="40" font-weight="900" fill="${fg}">Achadinhos 2R</text>
    <text x="${70 + size + 26}" y="${236 + 100}" ${FONT} font-size="31" font-weight="600" fill="${fg}" fill-opacity="0.7">Mamãe &amp; Bebê · ofertas de hoje</text>`;
  return { svg, layer };
}

const pctOf = (o: StoryOffer) => o.pct ?? (o.de && o.de > o.por ? Math.round((1 - o.por / o.de) * 100) : 0);

/* ---------------- modelos ---------------- */

/** 1) Achadinho do dia: uma oferta, foto grande. */
async function oferta(o: StoryOffer) {
  const h = await header();
  const pct = pctOf(o);
  const cardX = 90, cardY = 455, cardW = 900, cardH = 640;
  const card = await photoCard(o.image, cardW, cardH, 56, 56);
  const title = wrap(shortTitle(o.title), 46, 880, 2, 800);
  const ty = 1180;
  const priceY = ty + title.length * 56 + 40;
  const deTxt = o.de && o.de > o.por ? `de ${brl(o.de)}` : "";
  const porTxt = brl(o.por);
  const porW = textW(porTxt, 96, 900) + 70;
  const back = `<rect width="1080" height="1920" fill="${C.bg}"/><rect width="1080" height="1920" fill="url(#dots)"/>
    <circle cx="1010" cy="560" r="230" fill="${C.blush}" fill-opacity="0.55"/>
    <circle cx="60" cy="1180" r="190" fill="${C.lav}" fill-opacity="0.9"/>
    ${heart(930, 260, 70, C.pink, 0.18, 14)}${sparkle(40, 440, 60, C.lav2, 0.5)}
    ${tag(540, 408, "ACHADINHO DO DIA", 44, C.pink, "#fff", -2)}
    <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="56" fill="#fff" filter="url(#sh)"/>`;
  const front = `${h.svg}
    ${pct >= 5 ? pctBadge(cardX + cardW - 60, cardY + 40, 120, pct) : ""}
    ${title.map((l, i) => `<text x="540" y="${ty + i * 56}" text-anchor="middle" ${FONT} font-size="46" font-weight="800" fill="${C.plum}">${esc(l)}</text>`).join("")}
    ${deTxt ? `<text x="540" y="${priceY}" text-anchor="middle" ${FONT} font-size="40" font-weight="600" fill="${C.grey}" text-decoration="line-through">${esc(deTxt)}</text>` : ""}
    <g transform="rotate(-2 540 ${priceY + 100})">
      <rect x="${540 - porW / 2}" y="${priceY + 28}" width="${porW}" height="140" rx="36" fill="${C.pink}" filter="url(#sh2)"/>
      <text x="540" y="${priceY + 132}" text-anchor="middle" ${FONT} font-size="96" font-weight="900" fill="#fff">${esc(porTxt)}</text>
    </g>
    ${cta(CTA_Y)}`;
  return render(back, [h.layer, { input: card, left: cardX, top: cardY }], front);
}

/** 2) Preço caiu: fundo ameixa, desconto gigante, economia. */
async function relampago(o: StoryOffer) {
  const h = await header(true);
  const pct = pctOf(o);
  const cardX = 140, cardY = 620, cardW = 800, cardH = 560;
  const card = await photoCard(o.image, cardW, cardH, 52, 50);
  const save = o.de && o.de > o.por ? o.de - o.por : 0;
  const title = wrap(shortTitle(o.title), 42, 860, 2, 800);
  const ty = 1270;
  const py = ty + title.length * 52 + 30;
  const back = `<rect width="1080" height="1920" fill="${C.plum}"/><rect width="1080" height="1920" fill="url(#dotsW)"/>
    <circle cx="540" cy="900" r="520" fill="${C.plum2}" fill-opacity="0.5"/>
    ${sparkle(70, 470, 70, C.blush, 0.8)}${sparkle(940, 1230, 60, C.lav2, 0.8)}${heart(950, 420, 60, C.pink, 0.6, 12)}
    <text x="540" y="480" text-anchor="middle" ${FONT} font-size="54" font-weight="900" fill="${C.blush}" letter-spacing="6">PREÇO CAIU</text>
    <text x="540" y="610" text-anchor="middle" ${FONT} font-size="${pct >= 10 ? 150 : 120}" font-weight="900" fill="#fff">${pct >= 5 ? `-${pct}% OFF` : "OFERTA"}</text>
    <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="52" fill="#fff"/>`;
  const front = `${h.svg}
    ${save >= 5 ? tag(540, cardY + cardH - 6, `você economiza ${brl(save)}`, 38, C.pink, "#fff", 2) : ""}
    ${title.map((l, i) => `<text x="540" y="${ty + 30 + i * 52}" text-anchor="middle" ${FONT} font-size="42" font-weight="800" fill="#fff">${esc(l)}</text>`).join("")}
    <text x="540" y="${py + 90}" text-anchor="middle" ${FONT} font-size="44" font-weight="600" fill="#fff" fill-opacity="0.75">${o.de && o.de > o.por ? `<tspan text-decoration="line-through">${esc(brl(o.de))}</tspan>   por` : "por"} <tspan font-size="78" font-weight="900" fill="${C.blush}" fill-opacity="1">${esc(brl(o.por))}</tspan></text>
    ${cta(CTA_Y, true)}`;
  return render(back, [h.layer, { input: card, left: cardX, top: cardY }], front);
}

/** 3) Top 3 de hoje: três ofertas em lista. */
async function top3(os: StoryOffer[]) {
  const h = await header();
  const list = os.slice(0, 3);
  const rowY0 = 540, rowH = 300, gap = 24;
  const layers: Layer[] = [h.layer];
  let rows = "";
  let cards = "";
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    const y = rowY0 + i * (rowH + gap);
    const ph = await photoCard(o.image, 250, 250, 36, 20);
    layers.push({ input: ph, left: 95, top: y + 25 });
    const t = wrap(shortTitle(o.title), 36, 560, 2, 800);
    const pct = pctOf(o);
    cards += `<rect x="70" y="${y}" width="940" height="${rowH}" rx="48" fill="#fff" filter="url(#sh2)"/>`;
    rows += `<circle cx="104" cy="${y + 34}" r="40" fill="${C.plum}"/><text x="104" y="${y + 50}" text-anchor="middle" ${FONT} font-size="44" font-weight="900" fill="#fff">${i + 1}</text>`;
    rows += t.map((l, k) => `<text x="400" y="${y + 80 + k * 44}" ${FONT} font-size="36" font-weight="800" fill="${C.plum}">${esc(l)}</text>`).join("");
    const py = y + 76 + t.length * 44 + 70;
    rows += o.de && o.de > o.por ? `<text x="400" y="${py - 64}" ${FONT} font-size="30" font-weight="600" fill="${C.grey}" text-decoration="line-through">${esc(brl(o.de))}</text>` : "";
    rows += `<text x="400" y="${py + 6}" ${FONT} font-size="62" font-weight="900" fill="${C.pink}">${esc(brl(o.por))}</text>`;
    if (pct >= 5) {
      const label = `-${pct}%`;
      const w = textW(label, 40, 900) + 40;
      rows += `<rect x="${1010 - 30 - w}" y="${y + rowH - 90}" width="${w}" height="62" rx="31" fill="${C.lav}"/><text x="${1010 - 30 - w / 2}" y="${y + rowH - 45}" text-anchor="middle" ${FONT} font-size="40" font-weight="900" fill="${C.plum2}">${label}</text>`;
    }
  }
  const back = `<rect width="1080" height="1920" fill="${C.bg}"/><rect width="1080" height="1920" fill="url(#dots)"/>
    <circle cx="980" cy="430" r="200" fill="${C.lav}"/>${sparkle(950, 260, 60, C.lav2, 0.5)}${cards}`;
  const front = `${rows}${h.svg}
    <text x="70" y="480" ${FONT} font-size="70" font-weight="900" fill="${C.plum}">As 3 melhores</text>
    ${tag(70 + textW("As 3 melhores", 70, 900) + 24 + (textW("de hoje", 54, 900) + 59) / 2, 456, "de hoje", 54, C.pink, "#fff", -3)}
    ${cta(CTA_Y)}`;
  return render(back, layers, front);
}

/** 4) Convite do grupo: sem produto. */
async function convite(o: { count?: number | null; best?: number | null }) {
  const size = 360;
  const logo = await logoRound(size);
  const n = o.count && o.count > 0 ? o.count : null;
  const best = o.best && o.best >= 10 ? o.best : null;
  const items = ["Fralda, lenço e enxoval com desconto", "Só os admins postam, sem bagunça", "Link direto do Mercado Livre", "Grátis, sai quando quiser"];
  const back = `<rect width="1080" height="1920" fill="${C.lav}"/>
    <circle cx="540" cy="560" r="300" fill="#fff" fill-opacity="0.55"/>
    <circle cx="80" cy="1500" r="230" fill="${C.blush}" fill-opacity="0.7"/>
    <circle cx="1040" cy="300" r="180" fill="${C.blush}" fill-opacity="0.6"/>
    ${heart(130, 300, 90, C.pink, 0.35, -14)}${heart(880, 820, 70, C.pink, 0.3, 16)}${sparkle(820, 330, 70, "#fff", 0.9)}${sparkle(150, 760, 56, "#fff", 0.9)}`;
  const front = `
    <text x="540" y="${n ? 900 : 920}" text-anchor="middle" ${FONT} font-size="${n ? 64 : 70}" font-weight="900" fill="${C.plum}">${n ? `Hoje já saíram` : "Ofertas de bebê"}</text>
    ${n ? tag(540, 1000, `+${n} achadinhos`, 66, C.pink, "#fff", -2) : tag(540, 1010, "de mãe pra mãe", 66, C.pink, "#fff", -2)}
    <text x="540" y="1120" text-anchor="middle" ${FONT} font-size="44" font-weight="700" fill="${C.plum2}">${n ? (best ? `no grupo, com até ${best}% de desconto` : "no grupo de hoje") : best ? `todo dia no WhatsApp, com até ${best}% OFF` : "todo dia no seu WhatsApp"}</text>
    ${items
      .map((t, i) => {
        const y = 1230 + i * 78;
        return `<circle cx="190" cy="${y - 14}" r="24" fill="${C.green}"/><path d="M178 ${y - 14} l9 9 l16 -18" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
          <text x="232" y="${y}" ${FONT} font-size="38" font-weight="700" fill="${C.plum}">${esc(t)}</text>`;
      })
      .join("")}
    ${cta(CTA_Y, false, "ou toca no link da bio")}`;
  return render(back, [{ input: logo, left: 540 - size / 2, top: 380 }], front);
}

/* ---------------- entrada ---------------- */

export type StoryInput =
  | { model: "oferta" | "relampago"; offer: StoryOffer }
  | { model: "top3"; offers: StoryOffer[] }
  | { model: "convite"; count?: number | null; best?: number | null };

export async function storyCard(i: StoryInput): Promise<Buffer> {
  switch (i.model) {
    case "oferta":
      return oferta(i.offer);
    case "relampago":
      return relampago(i.offer);
    case "top3":
      return top3(i.offers);
    default:
      return convite(i);
  }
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
