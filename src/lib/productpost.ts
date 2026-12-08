/**
 * Envio de um post de produto (foto do ML + legenda) num grupo nosso, igual ao post de verdade:
 * "📉 Baixou X%" em cima do nome, etiqueta de desconto na foto e a marca d'água do grupo
 * (no Mamãe & Bebê, a logo Achadinhos 2R). Usado pelo teste de envio e pelo robô da grade.
 */
import sharp from "sharp";
import { db } from "./db.ts";
import { Evolution } from "./evolution.ts";
import { getSettings, type Settings } from "./settings.ts";
import { parsePromo } from "./parser.ts";
import { BABY_BRAND, babyLogo } from "./telegram.ts";

/** Põe "📉 Baixou X%" na primeira linha, se ainda não tiver. */
export function withBaixou(text: string, pct: number | null): string {
  // em qualquer linha do topo (o selo do ML pode vir antes): não repete o "Baixou" (Arthur, 08/dez)
  if (!pct || !text || /baixou/i.test(text.split("\n").slice(0, 4).join("\n"))) return text;
  return `📉 *Baixou ${pct}%*\n\n${text}`;
}

/** Baixa a foto grande do mlstatic (a pequena vem comprida e o WhatsApp amplia). */
export async function fetchMlPhoto(imageUrl: string): Promise<Buffer> {
  if (!/^https:\/\/http2\.mlstatic\.com\//.test(imageUrl)) throw new Error("imagem só do mlstatic");
  const big = imageUrl.replace(/D_NQ_NP_(?!2X_)/, "D_NQ_NP_2X_").replace(/-[A-Z]\.(webp|jpg|jpeg|png)$/i, "-F.jpg");
  try {
    const img = await fetch(big, { signal: AbortSignal.timeout(15000) }).then((r) => (r.ok ? r : fetch(imageUrl, { signal: AbortSignal.timeout(15000) })));
    if (!img.ok) throw new Error(`HTTP ${img.status}`);
    return Buffer.from(await img.arrayBuffer());
  } catch (e) {
    throw new Error(`imagem: ${(e as Error).message}`);
  }
}

/**
 * Foto no formato do grupo (Arthur, 08/dez: "tem que ser quadradinha, igual a foto do Mercado Livre";
 * nada de faixas borradas em cima e embaixo). Quadrada já: passa igual. De 3:4 a 4:3: vai inteira, sem preencher. Mais comprida ou alta:
 * - se as bordas que vão crescer são lisas (fundo branco de estúdio, o caso comum no ML), completa com a mesma cor,
 *   produto inteiro no centro: fica igual a uma foto quadrada do ML;
 * - senão (cenário), foto inteira no centro e o resto com a cor média das bordas. Nunca zoom, recorte nem borrado.
 */
export async function quadradoDoGrupo(raw: Buffer, size = 1080): Promise<Buffer> {
  const src = await sharp(raw, { failOn: "none" }).rotate().flatten({ background: "#ffffff" }).png().toBuffer();
  const m = await sharp(src).metadata();
  const W = m.width || size, H = m.height || size;
  const r = W / H;
  if (r >= 0.97 && r <= 1.03) return sharp(src).resize(size, size, { fit: "fill" }).png().toBuffer();
  // Arthur, 08/dez ("essa daria pra postar por inteira"): de 3:4 a 4:3 o WhatsApp mostra bem; vai inteira, no formato do ML
  if (r >= 0.75 && r <= 1.34) return sharp(src).resize(size, size, { fit: "inside" }).png().toBuffer();
  // bordas que vão ser estendidas: em cima/embaixo (foto larga) ou dos lados (foto alta)
  const n = 240;
  const larga = r > 1;
  const w = larga ? n : Math.max(8, Math.round(n * r));
  const h = larga ? Math.max(8, Math.round(n / r)) : n;
  const { data } = await sharp(src).resize(w, h, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px: number[][] = [];
  const faixa = 2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (larga ? y < faixa || y >= h - faixa : x < faixa || x >= w - faixa) {
        const i = (y * w + x) * 3;
        px.push([data[i], data[i + 1], data[i + 2]]);
      }
  const med = [0, 1, 2].map((c) => px.map((p) => p[c]).sort((a, b) => a - b)[px.length >> 1]);
  const perto = px.filter((p) => Math.abs(p[0] - med[0]) + Math.abs(p[1] - med[1]) + Math.abs(p[2] - med[2]) < 30).length / px.length;
  // Arthur, 08/dez: nunca zoom nem recorte (perde qualidade). Foto comprida vai inteira; o que falta do quadrado
  // é completado com uma cor lisa: a do fundo (estúdio) ou a cor média das bordas (cenário). Nunca borrado.
  const liso = perto >= 0.9;
  {
    // a foto do ML inteira, do jeito que está (sem tirar fundo nem ampliar além do tamanho do post)
    const fg = await sharp(src).resize(size, size, { fit: "inside" }).png().toBuffer();
    if (!liso) {
      // cor média das bordas que crescem, um pouco mais clara para não pesar
      const avg = [0, 1, 2].map((c) => Math.round(px.reduce((a, p) => a + p[c], 0) / px.length));
      med.splice(0, 3, ...avg.map((v) => Math.round(v + (255 - v) * 0.25)));
    }
    const fm = await sharp(fg).metadata();
    return sharp({ create: { width: size, height: size, channels: 3, background: { r: med[0], g: med[1], b: med[2] } } })
      .composite([{ input: fg, left: Math.round((size - (fm.width || size)) / 2), top: Math.round((size - (fm.height || size)) / 2) }])
      .png()
      .toBuffer();
  }
}

/** Foto do post com as etiquetas do grupo (a mesma que vai para o WhatsApp). */
export async function brandedPostPhoto(jid: string, raw: Buffer, pct: number | null, s: Settings = getSettings()): Promise<Buffer> {
  const g = db().prepare("SELECT role, name FROM groups WHERE jid = ?").get(jid) as { role: string; name: string } | undefined;
  const baby = g?.role === "baby" || /beb[êe]/i.test(g?.name || "");
  raw = await quadradoDoGrupo(raw); // sempre quadrada cheia antes das etiquetas (sem faixas borradas)
  const { brand } = await import("./curation.ts");
  return brand(raw, pct, s, "bold", null, baby ? babyLogo() : null, baby ? BABY_BRAND : null, true);
}

export async function sendProductPost(
  jid: string,
  text: string,
  opts: { imageUrl?: string | null; discountPct?: number | null; brand?: boolean } = {},
  s: Settings = getSettings(),
) {
  const evo = new Evolution(s);
  const pct = Number(opts.discountPct) || Number(parsePromo(text || "").desconto_pct) || null;
  const caption = withBaixou(text, pct);
  if (opts.imageUrl) {
    const raw = await fetchMlPhoto(opts.imageUrl);
    const sq = opts.brand !== false ? await brandedPostPhoto(jid, raw, pct, s) : await sharp(await quadradoDoGrupo(raw)).jpeg({ quality: 88 }).toBuffer();
    await evo.sendImage(jid, sq.toString("base64"), "image/jpeg", caption || "");
    return { image: true };
  }
  await evo.sendText(jid, caption || "✅ Teste do painel de afiliados");
  return { image: false };
}
