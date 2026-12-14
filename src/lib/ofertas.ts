import { sistemaPausado } from "./pausa";
/**
 * Ofertas do dia (Arthur, 07/dez: "ofertas do dia é praticamente o que nosso grupo foi feito").
 *
 * Estudo de 07/dez pela Railway: a página mercadolivre.com.br/ofertas não abre de IP de servidor
 * (sem cookie vai para o login, com cookie cai no CAPTCHA "web-risk"), e a API oficial não tem
 * ofertas de terceiros. Então são duas fontes:
 *
 * 1. "pagina": o app do PC (desktop/ofertas.js) abre a página Ofertas do dia com a conta de afiliado
 *    (Radar Ofertas), no IP de casa, a cada hora das 6h às 23h, e manda os produtos para cá.
 * 2. "hub": reserva 24h na Railway. Busca palavras de bebê no hub de afiliados (que funciona pelo
 *    servidor) e guarda o que tem 20% ou mais de desconto. Não é a lista do ML, mas é desconto real.
 *
 * As de Bebês entram também em mv_items (cat OFERTAS e OFERTAS+HUB), de onde a grade diária puxa;
 * as da página entram primeiro na grade. As que chegam depois da grade montada vão para a fila do dia.
 */
import { db, log } from "./db.ts";
import { getSettings, getState, setState } from "./settings.ts";
import { avalDoCard, hubSession } from "./maisvendidos.ts";
import { ehFraldaLenco } from "./estrategia.ts";
import { UA } from "./links.ts";

export type Oferta = {
  id: string;
  catalogo?: string | null;
  titulo: string;
  de?: number | null;
  por?: number | null;
  pct?: number | null;
  selo?: string | null;
  selo_fim?: string | null; // fim da oferta relâmpago (ISO), do countdown do card
  cupom?: string | null;
  foto?: string | null;
  url?: string | null;
  pos?: number;
  /** nota de avaliação do ML (0–5), quando o card traz */
  aval?: number | null;
  /** o card mostra "Frete grátis" */
  frete?: boolean | null;
  /** parcelamento como o card mostra, ex. "10x R$ 4,51 sem juros" (só se for sem juros) */
  parcelas?: string | null;
  /** loja/vendedor do card ("Por Natura", loja oficial) */
  loja?: string | null;
  /** compra internacional (o robô manda true, ou o selo/loja/envio do card diz "internacional") */
  internacional?: boolean | null;
  /** texto de envio do card, se o robô mandar */
  envio?: string | null;
};

export const CAT_PAGINA = "OFERTAS";
export const CAT_HUB = "OFERTAS+HUB";
export const BEBES = "MLB1384";

let pronto = false;
function t() {
  if (!pronto) {
    db().exec(`
      CREATE TABLE IF NOT EXISTS ofertas_dia (
        fonte      TEXT NOT NULL,              -- pagina | hub
        cat        TEXT NOT NULL,              -- MLB1384, todas, ou a palavra buscada no hub
        id         TEXT NOT NULL,              -- anúncio MLB...
        catalogo   TEXT,
        titulo     TEXT,
        de         REAL,
        por        REAL,
        pct        INTEGER,
        selo       TEXT,                       -- OFERTA DO DIA, OFERTA RELÂMPAGO...
        cupom      TEXT,
        foto       TEXT,                       -- id da foto no mlstatic
        url        TEXT,
        pos        INTEGER,
        first_seen TEXT NOT NULL DEFAULT (datetime('now')),
        last_seen  TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (fonte, cat, id)
      );
      CREATE TABLE IF NOT EXISTS ofertas_runs (
        id       INTEGER PRIMARY KEY AUTOINCREMENT,
        at       TEXT NOT NULL DEFAULT (datetime('now')),
        fonte    TEXT NOT NULL,
        cat      TEXT,
        status   TEXT NOT NULL,
        produtos INTEGER NOT NULL DEFAULT 0,
        novos    INTEGER NOT NULL DEFAULT 0,
        detalhe  TEXT
      );
    `);
    // coluna nova (fim da relâmpago); ALTER falha se já existir
    for (const sql of [
      "ALTER TABLE ofertas_dia ADD COLUMN selo_fim TEXT",
      // Arthur, 08/dez: frete grátis, parcelamento sem juros e loja, do card das Ofertas do dia (robô da VPS)
      "ALTER TABLE ofertas_dia ADD COLUMN frete INTEGER",
      "ALTER TABLE ofertas_dia ADD COLUMN parcelas TEXT",
      "ALTER TABLE ofertas_dia ADD COLUMN loja TEXT",
    ])
      try {
        db().exec(sql);
      } catch {}
    pronto = true;
  }
  return db();
}

