/**
 * Mais vendidos (moda feminina): transforma as vendas do RadarHub (rota /vendas, uma linha por anúncio
 * por dia) em três listas de produtos para postar:
 *
 *  - Começando a vender: anúncio novo (poucos dias de cadastro) que já vende e está subindo.
 *  - Explodindo: vendeu no último dia bem mais que a média dos dias anteriores.
 *  - Campeões: os que mais venderam no período e venderam todos os dias.
 *
 * Depois, para um produto, acha o mesmo anúncio no Mercado Livre (marca + modelo + gênero + cor e preço
 * dentro da faixa que o Radar registrou), gera o nosso link de afiliado e monta a prévia do post.
 * Nada aqui envia mensagem: só calcula e mostra.
 */
import { convertMeliLink } from "./affiliate.ts";
import { UA } from "./links.ts";
import fs from "node:fs";
import path from "node:path";
import { db, log, MEDIA_DIR } from "./db.ts";
import { getSettings, getState, setState } from "./settings.ts";

/* ---------------- categorias ---------------- */

export type Categoria = { id: string; nome: string; emoji: string; grupo: string; femininaPorNatureza: boolean };

/** Categorias do nicho. femininaPorNatureza: produto sem gênero no título conta como feminino (brinco, sutiã...). */
export const CATEGORIAS: Categoria[] = [
  { id: "MLB23332", nome: "Tênis", emoji: "👟", grupo: "Tênis", femininaPorNatureza: false },
  { id: "MLB273770", nome: "Sandálias e Chinelos", emoji: "👡", grupo: "Calçados", femininaPorNatureza: false },
  { id: "MLB108704", nome: "Vestidos", emoji: "👗", grupo: "Roupas", femininaPorNatureza: true },
  { id: "MLB7022", nome: "Bolsas", emoji: "👜", grupo: "Bolsas e carteiras", femininaPorNatureza: false },
  { id: "MLB1432", nome: "Brincos", emoji: "💍", grupo: "Acessórios", femininaPorNatureza: true },
  { id: "MLB26426", nome: "Relógios de Pulso", emoji: "⌚", grupo: "Relógios", femininaPorNatureza: false },
  { id: "MLB270216", nome: "Leggings Fitness", emoji: "🏋️", grupo: "Moda fitness", femininaPorNatureza: true },
  { id: "MLB4964", nome: "Sutiãs", emoji: "🌙", grupo: "Moda íntima", femininaPorNatureza: true },
];

/* ---------------- RadarHub ---------------- */

type Linha = {
  dia: string; produto: string; marca: string | null; vendedor_id: string; dias_cad: number | null;
  qtde_num: number | null; preco_unit: number | null; catalogo: number | null; frete_gratis: number | null; modo_entrega: string | null;
};

function radarBase() {
  const url = (process.env.RADARHUB_URL || "").replace(/\/+$/, "").replace(/\/api\/v\d+$/, "");
  if (!url) throw new Error("RadarHub não configurado (falta RADARHUB_URL)");
  return url;
}

