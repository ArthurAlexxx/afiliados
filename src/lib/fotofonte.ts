/**
 * Foto dos posts das fontes escolhida na galeria do anúncio (Arthur, 10/dez: "dentro do anúncio pegasse a imagem mais
 * bonita de lá. Vamos voltar com essa requisição do Mercado Livre"). Só no nicho que liga (NichoFonte.agenteFoto; hoje o
 * masculino). A foto da mensagem da fonte não entra: vem com marca d'água deles.
 *
 * 1. A oferta entra na fila do grupo (lib/fontesgrade) → `pedirFoto` pede a página do anúncio ao robô da VPS, na frente
 *    de tudo (a Railway não abre a página: cai na verificação do ML). Galeria lida nas últimas 6h já serve na hora.
 * 2. O robô devolve a galeria (/api/detalhes) → `decidirFotos`: um modelo com visão barato olha as fotos pequenas e
 *    escolhe a que faz o homem parar, com PRAZO_MS. Cada produto é decidido uma vez (tabela foto_anuncio).
 * 3. Na hora de enviar (lib/grade), `segurarPelaFoto`: decidida, o post sai com ela; ainda não, o post espera até
 *    ESPERA_MS desde que entrou na fila e então sai com a foto principal do anúncio. Nunca fica preso.
 */
import sharp from "sharp";
import { claudeErro, trackClaude } from "./costs.ts";
import { db, log } from "./db.ts";
import { pedirDetalhes } from "./detalhes.ts";
import { capaManual, galleries, normKey } from "./gradephotos.ts";
import { fetchPostPhoto } from "./productpost.ts";
import { getSettings } from "./settings.ts";

const MODELO = "claude-haiku-5-5";
/** prazo do modelo para escolher (Arthur, 10/dez: "coloca pelo menos 30 segundos") */
const PRAZO_MS = 30_000;
/** quanto o post espera pela galeria na fila; passou, sai com a foto principal do anúncio */
export const ESPERA_MS = 90_000;
const LADO = 384;
const MAX_FOTOS = 6;

let pronto = false;
function t() {
  const d = db();
  if (!pronto) {
    d.exec(`DROP TABLE IF EXISTS foto_fonte;
    CREATE TABLE IF NOT EXISTS foto_anuncio (
      pkey       TEXT PRIMARY KEY,
      titulo     TEXT NOT NULL,
      principal  TEXT NOT NULL,           -- foto principal do anúncio (a de sempre)
      url        TEXT,                    -- escolhida na galeria; NULL = ainda não decidida
      fotos      INTEGER,                 -- quantas o modelo viu
      motivo     TEXT,
      ms         INTEGER,                 -- da entrada na fila até decidir
      pedido_at  INTEGER NOT NULL,        -- epoch ms
      decidido_at TEXT
    )`);
    pronto = true;
  }
  return d;
}

type Pedido = { pkey: string; titulo: string; principal: string; url: string | null; pedido_at: number };
const pedido = (pkey: string) => t().prepare("SELECT pkey, titulo, principal, url, pedido_at FROM foto_anuncio WHERE pkey = ?").get(normKey(pkey)) as Pedido | undefined;

/** Foto já escolhida na galeria, ou null. */
export function fotoEscolhida(pkey: string): string | null {
  try {
    return pedido(pkey)?.url || null;
  } catch {
    return null;
  }
}

/** A oferta entrou na fila do grupo: pede a galeria (ou decide já, se a galeria foi lida há pouco). */
export function pedirFoto(i: { pkey: string; titulo: string; foto: string | null }) {
  const pkey = normKey(i.pkey);
  if (!i.foto || !/^https:\/\/http2\.mlstatic\.com\//.test(i.foto) || pedido(pkey)?.url) return;
  t().prepare(
    `INSERT INTO foto_anuncio (pkey, titulo, principal, pedido_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(pkey) DO UPDATE SET titulo = excluded.titulo, principal = excluded.principal, pedido_at = excluded.pedido_at`,
  ).run(pkey, i.titulo.slice(0, 200), i.foto, Date.now());
  // lida nas últimas 6h o robô não lê de novo (lib/detalhes): a galeria guardada serve
  if (!pedirDetalhes([{ id: pkey, url: `https://produto.mercadolivre.com.br/${pkey.replace(/^MLB/, "MLB-")}` }], true) && (galleries([pkey]).get(pkey)?.length || 0) >= 2)
    void decidirFotos([pkey]);
}

async function mini(url: string, sinal: AbortSignal): Promise<string> {
  const raw = await Promise.race([
    fetchPostPhoto(url),
    new Promise<never>((_, no) => sinal.addEventListener("abort", () => no(new Error("prazo")), { once: true })),
  ]);
  return (await sharp(raw).resize(LADO, LADO, { fit: "inside" }).jpeg({ quality: 70 }).toBuffer()).toString("base64");
}

const PROMPT = (titulo: string, n: number) => `Você escolhe a foto de um post de oferta num grupo de WhatsApp de moda masculina (roupas, calçados, relógios, perfumes, acessórios).
Produto: "${titulo}".
Acima estão ${n} fotos da galeria do anúncio do Mercado Livre (Foto 1 é a principal).
A foto vai em quadrado, vista pequena no celular. Qual faz o homem parar e querer o produto?
- Melhor: produto bonito e inteiro, nítido, de preferência em uso ou ambientado (no pulso, vestido, na mesa com estilo).
- Pior: outro produto em destaque, muito texto ou banner por cima, colagem, tabela de medidas, close que mostra só um pedaço, verso da embalagem, escura ou borrada.
- Se nenhuma for claramente melhor que a Foto 1, fique com a Foto 1.
Responda APENAS um JSON: {"melhor":<número da foto 1..${n}>,"motivo":"<até 8 palavras>"}`;

async function escolher(key: string, titulo: string, fotos: string[], sinal: AbortSignal): Promise<{ url: string; motivo: string; vistas: number }> {
  const minis = await Promise.all(fotos.map((u) => mini(u, sinal).catch(() => null)));
  const ok = fotos.map((u, k) => ({ u, b64: minis[k] })).filter((x): x is { u: string; b64: string } => !!x.b64);
  if (ok.length < 2 || ok[0].u !== fotos[0]) return { url: fotos[0], motivo: "sem fotos para comparar", vistas: ok.length };
  const content: unknown[] = [];
  ok.forEach((x, k) => {
    content.push({ type: "text", text: `Foto ${k + 1}:` });
    content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: x.b64 } });
  });
  content.push({ type: "text", text: PROMPT(titulo.slice(0, 120), ok.length) });
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODELO, max_tokens: 200, output_config: { effort: "low" }, messages: [{ role: "user", content }] }),
    signal: sinal,
  });
  if (!res.ok) await claudeErro(res);
  if (!res.ok) throw new Error(`Claude HTTP ${res.status}`);
  const j = (await res.json()) as { content?: { type: string; text?: string }[] };
  trackClaude("foto-fonte", j);
  const m = (j.content?.find((c) => c.type === "text")?.text || "").match(/\{[\s\S]*\}/);
  const r = m ? (JSON.parse(m[0]) as { melhor?: number; motivo?: string }) : {};
  const n = Number(r.melhor);
  return { url: ok[n >= 1 && n <= ok.length ? n - 1 : 0].u, motivo: String(r.motivo || "").slice(0, 80), vistas: ok.length };
}

