/**
 * Cupons com código do Mercado Livre vindos dos sites de cupons (Arthur, 07/dez: "o Pelando, o Cuponomia...
 * mandam vários cupons escritos do dia. São esses cupons que a gente quer colocar no sistema").
 *
 * Estudo de 07/dez pela Railway (HTTP puro, sem navegador):
 * - Promobit  /cupons/loja/mercado-livre/   200, JSON do Next (__NEXT_DATA__) com código, %, regras e validade
 * - Cuponomia /desconto/mercado-livre       200, HTML com código, %, regras, "verificado" e "usados hoje"
 * - Méliuz    /desconto/mercado-livre       200, HTML com código (data-offer-code), % e regras
 * - Thiago Rodrigo: abre (200), mas mistura códigos vencidos (Dia das Crianças, Black Friday) com data de hoje: fora.
 * - Pelando e Cupom Válido: 403 (Cloudflare). Gatry e Cupom Online: página não existe mais.
 *
 * Os códigos são de dois tipos: de categoria ("12% em Brinquedos e Bebês", HORADABRINCADEIRA) e de
 * "itens selecionados" sem categoria (CHEGUEIML30). Só os de categoria (ou de quase todo o site) entram
 * no post de um produto, quando a categoria bate e o preço passa do mínimo.
 */
import { db, log } from "./db.ts";
import { UA } from "./links.ts";
import { getState, setState } from "./settings.ts";

export type CupomSite = {
  code: string;
  fonte: string;
  titulo: string;
  regras: string;
  pct: number | null;
  valor: number | null;
  minimo: number | null;
  teto: number | null;
  categoria: string | null;
  validade: string | null;
  usos: number | null;
};

export const FONTES: { id: string; nome: string; url: string }[] = [
  { id: "promobit", nome: "Promobit", url: "https://www.promobit.com.br/cupons/loja/mercado-livre/" },
  { id: "cuponomia", nome: "Cuponomia", url: "https://www.cuponomia.com.br/desconto/mercado-livre" },
  { id: "meliuz", nome: "Méliuz", url: "https://www.meliuz.com.br/desconto/mercado-livre" },
];

/* ---------------- leitura das regras ---------------- */

const num = (s: string) => Number(s.replace(/\./g, "").replace(",", "."));
const limpa = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&rsaquo;/g, "›")
    .replace(/\s+/g, " ")
    .trim();

/** Categorias do ML que os cupons citam, na ordem em que são testadas. */
export const CATEGORIAS: { id: string; nome: string; re: RegExp }[] = [
  { id: "livros", nome: "Livros e jogos", re: /livro|jogos de tabuleiro|papelaria/i },
  { id: "auto", nome: "Automotivo", re: /automotiv|autope[çc]a|carro|\bmotos?\b|garagem|ve[íi]culo|pneu/i },
  { id: "bebe", nome: "Bebês e brinquedos", re: /beb[êe]s?|infantil|infantis|brinquedo|crian[çc]a|fralda|maternidade/i },
  { id: "beleza", nome: "Beleza", re: /beleza|maquiagem|perfum|cosm[ée]tic|cabelo|skin ?care/i },
  { id: "saude", nome: "Saúde", re: /sa[úu]de|suplement|farm[áa]cia|vida saud/i },
  { id: "casa", nome: "Casa e construção", re: /\bcasa\b|constru[çc][ãa]o|ferrament|m[óo]veis|decora|jardim|cozinha/i },
  { id: "tecnologia", nome: "Tecnologia", re: /tecnologia|eletr[ôo]nic|eletrodom|celular|smartphone|inform[áa]tica|games?\b|notebook|tv\b|smartwatch|watch/i },
  { id: "moda", nome: "Moda", re: /moda|roupa|cal[çc]ado|t[êe]nis|look|acess[óo]rio/i },
  { id: "mercado", nome: "Supermercado", re: /supermercado|mercado de|alimentos|bebidas/i },
  { id: "pet", nome: "Pet", re: /\bpet\b|cachorro|gato|ra[çc][ãa]o/i },
  { id: "esporte", nome: "Esportes", re: /esporte|fitness|academia|bicicleta/i },
];

/**
 * Categoria do cupom: a do título; se o título não diz, a das regras. "site" se vale em quase todo o site
 * (e não fala em "selecionados"); null se é só "itens selecionados".
 */
