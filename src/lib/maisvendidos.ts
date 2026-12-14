import { sistemaPausado } from "./pausa";
/**
 * Mineração dos Mais vendidos do ML pela Railway (Arthur, 06/dez): a mesma lista que a coleta
 * puxava no Chrome dele, agora pelo servidor, com o cookie da sessão de afiliado do painel.
 *
 * - O hub da Central de afiliados (POST /affiliate-program/api/hub/search) exige o cookie
 *   e o x-csrf-token, que vem na <meta name="csrf-token"> da página /afiliados/hub.
 * - Ritmo lento de propósito (1 chamada por vez, pausa entre páginas): IP de servidor
 *   tem mais risco de CAPTCHA que o do Chrome de casa.
 */
import { randomBytes } from "node:crypto";
import { UA } from "./links.ts";
import { db, log } from "./db.ts";
import { normKey, saveGallery } from "./gradephotos.ts";
import { fotosCatalogo, mlStatus } from "./mlapi.ts";
import { getSettings, getState, setState } from "./settings.ts";

const BASE = "https://www.mercadolivre.com.br";

export type HubItem = {
  id: string;
  catalogo: string | null;
  titulo: string | null;
  de: number | null;
  por: number | null;
  off: string | null;
  /** % do selo "GANHOS EXTRAS", quando o produto tem */
  ganhos: number | null;
  foto: string | null;
  pos: number;
  /** nota de avaliação do ML (0–5), do review do card; null se o card não traz */
  aval?: number | null;
};

/** Nota de avaliação do card do hub (componente review_compacted: "Classificação 4.9 de 5"). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function avalDoCard(c: Record<string, any>): number | null {
  const r = c.review_compacted?.review_compacted;
  const m = String(r?.alt_text || "").match(/(\d(?:[.,]\d)?) de 5/) || String(r?.values?.find((v: { key: string }) => v.key === "label")?.label?.text || "").match(/^(\d(?:[.,]\d)?)$/);
  const n = m ? Number(m[1].replace(",", ".")) : NaN;
  return n > 0 && n <= 5 ? n : null;
}

export type HubResult = {
  ok: boolean;
  status: string;
  conta: string | null;
  chamadas: number;
  ms: number;
  itens: HubItem[];
  erro?: string;
  amostra?: unknown;
};

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function headers(cookie: string, extra: Record<string, string> = {}) {
  return { "user-agent": UA, "accept-language": "pt-BR,pt;q=0.9", cookie, ...extra };
}

const isCaptcha = (status: number, body: string) =>
  status === 403 || status === 429 || /captcha|are you human|account-verification|security\/challenge/i.test(body.slice(0, 5000));

/** Abre /afiliados/hub com o cookie: devolve o csrf e, se aparecer, o apelido da conta logada. */
export async function hubSession(cookie: string): Promise<{ csrf: string | null; conta: string | null; status: number; captcha: boolean; final: string }> {
  const r = await fetch(`${BASE}/afiliados/hub`, { headers: headers(cookie, { accept: "text/html" }), signal: AbortSignal.timeout(20000) });
  const html = await r.text();
  const csrf = html.match(/<meta[^>]+name="csrf-token"[^>]+content="([^"]+)"/)?.[1] || html.match(/"csrfToken"\s*:\s*"([^"]+)"/)?.[1] || null;
  const conta = html.match(/"nickname"\s*:\s*"([^"]+)"/)?.[1] || html.match(/"nick_?name"\s*:\s*"([^"]+)"/i)?.[1] || null;
  return { csrf, conta, status: r.status, captcha: isCaptcha(r.status, html), final: r.url };
}

/** % do selo "GANHOS EXTRAS" (componente affiliates_commission_chip, ex.: label "20%"). */
function ganhosExtras(card: J): number | null {
  const chip = ((card.components || []) as J[]).find((x) => x.id === "affiliates_commission_chip");
  const m = String(chip?.chip?.label?.text || "").match(/(\d{1,2}(?:[.,]\d+)?)\s*%/);
  return m ? Number(m[1].replace(",", ".")) : null;
}

