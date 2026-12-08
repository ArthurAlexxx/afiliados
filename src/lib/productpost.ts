/**
 * Envio de um post de produto (foto do ML + legenda) num grupo nosso, igual ao post de verdade:
 * "📉 Baixou X%" em cima do nome, etiqueta de desconto na foto e a marca d'água do grupo
 * (no Mamãe & Bebê, a logo Achadinhos 2R). Usado pelo teste de envio e pelo robô da grade.
 */
import sharp from "sharp";
import { db } from "./db.ts";
import { Evolution } from "./evolution.ts";
import { getSettings, type Settings } from "./settings.ts";
import { squareCanvas } from "./branding.ts";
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

/** Foto do post com as etiquetas do grupo (a mesma que vai para o WhatsApp). */
export async function brandedPostPhoto(jid: string, raw: Buffer, pct: number | null, s: Settings = getSettings()): Promise<Buffer> {
  const g = db().prepare("SELECT role, name FROM groups WHERE jid = ?").get(jid) as { role: string; name: string } | undefined;
  const baby = g?.role === "baby" || /beb[êe]/i.test(g?.name || "");
  const { brand } = await import("./curation.ts");
  return brand(raw, pct, s, "bold", null, baby ? babyLogo() : null, baby ? BABY_BRAND : null);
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
    const sq = opts.brand !== false ? await brandedPostPhoto(jid, raw, pct, s) : await sharp(await squareCanvas(raw, 1080)).jpeg({ quality: 88 }).toBuffer();
    await evo.sendImage(jid, sq.toString("base64"), "image/jpeg", caption || "");
    return { image: true };
  }
  await evo.sendText(jid, caption || "✅ Teste do painel de afiliados");
  return { image: false };
}