const PIC = /(\d+-ML[A-Z]\d+_\d{6})/;
/** id da foto (ex.: 983291-MLB72133426367_102023) a partir da URL do mlstatic ou do próprio id */
export const fotoId = (s: string | null | undefined) => (s ? s.match(PIC)?.[1] || null : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);

function limpar(o: Oferta, pos: number): Required<Omit<Oferta, "envio">> | null {
  const id = String(o.id || "").toUpperCase().replace(/^MLB-?/, "MLB");
  if (!/^MLB\d{6,}$/.test(id) || !o.titulo) return null;
  const de = num(o.de);
  const por = num(o.por);
  const pct = num(o.pct) ?? (de && por && de > por ? Math.round((1 - por / de) * 100) : null);
  return {
    id,
    catalogo: o.catalogo && /^MLB\d+$/.test(o.catalogo) ? o.catalogo : null,
    titulo: String(o.titulo).slice(0, 300),
    de: de && por && de > por ? de : null,
    por,
    pct: pct ? Math.round(pct) : null,
    selo: o.selo ? String(o.selo).slice(0, 60) : null,
    selo_fim: o.selo_fim && !Number.isNaN(Date.parse(String(o.selo_fim))) ? new Date(String(o.selo_fim)).toISOString() : null,
    cupom: o.cupom ? String(o.cupom).slice(0, 120) : null,
    foto: fotoId(o.foto),
    url: o.url ? String(o.url).slice(0, 500) : null,
    pos: o.pos ?? pos,
    aval: num(o.aval) && num(o.aval)! > 0 && num(o.aval)! <= 5 ? num(o.aval) : null,
    frete: o.frete === true ? true : o.frete === false ? false : null,
    parcelas: o.parcelas && /sem juros/i.test(String(o.parcelas)) ? String(o.parcelas).replace(/\s+/g, " ").trim().slice(0, 60) : null,
    loja: o.loja ? String(o.loja).replace(/^\s*(por|vendido por)\s+/i, "").replace(/\s+/g, " ").trim().slice(0, 60) || null : null,
    // compra internacional: prazo longo e taxa, não vai para a grade (Arthur, 08/dez)
    internacional: o.internacional === true || /internacional|\bcbt\b/i.test(`${o.selo || ""} ${o.loja || ""} ${o.envio || ""}`),
  };
}

