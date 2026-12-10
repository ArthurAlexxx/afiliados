/**
 * Agente de foto das fontes (Arthur, 10/dez: "nesse grupo, adicione o sistema de agente para as fotos dos produtos.
 * Ele deve ser extremamente rápido. Achar a foto melhor do produto e colocar no anúncio").
 *
 * Só no nicho que liga (NichoFonte.agenteFoto; hoje o masculino). Compara as fotos que a oferta JÁ tem, sem nenhum
 * pedido novo a página do ML (o robô de galeria de antes atrasava os posts e ajudou o ML a bloquear o servidor):
 * - a foto em destaque do anúncio (mlstatic, a CDN de imagens), que já vem com o link;
 * - a foto que o grupo de origem mandou na mensagem (muitas vezes ambientada, ex.: a maleta com os relógios dentro).
 * Um modelo com visão barato olha as duas pequenas e escolhe. Tudo tem PRAZO (PRAZO_MS): passou, fica a foto padrão
 * (a do anúncio) e o post nunca espera. Cada produto é decidido uma vez (tabela foto_fonte).
 */
import sharp from "sharp";
import { claudeErro, trackClaude } from "./costs.ts";
import { db, log } from "./db.ts";
import { fetchPostPhoto } from "./productpost.ts";
import { getSettings } from "./settings.ts";

const MODELO = "claude-haiku-5-5";
/** prazo total do agente por leitura das fontes; passou, fica a foto padrão */
const PRAZO_MS = 30_000; // Arthur, 10/dez: "coloca pelo menos 30 segundos"
const LADO = 384;

let pronto = false;
function t() {
  const d = db();
  if (!pronto) {
    d.exec(`CREATE TABLE IF NOT EXISTS foto_fonte (
      pkey   TEXT PRIMARY KEY,
      url    TEXT NOT NULL,             -- foto escolhida
      outra  TEXT,                      -- a que perdeu
      motivo TEXT,
      ms     INTEGER,                   -- quanto o agente levou
      at     TEXT NOT NULL DEFAULT (datetime('now'))
    )`);
    pronto = true;
  }
  return d;
}

/** Foto já escolhida para o produto, ou null. */
export function fotoEscolhida(pkey: string): string | null {
  try {
    return (t().prepare("SELECT url FROM foto_fonte WHERE pkey = ?").get(pkey) as { url: string } | undefined)?.url || null;
  } catch {
    return null;
  }
}

async function mini(url: string, sinal: AbortSignal): Promise<string> {
  const raw = await Promise.race([
    fetchPostPhoto(url),
    new Promise<never>((_, no) => sinal.addEventListener("abort", () => no(new Error("prazo")), { once: true })),
  ]);
  return (await sharp(raw).resize(LADO, LADO, { fit: "inside" }).jpeg({ quality: 70 }).toBuffer()).toString("base64");
}

const PROMPT = (titulo: string) => `Você escolhe a foto de um post de oferta num grupo de WhatsApp de moda masculina (roupas, calçados, relógios, perfumes, acessórios).
Produto: "${titulo}".
Foto 1 é a principal do anúncio do Mercado Livre; Foto 2 é a que o grupo de ofertas mandou.
A foto vai em quadrado, vista pequena no celular. Qual faz o homem parar e querer o produto?
- Melhor: produto bonito e inteiro, nítido, de preferência em uso ou ambientado (no pulso, vestido, na mesa com estilo).
- Pior: outro produto em destaque, muito texto ou banner por cima, colagem, tabela de medidas, escura, borrada ou cortando o produto.
- Se as duas forem do mesmo jeito, prefira a Foto 1.
Responda APENAS um JSON: {"melhor":1 ou 2,"motivo":"<até 8 palavras>"}`;

async function escolher(key: string, titulo: string, fotos: [string, string], sinal: AbortSignal): Promise<{ melhor: number; motivo: string }> {
  const [a, b] = await Promise.all(fotos.map((u) => mini(u, sinal)));
  const content = [
    { type: "text", text: "Foto 1:" },
    { type: "image", source: { type: "base64", media_type: "image/jpeg", data: a } },
    { type: "text", text: "Foto 2:" },
    { type: "image", source: { type: "base64", media_type: "image/jpeg", data: b } },
    { type: "text", text: PROMPT(titulo.slice(0, 120)) },
  ];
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
  return { melhor: Number(r.melhor) === 2 ? 2 : 1, motivo: String(r.motivo || "").slice(0, 80) };
}

/**
 * Escolhe a foto dos produtos que têm as duas opções e ainda não foram decididos, todos ao mesmo tempo e dentro do
 * prazo. O que não terminar no prazo fica com a foto padrão (e tenta de novo na próxima leitura).
 */
export async function escolherFotosDasFontes(itens: { pkey: string; titulo: string; fotoML: string | null; fotoFonte: string | null }[]) {
  const d = t();
  const novos = itens.filter((i) => i.fotoML && i.fotoFonte && !fotoEscolhida(i.pkey));
  if (!novos.length) return;
  const key = getSettings().anthropicApiKey || process.env.ANTHROPIC_API_KEY || "";
  if (!key) return;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), PRAZO_MS);
  const salvar = d.prepare("INSERT OR IGNORE INTO foto_fonte (pkey, url, outra, motivo, ms) VALUES (?, ?, ?, ?, ?)");
  let trocou = 0;
  let feitos = 0;
  let somaMs = 0;
  await Promise.all(
    novos.slice(0, 12).map(async (i) => {
      const t0 = Date.now();
      try {
        const r = await escolher(key, i.titulo, [i.fotoML!, i.fotoFonte!], ctl.signal);
        const [url, outra] = r.melhor === 2 ? [i.fotoFonte!, i.fotoML!] : [i.fotoML!, i.fotoFonte!];
        if (r.melhor === 2) trocou++;
        feitos++;
        somaMs += Date.now() - t0;
        salvar.run(i.pkey, url, outra, r.motivo, Date.now() - t0);
      } catch {
        /* passou do prazo ou falhou: fica a foto padrão */
      }
    }),
  );
  clearTimeout(timer);
  log(
    "info",
    `Agente de foto das fontes: ${feitos} de ${novos.length} decididos no prazo (média ${feitos ? Math.round(somaMs / feitos) : 0} ms), ${trocou} com a foto do grupo`,
  );
}

/** Tempo médio e trocas (para conferir). */
export function resumoFotoFonte() {
  const d = t();
  return {
    ...(d.prepare("SELECT COUNT(*) n, ROUND(AVG(ms)) ms, COALESCE(SUM(url LIKE 'fonte:%'), 0) grupo FROM foto_fonte WHERE at >= datetime('now','-1 day')").get() as object),
    ultimas: d.prepare("SELECT pkey, url, outra, motivo, ms FROM foto_fonte ORDER BY at DESC LIMIT 10").all(),
  };
}