/**
 * Fonte = categoria + filtro do hub. "MLB420361" = Mais vendidos da subcategoria;
 * "MLB1384+extra" = produtos com Ganhos extras (comissão maior) da categoria, vendidos ou não.
 */
export function filtrosDaFonte(fonte: string) {
  const [cat, flag] = fonte.toUpperCase().split("+");
  return flag === "EXTRA"
    ? [
        { id: "extra_commission", value: true },
        { id: "category", value: cat },
      ]
    : [
        { id: "best_seller", value: true },
        { id: "category", value: cat },
      ];
}

/** Puxa os Mais vendidos de uma categoria (ex.: MLB1384 Bebês) página por página. */
export async function hubMaisVendidos(categoria: string, opts: { maxPaginas?: number; pausaMs?: number } = {}): Promise<HubResult> {
  const t0 = Date.now();
  const maxPaginas = opts.maxPaginas ?? 40;
  const pausa = opts.pausaMs ?? 1500;
  const cookie = getSettings().meliCookie;
  const out: HubResult = { ok: false, status: "erro", conta: null, chamadas: 0, ms: 0, itens: [] };
  if (!cookie) return { ...out, erro: "Cookie do Mercado Livre não configurado no painel" };

  const sess = await hubSession(cookie);
  out.conta = sess.conta;
  out.chamadas++;
  if (sess.captcha) return { ...out, status: "captcha", ms: Date.now() - t0, erro: `CAPTCHA ao abrir o hub (HTTP ${sess.status})` };
  if (!sess.csrf) return { ...out, status: "sem_login", ms: Date.now() - t0, erro: `Sem csrf na página do hub (HTTP ${sess.status}, foi para ${sess.final}): cookie vencido?` };

  let offset: number | null = 0;
  for (let p = 0; p < maxPaginas && offset != null; p++) {
    const r = await fetch(`${BASE}/affiliate-program/api/hub/search?is_affiliate=true&device=desktop`, {
      method: "POST",
      headers: headers(cookie, {
        accept: "application/json, text/plain, */*",
        "content-type": "application/json",
        "x-csrf-token": sess.csrf,
        "x-custom-origin": BASE,
        origin: BASE,
        referer: `${BASE}/afiliados/hub`,
      }),
      body: JSON.stringify({
        search: "",
        sort: "relevance",
        filters: filtrosDaFonte(categoria),
        offset,
      }),
      signal: AbortSignal.timeout(20000),
    });
    out.chamadas++;
    const text = await r.text();
    if (!r.ok) {
      out.status = isCaptcha(r.status, text) ? "captcha" : "erro";
      out.erro = `Hub respondeu ${r.status} na página ${p + 1}: ${text.slice(0, 200)}`;
      break;
    }
    const j = JSON.parse(text) as J;
    const cards = (j.polycard_client_model?.polycards || []) as J[];
    if (!cards.length) break;
    if (p === 0) out.amostra = cards[0];
    for (const card of cards) {
      const c = Object.fromEntries(((card.components || []) as J[]).map((x) => [x.type, x]));
      const pr = c.price?.price || {};
      out.itens.push({
        id: card.metadata?.id,
        catalogo: card.metadata?.product_id || null,
        titulo: c.title?.title?.text || null,
        de: pr.previous_price?.value ?? null,
        por: pr.current_price?.value ?? null,
        off: pr.discount_label?.text || null,
        ganhos: ganhosExtras(card),
        foto: card.pictures?.pictures?.[0]?.id || null,
        pos: out.itens.length + 1,
        aval: avalDoCard(c),
      });
    }
    offset = typeof j.next_offset === "number" ? j.next_offset : null;
    if (offset != null) await new Promise((res) => setTimeout(res, pausa));
  }
  if (out.status !== "captcha" && !out.erro) {
    out.ok = true;
    out.status = "ok";
  } else if (out.itens.length) out.ok = true;
  out.ms = Date.now() - t0;
  return out;
}