/** Grava um lote (de uma página ou de uma busca). Devolve quantos vieram e quantos são novos. */
export function salvarOfertas(fonte: "pagina" | "hub", cat: string, lista: Oferta[]) {
  const d = t();
  const existe = d.prepare("SELECT 1 FROM ofertas_dia WHERE fonte = ? AND cat = ? AND id = ?");
  const up = d.prepare(`INSERT INTO ofertas_dia (fonte, cat, id, catalogo, titulo, de, por, pct, selo, selo_fim, cupom, foto, url, pos, frete, parcelas, loja)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(fonte, cat, id) DO UPDATE SET catalogo = COALESCE(excluded.catalogo, catalogo), titulo = excluded.titulo, de = excluded.de,
      por = excluded.por, pct = excluded.pct, selo = excluded.selo, selo_fim = excluded.selo_fim, cupom = excluded.cupom, foto = COALESCE(excluded.foto, foto),
      url = COALESCE(excluded.url, url), pos = excluded.pos, frete = COALESCE(excluded.frete, frete), parcelas = COALESCE(excluded.parcelas, parcelas),
      loja = COALESCE(excluded.loja, loja), last_seen = datetime('now')`);
  // espelho para a grade (só Bebês): a página entra como OFERTAS; do hub, só 20% ou mais
  const mv = d.prepare(`INSERT INTO mv_items (cat, id, catalogo, titulo, de, por, off, ganhos, foto, pos, aval)
    VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
    ON CONFLICT(cat, id) DO UPDATE SET catalogo = COALESCE(excluded.catalogo, catalogo), titulo = excluded.titulo, de = excluded.de,
      por = excluded.por, off = excluded.off, foto = COALESCE(excluded.foto, foto), pos = excluded.pos, aval = COALESCE(excluded.aval, aval), last_seen = datetime('now')`);
  let novos = 0;
  let validos = 0;
  d.exec("BEGIN");
  try {
    lista.forEach((raw, k) => {
      const o = limpar(raw, k + 1);
      if (!o) return;
      validos++;
      if (!existe.get(fonte, cat, o.id)) novos++;
      up.run(fonte, cat, o.id, o.catalogo, o.titulo, o.de, o.por, o.pct, o.selo, o.selo_fim, o.cupom, o.foto, o.url, o.pos, o.frete == null ? null : o.frete ? 1 : 0, o.parcelas, o.loja);
      // do hub: 20%+; fralda e lenço umedecido entram com 10%+ (Arthur, 08/dez)
      const minHub = ehFraldaLenco(o.titulo) ? Math.min(10, hubMinPct()) : hubMinPct();
      const espelho = fonte === "pagina" ? (destinoDaCategoria(cat) === "baby" ? CAT_PAGINA : null) : (o.pct || 0) >= minHub ? CAT_HUB : null;
      if (espelho && o.de && o.por && o.foto && !o.internacional) mv.run(espelho, o.id, o.catalogo, o.titulo, o.de, o.por, o.pct ? `${o.pct}% OFF` : null, o.foto, o.pos, o.aval);
    });
    d.exec("COMMIT");
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
  return { recebidos: validos, novos };
}

export function registrarRodada(fonte: string, cat: string | null, status: string, produtos: number, novos: number, detalhe?: string) {
  t().prepare("INSERT INTO ofertas_runs (fonte, cat, status, produtos, novos, detalhe) VALUES (?, ?, ?, ?, ?, ?)").run(fonte, cat, status, produtos, novos, detalhe || null);
}

// ───────────────────────── robô do PC ─────────────────────────

export function setRoboOfertas(s: { estado: string; detalhe?: string; versao?: string }) {
  setState("ofertasRobo", JSON.stringify({ ...s, at: new Date().toISOString() }));
}
export function roboOfertas(): { estado: string; detalhe?: string; versao?: string; at: string } | null {
  try {
    return JSON.parse(getState("ofertasRobo") || "null");
  } catch {
    return null;
  }
}

// ───────────── pedido avulso: ler uma categoria qualquer agora (painel → app da VPS) ─────────────

export type PedidoOfertas = { id: string; cat: string; url: string; maxPaginas: number; at: string };

/** Pedido pendente para o app ler (o app consulta a cada minuto). */
export function pedidoOfertas(): PedidoOfertas | null {
  try {
    const p = JSON.parse(getState("ofertasPedido") || "null") as PedidoOfertas | null;
    // pedido esquecido (app desligado) não fica valendo para sempre
    if (p && Date.now() - Date.parse(p.at) > 6 * 60 * 60 * 1000) return null;
    return p;
  } catch {
    return null;
  }
}

/** cat: "MLB1234" (categoria do ML) ou "todas". Ler de novo agora também vale para Bebês/geral. */
export function pedirOfertas(catRaw: string, maxPaginas = 3): PedidoOfertas {
  const cat = normCat(catRaw);
  const p: PedidoOfertas = {
    id: Math.random().toString(36).slice(2, 10),
    cat,
    url: cat === "todas" ? "https://www.mercadolivre.com.br/ofertas" : `https://www.mercadolivre.com.br/ofertas?category=${cat}`,
    maxPaginas: Math.max(1, Math.min(10, Math.floor(Number(maxPaginas) || 3))),
    at: new Date().toISOString(),
  };
  setState("ofertasPedido", JSON.stringify(p));
  return p;
}

export function pedidoFeito(id: string) {
  const p = pedidoOfertas();
  if (p && p.id === id) setState("ofertasPedido", "");
}

/** Ofertas lidas de uma categoria (página do ML), da mais recente leitura. */
export function ofertasDaCategoria(cat: string) {
  const d = t();
  return {
    cat,
    pedido: pedidoOfertas(),
    runs: d.prepare("SELECT * FROM ofertas_runs WHERE cat = ? ORDER BY id DESC LIMIT 5").all(cat),
    itens: d
      .prepare(
        `SELECT id, catalogo, titulo, de, por, pct, selo, selo_fim, cupom, foto, url, pos, first_seen, last_seen, cat FROM ofertas_dia
         WHERE fonte = 'pagina' AND cat = ? AND last_seen >= datetime('now','-8 hours') ORDER BY pct DESC, pos LIMIT 200`,
      )
      .all(cat),
  };
}

// ───────────── categorias que o robô lê (lista editável no painel) ─────────────

/** destino: grupo que recebe as ofertas na grade ("baby" = Mamãe & Bebê) ou null = só guardar. */
export type CategoriaOfertas = { cat: string; nome: string; maxPaginas: number; cadaHoras: number; ativo: boolean; destino: string | null };

const PADRAO: CategoriaOfertas[] = [
  { cat: BEBES, nome: "Bebês", maxPaginas: 8, cadaHoras: 1, ativo: true, destino: "baby" },
  { cat: "todas", nome: "Geral (todas)", maxPaginas: 10, cadaHoras: 3, ativo: true, destino: null },
];
export const DESTINOS: Record<string, string> = { baby: "Mamãe & Bebê" };

export function categoriasOfertas(): CategoriaOfertas[] {
  try {
    const l = JSON.parse(getState("ofertasCategorias") || "null") as CategoriaOfertas[] | null;
    return Array.isArray(l) && l.length ? l : PADRAO;
  } catch {
    return PADRAO;
  }
}
const salvarCategorias = (l: CategoriaOfertas[]) => setState("ofertasCategorias", JSON.stringify(l));

export function normCat(raw: string) {
  const c = String(raw || "").trim().toUpperCase();
  if (c === "TODAS") return "todas";
  if (!/^MLB\d{3,10}$/.test(c)) throw new Error("Categoria inválida (use MLB e o número, ex.: MLB1384)");
  return c;
}

/** Cria ou altera uma categoria. Sem nome, busca o nome na API pública do ML. */
export async function salvarCategoria(dados: Partial<CategoriaOfertas> & { cat: string }) {
  const cat = normCat(dados.cat);
  const l = categoriasOfertas().slice();
  const i = l.findIndex((c) => c.cat === cat);
  const atual: CategoriaOfertas = i >= 0 ? l[i] : { cat, nome: "", maxPaginas: 5, cadaHoras: 3, ativo: true, destino: null };
  let nome = dados.nome != null ? String(dados.nome).trim().slice(0, 60) : atual.nome;
  if (!nome && cat !== "todas") {
    nome = await fetch(`https://api.mercadolibre.com/categories/${cat}`, { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { name?: string } | null) => j?.name || "")
      .catch(() => "");
  }
  const novo: CategoriaOfertas = {
    cat,
    nome: nome || cat,
    maxPaginas: Math.max(1, Math.min(15, Math.floor(Number(dados.maxPaginas ?? atual.maxPaginas) || 5))),
    cadaHoras: Math.max(1, Math.min(24, Math.floor(Number(dados.cadaHoras ?? atual.cadaHoras) || 3))),
    ativo: dados.ativo ?? atual.ativo,
    destino: dados.destino === undefined ? atual.destino : dados.destino && DESTINOS[dados.destino] ? dados.destino : null,
  };
  if (i >= 0) l[i] = novo;
  else l.push(novo);
  salvarCategorias(l);
  return novo;
}

export function removerCategoria(raw: string) {
  const cat = normCat(raw);
  salvarCategorias(categoriasOfertas().filter((c) => c.cat !== cat));
}

/** Para onde vão as ofertas lidas dessa categoria (null = só guardar). */
export const destinoDaCategoria = (cat: string) => categoriasOfertas().find((c) => c.cat === cat)?.destino ?? null;

/** Contagem por categoria (últimas 8h), para a tela. */
function contagemPorCategoria() {
  const rows = t()
    .prepare(
      `SELECT cat, COUNT(*) n, SUM(first_seen >= datetime('now','-1 day')) novos, MAX(last_seen) ultima FROM ofertas_dia
       WHERE fonte = 'pagina' AND last_seen >= datetime('now','-8 hours') GROUP BY cat`,
    )
    .all() as { cat: string; n: number; novos: number | null; ultima: string }[];
  return Object.fromEntries(rows.map((r) => [r.cat, r]));
}

/** O que o app lê: cada categoria ativa, no seu intervalo (o app guarda quando leu cada uma). */
/**
 * Horários fixos de leitura (Arthur, 08/dez: menos coleta e sem leitura dobrada quando o app reinicia):
 * a partir das 6h50, a cada `cadaHoras` (6 → 6h50, 12h50, 18h50). O servidor decide pela última leitura ok
 * gravada aqui, então reiniciar o app na VPS não faz ler de novo. Lê se o último horário já passou há menos de 3h
 * e ainda não houve leitura ok depois dele.
 */
export function leituraDevida(cat: string, cadaHoras: number): { devido: boolean; horarios: string[]; ultimaOk: string | null } {
  const tz = getSettings().timezone || "America/Sao_Paulo";
  const passo = Math.max(1, Math.min(12, Number(cadaHoras) || 6));
  const horarios: string[] = [];
  for (let m = 6 * 60 + 50; m < 23 * 60; m += passo * 60) horarios.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  let ultimaOk: string | null = null;
  try {
    const r = t().prepare("SELECT MAX(at) at FROM ofertas_runs WHERE fonte = 'pagina' AND cat = ? AND status = 'ok'").get(cat) as { at: string | null } | undefined;
    ultimaOk = r?.at ? new Date(r.at.replace(" ", "T") + "Z").toISOString() : null;
  } catch {}
  // minutos de agora no fuso do painel
  const p = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz }).formatToParts(new Date());
  const agoraMin = Number(p.find((x) => x.type === "hour")?.value) * 60 + Number(p.find((x) => x.type === "minute")?.value);
  const ultimoHorario = horarios
    .map((h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3)))
    .filter((m) => m <= agoraMin)
    .pop();
  if (ultimoHorario == null || agoraMin - ultimoHorario > 180) return { devido: false, horarios, ultimaOk };
  const marco = Date.now() - (agoraMin - ultimoHorario) * 60e3; // instante do último horário
  const devido = !ultimaOk || Date.parse(ultimaOk) < marco - 60e3;
  return { devido, horarios, ultimaOk };
}

