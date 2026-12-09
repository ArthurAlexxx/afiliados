/**
 * Robô de cupons (Arthur, 07/dez: "deixar como rotina a captura dos cupons do ML pros nossos produtos").
 *
 * Estudo de 07/dez: pela Railway, toda página do ML (produto, lista, Cupons, Meus cupons) cai no
 * "web-risk-verification", mesmo com o cookie; a API oficial nega item de terceiro (403) e o hub de
 * afiliados (que funciona) não traz cupom nos cards. Então quem lê os cupons é o app do PC do Arthur
 * (desktop/main.js): uma janela escondida com a conta de afiliado (Radar Ofertas), IP de casa.
 *
 * A cada rodada o app:
 * 1. pergunta aqui quais produtos vão sair (grade de hoje e de amanhã) e ainda não foram conferidos;
 * 2. lê a página de Cupons (todos os cupons liberados, com campanha, % e lista onde valem) e "Meus cupons";
 * 3. abre a página de cada produto e manda o que ela mostra de cupom (linhas "Cupom ... OFF" e as campanhas).
 * Na hora do post, a grade usa o que foi visto há menos de 12h.
 */
import { db, log } from "./db.ts";
import { getState, setState } from "./settings.ts";
import { saveBabyCoupons, type BabyCoupon } from "./cuponsliberados.ts";
import { cuponsDaPagina } from "./detalhes.ts";

export type CupomProduto = {
  pkey: string;
  url: string;
  pct: number | null;
  valor: number | null;
  codigo: string | null;
  minimo: number | null;
  texto: string | null;
  /** preço final com o cupom, como a página mostra ("R$ 126,47 com cupom") */
  final?: number | null;
  /** condição do cupom em poucas palavras ("seguindo a loja") */
  condicao?: string | null;
  campanhas: string;
  raw: string | null;
  checked_at: string;
};

/** Cupom da página de Cupons do ML, como o app manda. */
export type CupomPagina = {
  campaignId: string;
  title: string;
  createdBy: string | null;
  activation: string | null;
  code: string | null;
  discountType: "PERCENT" | "FIXED";
  value: number;
  minAmount: number | null;
  cap: string | null;
  expires: string | null;
  container: string | null;
};