/**
 * Chamada crua ao hub (estudo de cupons, Arthur 07/dez): devolve o JSON inteiro de uma busca com
 * filtros livres, para ver quais filtros o hub oferece e quais componentes os cards trazem.
 */
export async function hubCru(body: { search?: string; sort?: string; filters?: unknown[]; offset?: number }): Promise<{ status: number; json?: J; erro?: string }> {
  const cookie = getSettings().meliCookie;
  if (!cookie) return { status: 0, erro: "sem cookie" };
  const sess = await hubSession(cookie);
  if (sess.captcha || !sess.csrf) return { status: sess.status, erro: sess.captcha ? "captcha" : "sem csrf" };
  const r = await fetch(`${BASE}/affiliate-program/api/hub/search?is_affiliate=true&device=desktop`, {
    method: "POST",
    headers: headers(cookie, {
      accept: "application/json, text/plain, */*",
      "content-type": "application/json",
      "x-csrf-token": sess.csrf,
      "x-custom-origin": BASE,
      origin: BASE,
      referer: `${BASE}/afiliados/hub`,
    }),
    body: JSON.stringify({ search: body.search || "", sort: body.sort || "relevance", filters: body.filters || [], offset: body.offset || 0 }),
    signal: AbortSignal.timeout(20000),
  });
  const text = await r.text();
  try {
    return { status: r.status, json: JSON.parse(text) };
  } catch {
    return { status: r.status, erro: text.slice(0, 500) };
  }
}

/** Abre uma página do ML pela Railway com o cookie: status, destino e trechos com "cupom"/"coupon". */
export async function paginaCrua(url: string) {
  const cookie = getSettings().meliCookie;
  const r = await fetch(url, { headers: headers(cookie, { accept: "text/html" }), signal: AbortSignal.timeout(20000) });
  const html = await r.text();
  const trechos = [...new Set((html.match(/.{0,80}(?:cupom|coupon)[^<]{0,200}/gi) || []).slice(0, 30))];
  return { status: r.status, final: r.url, tamanho: html.length, captcha: isCaptcha(r.status, html), trechos };
}

// ───────────────────────── coleta agendada (24h na Railway) ─────────────────────────

/**
 * Fontes do grupo Mamãe & Bebê (Arthur, 06/dez: a lista geral de Bebês quase não muda):
 * Mais vendidos de Bebês + de cada subcategoria do hub + os com Ganhos extras.
 */
const SUB_BEBE = ["MLB420361", "MLB420334", "MLB1392", "MLB420332", "MLB5358", "MLB5360", "MLB420293", "MLB420353", "MLB420409", "MLB420375", "MLB1396", "MLB420295"];
/**
 * Testado em 06/dez: os Mais vendidos das subcategorias somam exatamente os 643 de Bebês (é a mesma lista
 * fatiada), então não entram. O que traz produto novo é o filtro Ganhos extras, que o hub corta em ~200
 * por busca; por subcategoria, cada fatia volta com os seus ~200.
 */
// as subcategorias não trazem produto novo, mas dizem de qual subcategoria cada produto é (para intercalar na grade)
export const FONTES_BEBE = ["MLB1384", "MLB1384+EXTRA", ...SUB_BEBE, ...SUB_BEBE.map((c) => `${c}+EXTRA`)];
export const NOME_FONTE: Record<string, string> = {
  MLB1384: "Bebês", MLB420361: "Quarto do Bebê", MLB420334: "Banho do Bebê", MLB1392: "Brinquedos para Bebês",
  MLB420332: "Andadores e Mini Veículos", MLB5358: "Segurança para Bebê", MLB5360: "Alimentação e Amamentação",
  MLB420293: "Chupetas e Mordedores", MLB420353: "Saúde do Bebê", MLB420409: "Passeio do Bebê",
  MLB420375: "Higiene e Cuidados", MLB1396: "Roupas de Bebê", MLB420295: "Maternidade",
};
export const nomeFonte = (f: string) => (f.endsWith("+EXTRA") ? `Ganhos extras · ${NOME_FONTE[f.split("+")[0]] || f}` : `Mais vendidos · ${NOME_FONTE[f] || f}`);

