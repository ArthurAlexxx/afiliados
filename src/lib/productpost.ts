/**
 * Envio de um post de produto (foto do ML + legenda) num grupo nosso, igual ao post de verdade:
 * "📉 Baixou X%" em cima do nome, etiqueta de desconto na foto e a marca d'água do grupo
 * (no Mamãe & Bebê, a logo Achadinhos 2R). Usado pelo teste de envio e pelo robô da grade.
 */
import fs from "node:fs";
import sharp from "sharp";
import { arquivoDaCena } from "./cenas.ts";
import { arquivoNosso } from "./bancofotos.ts";
import { db } from "./db.ts";
import { Evolution } from "./evolution.ts";
import { getSettings, type Settings } from "./settings.ts";
import { parsePromo } from "./parser.ts";
import { logoDoNicho, nichoDoPapel, NICHOS_FONTE } from "./nichosfonte.ts";

/** Põe "📉 Baixou X%" na primeira linha, se ainda não tiver. */
export function withBaixou(text: string, pct: number | null): string {
  // em qualquer linha do topo (o selo do ML pode vir antes): não repete o "Baixou" (Arthur, 08/dez)
  if (!pct || !text || /baixou/i.test(text.split("\n").slice(0, 4).join("\n"))) return text;
  return `📉 *Baixou ${pct}%*\n\n${text}`;
}

/** Foto de uma mensagem de grupo de fonte (posts das fontes): "fonte:<jid do grupo>/<id da mensagem>". */
const FOTO_FONTE = "fonte:";
export const fotoDaFonte = (jid: string, msgId: string) => `${FOTO_FONTE}${jid}/${msgId}`;

/**
 * Foto do post: a da mensagem da fonte (baixada do WhatsApp), a grande do mlstatic (a pequena vem comprida e o WhatsApp amplia) ou uma foto nossa
 * guardada no volume (cena da Biblioteca em lib/cenas, banco de perfumes em lib/bancofotos). Nunca baixa de outro endereço.
 */
