/**
 * Imagem arrastada do navegador para a Biblioteca (Arthur, 10/dez: "arrasto uma foto do Google para dentro do produto").
 * O navegador entrega só o endereço da foto; o painel baixa aqui e devolve como data URL, para o editor de enquadramento
 * desenhar no canvas sem bloqueio de outro site. Só endereços públicos (nada de rede interna), só imagem, até 10 MB.
 */
import fs from "node:fs";
import { lookup } from "node:dns/promises";
import net from "node:net";
import sharp from "sharp";
import { arquivoDaCena } from "./cenas.ts";

const MAX = 10 * 1024 * 1024;

function ipPrivado(ip: string) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    );
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return ipPrivado(v.slice(7));
  return (
    v === "::" ||
    v === "::1" ||
    v.startsWith("fc") ||
    v.startsWith("fd") ||
    v.startsWith("fe8") ||
    v.startsWith("fe9") ||
    v.startsWith("fea") ||
    v.startsWith("feb")
  );
}

async function enderecoPublico(u: URL) {
  if (u.protocol !== "https:" && u.protocol !== "http:")
    throw new Error("endereço sem http");
  if (u.username || u.password) throw new Error("endereço inválido");
  const ips = await lookup(u.hostname, { all: true });
  if (!ips.length || ips.some((x) => ipPrivado(x.address)))
    throw new Error("endereço não permitido");
}

/** Link do Google Imagens (imgres?imgurl=...) vira o endereço da foto original. */
function original(url: string) {
  try {
    const u = new URL(url);
    return (
      u.searchParams.get("imgurl") || u.searchParams.get("mediaurl") || url
    );
  } catch {
    return url;
  }
}

async function baixarUma(url: string): Promise<Buffer> {
  const cena = arquivoDaCena(url);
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
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        accept: "image/*",
      },
    });
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
      atual = new URL(r.headers.get("location")!, atual);
      continue;
    }
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    if (!/^image\//i.test(r.headers.get("content-type") || ""))
      throw new Error("o endereço não é uma imagem");
    if (Number(r.headers.get("content-length") || 0) > MAX)
      throw new Error("imagem maior que 10 MB");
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

/**
 * Tenta os endereços na ordem (o navegador manda vários: o link, o src da imagem...) e devolve a primeira imagem
 * que abrir, em JPEG até 2000 px e fundo branco.
 */
export async function baixarImagem(
  urls: string[],
): Promise<{ dataUrl: string; largura: number; altura: number }> {
  let erro = "nenhum endereço de imagem";
  for (const u of [...new Set(urls.map(original))].slice(0, 6)) {
    try {
      const raw = await baixarUma(u);
      const { data, info } = await sharp(raw, { failOn: "none" })
        .rotate()
        .flatten({ background: "#ffffff" })
        .resize(2000, 2000, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 92 })
        .toBuffer({ resolveWithObject: true });
      return {
        dataUrl: `data:image/jpeg;base64,${data.toString("base64")}`,
        largura: info.width,
        altura: info.height,
      };
    } catch (e) {
      erro = (e as Error).message;
    }
  }
  throw new Error(`Não deu para abrir a imagem: ${erro}`);
}