/** Categorias coletadas: estado "mvCategorias" ou env MV_CATEGORIAS (ex.: "MLB1384,MLB1430"). Padrão: Bebês. */
export function mvCategorias(): string[] {
  const raw = getState("mvCategorias") || process.env.MV_CATEGORIAS || FONTES_BEBE.join(",");
  return raw.split(/[\s,;]+/).map((x) => x.trim().toUpperCase()).filter((x) => /^MLB\d+(\+EXTRA)?$/.test(x));
}

/** Liga/desliga a coleta automática (começa ligada; só lê o ML). */
export const mvLigado = () => getState("mvOff") !== "1";
export const setMvLigado = (on: boolean) => setState("mvOff", on ? "0" : "1");

/** Pausa depois de CAPTCHA/login vencido: nada vai ao ML até passar. */
export function mvPausa(): { ate: string; motivo: string } | null {
  const ate = getState("mvPausaAte");
  if (!ate || Date.parse(ate) <= Date.now()) return null;
  return { ate, motivo: getState("mvPausaMotivo") || "" };
}
function pausar(horas: number, motivo: string) {
  setState("mvPausaAte", new Date(Date.now() + horas * 3600e3).toISOString());
  setState("mvPausaMotivo", motivo);
  log("error", `Mineração Mais vendidos pausada por ${horas}h: ${motivo}`);
}

function registrar(cat: string, kind: string, status: string, chamadas: number, produtos: number, ms: number, erro?: string) {
  db().prepare("INSERT INTO mv_runs (cat, kind, status, chamadas, produtos, ms, erro) VALUES (?, ?, ?, ?, ?, ?, ?)").run(cat, kind, status, chamadas, produtos, ms, erro || null);
}

/** Puxa a lista inteira de uma categoria e grava: novos entram, os que já existiam ganham preço e posição de agora. */
export async function coletarCategoria(cat: string): Promise<HubResult> {
  const r = await hubMaisVendidos(cat);
  const d = db();
  const up = d.prepare(`INSERT INTO mv_items (cat, id, catalogo, titulo, de, por, off, ganhos, foto, pos, aval)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(cat, id) DO UPDATE SET catalogo = excluded.catalogo, titulo = excluded.titulo, de = excluded.de, por = excluded.por,
      off = excluded.off, ganhos = excluded.ganhos, foto = excluded.foto, pos = excluded.pos, aval = COALESCE(excluded.aval, aval), last_seen = datetime('now')`);
  for (const i of r.itens) if (i.id) up.run(cat, i.id, i.catalogo, i.titulo, i.de, i.por, i.off, i.ganhos, i.foto, i.pos, i.aval ?? null);
  registrar(cat, "lista", r.status, r.chamadas, r.itens.length, r.ms, r.erro);
  if (r.status === "captcha") pausar(3, r.erro || "CAPTCHA no hub");
  else if (r.status === "sem_login") pausar(6, r.erro || "cookie do ML vencido");
  log(r.ok ? "info" : "error", `Mais vendidos ${cat}: ${r.itens.length} produtos em ${Math.round(r.ms / 1000)}s (${r.chamadas} chamadas, ${r.status})${r.erro ? ` · ${r.erro}` : ""}`);
  return r;
}

const PIC = /^\d+-ML[A-Z]\d+_\d{6}$/;
const picUrl = (id: string) => `https://http2.mlstatic.com/D_NQ_NP_2X_${id}-F.jpg`;

