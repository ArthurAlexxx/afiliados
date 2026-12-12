/**
 * Imagem arrastada do navegador para a Biblioteca (Arthur, 10/dez: "arrasto uma foto do Google para dentro do produto").
 * O navegador entrega só o endereço da foto; o painel baixa aqui e devolve como data URL, para o editor de enquadramento
 * desenhar no canvas sem bloqueio de outro site, na resolução original. Só endereços públicos (nada de rede interna), só imagem, até 10 MB.
 */
import fs from "node:fs";
import { lookup } from "node:dns/promises";
import net from "node:net";
import sharp from "sharp";
import { arquivoNosso } from "./bancofotos.ts";

const MAX = 10 * 1024 * 1024;

function ipPrivado(ip: string) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return ipPrivado(v.slice(7));
  return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb");
}

async function enderecoPublico(u: URL) {
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("endereço sem http");
  if (u.username || u.password) throw new Error("endereço inválido");
  const ips = await lookup(u.hostname, { all: true });
  if (!ips.length || ips.some((x) => ipPrivado(x.address))) throw new Error("endereço não permitido");
}

/** Link do Google Imagens (imgres?imgurl=...) vira o endereço da foto original. */
function original(url: string) {
  try {
    const u = new URL(url);
    return u.searchParams.get("imgurl") || u.searchParams.get("mediaurl") || url;
  } catch {
    return url;
  }
}

async function baixarUma(url: string): Promise<Buffer> {
  const cena = arquivoNosso(url);
  if (cena) {
    if (!fs.existsSync(cena)) throw new Error("foto não encontrada");
    return fs.readFileSync(cena);
  }
  let atual = new URL(original(url));
  for (let salto = 0; salto < 4; salto++) {
    await enderecoPublico(atual);
    const r = await fetch(atual, {
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
      headers: {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        accept: "image/*",
      },
    });
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
      atual = new URL(r.headers.get("location")!, atual);
      continue;
    }
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    if (!/^image\//i.test(r.headers.get("content-type") || "")) throw new Error("o endereço não é uma imagem");
    if (Number(r.headers.get("content-length") || 0) > MAX) throw new Error("imagem maior que 10 MB");
    const partes: Buffer[] = [];
    let total = 0;
    for await (const p of r.body as unknown as AsyncIterable<Uint8Array>) {
      total += p.length;
      if (total > MAX) throw new Error("imagem maior que 10 MB");
      partes.push(Buffer.from(p));
    }
    return Buffer.concat(partes);
  }
  throw new Error("redirecionamentos demais");
}

/** Ordem de tentativa: a foto original (imgurl do Google) antes, depois endereços comuns, a miniatura do Google por último. */
function prioridade(u: string) {
  if (/[?&](imgurl|mediaurl)=/.test(u)) return 0;
  if (/encrypted-tbn\d*\.gstatic\.com|gstatic\.com\/images\?q=tbn/.test(u)) return 2;
  return 1;
}
const MIME: Record<string, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", avif: "image/avif" };

/**
 * Tenta os endereços que o navegador mandou (link, src da imagem, srcset...) e fica com a maior imagem que abrir; para ao
 * achar uma com o lado menor de 1080 px ou mais. Devolve os bytes originais (sem recomprimir) quando o navegador abre o
 * formato; senão, PNG. A miniatura do Google só é usada se nada maior abrir, e a tela avisa que ela é pequena.
 */
export async function baixarImagem(urls: string[]): Promise<{ dataUrl: string; largura: number; altura: number }> {
  let erro = "nenhum endereço de imagem";
  let melhor: { raw: Buffer; w: number; h: number; formato: string } | null = null;
  const fila = [...new Set(urls)].sort((a, b) => prioridade(a) - prioridade(b)).slice(0, 10);
  for (const u of fila) {
    try {
      const raw = await baixarUma(u);
      const m = await sharp(raw, { failOn: "none" }).metadata();
      if (!m.width || !m.height) throw new Error("imagem ilegível");
      const virada = (m.orientation || 1) >= 5;
      const w = virada ? m.height : m.width,
        h = virada ? m.width : m.height;
      if (!melhor || w * h > melhor.w * melhor.h) melhor = { raw, w, h, formato: m.format || "" };
      if (Math.min(w, h) >= 1080) break;
    } catch (e) {
      erro = (e as Error).message;
    }
  }
  if (!melhor) throw new Error(`Não deu para abrir a imagem: ${erro}`);
  const mime = MIME[melhor.formato];
  const buf =
    mime && Math.max(melhor.w, melhor.h) <= 6000 ? melhor.raw : await sharp(melhor.raw, { failOn: "none" }).rotate().resize(4000, 4000, { fit: "inside", withoutEnlargement: true }).png().toBuffer();
  return { dataUrl: `data:${buf === melhor.raw ? mime : "image/png"};base64,${buf.toString("base64")}`, largura: melhor.w, altura: melhor.h };
}