export function planoRobo() {
  return {
    paginas: categoriasOfertas()
      .filter((c) => c.ativo)
      .map((c) => ({
        cat: c.cat,
        nome: c.nome,
        url: c.cat === "todas" ? "https://www.mercadolivre.com.br/ofertas" : `https://www.mercadolivre.com.br/ofertas?category=${c.cat}`,
        maxPaginas: c.maxPaginas,
        cadaHoras: c.cadaHoras,
        ...leituraDevida(c.cat, c.cadaHoras),
      })),
    pedido: pedidoOfertas(),
  };
}

// ───────────────────────── fonte pelo hub (reserva 24h) ─────────────────────────

export const PALAVRAS_BEBE = [
  "fralda", "fralda pants", "fralda pampers", "fralda huggies", "fralda pompom", "fralda babysec", "fralda mamypoko", "fralda personal",
  "lenco umedecido", "lenco umedecido huggies", "lenco umedecido pampers", "pomada assadura", "shampoo bebe", "sabonete bebe", "hidratante bebe",
  "mamadeira", "chupeta", "mordedor", "bomba tira leite", "almofada amamentacao", "pratinho bebe", "copo transicao",
  "babador", "body bebe", "macacao bebe", "kit enxoval", "manta bebe", "saco de dormir bebe", "toalha bebe",
  "banheira bebe", "trocador", "berco", "carrinho de bebe", "bebe conforto", "cadeirinha carro", "assento elevacao",
  "cadeira alimentacao", "andador", "tapete atividades", "mobile berco", "brinquedo bebe", "baba eletronica",
  "termometro bebe", "aspirador nasal", "kit higiene bebe", "cortador unha bebe", "canguru bebe", "mochila maternidade",
];
export const hubMinPct = () => Number(getState("ofertasHubMin") || 20);
export const hubLigado = () => getState("ofertasHubOff") !== "1";
// busca do hub (fralda, lenço...): 2x por dia, ~6h e ~15h (Arthur, 08/dez: menos mineração)
const HUB = { paginasPorPalavra: 2, pausaMs: [1500, 3500] as const, intervaloH: 9, janela: [6, 22] as const };

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Busca uma palavra no hub (sem filtro), páginas de 18. */
async function buscarHub(cookie: string, csrf: string, q: string, paginas: number): Promise<{ itens: Oferta[]; status: number; erro?: string }> {
  const BASE = "https://www.mercadolivre.com.br";
  const itens: Oferta[] = [];
  let offset: number | null = 0;
  for (let p = 0; p < paginas && offset != null; p++) {
    const r = await fetch(`${BASE}/affiliate-program/api/hub/search?is_affiliate=true&device=desktop`, {
      method: "POST",
      headers: {
        "user-agent": UA,
        "accept-language": "pt-BR,pt;q=0.9",
        cookie,
        accept: "application/json, text/plain, */*",
        "content-type": "application/json",
        "x-csrf-token": csrf,
        "x-custom-origin": BASE,
        origin: BASE,
        referer: `${BASE}/afiliados/hub`,
      },
      body: JSON.stringify({ search: q, sort: "relevance", filters: [], offset }),
      signal: AbortSignal.timeout(20000),
    });
    const text = await r.text();
    if (!r.ok) return { itens, status: r.status, erro: text.slice(0, 160) };
    const j = JSON.parse(text) as J;
    const cards = (j.polycard_client_model?.polycards || []) as J[];
    if (!cards.length) break;
    for (const card of cards) {
      const c = Object.fromEntries(((card.components || []) as J[]).map((x) => [x.type, x]));
      const pr = c.price?.price || {};
      const pct = Number(String(pr.discount_label?.text || "").match(/(\d{1,2})\s*%/)?.[1]) || null;
      itens.push({
        id: card.metadata?.id,
        catalogo: card.metadata?.product_id || null,
        titulo: c.title?.title?.text || "",
        de: pr.previous_price?.value ?? null,
        por: pr.current_price?.value ?? null,
        pct,
        selo: c.highlight?.highlight?.text || null,
        foto: card.pictures?.pictures?.[0]?.id || null,
        aval: avalDoCard(c),
      });
    }
    offset = typeof j.next_offset === "number" ? j.next_offset : null;
    await new Promise((res) => setTimeout(res, HUB.pausaMs[0] + Math.random() * (HUB.pausaMs[1] - HUB.pausaMs[0])));
  }
  return { itens, status: 200 };
}

