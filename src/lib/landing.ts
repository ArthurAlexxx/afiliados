import fs from "node:fs";
import sharp from "sharp";
import { db } from "./db.ts";
import { salesBoostFor } from "./sales.ts";
import { isBabyNiche } from "./telegram.ts";

/**
 * Dados da landing page do anúncio (/grupo).
 *
 * Tudo aqui é lido do banco de verdade: o que saiu no grupo, quantos grupos o
 * robô vigia, quantas promoções ele olhou. Número escrito à mão vira mentira
 * na semana seguinte, e foto/oferta inventada na vitrine o Arthur vetou (23/11).
 */

export type Oferta = {
  id: number; // post (foto em /grupo/foto/[id])
  nome: string;
  por: number;
  de: number | null;
  pct: number | null;
  quando: string; // ISO
  texto: string; // o post exatamente como saiu no WhatsApp
  vendas: string | null; // "top 3 vendas ML" / "em alta no ML" (RadarHub)
  largura: number | null;
  altura: number | null;
  /** foto fora do banco de posts (grade: a foto do anúncio no ML). Sem ela, /grupo/foto/[id]. */
  foto?: string;
  /** chave única na vitrine (posts e grade têm ids de tabelas diferentes) */
  chave?: string;
};

export type DadosLanding = {
  grupos: number | null; // grupos de origem que o robô vigia
  ofertas24h: number | null; // promoções vistas nas últimas 24 h
  postsHoje: number | null;
  ofertas: Oferta[];
  /** o post do celular do topo: o Club de Nuit Intense Man, o mesmo perfume do anúncio */
  destaque: Oferta | null;
};

/**
 * Perfume do anúncio: é ele que aparece no celular do topo, quando já saiu no grupo.
 * O anúncio aprovado é o Club de Nuit INTENSE MAN (R$ 209,90 por R$ 163). Casar só
 * "club de nuit" pegava o Elite Cítrico de R$ 339, que é outro perfume e saiu
 * depois (23/11). Sem o Intense Man nos 14 dias, cai pra qualquer Club de Nuit.
 */
const PERFUME_DO_ANUNCIO = /club\s*de\s*nuit\s+intense\s+man/i;
const MESMA_LINHA = /club\s*de\s*nuit/i;
export const ehPerfumeDoAnuncio = (nome: string) => PERFUME_DO_ANUNCIO.test(nome);