export function categoriaDoTexto(titulo: string, regras = "", podeSite = true): string | null {
  for (const parte of [titulo, regras]) {
    const t = parte.replace(/mercado livre|mercadolivre|meli\b/gi, " ");
    for (const c of CATEGORIAS) if (c.re.test(t)) return c.id;
  }
  const t = `${titulo} ${regras}`;
  if (podeSite && /todo o site|quase todo|toda a loja|site inteiro/i.test(t) && !/selecionad|eleg[íi]ve/i.test(t)) return "site";
  return null;
}

/** % ou R$, mínimo e teto lidos das regras ("15% OFF em compras a partir de R$129 ... limitado a R$50"). */
export function regrasDoTexto(texto: string) {
  const pct = texto.match(/(\d{1,2})\s*%/);
  const valor = !pct ? texto.match(/R\$\s*([\d.]+(?:,\d{1,2})?)\s*(?:OFF|de desconto)/i) : null;
  const minimo = texto.match(/(?:a partir de|acima de|m[íi]nim[oa] de|compras? de)\s*R\$\s*([\d.]+(?:,\d{1,2})?)/i);
  const teto = texto.match(/(?:limitad[oa] a|limite de|desconto m[áa]ximo de|m[áa]ximo de|at[ée])\s*R\$\s*([\d.]+(?:,\d{1,2})?)/i);
  return {
    pct: pct ? Number(pct[1]) : null,
    valor: valor ? num(valor[1]) : null,
    minimo: minimo ? num(minimo[1]) : null,
    teto: teto ? num(teto[1]) : null,
  };
}

function montar(fonte: string, code: string, titulo: string, regras: string, extra: Partial<CupomSite> = {}): CupomSite | null {
  const c = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,24}$/.test(c) || !/[A-Z]/.test(c)) return null;
  const r = regrasDoTexto(`${titulo} ${regras}`);
  // cupom de uma marca ("na linha Elseve", "Produtos Garnier") não vale para a categoria inteira
  const t = `${titulo} ${regras}`;
  const marca = /\blinha [A-Z]|[Pp]rodutos [A-Z]|\bem [A-Z][\wé'’]+ (?:Paris|no|na)\b/.test(t) || /garnier|elseve|l'?or[ée]al|maybelline|samsung|brastoy|atentu|shark/i.test(t);
  // "em Casa, Moda e mais" é cupom de itens selecionados de várias categorias
  const categoria = marca ? "marca" : /\be mais\b/i.test(titulo) ? null : categoriaDoTexto(titulo, regras);
  return { code: c, fonte, titulo: titulo.slice(0, 160), regras: regras.slice(0, 400), ...r, categoria, validade: null, usos: null, ...extra };
}

/* ---------------- um leitor por site ---------------- */

export function lerPromobit(html: string): CupomSite[] {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return [];
  type P = { couponCode?: string; couponTitle?: string; couponInstructions?: string; couponUntil?: string | null; storeSlug?: string; couponDiscountShort?: string };
  const lista = (JSON.parse(m[1])?.props?.pageProps?.serverCoupons?.coupons || []) as P[];
  const out: CupomSite[] = [];
  for (const p of lista) {
    if (p.storeSlug !== "mercado-livre" || !p.couponCode) continue;
    const c = montar("promobit", p.couponCode, p.couponTitle || "", `${p.couponDiscountShort || ""} ${p.couponInstructions || ""}`, {
      validade: p.couponUntil ? new Date(p.couponUntil).toISOString() : null,
    });
    if (c) out.push(c);
  }
  return out;
}