/** id da imagem no mlstatic: a mesma foto em tamanhos diferentes conta uma vez */
const idDe = (u: string) => u.match(/(\d{5,7}-ML[A-Z]\d{6,}_\d{6})/)?.[1] || u;

/** A galeria chegou (robô da VPS): escolhe a foto dos produtos pedidos e ainda não decididos. */
export async function decidirFotos(ids: string[]) {
  const pedidos = ids.map((id) => pedido(id)).filter((p): p is Pedido => !!p && !p.url);
  if (!pedidos.length) return;
  const key = getSettings().anthropicApiKey || process.env.ANTHROPIC_API_KEY || "";
  const gal = galleries(pedidos.map((p) => p.pkey));
  const salvar = t().prepare("UPDATE foto_anuncio SET url = ?, fotos = ?, motivo = ?, ms = ?, decidido_at = datetime('now') WHERE pkey = ? AND url IS NULL");
  await Promise.all(
    pedidos.map(async (p) => {
      const vistas = new Set<string>();
      const fotos = [p.principal, ...(gal.get(p.pkey) || [])].filter((u) => !vistas.has(idDe(u)) && vistas.add(idDe(u))).slice(0, MAX_FOTOS);
      let r = { url: p.principal, motivo: "galeria com uma foto só", vistas: fotos.length };
      if (fotos.length >= 2 && key)
        try {
          r = await escolher(key, p.titulo, fotos, AbortSignal.timeout(PRAZO_MS));
        } catch (e) {
          log("warn", `Foto da galeria: ${p.pkey}: ${(e as Error).message.slice(0, 120)} (fica a principal)`);
          return; // não decide: o post sai com a principal quando passar a espera
        }
      const ms = Date.now() - p.pedido_at;
      salvar.run(r.url, r.vistas, r.motivo, ms, p.pkey);
      log("info", `Foto da galeria: ${p.titulo.slice(0, 50)} → ${r.url === p.principal ? "principal" : `outra (${r.motivo})`}, ${r.vistas} fotos, ${Math.round(ms / 1000)} s desde a fila`);
    }),
  );
}

/**
 * Na hora de enviar o post das fontes: true = segura mais um pouco (galeria ainda não decidida e dentro da espera).
 * Decidida, troca a foto do post pela escolhida.
 */
export function segurarPelaFoto(row: { id: number; pkey: string; image_url: string | null }): boolean {
  // foto da Biblioteca de produtos manda: não espera o agente nem troca pela da galeria
  const manual = capaManual(row.pkey);
  if (manual) {
    if (manual !== row.image_url) {
      db().prepare("UPDATE grade SET image_url = ? WHERE id = ?").run(manual, row.id);
      row.image_url = manual;
    }
    return false;
  }
  const p = pedido(row.pkey);
  if (!p) return false;
  if (p.url) {
    if (p.url !== row.image_url) {
      db().prepare("UPDATE grade SET image_url = ? WHERE id = ?").run(p.url, row.id);
      row.image_url = p.url;
    }
    return false;
  }
  return Date.now() - p.pedido_at < ESPERA_MS;
}

/** Tempo e trocas nas últimas 24h (para conferir). */
export function resumoFotoFonte() {
  const d = t();
  return {
    ...(d
      .prepare(
        "SELECT COUNT(*) pedidos, COUNT(url) decididos, COALESCE(SUM(url IS NOT NULL AND url <> principal), 0) trocaram, ROUND(AVG(ms) / 1000.0, 1) segundos FROM foto_anuncio WHERE pedido_at >= ?",
      )
      .get(Date.now() - 86400e3) as object),
    ultimas: d.prepare("SELECT pkey, titulo, principal, url, fotos, motivo, ms FROM foto_anuncio ORDER BY pedido_at DESC LIMIT 10").all(),
  };
}
