/**
 * Imagem do post "Cupons liberados" (Arthur, 05/dez): etiqueta amarela no estilo Mercado Livre com
 * "CUPONS LIBERADOS", a categoria e o maior desconto. Sem o logo do ML; leva a marca do grupo.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const FONT = `font-family="Inter, DejaVu Sans, sans-serif"`;

export type CouponCardOpts = {
  categoria: string; // "Bebês"
  destaque?: string; // "até 40% OFF"
  rodape?: string; // "Ative no app do Mercado Livre"
  logo?: "baby" | "general" | null;
};

function logoFile(kind: CouponCardOpts["logo"]) {
  const name = kind === "baby" ? "achadinhos-2r-mamae-bebe-640.jpg" : kind === "general" ? "2r-promos-640.jpg" : null;
  if (!name) return null;
  try {
    return fs.readFileSync(path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "brand", name));
  } catch {
    return null;
  }
}

/** Quebra o texto em até 2 linhas de ~maxChars. */
function lines(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [""];
  for (const w of words) {
    const cur = out[out.length - 1];
    if ((cur + " " + w).trim().length > maxChars && cur) out.push(w);
    else out[out.length - 1] = (cur + " " + w).trim();
  }
  return out.slice(0, 2);
}

export async function couponCard(o: CouponCardOpts): Promise<Buffer> {
  const W = 1080;
  const H = 1080;
  const yellow = "#FFE600";
  const blue = "#2D3277";
  // ticket
  const tx = 90, ty = 250, tw = 900, th = 560, r = 36, notch = 46;
  const ticket = `M${tx + r},${ty} H${tx + tw - r} Q${tx + tw},${ty} ${tx + tw},${ty + r}
    V${ty + th / 2 - notch} A${notch},${notch} 0 0 0 ${tx + tw},${ty + th / 2 + notch}
    V${ty + th - r} Q${tx + tw},${ty + th} ${tx + tw - r},${ty + th} H${tx + r} Q${tx},${ty + th} ${tx},${ty + th - r}
    V${ty + th / 2 + notch} A${notch},${notch} 0 0 0 ${tx},${ty + th / 2 - notch}
    V${ty + r} Q${tx},${ty} ${tx + r},${ty} Z`;
  const cat = lines(o.categoria.toUpperCase(), 16);
  const catSize = cat.length > 1 ? 70 : 96;
  const catY0 = cat.length > 1 ? ty + 176 : ty + 228;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs>
      <pattern id="dots" width="36" height="36" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="3" fill="#000" fill-opacity="0.05"/></pattern>
      <filter id="sh" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="14" stdDeviation="18" flood-color="#000" flood-opacity="0.18"/></filter>
    </defs>
    <rect width="${W}" height="${H}" fill="${yellow}"/>
    <rect width="${W}" height="${H}" fill="url(#dots)"/>
    <text x="${W / 2}" y="170" text-anchor="middle" ${FONT} font-size="92" font-weight="900" fill="${blue}" letter-spacing="2">CUPONS</text>
    <text x="${W / 2}" y="${H - 120}" text-anchor="middle" ${FONT} font-size="92" font-weight="900" fill="${blue}" letter-spacing="2">LIBERADOS</text>
    <path d="${ticket}" fill="#fff" filter="url(#sh)"/>
    <line x1="${tx + notch + 30}" y1="${ty + th / 2}" x2="${tx + tw - notch - 30}" y2="${ty + th / 2}" stroke="${blue}" stroke-opacity="0.25" stroke-width="5" stroke-dasharray="18 16"/>
    <text x="${W / 2}" y="${ty + 92}" text-anchor="middle" ${FONT} font-size="38" font-weight="700" fill="#777" letter-spacing="1">cupons para</text>
    ${cat
      .map(
        (l, i) =>
          `<text x="${W / 2}" y="${catY0 + i * catSize * 1.05}" text-anchor="middle" ${FONT} font-size="${catSize}" font-weight="900" fill="${blue}">${esc(l)}</text>`,
      )
      .join("")}
    ${o.destaque ? `<rect x="${W / 2 - 250}" y="${ty + th / 2 + 60}" width="500" height="110" rx="55" fill="#00A650"/>
    <text x="${W / 2}" y="${ty + th / 2 + 133}" text-anchor="middle" ${FONT} font-size="58" font-weight="900" fill="#fff">${esc(o.destaque.toUpperCase())}</text>` : ""}
    <text x="${W / 2}" y="${ty + th - 50}" text-anchor="middle" ${FONT} font-size="34" font-weight="600" fill="#666">${esc(o.rodape || "Ative no app do Mercado Livre")}</text>
  </svg>`;
  let img = sharp(Buffer.from(svg));
  const logo = logoFile(o.logo ?? null);
  if (logo) {
    const size = 120;
    const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`);
    const round = await sharp(logo).resize(size, size).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
    img = sharp(await img.png().toBuffer()).composite([{ input: round, left: W - size - 36, top: 36 }]);
  }
  return img.jpeg({ quality: 90 }).toBuffer();
}