let hubRodando = false;
/** Uma varredura completa das palavras de bebê no hub. */
export async function varrerHub(opts: { palavras?: string[] } = {}) {
  if (hubRodando) return { ok: false, erro: "já está rodando" };
  const cookie = getSettings().meliCookie;
  if (!cookie) return { ok: false, erro: "Cookie do ML não configurado no painel" };
  hubRodando = true;
  const t0 = Date.now();
  let total = 0;
  let novos = 0;
  let comDesconto = 0;
  try {
    const sess = await hubSession(cookie);
    if (sess.captcha || !sess.csrf) {
      registrarRodada("hub", null, sess.captcha ? "captcha" : "sem_login", 0, 0, `HTTP ${sess.status}`);
      return { ok: false, erro: sess.captcha ? "CAPTCHA no hub" : "Sem login no hub (cookie vencido?)" };
    }
    for (const q of opts.palavras || PALAVRAS_BEBE) {
      const r = await buscarHub(cookie, sess.csrf, q, HUB.paginasPorPalavra);
      const s = salvarOfertas("hub", q, r.itens);
      total += s.recebidos;
      novos += s.novos;
      comDesconto += r.itens.filter((i) => (i.pct || 0) >= hubMinPct()).length;
      if (r.status !== 200) {
        registrarRodada("hub", q, r.status === 403 || r.status === 429 ? "captcha" : "erro", s.recebidos, s.novos, `HTTP ${r.status} ${r.erro || ""}`);
        if (r.status === 403 || r.status === 429) break;
      }
    }
    const unicos = (t().prepare(`SELECT COUNT(*) n FROM mv_items WHERE cat = ? AND last_seen >= datetime('now','-1 hour')`).get(CAT_HUB) as { n: number }).n;
    registrarRodada("hub", null, "ok", total, novos, `${unicos} produtos únicos com ${hubMinPct()}%+ em ${Math.round((Date.now() - t0) / 1000)}s`);
    log("info", `Ofertas pelo hub: ${total} cards, ${comDesconto} com ${hubMinPct()}%+ (${unicos} únicos), ${novos} novos`);
    setState("ofertasHubAt", new Date().toISOString());
    await ofertasNaFila().catch((e) => log("warn", `Ofertas na fila: ${(e as Error).message}`));
    return { ok: true, total, novos, unicos };
  } finally {
    hubRodando = false;
  }
}

