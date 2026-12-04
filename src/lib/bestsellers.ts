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
import { getSettings } from "./settings.ts";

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
  const linhas = [...first.itens];
  const pages = Array.from({ length: Math.max(0, first.paginas - 1) }, (_, i) => i + 2);
  // 4 páginas por vez para não sobrecarregar a API
  for (let i = 0; i < pages.length; i += 4) {
    const chunk = await Promise.all(pages.slice(i, i + 4).map((p) => radar<Resp>(`/api/v1/vendas?categoria=${cat}&dias=${dias}&pagina=${p}`)));
    for (const c of chunk) linhas.push(...c.itens);
  }
  const comDados = first.dias.filter((d) => d.itens > 0).map((d) => d.dia).sort();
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
  lojaOficial: boolean; nota: number; motivo: string;
};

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
    out.push({ id, url, titulo, preco: prc ? Number(prc) : null, patrocinado, lojaOficial });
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

async function html(url: string) {
  const r = await fetch(url, { headers: mlHeaders(), signal: AbortSignal.timeout(20e3), redirect: "follow" });
  return await r.text();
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
export async function acharAnuncio(p: Produto, opts: { gerarLink?: boolean } = {}): Promise<Achado> {
  const busca = textoBusca(p);
  const urlBusca = `https://lista.mercadolivre.com.br/${encodeURIComponent(busca.replace(/\s+/g, "-"))}`;
  const res: Achado = { busca, urlBusca, candidatos: [], escolhido: null, anuncio: null, generoOk: false, link: null, erro: null };
  try {
    const cards = lerBusca(await html(urlBusca));
    if (!cards.length) {
      res.erro = "A busca do Mercado Livre não devolveu anúncios (cookie do ML vencido?).";
      return res;
    }
    // patrocinado que repete um anúncio comum some; os outros ficam com nota menor
    const ids = new Set(cards.filter((c) => !c.patrocinado).map((c) => c.id));
    res.candidatos = cards
      .filter((c) => !(c.patrocinado && ids.has(c.id)))
      .map((c) => ({ ...c, ...notaCandidato(p, c) }))
      .sort((a, b) => b.nota - a.nota || (a.preco ?? 1e9) - (b.preco ?? 1e9))
      .slice(0, 8);
    const bons = res.candidatos.filter((c) => c.nota >= 60);
    if (!bons.length) {
      res.erro = "Nenhum anúncio bateu com o produto do Radar (título e preço).";
      return res;
    }
    // entre os que batem, o mais barato; loja oficial desempata
    const melhorNota = bons[0].nota;
    const finalistas = bons.filter((c) => c.nota >= melhorNota - 10);
    finalistas.sort((a, b) => (a.preco ?? 1e9) - (b.preco ?? 1e9) || Number(b.lojaOficial) - Number(a.lojaOficial));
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