let ready = false;
function t() {
  if (!ready) {
    db().exec(`
      CREATE TABLE IF NOT EXISTS product_coupons (
        pkey       TEXT PRIMARY KEY,
        url        TEXT NOT NULL,
        pct        REAL,
        valor      REAL,
        codigo     TEXT,
        minimo     REAL,
        texto      TEXT,
        campanhas  TEXT NOT NULL DEFAULT '',
        raw        TEXT,
        checked_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS ml_coupons (
        campaign_id TEXT PRIMARY KEY,
        title       TEXT,
        created_by  TEXT,
        activation  TEXT,
        code        TEXT,
        dtype       TEXT,
        value       REAL,
        min_amount  REAL,
        cap         TEXT,
        expires     TEXT,
        container   TEXT,
        seen_at     TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
    ready = true;
  }
  return db();
}

/** Cupons dentro de um post de grade? Liga/desliga em Cupons (ligado por padrão desde 07/dez). */
export const cuponsNosPosts = () => getState("cuponsRoboPostsOff") !== "1";
export const setCuponsNosPosts = (on: boolean) => setState("cuponsRoboPostsOff", on ? "0" : "1");

const ENDERECO = (pkey: string, catalogo: string | null) =>
  catalogo ? `https://www.mercadolivre.com.br/p/${catalogo}?pdp_filters=item_id%3A${pkey}` : `https://produto.mercadolivre.com.br/MLB-${pkey.replace(/^MLB/, "")}`;

/**
 * Produtos que saem nas próximas 3 horas (ainda na fila) sem conferência de cupom na última hora:
 * o cupom é visto perto do envio, porque cupom esgota (Arthur, 08/dez).
 */
export function pendentes(limite = 30, horas = 1): { pkey: string; url: string }[] {
  const rows = t()
    .prepare(
      `SELECT g.pkey, MIN(g.slot_at) ord,
              (SELECT catalogo FROM mv_items m WHERE m.id = g.pkey AND m.catalogo IS NOT NULL LIMIT 1) catalogo
       FROM grade g
       LEFT JOIN product_coupons p ON p.pkey = g.pkey
       WHERE g.status = 'queued' AND g.pkey LIKE 'MLB%' AND g.slot_at IS NOT NULL
         AND g.slot_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+3 hours')
         AND (p.checked_at IS NULL OR p.checked_at < datetime('now', ?))
       GROUP BY g.pkey ORDER BY ord LIMIT ?`,
    )
    .all(`-${horas} hours`, limite) as { pkey: string; catalogo: string | null }[];
  return rows.map((r) => ({ pkey: r.pkey, url: ENDERECO(r.pkey, r.catalogo) }));
}

/**
 * Leitura da página de Cupons do ML no app do PC: no máximo a cada 3 horas, para não somar
 * leituras com a VPS (madrugada de 08/dez: o CAPTCHA veio do PC e da VPS lendo juntos).
 */
export function lerPaginaCupons(): boolean {
  const r = t().prepare(`SELECT 1 FROM ml_coupons WHERE seen_at > datetime('now','-3 hours') LIMIT 1`).get();
  return !r;
}

const num = (s: string) => Number(s.replace(/\./g, "").replace(",", "."));

/**
 * Lê o que a página do produto mostrou: linhas visíveis com "cupom" e % ou R$ ("Cupom 10% OFF",
 * "R$ 20 OFF com cupom", "Use o cupom ABC") e os IDs das campanhas de cupom que valem nele.
 */
export function interpretar(linhas: string[], campanhas: string[]) {
  let pct: number | null = null;
  let valor: number | null = null;
  let codigo: string | null = null;
  let minimo: number | null = null;
  let texto: string | null = null;
  // "Cupom esgotado", "acabou", "indisponível": a página diz que não vale mais
  if (linhas.some((l) => /cupo[mn]/i.test(l) && /esgot|acab|indispon[íi]vel|expirad|encerrad|n[ãa]o est[áa] mais/i.test(l)))
    return { pct: null, valor: null, codigo: null, minimo: null, texto: null };
  for (const l of linhas) {
    if (!/cupo[mn]/i.test(l)) continue;
    const p = l.match(/(\d{1,2})\s*%\s*(?:OFF|de desconto)/i);
    const v = l.match(/R\$\s*([\d.]+(?:,\d{1,2})?)\s*(?:OFF|de desconto)/i);
    if (p && (!pct || Number(p[1]) > pct)) {
      pct = Number(p[1]);
      texto = l;
    } else if (v && !pct && (!valor || num(v[1]) > valor)) {
      valor = num(v[1]);
      texto = l;
    }
    const c = l.match(/(?:[Cc]upom|[Cc][óo]digo|CUPOM)\s*:?\s*([A-Z0-9]{4,20})\b/);
    if (c && /[A-Z]/.test(c[1]) && !/^(OFF|APLICAR|APLICADO|ATIVO|ATIVAR|CUPOM|CUPONS|DESCONTO|VALIDO|GRATIS)$/.test(c[1])) codigo = c[1];
    const m = l.match(/(?:acima de|compras? (?:a partir|acima) de|m[ií]nim[ao] de)\s*R\$\s*([\d.]+(?:,\d{1,2})?)/i);
    if (m) minimo = num(m[1]);
  }
  // campanha conhecida (página de Cupons / Meus cupons) completa o que a tela não disse
  if (campanhas.length) {
    const q = t().prepare("SELECT * FROM ml_coupons WHERE campaign_id = ?");
    for (const id of campanhas) {
      const c = q.get(id) as { code: string | null; dtype: string; value: number; min_amount: number | null; title: string } | undefined;
      if (!c) continue;
      if (c.code && !codigo) codigo = c.code;
      if (!pct && !valor) {
        if (c.dtype === "PERCENT") pct = c.value;
        else valor = c.value;
        texto = texto || c.title;
      }
      if (!minimo && c.min_amount) minimo = c.min_amount;
    }
    // código ativado em "Meus cupons" (tabela coupons)
    if (!codigo) {
      const ph = campanhas.map(() => "?").join(",");
      try {
        const r = t().prepare(`SELECT code FROM coupons WHERE status = 'ativo' AND campaign_id IN (${ph}) LIMIT 1`).get(...campanhas) as { code: string } | undefined;
        if (r) codigo = r.code;
      } catch {
        /* tabela coupons ainda não existe */
      }
    }
  }
  return { pct, valor, codigo, minimo, texto };
}

export function salvarProdutos(rows: { pkey: string; url: string; linhas?: string[]; campanhas?: string[]; raw?: string }[]) {
  const up = t().prepare(
    `INSERT INTO product_coupons (pkey, url, pct, valor, codigo, minimo, texto, campanhas, raw, checked_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(pkey) DO UPDATE SET url = excluded.url, pct = excluded.pct, valor = excluded.valor, codigo = excluded.codigo,
       minimo = excluded.minimo, texto = excluded.texto, campanhas = excluded.campanhas, raw = excluded.raw, checked_at = excluded.checked_at`,
  );
  let com = 0;
  for (const r of rows) {
    if (!/^MLB\d{5,}$/.test(String(r.pkey))) continue;
    const linhas = (r.linhas || []).map((l) => String(l).slice(0, 200)).slice(0, 20);
    const campanhas = (r.campanhas || []).map(String).filter((x) => /^\d{5,12}$/.test(x)).slice(0, 20);
    const i = interpretar(linhas, campanhas);
    if (i.pct || i.valor || i.codigo) com++;
    up.run(r.pkey, String(r.url).slice(0, 400), i.pct, i.valor, i.codigo, i.minimo, i.texto?.slice(0, 200) || null, campanhas.join(","), JSON.stringify({ linhas, raw: (r.raw || "").slice(0, 3000) }));
  }
  return { recebidos: rows.length, comCupom: com };
}

const BABY = /beb[êe]|baby|infantil|fralda|mam[ãa]e|kids|crian/i;

/** Todos os cupons da página de Cupons. Os de bebê sem código também alimentam o post "Cupons liberados". */
export function salvarCuponsPagina(rows: CupomPagina[]) {
  const up = t().prepare(
    `INSERT INTO ml_coupons (campaign_id, title, created_by, activation, code, dtype, value, min_amount, cap, expires, container, seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(campaign_id) DO UPDATE SET title = excluded.title, created_by = excluded.created_by, activation = excluded.activation,
       code = COALESCE(excluded.code, ml_coupons.code), dtype = excluded.dtype, value = excluded.value, min_amount = excluded.min_amount,
       cap = excluded.cap, expires = excluded.expires, container = excluded.container, seen_at = excluded.seen_at`,
  );
  const ok = rows.filter((c) => c && /^\d{5,12}$/.test(String(c.campaignId)));
  for (const c of ok)
    up.run(
      String(c.campaignId),
      String(c.title || "").slice(0, 120),
      c.createdBy ? String(c.createdBy).slice(0, 30) : null,
      c.activation ? String(c.activation).slice(0, 30) : null,
      c.code ? String(c.code).toUpperCase().slice(0, 30) : null,
      c.discountType === "FIXED" ? "FIXED" : "PERCENT",
      Number(c.value) || 0,
      Number(c.minAmount) || null,
      c.cap ? String(c.cap).slice(0, 60) : null,
      c.expires ? String(c.expires).slice(0, 40) : null,
      c.container ? String(c.container).slice(0, 80) : null,
    );
  // mesmo filtro do favorito: cupom do ML, sem código, de bebê, com lista
  const bebe = ok.filter(
    (c) => c.createdBy === "meli" && c.activation !== "INPUT_CODE" && c.container && BABY.test(`${c.title} ${c.container}`) && !/internacional|cbt/i.test(`${c.title} ${c.container}`),
  );
  if (bebe.length) saveBabyCoupons(bebe as unknown as BabyCoupon[]);
  return { recebidos: ok.length, bebe: bebe.length };
}

/** Códigos ativados em "Meus cupons" lidos pelo app (mesmo resultado do syncMyCoupons, sem passar pela Railway). */
export function salvarMeusCupons(rows: { code: string; campaignId: string; title?: string; minAmount?: string; cap?: string; expires?: string }[]) {
  try {
    const up = db().prepare(
      `INSERT INTO coupons (code, status, campaign_id, title, min_amount, cap, expires_at, synced_at)
       VALUES (?, 'ativo', ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(code) DO UPDATE SET status = 'ativo', campaign_id = excluded.campaign_id, title = excluded.title,
         min_amount = excluded.min_amount, cap = excluded.cap, expires_at = excluded.expires_at, synced_at = excluded.synced_at`,
    );
    for (const c of rows) if (c.code && /^\d{5,12}$/.test(String(c.campaignId))) up.run(String(c.code).toUpperCase(), String(c.campaignId), c.title || null, c.minAmount || null, c.cap || null, c.expires || null);
    setState("couponsSyncedAt", new Date().toISOString());
  } catch (e) {
    log("warn", `Robô de cupons: Meus cupons não gravou: ${(e as Error).message}`);
  }
}

export type RoboStatus = { at: string; estado: string; detalhe?: string; versao?: string };
export function setRoboStatus(s: Omit<RoboStatus, "at">) {
  setState("cuponsRobo", JSON.stringify({ ...s, at: new Date().toISOString() }));
}
export function roboStatus(): RoboStatus | null {
  try {
    return JSON.parse(getState("cuponsRobo") || "null");
  } catch {
    return null;
  }
}

/**
 * Cupom que vale para o produto, visto perto do envio, na ordem:
 * 1. a página do produto lida pelo robô de detalhes da VPS há até 6h (Arthur, 09/dez: "R$ 126,47 com Cupom por
 *    seguir a loja"); se ela foi lida e não tinha cupom, o post sai sem cupom;
 * 2. o robô de cupons do app do PC viu na página do produto há menos de 2h;
 * 3. o selo do card nas Ofertas do dia ("R$5,20 OFF com Cupom", "8% OFF com Cupom"), lido há menos de 3h30.
 * Com o preço do post (`por`), um preço final com cupom só vale se for menor que ele (cupom de outro preço não entra).
 */
export function cupomDoProduto(pkey: string, por?: number | null): CupomProduto | null {
  if (!pkey) return null;
  const id = pkey.toUpperCase();
  const valeFinal = (c: CupomProduto | null) => (c && c.final && por ? (c.final < por && c.final > por * 0.3 ? c : c.pct || c.valor ? { ...c, final: null } : null) : c);
  const pagina = cuponsDaPagina(id);
  if (pagina) {
    // o melhor: menor preço final; sem preço final, o maior desconto
    const cs = pagina
      .map((c) => valeFinal({ pkey: id, url: "", pct: c.pct, valor: c.valor, codigo: null, minimo: null, texto: c.texto, final: c.final, condicao: c.condicao, campanhas: "", raw: null, checked_at: "" }))
      .filter((c): c is CupomProduto => !!c);
    const off = (c: CupomProduto) => (c.final && por ? por - c.final : c.valor ? c.valor : c.pct && por ? (por * c.pct) / 100 : c.pct || 0);
    return cs.sort((a, b) => Number(!!b.final) - Number(!!a.final) || off(b) - off(a))[0] || null;
  }
  const r = t()
    .prepare(`SELECT * FROM product_coupons WHERE pkey = ? AND checked_at > datetime('now','-2 hours')`)
    .get(id) as CupomProduto | undefined;
  if (r) return r.pct || r.valor || r.codigo ? r : null; // o robô viu a página: vale o que ele viu, mesmo "sem cupom"
  return valeFinal(seloOfertas(id));
}

/** Selo de cupom do card das Ofertas do dia (conversa "Ofertas do dia no servidor"). */
export function seloOfertas(pkey: string): CupomProduto | null {
  let o: { cupom: string; url: string | null; last_seen: string } | undefined;
  try {
    o = t()
      .prepare(`SELECT cupom, url, last_seen FROM ofertas_dia WHERE id = ? AND cupom IS NOT NULL AND cupom != '' AND last_seen > datetime('now','-210 minutes') ORDER BY last_seen DESC LIMIT 1`)
      .get(pkey) as typeof o;
  } catch {
    return null; // tabela das Ofertas do dia ainda não existe
  }
  if (!o) return null;
  const pct = o.cupom.match(/(\d{1,2})\s*%\s*OFF/i);
  const off = o.cupom.match(/R\$\s*([\d.]+(?:,\d{1,2})?)\s*OFF/i);
  const final = !pct && !off ? o.cupom.match(/R\$\s*([\d.]+(?:,\d{1,2})?)\s*com cupom/i) : null;
  if (!pct && !off && !final) return null;
  return {
    pkey,
    url: o.url || "",
    pct: pct ? Number(pct[1]) : null,
    valor: off ? num(off[1]) : null,
    codigo: null,
    minimo: null,
    texto: o.cupom,
    final: final ? num(final[1]) : null,
    condicao: null,
    campanhas: "",
    raw: null,
    checked_at: o.last_seen,
  };
}

/** Selo do card das Ofertas do dia (OFERTA RELÂMPAGO, OFERTA IMPERDÍVEL, OFERTA DO DIA, MAIS VENDIDO), visto há até 3h30. */
export function seloDoProduto(pkey: string): { selo: string; fim: string | null } | null {
  if (!pkey) return null;
  const q = (cols: string) =>
    t()
      .prepare(`SELECT ${cols} FROM ofertas_dia WHERE id = ? AND selo IS NOT NULL AND selo != '' AND last_seen > datetime('now','-210 minutes') ORDER BY last_seen DESC LIMIT 1`)
      .get(pkey.toUpperCase()) as { selo: string; fim?: string | null } | undefined;
  let r: { selo: string; fim?: string | null } | undefined;
  try {
    r = q("selo, selo_fim AS fim");
  } catch {
    try {
      r = q("selo"); // coluna selo_fim ainda não existe
    } catch {
      return null;
    }
  }
  if (!r) return null;
  const selo = r.selo.replace(/\{[^}]*\}/g, "").replace(/\s+/g, " ").trim().toUpperCase();
  return selo ? { selo, fim: r.fim || null } : null;
}

/** Linha chamativa do selo do ML para o topo do post. */
export function linhaSelo(s: { selo: string; fim: string | null }): string {
  if (/REL[ÂA]MPAGO/.test(s.selo)) return "⚡⏰ *OFERTA RELÂMPAGO* ⏰⚡";
  if (/IMPERD/.test(s.selo)) return "🔥🚨 *OFERTA IMPERDÍVEL* 🚨🔥";
  if (/DO DIA/.test(s.selo)) return "🌟 *OFERTA DO DIA* 🌟";
  if (/MAIS VENDIDO/.test(s.selo)) return "🏆 *MAIS VENDIDO* 🏆";
  return "";
}

/** Abre o post com o selo do ML quando o card das Ofertas do dia mostra um. */
export function comSelo(texto: string, pkey: string): string {
  const s = seloDoProduto(pkey);
  if (!s) return texto;
  const linha = linhaSelo(s);
  if (!linha || texto.toUpperCase().includes(s.selo)) return texto;
  return `${linha}\n\n${texto}`;
}

const brl = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });

