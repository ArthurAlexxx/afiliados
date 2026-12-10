/**
 * Fotos de cena (Arthur, 09/dez): produto que só tem foto em fundo branco ganha uma foto ambientada,
 * gerada fora do painel (ChatGPT do Arthur) e conferida antes de entrar. A foto fica no volume, em media/cenas,
 * e vira a capa do produto (grade_cover com by = 'cena'), então o post sai com ela e com as etiquetas de sempre.
 * O agente de fotos não troca uma capa de cena.
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { db, MEDIA_DIR } from "./db.ts";
import { chooseCover } from "./gradephotos.ts";

export const CENA_DIR = path.join(/*turbopackIgnore: true*/ MEDIA_DIR, "cenas");
/** Caminho público da foto (a vitrine e a landing também mostram a capa). */
const ROTA = "/api/cenas/";
const ARQ = /^[A-Za-z0-9_-]+\.jpg$/;

/** Arquivo de uma foto de cena a partir da URL gravada na capa, ou null se a URL não é de cena. */
export function arquivoDaCena(url: string): string | null {
  let p = "";
  try {
    p = new URL(url).pathname;
  } catch {
    return null;
  }
  if (!p.startsWith(ROTA)) return null;
  const nome = p.slice(ROTA.length);
  return ARQ.test(nome) ? path.join(CENA_DIR, nome) : null;
}

/**
 * Grava a foto (quadrada 1080, JPEG, inteira: o produto nunca é cortado; sobra vira fundo branco) e põe como capa do produto. `origem` é o endereço do painel
 * (ex.: https://painel...), para a URL da capa abrir também na tela de Fotos.
 */
export async function salvarCena(pkey: string, raw: Buffer, origem: string) {
  if (!/^[A-Za-z0-9-]+$/.test(pkey)) throw new Error("produto inválido");
  // o editor da Biblioteca já manda o quadrado 1080 em PNG: só vira JPEG (uma compressão, alta e sem subamostrar a cor)
  const img = sharp(raw, { failOn: "none" }).rotate().flatten({ background: "#ffffff" });
  const m = await sharp(raw, { failOn: "none" }).metadata();
  const pronta = m.width === 1080 && m.height === 1080 && (m.orientation || 1) === 1;
  const jpg = await (pronta ? img : img.resize(1080, 1080, { fit: "contain", background: "#ffffff" })).jpeg({ quality: 95, chromaSubsampling: "4:4:4" }).toBuffer();
  const nome = `${pkey}-${createHash("sha1").update(jpg).digest("hex").slice(0, 10)}.jpg`;
  fs.mkdirSync(CENA_DIR, { recursive: true });
  fs.writeFileSync(path.join(CENA_DIR, nome), jpg);
  const url = `${origem.replace(/\/$/, "")}${ROTA}${nome}`;
  // produto sem galeria minerada: guarda a foto do anúncio como a primeira, para o "desfazer" voltar para ela
  const d = db();
  const temGaleria = d.prepare("SELECT 1 FROM grade_photos WHERE pkey = ? AND url NOT LIKE ? LIMIT 1").get(pkey, `%${ROTA}%`);
  const doAnuncio = (d.prepare("SELECT image_url FROM grade WHERE pkey = ? AND image_url LIKE 'https://http2.mlstatic.com/%' ORDER BY id DESC LIMIT 1").get(pkey) as { image_url: string } | undefined)
    ?.image_url;
  if (!temGaleria && doAnuncio) d.prepare("INSERT OR IGNORE INTO grade_photos (pkey, url, pos) VALUES (?, ?, 0)").run(pkey, doAnuncio);
  return { url, posts: chooseCover(pkey, url, "cena") };
}