/** Lê a galeria (todas as fotos) da página do produto: catálogo /p/MLB... ou anúncio produto.mercadolivre. */
export function parseGaleria(html: string): string[] {
  // 1) o array "pictures" do estado da página (o primeiro com fotos é a galeria principal)
  for (const m of html.matchAll(/"pictures"\s*:\s*\[(.{0,6000}?)\]/g)) {
    const ids = [...m[1].matchAll(/"id"\s*:\s*"([^"]+)"/g)].map((x) => x[1]).filter((x) => PIC.test(x));
    if (ids.length) return [...new Set(ids)].slice(0, 12);
  }
  // 2) reserva: as imagens grandes da galeria no HTML
  const ids = [...html.matchAll(/D_NQ_NP_(?:2X_)?(\d+-ML[A-Z]\d+_\d{6})-[OF]\./g)].map((x) => x[1]);
  return [...new Set(ids)].slice(0, 12);
}

export async function buscarGaleria(item: { id: string; catalogo: string | null }): Promise<{ status: string; fotos: string[]; http: number; url: string }> {
  const url = item.catalogo ? `${BASE}/p/${item.catalogo}?pdp_filters=item_id%3A${item.id}` : `https://produto.mercadolivre.com.br/${item.id.replace(/^MLB/, "MLB-")}`;
  // com o cookie da sessão: sem ele, o IP da Railway cai direto na verificação de conta do ML
  const r = await fetch(url, { headers: headers(getSettings().meliCookie, { accept: "text/html" }), signal: AbortSignal.timeout(20000) });
  const html = await r.text();
  if (isCaptcha(r.status, html) || /\/gz\/account-verification|captcha/i.test(r.url)) return { status: "captcha", fotos: [], http: r.status, url: r.url };
  if (!r.ok) return { status: "erro", fotos: [], http: r.status, url: r.url };
  const fotos = parseGaleria(html).map(picUrl);
  return { status: fotos.length ? "ok" : "vazio", fotos, http: r.status, url: r.url };
}

/**
 * Pela API oficial (quando autorizada). Só o catálogo (/products/MLB...) devolve as fotos para um app
 * de terceiro; /items, /items/bulk e /user-products de outros vendedores dão 403 (testado em 06/dez).
 * Anúncio sem catálogo fica só com a capa da lista.
 */
async function galeriasPelaApi(): Promise<boolean> {
  const d = db();
  // uma vez: devolve as tentativas gastas no /items/bulk, que não traz foto de outros vendedores
  if (!getState("mvGalTriesResetV1")) {
    d.prepare("UPDATE mv_items SET gal_tries = 0 WHERE catalogo IS NOT NULL").run();
    setState("mvGalTriesResetV1", "1");
  }
  const rows = d
    .prepare(
      `SELECT cat, id, catalogo FROM mv_items m
       WHERE catalogo IS NOT NULL AND gal_tries < 3 AND last_seen >= datetime('now','-2 days')
         AND NOT EXISTS (SELECT 1 FROM grade_photos g WHERE g.pkey = m.id)
       ORDER BY gal_tries, pos LIMIT 5`,
    )
    .all() as { cat: string; id: string; catalogo: string }[];
  if (!rows.length) return false;
  const t0 = Date.now();
  const inc = d.prepare("UPDATE mv_items SET gal_tries = gal_tries + 1 WHERE cat = ? AND id = ?");
  let feitos = 0;
  const erros: string[] = [];
  for (const r of rows) {
    inc.run(r.cat, r.id);
    try {
      const f = await fotosCatalogo(r.catalogo);
      if (f.length) (saveGallery(normKey(r.id), f), feitos++);
      else erros.push(`${r.catalogo} sem fotos`);
    } catch (e) {
      erros.push((e as Error).message.slice(0, 120));
    }
  }
  registrar(rows[0].cat, "galeria", erros.length && !feitos ? "erro" : "ok", rows.length, feitos, Date.now() - t0, erros.length ? erros.join(" | ").slice(0, 300) : undefined);
  return true;
}