export async function fetchPostPhoto(imageUrl: string): Promise<Buffer> {
  if (imageUrl.startsWith(FOTO_FONTE)) {
    const [jid, id] = imageUrl.slice(FOTO_FONTE.length).split("/");
    const { midiaDaMensagem } = await import("./evolution.ts");
    const r = await midiaDaMensagem(id, { jid });
    if (!r.base64) throw new Error("imagem: a mensagem da fonte não tem foto para baixar");
    return Buffer.from(r.base64, "base64");
  }
  const nossa = arquivoNosso(imageUrl);
  if (nossa) {
    if (!fs.existsSync(nossa)) throw new Error("imagem: foto nossa não encontrada");
    return fs.readFileSync(nossa);
  }
  if (!/^https:\/\/http2\.mlstatic\.com\//.test(imageUrl)) throw new Error("imagem só do mlstatic ou nossa (cena, banco)");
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
 * Foto a partir de 720 px ocupa o quadrado todo; menor que isso cresce até 1,5x e ganha uma borda lisa em vez de ficar pixelada.
 */
export async function quadradoDoGrupo(raw: Buffer, size = 1080): Promise<Buffer> {
  const src = await sharp(raw, { failOn: "none" }).rotate().flatten({ background: "#ffffff" }).png().toBuffer();
  const m = await sharp(src).metadata();
  const W = m.width || size, H = m.height || size;
  const r = W / H;
  // Arthur, 08/dez ("qualidade horrível, parece um zoom gigante"): foto pequena de verdade não é esticada até o post.
  // Mas a foto comum do ML (900 a 1079 px) ocupa o quadrado todo: ampliar até 1,5x não perde qualidade visível, e antes
  // ela ganhava uma moldura grossa (Arthur, 09/dez, Patinete Luppy 915 px: "pq a foto saiu assim").
  // Só abaixo de 720 px ela cresce até 1,5x (no mínimo 80% do lado) e o resto vira borda lisa.
  const lado = Math.max(W, H);
  const alvo = lado >= size / 1.5 ? size : Math.min(size, Math.max(Math.round(lado * 1.5), Math.round(size * 0.8)));
  const pequena = alvo < size;
  if (!pequena && r >= 0.97 && r <= 1.03) return sharp(src).resize(size, size, { fit: "fill" }).png().toBuffer();
  // Arthur, 10/dez ("nossos posts com tamanho igual no whats"): toda foto sai quadrada 1080x1080. A de 3:4 a 4:3 vai
  // inteira, como antes (08/dez: "essa daria pra postar por inteira"), e o que falta do quadrado vira a cor lisa da borda.
  // bordas que vão aparecer: em cima/embaixo (foto larga), dos lados (foto alta) ou todas (foto pequena)
  const n = 240;
  const w = r >= 1 ? n : Math.max(8, Math.round(n * r));
  const h = r >= 1 ? Math.max(8, Math.round(n / r)) : n;
  const { data } = await sharp(src).resize(w, h, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px: number[][] = [];
  const faixa = 2;
  const borda = (x: number, y: number) => {
    const cimaBaixo = y < faixa || y >= h - faixa, lados = x < faixa || x >= w - faixa;
    if (pequena) return cimaBaixo || lados;
    return r > 1 ? cimaBaixo : lados;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (borda(x, y)) {
        const i = (y * w + x) * 3;
        px.push([data[i], data[i + 1], data[i + 2]]);
      }
  const med = [0, 1, 2].map((c) => px.map((p) => p[c]).sort((a, b) => a - b)[px.length >> 1]);
  const perto = px.filter((p) => Math.abs(p[0] - med[0]) + Math.abs(p[1] - med[1]) + Math.abs(p[2] - med[2]) < 30).length / px.length;
  // Arthur, 08/dez: nunca zoom nem recorte (perde qualidade). O que falta do quadrado é completado com uma cor lisa:
  // a do fundo (estúdio) ou a cor média das bordas, um pouco mais clara (cenário). Nunca borrado.
  const cor =
    perto >= 0.9
      ? med
      : [0, 1, 2].map((c) => {
          const v = Math.round(px.reduce((a, p) => a + p[c], 0) / px.length);
          return Math.round(v + (255 - v) * 0.25);
        });
  // a foto do ML inteira, do jeito que está (sem tirar fundo nem ampliar além do alvo)
  const fg = await sharp(src).resize(alvo, alvo, { fit: "inside" }).png().toBuffer();
  const fm = await sharp(fg).metadata();
  return sharp({ create: { width: size, height: size, channels: 3, background: { r: cor[0], g: cor[1], b: cor[2] } } })
    .composite([{ input: fg, left: Math.round((size - (fm.width || alvo)) / 2), top: Math.round((size - (fm.height || alvo)) / 2) }])
    .png()
    .toBuffer();
}

/**
 * Foto ocupando o quadrado todo (Arthur, 10/dez, Acessórios Masculinos: "as imagens ocupando o quadrado completo do post"
 * e "melhorar a qualidade da imagem"). Nicho com NichoFonte.fotoCheia; o Mamãe & Bebê segue com quadradoDoGrupo.
 * - Fundo liso (estúdio, o comum no ML): corta o fundo em volta do produto e amplia o produto até quase a borda, no
 *   mesmo fundo. O produto fica inteiro e grande, sem faixa sobrando.
 * - Foto com cenário: no máximo um corte leve (12% do lado comprido, no centro) e o resto do quadrado na cor das bordas;
 *   nada de zoom que corte o produto (Arthur, 10/dez: "algumas imagens estão vindo bem ampliadas").
 * Ampliação com lanczos3 e um pouco de nitidez quando a foto cresce.
 */
export async function quadradoCheio(raw: Buffer, size = 1080): Promise<Buffer> {
  const src = await sharp(raw, { failOn: "none" }).rotate().flatten({ background: "#ffffff" }).png().toBuffer();
  const m = await sharp(src).metadata();
  const W = m.width || size, H = m.height || size;
  // cor das 4 bordas (miniatura): lisa = fundo de estúdio
  const n = 120;
  const { data } = await sharp(src).resize(n, n, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px: number[][] = [];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (y < 2 || y >= n - 2 || x < 2 || x >= n - 2) {
        const i = (y * n + x) * 3;
        px.push([data[i], data[i + 1], data[i + 2]]);
      }
  const med = [0, 1, 2].map((c) => px.map((p) => p[c]).sort((a, b) => a - b)[px.length >> 1]);
  const liso = px.filter((p) => Math.abs(p[0] - med[0]) + Math.abs(p[1] - med[1]) + Math.abs(p[2] - med[2]) < 30).length / px.length >= 0.9;
  const nitido = (img: ReturnType<typeof sharp>, cresceu: boolean) => (cresceu ? img.sharpen({ sigma: 0.7 }) : img);
  if (!liso) {
    // Arthur, 10/dez (Technos no pulso cortado): cenário não leva zoom. Corta no máximo 12% do lado comprido, no centro,
    // e o que ainda faltar do quadrado vira a cor lisa das bordas (quadradoDoGrupo). O produto nunca sai cortado.
    const r = W / H;
    const cw = r > 1 ? Math.max(H, Math.round(W * 0.88)) : W;
    const ch = r < 1 ? Math.max(W, Math.round(H * 0.88)) : H;
    const recorte = await sharp(src).extract({ left: Math.round((W - cw) / 2), top: Math.round((H - ch) / 2), width: cw, height: ch }).png().toBuffer();
    const cresceu = Math.max(cw, ch) < size * 0.95;
    return quadradoDoGrupo(await nitido(sharp(recorte), cresceu).png().toBuffer(), size);
  }
  const bg = { r: med[0], g: med[1], b: med[2] };
  // só o produto (sem o fundo em volta); se o corte falhar ou sobrar quase nada, a foto inteira
  let prod = src;
  try {
    const t = await sharp(src).trim({ background: bg, threshold: 25 }).png().toBuffer({ resolveWithObject: true });
    if (t.info.width > W * 0.15 && t.info.height > H * 0.15) prod = t.data;
  } catch {
    /* fundo sem nada para cortar */
  }
  const pm = await sharp(prod).metadata();
  const pw = pm.width || W, ph = pm.height || H;
  const caixa = Math.round(size * 0.92); // respiro pequeno para o produto não encostar na borda
  const cresceu = Math.max(pw, ph) < caixa * 0.95;
  const fg = await nitido(sharp(prod).resize(caixa, caixa, { fit: "inside", kernel: "lanczos3" }), cresceu).png().toBuffer();
  const fm = await sharp(fg).metadata();
  return sharp({ create: { width: size, height: size, channels: 3, background: bg } })
    .composite([{ input: fg, left: Math.round((size - (fm.width || caixa)) / 2), top: Math.round((size - (fm.height || caixa)) / 2) }])
    .png()
    .toBuffer();
}

/**
 * Foto do post com as etiquetas do grupo (a mesma que vai para o WhatsApp). `enquadrada`: a foto já é o quadrado que o
 * Arthur enquadrou na Biblioteca (lib/cenas) e entra como está, sem o corte automático (Arthur, 10/dez).
 */
export async function brandedPostPhoto(jid: string, raw: Buffer, pct: number | null, s: Settings = getSettings(), enquadrada = false): Promise<Buffer> {
  const g = db().prepare("SELECT role, name FROM groups WHERE jid = ?").get(jid) as { role: string; name: string } | undefined;
  // cada nicho com a sua logo na marca d'água (Mamãe & Bebê, Estilo Masculino); grupo com "bebê" no nome é do bebê
  const nicho = nichoDoPapel(g?.role) || (/beb[êe]/i.test(g?.name || "") ? NICHOS_FONTE.bebe : null);
  // sempre quadrada antes das etiquetas; no nicho com foto cheia, o produto ocupa o quadrado todo
  raw = enquadrada ? await sharp(raw, { failOn: "none" }).resize(1080, 1080, { fit: "fill" }).png().toBuffer() : nicho?.fotoCheia ? await quadradoCheio(raw) : await quadradoDoGrupo(raw);
  const { brand } = await import("./curation.ts");
  return brand(raw, pct, s, "bold", null, nicho ? logoDoNicho(nicho) : null, nicho?.marca ?? null, true);
}

/** Baixa a foto do post (fetchPostPhoto) e põe as etiquetas do grupo; foto enquadrada na Biblioteca entra sem corte automático. */
export async function fotoDoPost(jid: string, imageUrl: string, pct: number | null, s: Settings = getSettings()): Promise<Buffer> {
  return brandedPostPhoto(jid, await fetchPostPhoto(imageUrl), pct, s, !!arquivoDaCena(imageUrl));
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
    const sq = opts.brand !== false ? await fotoDoPost(jid, opts.imageUrl, pct, s) : await sharp(await quadradoDoGrupo(await fetchPostPhoto(opts.imageUrl))).jpeg({ quality: 88 }).toBuffer();
    await evo.sendImage(jid, sq.toString("base64"), "image/jpeg", caption || "");
    return { image: true };
  }
  await evo.sendText(jid, caption || "✅ Teste do painel de afiliados");
  return { image: false };
}