/** Linha do post: com código, o código; sem código, onde tocar. */
export function linhaCupom(c: CupomProduto): string {
  // preço final com cupom, como a página mostra: "🎟️ *R$ 126,47 com cupom* (seguindo a loja)"
  if (c.final && !c.codigo) return `🎟️ *R$ ${brl(c.final)} com cupom* (${c.condicao || "toque em _Aplicar_ na página"})`;
  if (!c.pct && !c.valor && !c.codigo && c.texto) return `🎟️ *${c.texto}*: toque em _Aplicar_ na página do produto`;
  const off = c.pct ? `${c.pct}% OFF` : c.valor ? `R$ ${brl(c.valor)} OFF` : "";
  const min = c.minimo ? ` em compras acima de R$ ${brl(c.minimo)}` : c.condicao ? ` ${c.condicao}` : "";
  if (c.codigo) return `🎟️ Cupom: *${c.codigo}*${off ? ` (${off}${min})` : ""}`;
  return `🎟️ *Cupom de ${off}*${min}: toque em _Aplicar_ na página do produto`;
}

/** Código do cupom do produto (para a linha "Cupom" do modelo), se a chave dos posts estiver ligada. */
export function codigoDoProduto(pkey: string, por?: number | null): string {
  if (!cuponsNosPosts()) return "";
  return cupomDoProduto(pkey, por)?.codigo || "";
}