function horaLocal(): number {
  const tz = getSettings().timezone || "America/Sao_Paulo";
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: tz }).format(new Date()));
}

/** Relógio do hub: a cada 9h, dentro da janela (2x por dia). */
export function startOfertas() {
  const g = globalThis as { __ofertasTimer?: NodeJS.Timeout };
  if (g.__ofertasTimer) return;
  const tick = async () => {
    if (sistemaPausado()) return;
    if (!hubLigado()) return;
    const h = horaLocal();
    if (h < HUB.janela[0] || h > HUB.janela[1]) return;
    const at = getState("ofertasHubAt");
    if (at && Date.now() - Date.parse(at) < HUB.intervaloH * 3600e3) return;
    await varrerHub().catch((e) => log("warn", `Ofertas pelo hub: ${(e as Error).message}`));
  };
  setTimeout(tick, 4 * 60e3);
  g.__ofertasTimer = setInterval(tick, 10 * 60e3);
}

// ───────────────────────── saúde do robô da VPS ─────────────────────────

/**
 * O robô da VPS está lendo? Das 6h às 22h ele manda sinal a cada hora (conferido das 7h às 22h); sem sinal há mais de 100 min,
 * ou pedindo login/verificação, o painel avisa (sininho). Registra no log só quando o estado muda.
 */
