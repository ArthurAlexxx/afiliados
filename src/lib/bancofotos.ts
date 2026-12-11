/**
 * Banco de fotos de perfume sem marca d'água (Arthur, 11/dez: o dono do grupo RP PROMOS passou todas as fotos limpas).
 * As fotos ficam no volume (media/banco) e cada uma guarda o perfume que o nome do arquivo descreve (lib/perfume).
 * O post do perfume casa o título do anúncio com o banco (mesmo perfume, mesmo volume) e sai com a foto limpa:
 * a foto que o Arthur deixou na Biblioteca manda; depois vem o banco; depois o agente de foto e a do anúncio.
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { arquivoDaCena } from "./cenas.ts";
import { db, MEDIA_DIR } from "./db.ts";
import { perfumeInfo, samePerfume, type PerfumeInfo } from "./perfume.ts";

export const BANCO_DIR = path.join(/*turbopackIgnore: true*/ MEDIA_DIR, "banco");
const ROTA = "/api/banco/";
const ARQ = /^[A-Za-z0-9_-]+\.jpg$/;

let pronto = false;
function t() {
  const d = db();
  if (!pronto) {
    d.exec(`CREATE TABLE IF NOT EXISTS banco_fotos (
      arquivo TEXT PRIMARY KEY,
      nome    TEXT NOT NULL,
      ml      INTEGER,                 -- NULL = o nome do arquivo não diz o volume
      conc    TEXT,
      tokens  TEXT NOT NULL,
      em      TEXT NOT NULL DEFAULT (datetime('now'))
    )`);
    pronto = true;
  }
  return d;
}

/** Perfume que o nome descreve; sem volume no nome, o volume fica nulo e vale qualquer um. */
function infoDoNome(nome: string): { info: PerfumeInfo; ml: number | null } | null {
  const limpo = nome.replace(/\.[a-z]+$/i, "");
  const com = perfumeInfo(limpo);
  if (com) return { info: com, ml: com.ml };
  const sem = perfumeInfo(`${limpo} 100ml`);
  return sem ? { info: sem, ml: null } : null;
}

/** Caminho do arquivo a partir da URL do banco, ou null. */
export function arquivoDoBanco(url: string): string | null {
  let p = "";
  try {
    p = new URL(url, "http://x").pathname;
  } catch {
    return null;
  }
  if (!p.startsWith(ROTA)) return null;
  const n = p.slice(ROTA.length);
  return ARQ.test(n) ? path.join(BANCO_DIR, n) : null;
}

/** Arquivo de uma foto nossa no volume (cena da Biblioteca ou banco de perfumes) a partir da URL, ou null. */
export function arquivoNosso(url: string): string | null {
  return arquivoDaCena(url) || arquivoDoBanco(url);
}

/** Guarda uma foto no banco (quadrada, JPEG). Devolve false se o nome não descreve um perfume. */
export async function guardarNoBanco(nome: string, raw: Buffer): Promise<{ ok: boolean; arquivo?: string; motivo?: string }> {
  const r = infoDoNome(nome);
  if (!r) return { ok: false, motivo: "nome sem perfume reconhecível" };
  const jpg = await sharp(raw, { failOn: "none" }).rotate().flatten({ background: "#ffffff" }).resize(1080, 1080, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88, chromaSubsampling: "4:4:4" }).toBuffer();
  const arquivo = `${createHash("sha1").update(nome).digest("hex").slice(0, 12)}.jpg`;
  fs.mkdirSync(BANCO_DIR, { recursive: true });
  fs.writeFileSync(path.join(BANCO_DIR, arquivo), jpg);
  t().prepare(
    `INSERT INTO banco_fotos (arquivo, nome, ml, conc, tokens) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(arquivo) DO UPDATE SET nome = excluded.nome, ml = excluded.ml, conc = excluded.conc, tokens = excluded.tokens`,
  ).run(arquivo, nome.replace(/\.[a-z]+$/i, "").slice(0, 200), r.ml, r.info.conc, JSON.stringify(r.info.tokens));
  return { ok: true, arquivo };
}

type Linha = { arquivo: string; nome: string; ml: number | null; conc: string | null; tokens: string[] };
let cache: { n: number; linhas: Linha[] } | null = null;
function linhas(): Linha[] {
  const n = (t().prepare("SELECT COUNT(*) n FROM banco_fotos").get() as { n: number }).n;
  if (!cache || cache.n !== n) cache = { n, linhas: (t().prepare("SELECT arquivo, nome, ml, conc, tokens FROM banco_fotos").all() as (Omit<Linha, "tokens"> & { tokens: string })[]).map((l) => ({ ...l, tokens: JSON.parse(l.tokens) as string[] })) };
  return cache.linhas;
}

export function totalNoBanco(): number {
  return linhas().length;
}

const origem = () => (process.env.PUBLIC_URL || "https://painel-production-70761ccd.up.railway.app").replace(/\/$/, "");

/** Foto limpa do mesmo perfume (mesmo volume, quando o banco informa), ou null. A de nome mais curto vence (a mais direta). */
export function fotoDoBanco(titulo: string): string | null {
  const a = perfumeInfo(titulo);
  if (!a) return null;
  let melhor: Linha | null = null;
  for (const l of linhas()) {
    const b: PerfumeInfo = { ml: l.ml ?? a.ml, conc: l.conc, tokens: l.tokens, key: "" };
    if (!samePerfume(a, b)) continue;
    if (!melhor || (l.ml != null && melhor.ml == null) || (l.ml != null === (melhor.ml != null) && l.nome.length < melhor.nome.length)) melhor = l;
  }
  return melhor ? `${origem()}${ROTA}${melhor.arquivo}` : null;
}