/** Põe a linha do cupom antes da loja/link (o modelo não tem lugar para cupom sem código). */
export function comCupom(texto: string, pkey: string, por?: number | null): string {
  if (!cuponsNosPosts()) return texto;
  const c = cupomDoProduto(pkey, por);
  if (!c) return texto;
  const linha = linhaCupom(c);
  if (c.codigo && texto.includes(c.codigo)) return texto;
  const lines = texto.split("\n");
  let i = lines.findIndex((l) => /LOJA:|LINK DO PRODUTO|https?:\/\/|meli\.la/i.test(l));
  if (i < 0) return `${texto}\n\n${linha}`;
  lines.splice(i, 0, linha, "");
  return lines.join("\n").replace(/\n{3,}/g, "\n\n");
}

export function resumoProdutos(limite = 60) {
  return t()
    .prepare(
      `SELECT p.pkey, p.url, p.pct, p.valor, p.codigo, p.minimo, p.texto, p.checked_at,
              (SELECT title FROM grade g WHERE g.pkey = p.pkey ORDER BY g.id DESC LIMIT 1) titulo
       FROM product_coupons p WHERE p.checked_at > datetime('now','-2 days')
       ORDER BY (p.pct IS NOT NULL OR p.valor IS NOT NULL OR p.codigo IS NOT NULL) DESC, p.checked_at DESC LIMIT ?`,
    )
    .all(limite) as (CupomProduto & { titulo: string | null })[];
}

export function contagem() {
  const r = t()
    .prepare(
      `SELECT COUNT(*) total, SUM(pct IS NOT NULL OR valor IS NOT NULL OR codigo IS NOT NULL) com
       FROM product_coupons WHERE checked_at > datetime('now','-1 day')`,
    )
    .get() as { total: number; com: number | null };
  const ml = t().prepare(`SELECT COUNT(*) n FROM ml_coupons WHERE seen_at > datetime('now','-1 day')`).get() as { n: number };
  return { conferidos24h: r.total, comCupom24h: r.com || 0, cuponsPagina24h: ml.n, pendentes: pendentes(500).length };
}