export function saudeRobo(): { ok: boolean; motivo: string | null; desde: string | null } {
  const r = roboOfertas();
  const h = horaLocal();
  let motivo: string | null = null;
  if (r?.estado === "sem_login") motivo = "O ML saiu da conta: entre na VPS pela Área de Trabalho Remota e faça login na janela do ML que o robô abriu";
  else if (r?.estado === "captcha") motivo = "O ML pediu verificação: entre na VPS pela Área de Trabalho Remota e resolva na janela do ML que o robô abriu";
  else if (h >= 7 && h <= 22 && (!r || Date.now() - Date.parse(r.at) > 100 * 60e3))
    motivo = "Sem sinal do robô da VPS há mais de 1h30: a VPS pode ter reiniciado (entre pela Área de Trabalho Remota)";
  const antes = getState("ofertasSaude") || "";
  if ((motivo || "") !== antes) {
    setState("ofertasSaude", motivo || "");
    if (motivo) log("error", `Robô de Ofertas: ${motivo}`);
    else if (antes) log("info", "Robô de Ofertas voltou a funcionar");
  }
  return { ok: !motivo, motivo, desde: r?.at || null };
}

// ───────────────────────── fila do dia ─────────────────────────

/**
 * Ofertas do dia (da página) que chegaram depois da grade do dia montada vão para a fila dos grupos
 * de bebê: até 20 por vez e 80 por dia por grupo, só as que ainda não estão na grade de hoje.
 */
export async function ofertasNaFila() {
  const { todayTz, importGrade } = await import("./grade.ts");
  const { linksEmLote } = await import("./mvgrade.ts");
  const { FORMULA_INFANTIL, nichoDoGrupo, verificarNicho } = await import("./nichofiltro.ts");
  const day = todayTz();
  const grupos = db().prepare("SELECT jid FROM groups WHERE role = 'baby'").all() as { jid: string }[];
  const { estrategiaLigada } = await import("./estrategia.ts");
  for (const g of grupos) {
    if (!getState(`mvgFeita:${g.jid}:${day}`)) continue; // a grade de hoje ainda vai ser montada e já pega as ofertas
    if (estrategiaLigada()) {
      const { ofertasNovasNaGrade } = await import("./mvgrade.ts");
      await ofertasNovasNaGrade(g.jid, day);
      continue;
    }
    const k = `ofertasFila:${g.jid}:${day}`;
    const feitos = Number(getState(k) || 0);
    if (feitos >= 80) continue;
    const cands = db()
      .prepare(
        `SELECT m.* FROM mv_items m
         WHERE m.cat = ? AND m.last_seen >= datetime('now','-3 hours') AND m.de > m.por AND m.foto IS NOT NULL AND m.foto <> ''
           AND NOT EXISTS (SELECT 1 FROM grade g WHERE g.jid = ? AND g.pkey = m.id AND (g.day = ? OR (g.status = 'sent' AND g.sent_at >= datetime('now','-3 days'))))
         ORDER BY (1 - m.por / m.de) DESC LIMIT 40`,
      )
      .all(CAT_PAGINA, g.jid, day) as { id: string; catalogo: string | null; titulo: string; de: number; por: number; foto: string | null }[];
    let lista = cands.filter((c) => !FORMULA_INFANTIL.test(c.titulo || ""));
    const nicho = nichoDoGrupo(g.jid);
    if (nicho && lista.length) {
      const v = await verificarNicho(nicho, lista.map((i) => ({ key: i.id, titulo: i.titulo || "", categoria: "Bebês" })));
      lista = lista.filter((i) => v.get(i.id)?.ok !== false);
    }
    lista = lista.slice(0, Math.min(20, 80 - feitos));
    if (!lista.length) continue;
    const url = (i: { id: string; catalogo: string | null }) =>
      i.catalogo ? `https://www.mercadolivre.com.br/p/${i.catalogo}?pdp_filters=item_id%3A${i.id}` : `https://produto.mercadolivre.com.br/MLB-${i.id.replace(/^MLB/, "")}`;
    const links = await linksEmLote(lista.map(url));
    const itens = lista
      .filter((i) => links.get(url(i)))
      .map((i) => ({
        key: i.id,
        title: i.titulo,
        category: "Bebês",
        source: "Ofertas do dia",
        de: i.de,
        por: i.por,
        link: links.get(url(i))!,
        image: i.foto ? `https://http2.mlstatic.com/D_NQ_NP_2X_${i.foto}-F.jpg` : null,
      }));
    const r = await importGrade(g.jid, itens, { day, replace: false });
    setState(k, String(feitos + r.added));
    if (r.added) log("info", `Ofertas do dia: ${r.added} produto(s) novos na fila de hoje`);
  }
}

