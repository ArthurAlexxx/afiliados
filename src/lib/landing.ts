import fs from "node:fs";
import sharp from "sharp";
import { db } from "./db.ts";

/**
 * Dados das páginas públicas do grupo "2R Clube de Ofertas · Estilo Masculino" (landing /grupo e site da marca).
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
  largura: number | null;
  altura: number | null;
  /** foto fora do banco de posts (grade: a foto do anúncio no ML). Sem ela, /grupo/foto/[id]. */
  foto?: string;
  /** chave única na vitrine (posts e grade têm ids de tabelas diferentes) */
  chave?: string;
};

export type DadosGrupo = {
  ofertas: Oferta[];
  membros: number | null; // pessoas no grupo (Evolution guarda em groups.size)
  postsHoje: number | null;
  grupos: number | null; // grupos de origem que o robô vigia
  ofertas24h: number | null; // promoções vistas nas últimas 24 h
  /** o post do celular do topo: perfume de preferência (é o carro-chefe) */
  destaque: Oferta | null;
};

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

/** Mídia de um post para a página pública: só de post que JÁ SAIU no grupo. */
export function midiaPublica(id: number) {
  return db().prepare("SELECT media_path, media_mime FROM posts WHERE id = ? AND status = 'sent'").get(id) as
    | { media_path: string | null; media_mime: string | null }
    | undefined;
}

/** Primeira linha "de nome" do post, quando o post não tem produto ligado nem título nos dados. */
function tituloDoTexto(texto: string) {
  for (const raw of texto.replace(/[*_~]/g, "").split("\n")) {
    const l = raw.replace(/^[^\p{L}\p{N}]+/u, "").trim();
    if (l.length >= 8 && /\p{Ll}/u.test(l) && !/https?:\/\/|R\$|cupom|frete|baixou|^de\b|^por\b/i.test(l)) return l;
  }
  return "";
}


/** O grupo só tem perfume e relógio: o que escapar disso (tênis, roupa) não vai pra vitrine. */
const FORA_DO_TEMA = /\b(t[êe]nis|camiseta|camisa|bermuda|cal[çc]a|jaqueta|bon[ée]|chinelo|sand[áa]lia|cueca|meia)s?\b/i;
const ehPerfume = (nome: string) => /perfume|parfum|eau de|\bedp\b|\bedt\b|colônia|colonia|lattafa|armaf|al haramain|afnan/i.test(nome);

/**
 * Vitrine = posts que SAÍRAM no grupo masculino (com a foto e o texto de verdade),
 * sem nada inventado. As de hoje primeiro (madrugada completa com as 48 h anteriores),
 * depois o maior desconto. Banco sem post = vitrine vazia, e a página esconde a seção.
 */
export async function dadosMasculino(limite = 8): Promise<DadosGrupo> {
  const membros = (() => {
    try {
      const r = db().prepare("SELECT MAX(size) n FROM groups WHERE role = 'men'").get() as { n: number | null } | undefined;
      return r?.n ?? null;
    } catch {
      return null;
    }
  })();
  const grupos = contar("SELECT COUNT(*) n FROM groups WHERE role IN ('source', 'mensource')");
  const ofertas24h = contar("SELECT COUNT(*) n FROM offers WHERE created_at >= datetime('now', '-1 day')");
  const postsHoje = contar(
    `SELECT (SELECT COUNT(*) FROM posts WHERE status = 'sent' AND dest IN (SELECT jid FROM groups WHERE role = 'men')
       AND date(sent_at, '-3 hours') = date('now', '-3 hours'))
     + (SELECT COUNT(*) FROM grade WHERE status = 'sent' AND jid IN (SELECT jid FROM groups WHERE role = 'men')
       AND date(sent_at, '-3 hours') = date('now', '-3 hours')) n`,
  );

  const candidatas: (Oferta & { path: string })[] = [];
  try {
    const rows = db()
      .prepare(
        `SELECT q.id, COALESCE(p.name, '') name, q.data_json, q.formatted_text, q.media_path, q.sent_at
         FROM posts q LEFT JOIN products p ON p.id = q.product_id
         WHERE q.status = 'sent' AND q.media_path IS NOT NULL AND q.sent_at >= datetime('now', '-10 days')
           AND q.dest IN (SELECT jid FROM groups WHERE role = 'men')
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
      if (!nome || !por || FORA_DO_TEMA.test(nome)) continue;
      const chave = nome.toLowerCase().slice(0, 40);
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      let de = num(j.data?.preco_antigo);
      if (de != null && de <= por) de = null;
      const pct = de ? Math.round((1 - por / de) * 100) : num(j.data?.desconto_pct);
      candidatas.push({
        id: r.id, nome, por, de, pct: pct && pct >= 5 && pct < 95 ? Math.round(pct) : null,
        quando: r.sent_at.replace(" ", "T") + "Z", texto: semCupom(texto),
        largura: null, altura: null, path: r.media_path,
      });
    }
  } catch {}

  // Grade do dia: as ofertas das fontes saem por ela e não gravam em posts.
  // A foto é a do anúncio no ML (a capa escolhida, se houver).
  try {
    const { rowText } = await import("./grade.ts");
    const rows = db()
      .prepare(
        `SELECT g.*, COALESCE(c.url, g.image_url) foto FROM grade g LEFT JOIN grade_cover c ON c.pkey = g.pkey
         WHERE g.status = 'sent' AND g.sent_at >= datetime('now', '-10 days')
           AND g.jid IN (SELECT jid FROM groups WHERE role = 'men')
         ORDER BY g.sent_at DESC LIMIT 200`,
      )
      .all() as unknown as (Parameters<typeof rowText>[0] & { foto: string | null; sent_at: string; title: string; de: number | null; por: number | null; pct: number | null; pkey: string })[];
    const vistos = new Set(candidatas.map((c) => c.nome.toLowerCase().slice(0, 40)));
    for (const r of rows) {
      const nome = (r.title || "").trim();
      const chave = nome.toLowerCase().slice(0, 40);
      if (!nome || !r.foto || !/^https:\/\//.test(r.foto) || !r.por || vistos.has(chave) || FORA_DO_TEMA.test(nome)) continue;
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
        quando: r.sent_at.replace(" ", "T") + "Z", texto: semCupom(texto), largura: null, altura: null, path: "",
      });
    }
  } catch {}

  // preço que não fecha (ex.: desconto de -98%) não vai pra vitrine de prova
  const criveis = candidatas.filter((c) => c.por >= 3 && (c.pct == null || c.pct <= 80));
  const hoje = hojeSP();
  const doDia = criveis.filter((c) => diaSP(c.quando) === hoje);
  const ate48h = criveis.filter((c) => Date.now() - new Date(c.quando).getTime() <= 48 * 3600_000);
  const base = doDia.length >= 4 ? doDia : ate48h.length >= 4 ? ate48h : criveis;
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
  const destaque = ofertas.find((o) => ehPerfume(o.nome)) ?? ofertas[0] ?? null;
  return { ofertas, membros, postsHoje, grupos, ofertas24h, destaque };
}