/** Uma galeria por vez: o próximo produto da lista ainda sem fotos guardadas. */
async function proximaGaleria() {
  if (mlStatus().autorizado) return galeriasPelaApi();
  const row = db()
    .prepare(
      `SELECT cat, id, catalogo FROM mv_items m
       WHERE gal_tries < 3 AND last_seen >= datetime('now','-2 days')
         AND NOT EXISTS (SELECT 1 FROM grade_photos g WHERE g.pkey = m.id)
       ORDER BY gal_tries, pos LIMIT 1`,
    )
    .get() as { cat: string; id: string; catalogo: string | null } | undefined;
  if (!row) return false;
  const t0 = Date.now();
  db().prepare("UPDATE mv_items SET gal_tries = gal_tries + 1 WHERE cat = ? AND id = ?").run(row.cat, row.id);
  const g = await buscarGaleria(row);
  if (g.fotos.length) saveGallery(normKey(row.id), g.fotos);
  if (g.status !== "ok") registrar(row.cat, "galeria", g.status, 1, 0, Date.now() - t0, `${row.id}: HTTP ${g.http} ${g.url.slice(0, 120)}`);
  if (g.status === "captcha") pausar(2, `CAPTCHA na página do produto ${row.id}`);
  return true;
}

function horaLocal(): number {
  const tz = getSettings().timezone || "America/Sao_Paulo";
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: tz }).format(new Date()));
}

/** Contador de galerias feitas na última hora (teto para não chamar atenção). */
function galeriasUltimaHora(): number {
  return (db().prepare("SELECT COUNT(DISTINCT pkey) n FROM grade_photos WHERE created_at >= datetime('now','-1 hour')").get() as { n: number }).n;
}

export const MV = {
  /** Arthur, 08/dez: Mais vendidos quase não muda no dia → lista 2x por dia (~5h e ~14h) */
  intervaloListaH: 9,
  /** subcategorias e Ganhos extras: junto, 2x por dia */
  intervaloFontesH: 9,
  janela: [5, 22] as const,
  /** uma página de produto a cada 25s, no máximo 120 por hora */
  galeriaSeg: 25,
  galeriaPorHora: 120,
  /** pela API oficial não há CAPTCHA: 5 por rodada de 25s */
  galeriaPorHoraApi: 600,
};

let rodando = false;
async function tick() {
  if (sistemaPausado()) return;
  if (rodando || !mvLigado() || !getSettings().meliCookie) return;
  // pausa (CAPTCHA) barra o hub e as páginas; a API oficial não sofre CAPTCHA e segue
  if (mvPausa()) {
    if (!mlStatus().autorizado) return;
    rodando = true;
    try {
      await galeriasPelaApi();
    } catch (e) {
      log("warn", `Galerias pela API do ML: ${(e as Error).message}`);
    } finally {
      rodando = false;
    }
    return;
  }
  rodando = true;
  try {
    const h = horaLocal();
    if (h >= MV.janela[0] && h <= MV.janela[1]) {
      for (const cat of mvCategorias()) {
        const last = db().prepare("SELECT at FROM mv_runs WHERE cat = ? AND kind = 'lista' AND status = 'ok' ORDER BY id DESC LIMIT 1").get(cat) as { at: string } | undefined;
        const idade = last ? (Date.now() - Date.parse(last.at.replace(" ", "T") + "Z")) / 3600e3 : 99;
        if (idade >= (cat === mvCategorias()[0] ? MV.intervaloListaH : MV.intervaloFontesH)) {
          await coletarCategoria(cat);
          if (mvPausa()) return;
        }
      }
    }
    if (galeriasUltimaHora() < (mlStatus().autorizado ? MV.galeriaPorHoraApi : MV.galeriaPorHora)) await proximaGaleria();
    await import("./mvgrade.ts").then((m) => m.gradeDiariaTick());
  } catch (e) {
    log("warn", `Mineração Mais vendidos: ${(e as Error).message}`);
  } finally {
    rodando = false;
  }
}