/** Tira a linha do cupom do texto (o Arthur pediu a vitrine sem cupom por enquanto, 23/11). */
function semCupom(texto: string) {
  return texto
    .split("\n")
    .filter((l) => !/cupom/i.test(l))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const hojeSP = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const diaSP = (iso: string) => new Date(new Date(iso).getTime() - 3 * 3600_000).toISOString().slice(0, 10);

/** "1.200,00" | "1200" | 1200 → 1200 */
function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? v : null;
  if (typeof v !== "string" || !v.trim()) return null;
  const n = Number(v.replace(/[^\d,.]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function contar(sql: string): number | null {
  try {
    const r = db().prepare(sql).get() as { n: number } | undefined;
    return r?.n ?? null;
  } catch {
    return null;
  }
}

/**
 * Vitrine = posts que SAÍRAM no grupo (com a foto e o texto de verdade), sem
 * nada inventado. A ordem prioriza o que mais vende no Mercado Livre segundo o
 * RadarHub (mesmo bônus que a curadoria usa), depois o maior desconto, depois o
 * mais recente. Banco sem post enviado = vitrine vazia, e a página esconde a seção.
 */
export async function dadosLanding(limite = 10): Promise<DadosLanding> {
  const grupos = contar("SELECT COUNT(*) n FROM groups WHERE role = 'source'");
  const ofertas24h = contar("SELECT COUNT(*) n FROM offers WHERE created_at >= datetime('now', '-1 day')");
  const postsHoje = contar(
    "SELECT COUNT(*) n FROM posts WHERE status = 'sent' AND date(sent_at, '-3 hours') = date('now', '-3 hours')",
  );

  const candidatas: (Oferta & { boost: number; path: string })[] = [];
  try {
    const rows = db()
      .prepare(
        `SELECT q.id, COALESCE(p.name, '') name, p.ml, q.data_json, q.formatted_text, q.media_path, q.sent_at
         FROM posts q LEFT JOIN products p ON p.id = q.product_id
         WHERE q.status = 'sent' AND q.media_path IS NOT NULL AND q.sent_at >= datetime('now', '-14 days')
         ORDER BY q.sent_at DESC LIMIT 300`,
      )
      .all() as { id: number; name: string; ml: number | null; data_json: string; formatted_text: string; media_path: string; sent_at: string }[];
    const vistos = new Set<string>();
    for (const r of rows) {
      if (!r.formatted_text?.trim() || !fs.existsSync(r.media_path)) continue;
      let j: { curation?: { bestPrice?: number; real?: { ref?: number } | null }; data?: Record<string, unknown> } = {};
      try {
        j = JSON.parse(r.data_json || "{}");
      } catch {}
      const nome = (r.name || String(j.data?.titulo || "")).trim();
      const por = num(j.curation?.bestPrice) ?? num(j.data?.preco);
      if (!nome || !por) continue;
      const chave = nome.toLowerCase();
      if (vistos.has(chave)) continue; // o mesmo perfume uma vez só, o post mais recente
      vistos.add(chave);
      let de = num(j.data?.preco_antigo);
      if (de != null && de <= por) de = null;
      const pct = de ? Math.round((1 - por / de) * 100) : num(j.data?.desconto_pct);
      let vendas: ReturnType<typeof salesBoostFor> = null;
      try {
        vendas = salesBoostFor(nome, r.ml ?? undefined);
      } catch {}
      candidatas.push({
        id: r.id, nome, por, de, pct: pct && pct >= 5 ? Math.round(pct) : null,
        quando: r.sent_at.replace(" ", "T") + "Z", texto: semCupom(r.formatted_text),
        vendas: vendas?.note ?? null, boost: vendas?.boost ?? 0, largura: null, altura: null, path: r.media_path,
      });
    }
  } catch {}

  // "As melhores promoções do dia": só o que saiu hoje; se hoje ainda tem pouco
  // (madrugada), completa com as 48 h anteriores.
  const hoje = hojeSP();
  const doDia = candidatas.filter((c) => diaSP(c.quando) === hoje);
  const ate48h = candidatas.filter((c) => Date.now() - new Date(c.quando).getTime() <= 48 * 3600_000);
  const base = doDia.length >= 4 ? doDia : ate48h.length >= 4 ? ate48h : candidatas;
  const melhores = [...base]
    .sort((a, b) => b.boost - a.boost || (b.pct ?? 0) - (a.pct ?? 0) || b.quando.localeCompare(a.quando))
    .slice(0, limite);

  const comMedidas = async ({ boost: _b, path, ...o }: Oferta & { boost: number; path: string }): Promise<Oferta> => {
    try {
      const m = await sharp(path).metadata();
      o.largura = m.width ?? null;
      o.altura = m.height ?? null;
    } catch {}
    return o;
  };
  const ofertas = await Promise.all(melhores.map(comMedidas));
  // candidatas vem do mais recente
  const anuncio = candidatas.find((c) => PERFUME_DO_ANUNCIO.test(c.nome)) ?? candidatas.find((c) => MESMA_LINHA.test(c.nome));
  const destaque = anuncio ? await comMedidas(anuncio) : ofertas[0] ?? null;
  return { grupos, ofertas24h, postsHoje, ofertas, destaque };
}

/** Mídia de um post para a página pública: só de post que JÁ SAIU no grupo. */
export function midiaPublica(id: number) {
  return db().prepare("SELECT media_path, media_mime FROM posts WHERE id = ? AND status = 'sent'").get(id) as
    | { media_path: string | null; media_mime: string | null }
    | undefined;
}

/* ---------------------------------------------------------------------------
   Landing do Achadinhos 2R · Mamãe & Bebê (/mamae-bebe, e o subdomínio do nicho)
   Mesma regra da /grupo: só post que SAIU no grupo de bebê, com a foto e o
   texto de verdade. Sem RadarHub (que é de perfume): ordena pelo desconto. */

export type DadosBebe = {
  ofertas: Oferta[];
  membros: number | null; // pessoas no grupo Mamãe & Bebê (Evolution guarda em groups.size)
  postsHoje: number | null;
};

/** Primeira linha "de nome" do post, quando o post não tem produto ligado nem título nos dados. */
function tituloDoTexto(texto: string) {
  for (const raw of texto.replace(/[*_~]/g, "").split("\n")) {
    const l = raw.replace(/^[^\p{L}\p{N}]+/u, "").trim();
    if (l.length >= 8 && /\p{Ll}/u.test(l) && !/https?:\/\/|R\$|cupom|frete|baixou|^de\b|^por\b/i.test(l)) return l;
  }
  return "";
}

export async function dadosBebe(limite = 8): Promise<DadosBebe> {
  const membros = (() => {
    try {
      const r = db().prepare("SELECT MAX(size) n FROM groups WHERE role = 'baby'").get() as { n: number | null } | undefined;
      return r?.n ?? null;
    } catch {
      return null;
    }
  })();
  const postsHoje = contar(
    `SELECT (SELECT COUNT(*) FROM posts WHERE status = 'sent' AND dest IN (SELECT jid FROM groups WHERE role = 'baby')
       AND date(sent_at, '-3 hours') = date('now', '-3 hours'))
     + (SELECT COUNT(*) FROM grade WHERE status = 'sent' AND jid IN (SELECT jid FROM groups WHERE role = 'baby')
       AND date(sent_at, '-3 hours') = date('now', '-3 hours')) n`,
  );

  const candidatas: (Oferta & { path: string })[] = [];
  try {
    const rows = db()
      .prepare(
        `SELECT q.id, COALESCE(p.name, '') name, q.data_json, q.formatted_text, q.media_path, q.sent_at
         FROM posts q LEFT JOIN products p ON p.id = q.product_id
         WHERE q.status = 'sent' AND q.media_path IS NOT NULL AND q.sent_at >= datetime('now', '-10 days')
           AND q.dest IN (SELECT jid FROM groups WHERE role = 'baby')
         ORDER BY q.sent_at DESC LIMIT 200`,
      )
      .all() as { id: number; name: string; data_json: string; formatted_text: string; media_path: string; sent_at: string }[];
    const vistos = new Set<string>();
    for (const r of rows) {
      const texto = r.formatted_text?.trim();
      if (!texto || !fs.existsSync(r.media_path)) continue;
      let j: { curation?: { bestPrice?: number }; data?: Record<string, unknown> } = {};
      try {
        j = JSON.parse(r.data_json || "{}");
      } catch {}
      const nome = (r.name || String(j.data?.titulo || "") || tituloDoTexto(texto)).trim();
      const por = num(j.curation?.bestPrice) ?? num(j.data?.preco);
      // vitrine é prova de oferta de bebê: post sem preço (aviso de cupom) ou fora do nicho
      // (a placa de vídeo que escapou no grupo em 05/dez) não entra
      if (!nome || !por || !isBabyNiche(texto, nome)) continue;
      const chave = nome.toLowerCase().slice(0, 40);
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      let de = num(j.data?.preco_antigo);
      if (de != null && de <= por) de = null;
      const pct = de ? Math.round((1 - por / de) * 100) : num(j.data?.desconto_pct);
      candidatas.push({
        id: r.id, nome, por, de, pct: pct && pct >= 5 && pct < 95 ? Math.round(pct) : null,
        quando: r.sent_at.replace(" ", "T") + "Z", texto: semCupom(texto),
        vendas: null, largura: null, altura: null, path: r.media_path,
      });
    }
  } catch {}

  // Grade do dia: é o robô que mais posta no Mamãe & Bebê, e não grava em posts.
  // A foto é a do anúncio no ML (a capa escolhida, se houver).
  try {
    const { rowText } = await import("./grade.ts");
    const rows = db()
      .prepare(
        `SELECT g.*, COALESCE(c.url, g.image_url) foto FROM grade g LEFT JOIN grade_cover c ON c.pkey = g.pkey
         WHERE g.status = 'sent' AND g.sent_at >= datetime('now', '-10 days')
           AND g.jid IN (SELECT jid FROM groups WHERE role = 'baby')
         ORDER BY g.sent_at DESC LIMIT 200`,
      )
      .all() as unknown as (Parameters<typeof rowText>[0] & { foto: string | null; sent_at: string; title: string; de: number | null; por: number | null; pct: number | null; pkey: string })[];
    const vistos = new Set(candidatas.map((c) => c.nome.toLowerCase().slice(0, 40)));
    for (const r of rows) {
      const nome = (r.title || "").trim();
      const chave = nome.toLowerCase().slice(0, 40);
      if (!nome || !r.foto || !/^https:\/\//.test(r.foto) || !r.por || vistos.has(chave)) continue;
      vistos.add(chave);
      const de = r.de && r.de > r.por ? r.de : null;
      const pct = de ? Math.round((1 - r.por / de) * 100) : r.pct;
      let texto = "";
      try {
        texto = rowText(r);
      } catch {}
      if (!texto.trim()) continue;
      candidatas.push({
        id: -r.id, chave: `g${r.id}`, foto: r.foto, nome, por: r.por, de, pct: pct && pct >= 5 && pct < 95 ? Math.round(pct) : null,
        quando: r.sent_at.replace(" ", "T") + "Z", texto: semCupom(texto), vendas: null, largura: null, altura: null, path: "",
      });
    }
  } catch {}

  // preço que não fecha (ex.: "R$ 0,48" por unidade com -98%) não vai pra vitrine de prova
  const criveis = candidatas.filter((c) => c.por >= 3 && (c.pct == null || c.pct <= 80));
  candidatas.length = 0;
  candidatas.push(...criveis);

  // as de hoje primeiro; madrugada (pouca coisa hoje) completa com as 48 h anteriores
  const hoje = hojeSP();
  const doDia = candidatas.filter((c) => diaSP(c.quando) === hoje);
  const ate48h = candidatas.filter((c) => Date.now() - new Date(c.quando).getTime() <= 48 * 3600_000);
  const base = doDia.length >= 4 ? doDia : ate48h.length >= 4 ? ate48h : candidatas;
  const melhores = [...base].sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0) || b.quando.localeCompare(a.quando)).slice(0, limite);

  const ofertas = await Promise.all(
    melhores.map(async ({ path, ...o }) => {
      if (!path) return o as Oferta;
      try {
        const m = await sharp(path).metadata();
        o.largura = m.width ?? null;
        o.altura = m.height ?? null;
      } catch {}
      return o as Oferta;
    }),
  );
  return { ofertas, membros, postsHoje };
}