// ───────────────────────── tela ─────────────────────────

export function resumoOfertas() {
  const d = t();
  const conta = (fonte: string, cat: string | null, horas: number) =>
    (d
      .prepare(`SELECT COUNT(*) n, SUM(first_seen >= datetime('now','-1 day')) novos FROM ofertas_dia WHERE fonte = ? ${cat ? "AND cat = ?" : ""} AND last_seen >= datetime('now', ?)`)
      .get(...([fonte, ...(cat ? [cat] : []), `-${horas} hours`] as string[])) as { n: number; novos: number | null });
  const hubUnicos = (d.prepare("SELECT COUNT(*) n FROM mv_items WHERE cat = ? AND last_seen >= datetime('now','-8 hours')").get(CAT_HUB) as { n: number }).n;
  const lista = (fonte: string, cat: string | null, filtro = "") =>
    d
      .prepare(
        `SELECT id, catalogo, titulo, de, por, pct, selo, selo_fim, cupom, foto, url, pos, first_seen, last_seen, cat FROM ofertas_dia
         WHERE fonte = ? ${cat ? "AND cat = ?" : ""} AND last_seen >= datetime('now','-8 hours') ${filtro}
         GROUP BY id ORDER BY pct DESC, pos LIMIT 120`,
      )
      .all(...([fonte, ...(cat ? [cat] : [])] as string[]));
  return {
    robo: roboOfertas(),
    hub: { ligado: hubLigado(), minPct: hubMinPct(), ultima: getState("ofertasHubAt") || null, unicos: hubUnicos },
    contagem: {
      bebes: conta("pagina", BEBES, 3),
      bebes40: (d.prepare("SELECT COUNT(*) n FROM ofertas_dia WHERE fonte = 'pagina' AND cat = ? AND pct >= 40 AND last_seen >= datetime('now','-3 hours')").get(BEBES) as { n: number }).n,
      todas: conta("pagina", "todas", 6),
      hub: conta("hub", null, 8),
    },
    bebes: lista("pagina", BEBES),
    hubItens: lista("hub", null, `AND pct >= ${hubMinPct()}`),
    runs: d.prepare("SELECT * FROM ofertas_runs ORDER BY id DESC LIMIT 20").all(),
    categorias: categoriasOfertas(),
    porCategoria: contagemPorCategoria(),
    destinos: DESTINOS,
    pedido: pedidoOfertas(),
  };
}

/** Frete grátis, parcelamento sem juros e loja que o card das Ofertas do dia mostrou (leitura das últimas 6h). */
export function extrasDoProduto(pkey: string): { frete: boolean; parcelas: string | null; loja: string | null } | null {
  try {
    const r = t()
      .prepare(
        `SELECT MAX(frete) frete, MAX(parcelas) parcelas, MAX(loja) loja FROM ofertas_dia
         WHERE id = ? AND last_seen > datetime('now','-6 hours') AND (frete IS NOT NULL OR parcelas IS NOT NULL OR loja IS NOT NULL)`,
      )
      .get(pkey.toUpperCase()) as { frete: number | null; parcelas: string | null; loja: string | null } | undefined;
    if (!r || (r.frete == null && !r.parcelas && !r.loja)) return null;
    return { frete: r.frete === 1, parcelas: r.parcelas, loja: r.loja };
  } catch {
    return null;
  }
}