export function lerCuponomia(html: string): CupomSite[] {
  const out: CupomSite[] = [];
  for (const bloco of html.split(/<li class="item /).slice(1)) {
    if (!/data-type="code"/.test(bloco) || !/data-store-slug="mercado-livre"/.test(bloco)) continue;
    const code = bloco.match(/js-itemCode">([^<]+)</)?.[1];
    if (!code) continue;
    const titulo = limpa(bloco.match(/js-itemTitle"[^>]*>([\s\S]*?)<\/h3>/)?.[1] || "");
    const regras = limpa(bloco.match(/class="item-desc">([\s\S]*?)<\/div>/)?.[1] || "");
    const usos = bloco.match(/(\d[\d.]*) usados hoje/)?.[1];
    const c = montar("cuponomia", code, titulo, regras, { usos: usos ? num(usos) : null });
    if (c) out.push(c);
  }
  return out;
}

export function lerMeliuz(html: string): CupomSite[] {
  const out: CupomSite[] = [];
  for (const bloco of html.split(/<div class="cpn-layout offer-cpn"/).slice(1)) {
    const code = bloco.match(/data-offer-code="([^"]+)"/)?.[1];
    if (!code) continue;
    const titulo = limpa(bloco.match(/data-offer-title="([^"]*)"/)?.[1] || "");
    const pct = bloco.match(/offer-cpn__offer-summary">\s*<strong>([^<]+)</)?.[1] || "";
    const regras = limpa(bloco.match(/cpn-layout__rules"[^>]*>([\s\S]*?)<\/div>/)?.[1] || "");
    const c = montar("meliuz", code, titulo, `${pct} ${regras}`);
    if (c) out.push(c);
  }
  return out;
}

const LEITORES: Record<string, (h: string) => CupomSite[]> = { promobit: lerPromobit, cuponomia: lerCuponomia, meliuz: lerMeliuz };

/* ---------------- banco ---------------- */

let ready = false;
function t() {
  if (!ready) {
    db().exec(`
      CREATE TABLE IF NOT EXISTS site_coupons (
        code       TEXT PRIMARY KEY,
        fontes     TEXT NOT NULL DEFAULT '',
        titulo     TEXT,
        regras     TEXT,
        pct        REAL,
        valor      REAL,
        minimo     REAL,
        teto       REAL,
        categoria  TEXT,
        validade   TEXT,
        usos       INTEGER,
        first_seen TEXT NOT NULL DEFAULT (datetime('now')),
        last_seen  TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
    ready = true;
  }
  return db();
}

export type LinhaSite = CupomSite & { fontes: string; first_seen: string; last_seen: string };

/** Lê todas as fontes (uma por vez) e grava. Um código visto em várias fontes junta as fontes. */
export async function coletarSites(): Promise<{ fonte: string; status: number; cupons: number; erro?: string }[]> {
  const res: { fonte: string; status: number; cupons: number; erro?: string }[] = [];
  const get = t().prepare("SELECT fontes, categoria, regras FROM site_coupons WHERE code = ?");
  const up = t().prepare(
    `INSERT INTO site_coupons (code, fontes, titulo, regras, pct, valor, minimo, teto, categoria, validade, usos, last_seen)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(code) DO UPDATE SET fontes = excluded.fontes, titulo = COALESCE(NULLIF(excluded.titulo,''), site_coupons.titulo),
       regras = excluded.regras, pct = COALESCE(excluded.pct, site_coupons.pct), valor = COALESCE(excluded.valor, site_coupons.valor),
       minimo = COALESCE(excluded.minimo, site_coupons.minimo), teto = COALESCE(excluded.teto, site_coupons.teto),
       categoria = excluded.categoria, validade = COALESCE(excluded.validade, site_coupons.validade),
       usos = COALESCE(excluded.usos, site_coupons.usos), last_seen = excluded.last_seen`,
  );
  for (const f of FONTES) {
    try {
      const r = await fetch(f.url, { headers: { "user-agent": UA, "accept-language": "pt-BR,pt;q=0.9", accept: "text/html" }, signal: AbortSignal.timeout(25000) });
      const html = await r.text();
      const lista = r.ok ? LEITORES[f.id](html) : [];
      for (const c of lista) {
        const antes = get.get(c.code) as { fontes: string; categoria: string | null; regras: string } | undefined;
        const fontes = new Set((antes?.fontes || "").split(",").filter(Boolean));
        fontes.add(f.id);
        // a fonte com regra mais completa decide a categoria (uma diz "selecionados", outra "de beleza")
        // uma fonte que diz que é de uma marca vence a que diz só a categoria
        const categoria = antes?.categoria === "marca" ? "marca" : c.categoria || antes?.categoria || null;
        const regras = (c.regras.length >= (antes?.regras || "").length ? c.regras : antes?.regras) || "";
        up.run(c.code, [...fontes].join(","), c.titulo, regras, c.pct, c.valor, c.minimo, c.teto, categoria, c.validade, c.usos);
      }
      res.push({ fonte: f.id, status: r.status, cupons: lista.length, erro: r.ok ? undefined : `HTTP ${r.status}` });
    } catch (e) {
      res.push({ fonte: f.id, status: 0, cupons: 0, erro: (e as Error).message });
    }
    await new Promise((ok) => setTimeout(ok, 1500));
  }
  setState("cuponsSites", JSON.stringify({ at: new Date().toISOString(), res }));
  const total = res.reduce((a, r) => a + r.cupons, 0);
  log(res.some((r) => r.erro) ? "warn" : "info", `Cupons dos sites: ${total} lidos (${res.map((r) => `${r.fonte} ${r.erro || r.cupons}`).join(", ")})`);
  return res;
}

/** Roda com o worker: a cada 2 horas. */
export async function sitesTick() {
  const last = Date.parse(JSON.parse(getState("cuponsSites") || "{}").at || "") || 0;
  if (Date.now() - last < 2 * 3600e3) return;
  setState("cuponsSites", JSON.stringify({ at: new Date().toISOString(), res: [] })); // trava até terminar
  await coletarSites();
}

export function ultimaColeta(): { at: string | null; res: { fonte: string; status: number; cupons: number; erro?: string }[] } {
  try {
    return JSON.parse(getState("cuponsSites") || "null") || { at: null, res: [] };
  } catch {
    return { at: null, res: [] };
  }
}

/** Cupons vistos nas fontes nas últimas 36h e ainda na validade. */
export function cuponsValendo(): LinhaSite[] {
  return (t()
    .prepare(
      `SELECT * FROM site_coupons WHERE last_seen > datetime('now','-36 hours')
       ORDER BY (categoria IS NOT NULL) DESC, last_seen DESC, COALESCE(usos,0) DESC`,
    )
    .all() as LinhaSite[]).filter((c) => !c.validade || Date.parse(c.validade) > Date.now());
}

/** Categoria de um produto da grade (pela subcategoria e pelo título). */
export function categoriaDoProduto(titulo: string, categoria: string | null): string | null {
  return categoriaDoTexto(categoria || "", titulo, false);
}

/**
 * O melhor código de site para um produto: mesma categoria (ou cupom de quase todo o site) e mínimo conhecido
 * (sem mínimo nas fontes, não dá para dizer ao cliente quando vale). Primeiro os que o preço já passa do mínimo,
 * depois a maior economia em reais (respeitando o teto). Cupom de "itens selecionados" ou de marca não entra.
 * O post mostra o mínimo ("acima de R$ 129"): quem compra mais de uma unidade ou junta itens também usa.
 */
export function cupomDeSiteParaProduto(p: { title: string; category: string | null; por: number | null }): LinhaSite | null {
  const cat = categoriaDoProduto(p.title, p.category);
  if (!cat || !p.por) return null;
  const por = p.por;
  // já passa do mínimo: maior economia; não passa: o de menor mínimo (mais perto de valer). Categoria vence "site".
  const nota = (c: LinhaSite) => {
    const eco = c.pct ? Math.min((Math.max(por, c.minimo || 0) * c.pct) / 100, c.teto || Infinity) : c.valor || 0;
    const cat = c.categoria === "site" ? 0 : 0.5;
    return por >= (c.minimo || 0) ? 1e6 + eco + cat : -(c.minimo || 0) + eco / 1000 + cat;
  };
  const ok = cuponsValendo().filter((c) => (c.categoria === cat || c.categoria === "site") && c.minimo != null && (c.pct || (c.valor && c.valor >= 5)));
  ok.sort((a, b) => nota(b) - nota(a));
  return ok[0] || null;
}

const brl = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });

/** Texto curto da regra para o post: "12% OFF, até R$ 50, acima de R$ 129". */
export function regraCurta(c: { pct: number | null; valor: number | null; minimo: number | null; teto: number | null }) {
  const p: string[] = [];
  if (c.pct) p.push(`${c.pct}% OFF`);
  else if (c.valor) p.push(`R$ ${brl(c.valor)} OFF`);
  if (c.teto && c.pct) p.push(`até R$ ${brl(c.teto)}`);
  if (c.minimo && c.minimo > 1) p.push(`acima de R$ ${brl(c.minimo)}`);
  return p.join(", ");
}

export const nomeCategoria = (id: string | null) => (id === "site" ? "Quase todo o site" : id === "marca" ? "Uma marca" : CATEGORIAS.find((c) => c.id === id)?.nome || "Itens selecionados");