/** Coleta todas as fontes em sequência, em segundo plano (para o botão "coletar tudo"). */
export function coletarTodasAgora(): boolean {
  if (rodando) return false;
  rodando = true;
  (async () => {
    try {
      // pedido à mão: limpa a pausa antiga (ex.: CAPTCHA das páginas de produto, que o hub não sofre)
      setState("mvPausaAte", "");
      for (const cat of mvCategorias()) {
        await coletarCategoria(cat);
        if (mvPausa()) break;
      }
    } catch (e) {
      log("warn", `Coleta de todas as fontes: ${(e as Error).message}`);
    } finally {
      rodando = false;
    }
  })();
  return true;
}

/** Todos os produtos atuais (vistos nas últimas 8h) de todas as fontes, sem repetir, com a lista de fontes. */
export function mvTodos() {
  const rows = db()
    .prepare(
      `SELECT m.*, (SELECT COUNT(*) FROM grade_photos g WHERE g.pkey = m.id) fotos FROM mv_items m
       WHERE last_seen >= datetime('now','-8 hours') ORDER BY pos`,
    )
    .all() as (HubItem & { cat: string; fotos: number; first_seen: string })[];
  const by = new Map<string, HubItem & { fontes: string[]; fotos: number; first_seen: string }>();
  for (const r of rows) {
    const x = by.get(r.id);
    if (x) {
      x.fontes.push(r.cat);
      if (r.cat === "MLB1384") x.pos = r.pos; // posição que vale é a da lista geral de Bebês
      if (r.first_seen < x.first_seen) x.first_seen = r.first_seen;
      if (r.aval != null) x.aval = r.aval;
    } else by.set(r.id, { ...r, pos: r.cat === "MLB1384" ? r.pos : 9999, fontes: [r.cat] });
  }
  return [...by.values()];
}

/** Liga o relógio da mineração (uma vez por processo). */
export function startMaisVendidos() {
  const g = globalThis as { __mvTimer?: NodeJS.Timeout };
  if (g.__mvTimer) return;
  setTimeout(tick, 60e3);
  g.__mvTimer = setInterval(tick, MV.galeriaSeg * 1000);
}

/** Resumo para a tela/rota: últimas rodadas, contagens e pausa. */
export function mvStatus() {
  const d = db();
  const cats = mvCategorias().map((cat) => {
    const c = d
      .prepare(
        `SELECT COUNT(*) total,
           SUM(last_seen >= datetime('now','-3 hours')) atuais,
           SUM(de IS NOT NULL AND last_seen >= datetime('now','-3 hours')) com_de,
           SUM(ganhos IS NOT NULL AND last_seen >= datetime('now','-3 hours')) com_ganhos,
           SUM(EXISTS (SELECT 1 FROM grade_photos g WHERE g.pkey = mv_items.id)) com_galeria,
           SUM(first_seen >= datetime('now','-1 day')) novos_24h
         FROM mv_items WHERE cat = ?`,
      )
      .get(cat);
    return { cat, ...(c as object) };
  });
  const runs = d.prepare("SELECT * FROM mv_runs ORDER BY id DESC LIMIT 30").all();
  return { ligado: mvLigado(), pausa: mvPausa(), apiMl: mlStatus(), categorias: cats, galeriasUltimaHora: galeriasUltimaHora(), config: MV, runs };
}

/** Itens atuais de uma categoria (vistos na última coleta), com a galeria guardada. */
export function mvItens(cat: string, limite = 1000) {
  return db()
    .prepare(
      `SELECT m.*, (SELECT json_group_array(url) FROM (SELECT url FROM grade_photos g WHERE g.pkey = m.id ORDER BY pos, id)) galeria
       FROM mv_items m WHERE cat = ? AND last_seen >= datetime('now','-3 hours') ORDER BY pos LIMIT ?`,
    )
    .all(cat, limite)
    .map((r) => ({ ...(r as object), galeria: JSON.parse(String((r as { galeria: string }).galeria || "[]")) }));
}

/** Token curto (15 min) da ponte /api/mv-ponte: leva listas do Chrome para o painel e devolve a de hoje. */
export function novoTokenPonte() {
  const t = randomBytes(18).toString("base64url");
  setState("mvPonte", JSON.stringify({ t, ate: Date.now() + 15 * 60e3 }));
  return t;
}