async function radar<T>(path: string): Promise<T> {
  const r = await fetch(`${radarBase()}${path}`, {
    headers: { authorization: `Bearer ${process.env.RADARHUB_TOKEN || ""}` },
    signal: AbortSignal.timeout(90e3),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`RadarHub ${path} → HTTP ${r.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text) as T;
}

/** Todas as linhas dos últimos `dias` dias da categoria (paginado). */
async function vendas(cat: string, dias: number): Promise<{ linhas: Linha[]; dias: string[] }> {
  type Resp = { dias: { dia: string; itens: number }[]; paginas: number; itens: Linha[] };
  const first = await radar<Resp>(`/api/v1/vendas?categoria=${cat}&dias=${dias}&pagina=1`);
  // A coleta do Radar é diária: se os dias e a contagem por dia não mudaram, usa o que está no banco
  // (evita puxar dezenas de páginas toda vez).
  const assinatura = JSON.stringify({ dias: first.dias, paginas: first.paginas });
  const salvo = db().prepare("SELECT assinatura, dias_json, linhas_json FROM radar_vendas WHERE cat = ? AND dias = ?").get(cat, dias) as
    | { assinatura: string; dias_json: string; linhas_json: string }
    | undefined;
  if (salvo && salvo.assinatura === assinatura) return { linhas: JSON.parse(salvo.linhas_json), dias: JSON.parse(salvo.dias_json) };
  const linhas = [...first.itens];
  const pages = Array.from({ length: Math.max(0, first.paginas - 1) }, (_, i) => i + 2);
  // 4 páginas por vez para não sobrecarregar a API
  for (let i = 0; i < pages.length; i += 4) {
    const chunk = await Promise.all(pages.slice(i, i + 4).map((p) => radar<Resp>(`/api/v1/vendas?categoria=${cat}&dias=${dias}&pagina=${p}`)));
    for (const c of chunk) linhas.push(...c.itens);
  }
  const comDados = first.dias.filter((d) => d.itens > 0).map((d) => d.dia).sort();
  db()
    .prepare(
      `INSERT INTO radar_vendas (cat, dias, assinatura, dias_json, linhas_json, updated_at) VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(cat, dias) DO UPDATE SET assinatura = excluded.assinatura, dias_json = excluded.dias_json, linhas_json = excluded.linhas_json, updated_at = excluded.updated_at`,
    )
    .run(cat, dias, assinatura, JSON.stringify(comDados), JSON.stringify(linhas));
  return { linhas, dias: comDados };
}

/* ---------------- gênero e filtros ---------------- */

export type Genero = "feminino" | "unissex" | "masculino" | "infantil" | "sem gênero";

export function generoDoTitulo(t: string): Genero {
  const s = t.toLowerCase();
  if (/infantil|menino|menina|\bkids?\b|beb[eê]|criança|juvenil/.test(s)) return "infantil";
  const fem = /femin|mulher|\bdama|\blady|\bwomen/.test(s);
  const masc = /mascul|\bhomem|\bmen\b/.test(s);
  if (/unissex|unisex/.test(s) || (fem && masc)) return "unissex";
  if (fem) return "feminino";
  if (masc) return "masculino";
  return "sem gênero";
}

const MARCAS_FAMOSAS = [
  "MIZUNO", "NIKE", "ADIDAS", "PUMA", "ASICS", "OLYMPIKUS", "FILA", "VANS", "KAPPA", "CONVERSE", "NEWBALANCE", "REEBOK",
  "HOKA", "SKECHERS", "VIZZANO", "MOLECA", "BEIRARIO", "USAFLEX", "ARCHIVE", "RAYBAN", "OAKLEY", "CASIO", "ORIENT", "TECHNOS",
  "LACOSTE", "DIOR", "CHANEL", "GUCCI", "PRADA", "MICHAELKORS", "VICTORIASSECRET", "SCHUTZ", "AREZZO", "MELISSA", "HAVAIANAS",
];
function distancia(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
/** Marca que imita uma marca famosa trocando letras (ex.: "MLZUN0" imitando Mizuno): cara de falsificação. */
export function marcaSuspeita(marca: string | null) {
  if (!marca) return false;
  const m = marca.toUpperCase().normalize("NFD").replace(/[^A-Z0-9]/g, "");
  if (m.length < 4 || m.length > 16) return false;
  const troca = m.replace(/0/g, "O").replace(/1/g, "I").replace(/3/g, "E").replace(/5/g, "S");
  return MARCAS_FAMOSAS.some((f) => f !== m && (troca === f || (distancia(troca, f) === 1 && f.length >= 5)));
}

/* ---------------- ranking ---------------- */

export type Produto = {
  key: string;
  titulo: string;
  marca: string | null;
  genero: Genero;
  conferirGenero: boolean;          // sem gênero no título em categoria unissex: o anúncio decide
  suspeito: boolean;
  ontem: number;                    // unidades no último dia com dados
  mediaAntes: number;               // média por dia antes do último dia
  total: number;                    // unidades no período
  diasComVenda: number;
  crescimento: number | null;       // ontem / mediaAntes - 1
  diasCadastro: number | null;      // menor dias de cadastro entre os anúncios
  precoMin: number | null;          // faixa de preço do último dia (ou do período)
  precoMax: number | null;
  vendedores: number;
  serie: number[];                  // unidades por dia
  score: number;
};

export type Ranking = {
  categoria: Categoria;
  dias: string[];
  ultimoDia: string | null;
  linhas: number;
  geradoEm: string;
  comecando: Produto[];
  explodindo: Produto[];
  campeoes: Produto[];
  descartados: { masculino: number; infantil: number; suspeito: number };
};

const cache = new Map<string, { at: number; r: Ranking }>();

export async function ranking(catId: string, opts: { dias?: number; fresh?: boolean } = {}): Promise<Ranking> {
  const categoria = CATEGORIAS.find((c) => c.id === catId);
  if (!categoria) throw new Error("categoria fora do nicho");
  const hit = cache.get(catId);
  if (hit && !opts.fresh && Date.now() - hit.at < 60 * 60e3) return hit.r;

  const { linhas, dias } = await vendas(catId, opts.dias ?? 7);
  const ultimo = dias[dias.length - 1] ?? null;
  const idx = new Map(dias.map((d, i) => [d, i]));

  type Acc = { titulo: string; marca: string | null; serie: number[]; cad: number | null; precosUlt: number[]; precos: number[]; vend: Set<string> };
  const prods = new Map<string, Acc>();
  for (const l of linhas) {
    const i = idx.get(l.dia);
    if (i == null) continue;
    const titulo = (l.produto || "").trim();
    if (!titulo) continue;
    const key = `${titulo.toLowerCase()}|${(l.marca || "").toLowerCase()}`;
    let a = prods.get(key);
    if (!a) prods.set(key, (a = { titulo, marca: l.marca, serie: dias.map(() => 0), cad: null, precosUlt: [], precos: [], vend: new Set() }));
    a.serie[i] += l.qtde_num || 0;
    if (l.dias_cad != null) a.cad = a.cad == null ? l.dias_cad : Math.min(a.cad, l.dias_cad);
    if (l.preco_unit) {
      a.precos.push(l.preco_unit);
      if (l.dia === ultimo) a.precosUlt.push(l.preco_unit);
    }
    a.vend.add(l.vendedor_id);
  }

  const descartados = { masculino: 0, infantil: 0, suspeito: 0 };
  const lista: Produto[] = [];
  for (const [key, a] of prods) {
    const genero = generoDoTitulo(a.titulo);
    if (genero === "masculino" || genero === "infantil") {
      descartados[genero]++;
      continue;
    }
    const suspeito = marcaSuspeita(a.marca);
    if (suspeito) {
      descartados.suspeito++;
      continue;
    }
    const n = a.serie.length;
    const ontem = a.serie[n - 1] || 0;
    const antes = a.serie.slice(0, n - 1);
    const mediaAntes = antes.length ? antes.reduce((s, x) => s + x, 0) / antes.length : 0;
    const total = a.serie.reduce((s, x) => s + x, 0);
    const precos = a.precosUlt.length ? a.precosUlt : a.precos;
    lista.push({
      key,
      titulo: a.titulo,
      marca: a.marca,
      genero,
      conferirGenero: genero === "sem gênero" && !categoria.femininaPorNatureza,
      suspeito,
      ontem,
      mediaAntes: Math.round(mediaAntes * 10) / 10,
      total,
      diasComVenda: a.serie.filter((x) => x > 0).length,
      crescimento: antes.length ? ontem / Math.max(mediaAntes, 1) - 1 : null,
      diasCadastro: a.cad,
      precoMin: precos.length ? Math.min(...precos) : null,
      precoMax: precos.length ? Math.max(...precos) : null,
      vendedores: a.vend.size,
      serie: a.serie,
      score: 0,
    });
  }

  const n = dias.length;
  // Explodindo: último dia forte e pelo menos o dobro da média anterior.
  const explodindo = lista
    .filter((p) => p.ontem >= 20 && p.crescimento != null && p.crescimento >= 1)
    .map((p) => ({ ...p, score: p.ontem * Math.min(1 + (p.crescimento || 0), 6) * (p.conferirGenero ? 0.4 : 1) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 15);
  const jaExplodindo = new Set(explodindo.map((p) => p.key));
  // Começando: anúncio com até 45 dias, já vendendo e subindo.
  const comecando = lista
    .filter((p) => !jaExplodindo.has(p.key) && p.diasCadastro != null && p.diasCadastro <= 45 && p.ontem >= 10 && p.ontem >= p.mediaAntes)
    .map((p) => ({ ...p, score: p.ontem * Math.min(1 + Math.max(0, p.crescimento || 0), 6) * (1 + (45 - (p.diasCadastro || 45)) / 45) * (p.conferirGenero ? 0.4 : 1) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 15);
  // Campeões: mais unidades no período, vendendo em (quase) todos os dias.
  const campeoes = lista
    .filter((p) => p.diasComVenda >= Math.max(1, n - 1))
    .map((p) => ({ ...p, score: p.total * (p.conferirGenero ? 0.4 : 1) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 15);

  const r: Ranking = {
    categoria, dias, ultimoDia: ultimo, linhas: linhas.length, geradoEm: new Date().toISOString(),
    comecando, explodindo, campeoes, descartados,
  };
  cache.set(catId, { at: Date.now(), r });
  return r;
}

/* ---------------- achar o anúncio no Mercado Livre ---------------- */

export type Candidato = {
  id: string; url: string; titulo: string; preco: number | null; patrocinado: boolean;
  lojaOficial: boolean;
  vendedor: string | null;          // loja que aparece no card ("ROMANTIC CROWN")
  vendidos: number | null;          // "Mais de 10mil produtos vendidos" → 10000
  nota: number; motivo: string;
};

/** "Mais de 10mil produtos vendidos" / "+500 vendidos" → número. */
export function vendidosDoTexto(t: string | null | undefined): number | null {
  const m = t?.match(/(\d+(?:[.,]\d+)?)\s*(mil|k)?\s*(?:produtos\s+)?vendid/i);
  if (!m) return null;
  return Math.round(Number(m[1].replace(",", ".")) * (m[2] ? 1000 : 1));
}

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const STOP = new Set(["de", "da", "do", "e", "com", "para", "em", "a", "o", "kit", "original", "novo", "nova", "promocao", "oferta"]);
const palavras = (s: string) => norm(s).split(" ").filter((w) => w.length > 1 && !STOP.has(w));

/** Texto da busca: marca + as primeiras palavras do título (o Radar corta títulos comuns em 40 letras). */
export function textoBusca(p: Pick<Produto, "titulo" | "marca">) {
  const cortado = p.titulo.length === 40;
  const ws = palavras(p.titulo);
  if (cortado) ws.pop(); // última palavra pode estar pela metade
  const marca = p.marca && p.marca.length <= 25 && !norm(p.titulo).includes(norm(p.marca)) ? norm(p.marca) : "";
  return [marca, ...ws.slice(0, 7)].filter(Boolean).join(" ");
}

function decodeMl(html: string) {
  return html.split('\\\\\\"').join('"').split('\\"').join('"').split("\\u002F").join("/");
}

/** Lê os cards (polycard) do HTML da busca do Mercado Livre. */
export function lerBusca(html: string): Omit<Candidato, "nota" | "motivo">[] {
  const u = decodeMl(html);
  const out: Omit<Candidato, "nota" | "motivo">[] = [];
  const seen = new Set<string>();
  const parts = u.split('"polycard":').slice(1);
  for (const s of parts) {
    const id = s.match(/"metadata":\{"id":"(MLB[U]?\d+)"/)?.[1];
    if (!id) continue;
    const titulo = s.match(/"title":\{"text":"([^"]+)"/)?.[1];
    if (!titulo) continue;
    const urlRaw = s.match(/"metadata":\{[^}]*?"url":"([^"]+)"/)?.[1] || "";
    const prc = s.match(/"prc":"?([\d.]+)/)?.[1] ?? s.match(/"current_price":\{[^}]*?"value":([\d.]+)/)?.[1];
    const patrocinado = /"is_pad":"?true/.test(s.slice(0, 3000));
    const lojaOficial = /"official_store":"?[1-9a-z]/i.test(s.slice(0, 3000)) && !/"official_store":"?(null|false|0|)"?[,}]/.test(s.slice(0, 3000));
    let url = urlRaw.startsWith("http") ? urlRaw : urlRaw ? `https://${urlRaw.replace(/^\/+/, "")}` : "";
    if (!url || /click1\.mercadolivre/.test(url)) url = id.startsWith("MLBU") ? `https://www.mercadolivre.com.br/p/up/${id}` : `https://produto.mercadolivre.com.br/${id.replace(/^MLB/, "MLB-")}`;
    url = url.split("#")[0];
    const dedupe = `${id}|${titulo}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    const card = s.slice(0, 8000);
    // componente seller: {"type":"seller",...,"label":{"text":"ROMANTIC CROWN"}}
    const vendedor = card.match(/"type":"seller"[\s\S]{0,300}?"label":\{"text":"([^"]{1,60})"/)?.[1]?.replace(/^(Por|Vendido por)\s+/i, "") ?? null;
    const vendidos = vendidosDoTexto(card.match(/"alt_text":"([^"]*vendid[^"]*)"/)?.[1] ?? card.match(/"text":"([^"]*vendid[^"]*)"/)?.[1]);
    out.push({ id, url, titulo, preco: prc ? Number(prc) : null, patrocinado, lojaOficial, vendedor, vendidos });
  }
  return out;
}

function mlHeaders() {
  const s = getSettings();
  return {
    "user-agent": UA,
    "accept-language": "pt-BR,pt;q=0.9",
    accept: "text/html,application/xhtml+xml",
    ...(s.meliCookie ? { cookie: s.meliCookie } : {}),
  };
}

/** O que a última página do ML devolveu (para o erro dizer por que veio vazia). Nada de cookie aqui. */
let ultimaResposta = "";

async function html(url: string) {
  const r = await fetch(url, { headers: mlHeaders(), signal: AbortSignal.timeout(20e3), redirect: "follow" });
  const t = await r.text();
  const fim = new URL(r.url || url);
  const titulo = t.match(/<title>([^<]*)/i)?.[1]?.trim().slice(0, 60) || "";
  ultimaResposta = `HTTP ${r.status}, ${Math.round(t.length / 1024)} KB, ${fim.host}${fim.pathname.slice(0, 40)}${titulo ? `, "${titulo}"` : ""}`;
  return t;
}

/** Nota de 0 a 100: quanto o anúncio parece ser o produto da linha do Radar. */
export function notaCandidato(p: Pick<Produto, "titulo" | "marca" | "precoMin" | "precoMax">, c: Omit<Candidato, "nota" | "motivo">) {
  const alvo = palavras(p.titulo);
  if (p.titulo.length === 40) alvo.pop();
  const cand = new Set(palavras(c.titulo));
  const comuns = alvo.filter((w) => cand.has(w)).length;
  let nota = alvo.length ? (comuns / alvo.length) * 60 : 0;
  const motivos: string[] = [`${comuns}/${alvo.length} palavras`];
  // início do título igual (o Radar corta em 40 letras)
  if (norm(c.titulo).startsWith(norm(p.titulo).slice(0, 30))) {
    nota += 15;
    motivos.push("título começa igual");
  }
  if (p.marca && norm(c.titulo).includes(norm(p.marca))) nota += 5;
  // loja do card × marca do Radar: a marca costuma ser a própria loja. Outra loja sem a marca no título = cópia.
  const marcas = (p.marca || "").split(",").map(norm).filter((m) => m.length >= 3);
  if (marcas.length && c.vendedor) {
    const v = norm(c.vendedor);
    if (marcas.some((m) => v.includes(m) || m.includes(v))) {
      nota += 10;
      motivos.push("loja da marca");
    } else if (!marcas.some((m) => norm(c.titulo).includes(m))) {
      nota -= 10;
      motivos.push(`outra loja (${c.vendedor})`);
    }
  }
  if (c.preco != null && p.precoMin != null && p.precoMax != null) {
    const lo = p.precoMin * 0.8, hi = p.precoMax * 1.2;
    if (c.preco >= lo && c.preco <= hi) {
      nota += 25;
      motivos.push("preço na faixa do Radar");
    } else {
      nota -= 25;
      motivos.push("preço fora da faixa");
    }
  }
  // gênero contrário no título do anúncio
  const gp = generoDoTitulo(p.titulo), gc = generoDoTitulo(c.titulo);
  if ((gp === "feminino" && gc === "masculino") || (gp === "masculino" && gc === "feminino")) {
    nota -= 40;
    motivos.push("gênero diferente");
  }
  return { nota: Math.max(0, Math.min(100, Math.round(nota))), motivo: motivos.join(", ") };
}

export type Anuncio = {
  id: string; url: string; titulo: string; preco: number | null; precoAntes: number | null;
  genero: string | null; cor: string | null; vendidos: string | null; foto: string | null; semEstoque: boolean;
};

/** Abre o anúncio e lê gênero, cor, preço, foto e estoque. */
export async function lerAnuncio(url: string): Promise<Anuncio> {
  const h = await html(url);
  const u = decodeMl(h);
  const og = (p: string) => h.match(new RegExp(`<meta[^>]+property=["']og:${p}["'][^>]+content=["']([^"']+)`, "i"))?.[1] ?? null;
  // Ficha técnica: {"id":"Gênero","text":"Feminino"}. Seletor de variação: "label":{"text":"Cor:"...},"selected_option":{"text":"Marrom"}.
  const spec = (nome: string) => u.match(new RegExp(`"id":"${nome}","text":"([^"]{1,40})"`))?.[1] ?? null;
  const picker = (nome: string) => u.match(new RegExp(`"label":\\{"text":"${nome}:"[^}]*\\},"selected_option":\\{"text":"([^"]{1,40})"`))?.[1] ?? null;
  const attrAntigo = (nome: string) => {
    const re = new RegExp(`${nome}"?\\s*[,:]?[^A-Za-zÀ-ú]{0,60}"(?:value_name|text|value)":"([^"]{2,40})"`, "i");
    return u.match(re)?.[1] ?? u.match(new RegExp(`>${nome}</[^>]+>\\s*<[^>]+>([^<]{2,40})<`, "i"))?.[1] ?? null;
  };
  const attr = (nome: string) => spec(nome) ?? picker(nome) ?? attrAntigo(nome);
  // "Sem estoque" aparece em todo anúncio como mensagem de erro do seletor de quantidade: tira antes de olhar
  const semModelos = u.replace(/"(?:min_)?error_message":\{"text":"[^"]*"/g, "");
  const precoMeta = h.match(/<meta[^>]+itemprop=["']price["'][^>]+content=["']([\d.]+)/i)?.[1] ?? u.match(/"price":([\d.]+)/)?.[1];
  const antes = u.match(/"original_price":([\d.]+)/)?.[1];
  const id = u.match(/"(?:item_id|id)":"(MLB\d{6,})"/)?.[1] ?? url.match(/MLB-?U?\d+/)?.[0]?.replace("-", "") ?? "";
  return {
    id,
    url,
    // og:title vem como "Título - R$ 39,9" (preço às vezes desatualizado): tira o preço
    titulo: (og("title") || "").replace(/\s*\|\s*Mercado\s*Livre.*$/i, "").replace(/\s+-\s+R\$\s*[\d.,]+\s*$/, ""),
    preco: precoMeta ? Number(precoMeta) : null,
    precoAntes: antes ? Number(antes) : null,
    genero: attr("Gênero") || attr("G\\\\u00eanero"),
    cor: picker("Cor") ?? spec("Cor") ?? picker("Cor principal") ?? spec("Cor principal") ?? attrAntigo("Cor"),
    vendidos: u.match(/\+?\d+(?:[.,]\d+)?\s?(?:mil\s)?vendidos/)?.[0] ?? null,
    foto: og("image"),
    semEstoque:
      /Sem estoque|Anúncio pausado|Este produto não está disponível/i.test(semModelos) &&
      !/Estoque disponível|\d+\s+disponíveis|Comprar agora/i.test(semModelos),
  };
}

export type Achado = {
  busca: string;
  urlBusca: string;
  candidatos: Candidato[];
  escolhido: Candidato | null;
  anuncio: Anuncio | null;
  generoOk: boolean;
  link: string | null;
  erro: string | null;
};

/** Busca no ML, escolhe o anúncio que é o mesmo produto, confere o gênero e gera o link de afiliado. */
/** Código do modelo no título (palavra com letras e números, ex.: "Co2036kvmsk3j"), se houver. */
export function codigoModelo(titulo: string): string | null {
  const t = titulo.length === 40 ? titulo.replace(/\s+\S*$/, "") : titulo; // última palavra pode estar cortada
  const c = t.split(/[\s/+]+/).find((w) => w.length >= 5 && /\d/.test(w) && /[a-z]/i.test(w));
  return c ? norm(c) : null;
}

/** Buscas em ordem: marca + título; depois sem a marca. (O código do modelo tem busca própria, ver acharAnuncio.) */
export function buscasDoProduto(p: Pick<Produto, "titulo" | "marca">): string[] {
  return [...new Set([textoBusca(p), textoBusca({ titulo: p.titulo, marca: null })].filter(Boolean))];
}

const urlDaBusca = (b: string) => `https://lista.mercadolivre.com.br/${encodeURIComponent(b.replace(/\s+/g, "-"))}`;

/** Entre anúncios com preço parecido (menos de 5% de diferença), o que mais vendeu ganha; senão, o mais barato. */
function ordemFinalistas(a: Candidato, b: Candidato) {
  if (a.preco != null && b.preco != null && Math.abs(a.preco - b.preco) / Math.min(a.preco, b.preco) < 0.05) {
    const v = (b.vendidos ?? 0) - (a.vendidos ?? 0);
    if (v) return v;
  }
  return (a.preco ?? 1e9) - (b.preco ?? 1e9) || Number(b.lojaOficial) - Number(a.lojaOficial);
}

export async function acharAnuncio(p: Produto, opts: { gerarLink?: boolean } = {}): Promise<Achado> {
  const buscas = buscasDoProduto(p);
  const res: Achado = { busca: buscas[0], urlBusca: urlDaBusca(buscas[0]), candidatos: [], escolhido: null, anuncio: null, generoOk: false, link: null, erro: null };
  try {
    let bons: Candidato[] = [];
    let algumCard = false;
    // Título com código de modelo: a busca só pelo código põe o modelo certo no topo (o ML casa pelo atributo,
    // mesmo quando o código não está no título do anúncio). Os 2 primeiros dela ganham bônus e entram na disputa.
    const codigo = codigoModelo(p.titulo);
    const doCodigo = codigo ? lerBusca(await html(urlDaBusca(codigo))) : [];
    const doModelo = new Set(doCodigo.slice(0, 2).map((c) => c.id));
    if (codigo) buscas.push(codigo);
    for (const busca of buscas) {
      const daBusca = busca === codigo ? doCodigo : lerBusca(await html(urlDaBusca(busca)));
      const vistos = new Set(daBusca.map((c) => c.id));
      const cards = [...daBusca, ...doCodigo.slice(0, 2).filter((c) => !vistos.has(c.id))];
      if (!cards.length) continue;
      algumCard = true;
      // patrocinado que repete um anúncio comum some; os outros ficam com nota menor
      const ids = new Set(cards.filter((c) => !c.patrocinado).map((c) => c.id));
      const candidatos = cards
        .filter((c) => !(c.patrocinado && ids.has(c.id)))
        .map((c) => {
          const n = notaCandidato(p, c);
          if (doModelo.has(c.id)) Object.assign(n, { nota: Math.min(100, n.nota + 20), motivo: `${n.motivo}, mesmo modelo (busca pelo código)` });
          return { ...c, ...n };
        })
        .sort((a, b) => b.nota - a.nota || (a.preco ?? 1e9) - (b.preco ?? 1e9))
        .slice(0, 8);
      bons = candidatos.filter((c) => c.nota >= 60);
      if (bons.length || !res.candidatos.length) Object.assign(res, { busca, urlBusca: urlDaBusca(busca), candidatos });
      if (bons.length) break;
    }
    if (!algumCard) {
      res.erro = `A busca do Mercado Livre não devolveu anúncios (${ultimaResposta || "sem resposta"}).`;
      log("warn", `Mais vendidos: busca vazia no ML para "${p.titulo}": ${ultimaResposta}`);
      return res;
    }
    if (!bons.length) {
      res.erro = `Nenhum anúncio bateu com o produto do Radar (tentei: ${buscas.join(" · ")}).`;
      return res;
    }
    // entre os que batem: preço parecido → mais vendidos; senão o mais barato; loja oficial desempata
    const melhorNota = bons[0].nota;
    const finalistas = bons.filter((c) => c.nota >= melhorNota - 10);
    finalistas.sort(ordemFinalistas);
    for (const c of finalistas.slice(0, 3)) {
      const an = await lerAnuncio(c.url);
      if (an.semEstoque) continue;
      const g = (an.genero || "").toLowerCase();
      const generoOk = !g || /femin|unissex|sem g[eê]nero|mulher/.test(g);
      if (!generoOk) continue;
      res.escolhido = c;
      res.anuncio = an;
      res.generoOk = true;
      break;
    }
    if (!res.escolhido) {
      res.erro = "Os anúncios que bateram estão sem estoque ou não são femininos.";
      return res;
    }
    if (opts.gerarLink !== false) {
      const conv = await convertMeliLink(res.anuncio!.url, getSettings());
      res.link = conv.affiliateUrl || null;
      if (!conv.ok) res.erro = conv.error || "Não consegui gerar o link de afiliado.";
    }
  } catch (e) {
    res.erro = (e as Error).message;
  }
  return res;
}

/* ---------------- texto do post ---------------- */

const brl = (v: number) => `R$ ${v.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;

export type Tipo = "comecando" | "explodindo" | "campeoes";

export function textoPost(tipo: Tipo, cat: Categoria, p: Produto, a: Achado): string {
  const titulo = a.anuncio?.titulo || a.escolhido?.titulo || p.titulo;
  const preco = a.anuncio?.preco ?? a.escolhido?.preco ?? p.precoMin;
  const antes = a.anuncio?.precoAntes;
  const chamada =
    tipo === "explodindo"
      ? `🔥 *Explodiu de vender ontem no Mercado Livre*${p.mediaAntes < 1 ? ` (${p.ontem} vendidos no primeiro dia forte)` : p.crescimento != null ? ` (${p.ontem} vendidos, +${Math.round(p.crescimento * 100)}%)` : ""}`
      : tipo === "comecando"
        ? `🚀 *Novidade que está começando a bombar* (${p.ontem} vendidos ontem)`
        : `🏆 *Um dos ${cat.nome.toLowerCase()} mais vendidos da semana* (${p.total} vendidos em ${p.serie.length} dias)`;
  const linhas = [
    `${cat.emoji} *${titulo}*`,
    "",
    chamada,
    "",
    antes && preco && antes > preco ? `~${brl(antes)}~` : null,
    preco ? `💰 Por *${brl(preco)}*${antes && preco && antes > preco ? ` (${Math.round((1 - preco / antes) * 100)}% OFF)` : ""}` : null,
    a.anuncio?.cor ? `🎨 Cor: ${a.anuncio.cor}` : null,
    "",
    `🛒 ${a.link || "(link de afiliado)"}`,
  ];
  return linhas.filter((l) => l !== null).join("\n").replace(/\n{3,}/g, "\n\n");
}

/* ---------------- lote: todas as categorias de uma vez ---------------- */

export type PostPronto = {
  id: number; lote: string; cat: string; tipo: Tipo; posicao: number; key: string;
  tituloRadar: string; marca: string | null; anuncioId: string | null; anuncioUrl: string | null;
  preco: number | null; link: string | null; texto: string | null; foto: string | null; erro: string | null;
  ms: number | null; postId: number | null; createdAt: string;
  produto: Produto; achado: Achado;
};

type Row = {
  id: number; lote: string; cat: string; tipo: Tipo; posicao: number; key: string; titulo_radar: string; marca: string | null;
  anuncio_id: string | null; anuncio_url: string | null; preco: number | null; link: string | null; texto: string | null;
  foto: string | null; erro: string | null; dados_json: string; ms: number | null; post_id: number | null; created_at: string;
};

const deRow = (r: Row): PostPronto => {
  const d = JSON.parse(r.dados_json || "{}") as { produto: Produto; achado: Achado };
  return {
    id: r.id, lote: r.lote, cat: r.cat, tipo: r.tipo, posicao: r.posicao, key: r.key, tituloRadar: r.titulo_radar, marca: r.marca,
    anuncioId: r.anuncio_id, anuncioUrl: r.anuncio_url, preco: r.preco, link: r.link, texto: r.texto, foto: r.foto, erro: r.erro,
    ms: r.ms, postId: r.post_id, createdAt: r.created_at, produto: d.produto, achado: d.achado,
  };
};

/** Prévias do último lote gerado. */
export function ultimoLote(): { lote: string | null; posts: PostPronto[] } {
  const last = db().prepare("SELECT lote FROM bestseller_posts ORDER BY id DESC LIMIT 1").get() as { lote: string } | undefined;
  if (!last) return { lote: null, posts: [] };
  const rows = db().prepare("SELECT * FROM bestseller_posts WHERE lote = ? ORDER BY id").all(last.lote) as Row[];
  return { lote: last.lote, posts: rows.map(deRow) };
}

async function emParalelo<T>(itens: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, itens.length) }, async () => {
    while (i < itens.length) await fn(itens[i++]);
  }));
}

/**
 * Gera de uma vez as prévias dos `porLista` primeiros de cada lista (Explodindo, Começando, Campeões) nas categorias
 * pedidas: busca no ML, escolhe o anúncio, gera o link e monta o texto. Até 4 buscas ao mesmo tempo (para o ML não bloquear).
 * Produto sem gênero no título em categoria unissex (conferirGenero) fica de fora. Grava em bestseller_posts. Não envia nada.
 */
export async function gerarLote(opts: { categorias?: string[]; porLista?: number; gerarLink?: boolean; paralelo?: number } = {}) {
  const t0 = Date.now();
  const lote = new Date().toISOString();
  const cats = CATEGORIAS.filter((c) => !opts.categorias?.length || opts.categorias.includes(c.id));
  const tipos: Tipo[] = ["explodindo", "comecando", "campeoes"];
  const n = Math.max(1, Math.min(15, opts.porLista ?? 3));
  const rankings = await Promise.all(cats.map((c) => ranking(c.id).catch((e) => (log("warn", `Mais vendidos ${c.nome}: ${(e as Error).message}`), null))));

  type Job = { cat: Categoria; tipo: Tipo; posicao: number; p: Produto };
  const jobs: Job[] = [];
  rankings.forEach((r, i) => {
    if (!r) return;
    for (const tipo of tipos) r[tipo].filter((p) => !p.conferirGenero).slice(0, n).forEach((p, k) => jobs.push({ cat: cats[i], tipo, posicao: k + 1, p }));
  });

  // o mesmo produto pode estar em duas listas: busca uma vez só
  const porProduto = new Map<string, Promise<Achado>>();
  const ins = db().prepare(
    `INSERT INTO bestseller_posts (lote, cat, tipo, posicao, key, titulo_radar, marca, anuncio_id, anuncio_url, preco, link, texto, foto, erro, dados_json, ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  await emParalelo(jobs, opts.paralelo ?? 4, async (j) => {
    const t = Date.now();
    const chave = `${j.cat.id}|${j.p.key}`;
    if (!porProduto.has(chave)) porProduto.set(chave, acharAnuncio(j.p, { gerarLink: opts.gerarLink }));
    const a = await porProduto.get(chave)!;
    const texto = a.escolhido ? textoPost(j.tipo, j.cat, j.p, a) : null;
    ins.run(
      lote, j.cat.id, j.tipo, j.posicao, j.p.key, j.p.titulo, j.p.marca,
      a.anuncio?.id || a.escolhido?.id || null, a.anuncio?.url || a.escolhido?.url || null,
      a.anuncio?.preco ?? a.escolhido?.preco ?? null, a.link, texto, a.anuncio?.foto ?? null,
      a.erro ?? (a.escolhido && !a.link && opts.gerarLink !== false ? "link pendente" : null),
      JSON.stringify({ produto: j.p, achado: a }), Date.now() - t,
    );
  });

  const ordem = (x: PostPronto) => `${String(CATEGORIAS.findIndex((c) => c.id === x.cat)).padStart(2, "0")}|${tipos.indexOf(x.tipo)}|${String(x.posicao).padStart(2, "0")}`;
  const posts = (db().prepare("SELECT * FROM bestseller_posts WHERE lote = ?").all(lote) as Row[]).map(deRow).sort((a, b) => ordem(a).localeCompare(ordem(b)));
  const r = {
    lote, ms: Date.now() - t0, total: posts.length,
    comPost: posts.filter((x) => x.texto).length, comLink: posts.filter((x) => x.link).length, posts,
  };
  log("info", `Mais vendidos: lote com ${r.total} produtos, ${r.comPost} prévias, ${r.comLink} links, em ${Math.round(r.ms / 1000)}s`);
  return r;
}

/**
 * Recebe um lote gerado fora do servidor (no PC do Arthur, onde o ML não pede captcha) e grava como o último lote,
 * para as prévias aparecerem no painel e poderem ir para a fila. Não envia nada.
 */
export function importarLote(posts: PostPronto[]) {
  const lote = new Date().toISOString();
  const ins = db().prepare(
    `INSERT INTO bestseller_posts (lote, cat, tipo, posicao, key, titulo_radar, marca, anuncio_id, anuncio_url, preco, link, texto, foto, erro, dados_json, ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const tipos: Tipo[] = ["explodindo", "comecando", "campeoes"];
  let n = 0;
  for (const x of posts) {
    if (!CATEGORIAS.some((c) => c.id === x.cat) || !tipos.includes(x.tipo)) continue;
    ins.run(
      lote, x.cat, x.tipo, x.posicao, x.key, x.tituloRadar, x.marca, x.anuncioId, x.anuncioUrl, x.preco, x.link, x.texto, x.foto, x.erro,
      JSON.stringify({ produto: x.produto, achado: x.achado }), x.ms,
    );
    n++;
  }
  log("info", `Mais vendidos: lote do PC importado (${n} produtos, ${posts.filter((x) => x.texto).length} prévias, ${posts.filter((x) => x.link).length} links)`);
  return { lote, total: n };
}

/** Baixa a foto do anúncio (em JPG) para mandar junto com o post. */
async function baixarFoto(url: string): Promise<string | null> {
  try {
    const jpg = url.replace(/\.webp(\?.*)?$/i, ".jpg");
    const r = await fetch(jpg, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20e3) });
    if (!r.ok) return null;
    const file = path.join(MEDIA_DIR, `maisvendidos-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`);
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    return file;
  } catch {
    return null;
  }
}

/**
 * "Mandar para a fila": cria um post PENDENTE (status 'pending', origin 'mais_vendidos'). Nada sai sozinho:
 * o post só vai para o WhatsApp quando alguém aprovar na fila.
 */
export async function mandarParaFila(id: number, texto?: string): Promise<{ postId: number; jaEstava: boolean }> {
  const r = db().prepare("SELECT * FROM bestseller_posts WHERE id = ?").get(id) as Row | undefined;
  if (!r) throw new Error("prévia não encontrada");
  if (r.post_id) return { postId: r.post_id, jaEstava: true };
  const corpo = (texto ?? r.texto ?? "").trim();
  if (!corpo) throw new Error("essa prévia não tem texto (o anúncio não foi achado)");
  if (!r.link) throw new Error("essa prévia ainda não tem link de afiliado");
  const foto = r.foto ? await baixarFoto(r.foto) : null;
  const info = db()
    .prepare(
      `INSERT INTO posts (message_id, source_name, original_text, formatted_text, data_json, media_path, media_mime, product_key, origin, status, reason)
       VALUES (?, 'Mais vendidos', '', ?, ?, ?, ?, ?, 'mais_vendidos', 'pending', ?)`,
    )
    .run(
      `maisvendidos-${r.id}-${Date.now()}`, corpo,
      JSON.stringify({ maisVendidos: { previa: r.id, cat: r.cat, tipo: r.tipo, key: r.key, anuncio: r.anuncio_url, link: r.link } }),
      foto, foto ? "image/jpeg" : null, r.anuncio_id, `Mais vendidos (${r.tipo}): aguardando sua aprovação`,
    );
  const postId = Number(info.lastInsertRowid);
  db().prepare("UPDATE bestseller_posts SET post_id = ? WHERE id = ?").run(postId, id);
  log("info", `Mais vendidos: prévia #${id} foi para a fila como post #${postId} (pendente)`);
  return { postId, jaEstava: false };
}

/**
 * Rodada automática (só com BESTSELLERS_AUTO=1, chamada pelo worker, que não roda com DISABLE_WORKER=1):
 * uma vez por dia, a partir das 08:00 de São Paulo, gera o lote e deixa as prévias prontas. Não manda nada para a fila.
 */
export async function loteDiario() {
  if (process.env.BESTSELLERS_AUTO !== "1" || process.env.DISABLE_WORKER === "1") return;
  const tz = "America/Sao_Paulo";
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
  const agora = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  if (agora < "08:00" || getState("bestsellersDate") === hoje) return;
  setState("bestsellersDate", hoje);
  await gerarLote();
}
