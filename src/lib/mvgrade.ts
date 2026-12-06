/**
 * Grade diária automática dos Mais vendidos (Arthur, 06/dez):
 * "sempre rodar todas as categorias do nicho, separando alguns produtos, tentando não repetir tanto,
 *  mas os que mais vendem devem aparecer no grupo, mais chances de serem vendidos".
 *
 * - Fonte: tudo que a mineração viu nas últimas horas (Mais vendidos de Bebês + Ganhos extras), sem repetir.
 * - Só com De/Por e sem fórmula infantil.
 * - Top vendidos (posição ≤ TOP na lista de Bebês) entram todo dia, mesmo que tenham saído ontem.
 * - O resto não repete por repeatDays (regra da grade), ordenado por comissão e desconto e intercalando subcategorias.
 * - Links meli.la gerados em lote pelo Gerador de links da conta (cookie do painel).
 */
import { log } from "./db.ts";
import { generatorLink } from "./affiliate.ts";
import { hubSession, mvTodos, NOME_FONTE } from "./maisvendidos.ts";
import { groupWindow, importGrade, todayTz, type GradeInput } from "./grade.ts";
import { getSettings, getState, setState } from "./settings.ts";
import { db } from "./db.ts";
import { UA } from "./links.ts";

export const MVG = { porHora: 20, top: 50 };
const FORMULA = /f[óo]rmula|leite em p[óo]|aptamil|\bnan\b|milnutri|neston|nestogeno|enfamil/i;

export const mvgPorHora = () => Number(getState("mvgPorHora") || MVG.porHora);
export const mvgLigado = () => getState("mvgOff") !== "1";

function sub(fontes: string[]) {
  for (const f of fontes) {
    const c = f.split("+")[0];
    if (c !== "MLB1384" && NOME_FONTE[c]) return NOME_FONTE[c];
  }
  return "Bebês";
}

const urlDo = (i: { id: string; catalogo: string | null }) =>
  i.catalogo ? `https://www.mercadolivre.com.br/p/${i.catalogo}?pdp_filters=item_id%3A${i.id}` : `https://produto.mercadolivre.com.br/MLB-${i.id.replace(/^MLB/, "")}`;

/** Links meli.la em lote (20 por chamada, mapeando pela URL de origem); o que falhar vai um por um. */
export async function linksEmLote(urls: string[]): Promise<Map<string, string>> {
  const s = getSettings();
  const out = new Map<string, string>();
  if (!s.meliCookie) return out;
  const sess = await hubSession(s.meliCookie).catch(() => null);
  const endpoint = process.env.MELI_CREATE_LINK_URL || "https://www.mercadolivre.com.br/affiliate-program/api/v2/affiliates/createLink";
  for (let k = 0; k < urls.length; k += 20) {
    const lote = urls.slice(k, k + 20);
    try {
      const r = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          "user-agent": UA,
          origin: "https://www.mercadolivre.com.br",
          referer: "https://www.mercadolivre.com.br/afiliados/linkbuilder",
          cookie: s.meliCookie,
          ...(sess?.csrf || s.meliCsrf ? { "x-csrf-token": sess?.csrf || s.meliCsrf } : {}),
        },
        body: JSON.stringify({ urls: lote, tag: s.meliTag || undefined }),
        signal: AbortSignal.timeout(20000),
      });
      const j = (await r.json().catch(() => null)) as unknown;
      // procura objetos com a URL de origem e um link curto, em qualquer formato de resposta
      const walk = (x: unknown) => {
        if (Array.isArray(x)) return x.forEach(walk);
        if (!x || typeof x !== "object") return;
        const o = x as Record<string, unknown>;
        const vals = Object.values(o).filter((v) => typeof v === "string") as string[];
        // o link pode vir dentro de um texto de compartilhar ("Cole este texto no buscador… https://meli.la/xxx"): pega só a URL
        const short = vals.map((v) => v.match(/https?:\/\/(?:meli\.la|mercadolivre\.com(?:\.br)?\/sec)\/[A-Za-z0-9_-]+/)?.[0]).find(Boolean);
        const orig = lote.find((u) => vals.some((v) => v === u || v.replace(/\/$/, "") === u || decodeURIComponent(v) === decodeURIComponent(u)));
        if (short && orig) out.set(orig, short);
        Object.values(o).forEach((v) => typeof v === "object" && walk(v));
      };
      walk(j);
    } catch {
      /* cai no um por um */
    }
    for (const u of lote) {
      if (out.has(u)) continue;
      try {
        out.set(u, await generatorLink(u, s));
      } catch {
        /* sem link: o produto fica de fora */
      }
    }
    await new Promise((res) => setTimeout(res, 800));
  }
  return out;
}

export type MontagemGrade = { day: string; jid: string; candidatos: number; escolhidos: number; top: number; semLink: number; resultado?: unknown; amostra?: unknown };

/** Monta a grade do dia do grupo a partir da mineração. simular=true não grava nem gera links. */
export async function montarGradeMaisVendidos(jid: string, opts: { day?: string; simular?: boolean; porHora?: number; refazer?: boolean } = {}): Promise<MontagemGrade> {
  const day = opts.day || todayTz();
  // refazer: tira da fila o que esta rotina pôs hoje e ainda não saiu
  if (opts.refazer && !opts.simular)
    db().prepare("DELETE FROM grade WHERE day = ? AND jid = ? AND status IN ('queued','extra') AND (source LIKE 'Mais vendidos%' OR source = 'Ganhos extras')").run(day, jid);
  const w = await groupWindow(jid, day);
  const horas = Math.max(1, (w.end.getTime() - Math.max(w.start.getTime(), Date.now())) / 3600e3);
  const meta = Math.round(horas * (opts.porHora || mvgPorHora()));

  const todos = mvTodos().filter((i) => i.de && i.por && i.de > i.por && !FORMULA.test(i.titulo || ""));
  // enviados nas últimas 20h (top pode repetir de um dia para o outro, mas não no mesmo dia)
  const hoje = new Set((db().prepare("SELECT pkey FROM grade WHERE jid = ? AND status IN ('sent','queued') AND (sent_at >= datetime('now','-20 hours') OR day = ?)").all(jid, day) as { pkey: string }[]).map((r) => r.pkey));
  const ehTop = (i: (typeof todos)[number]) => i.fontes.includes("MLB1384") && i.pos <= MVG.top;
  const top = todos.filter((i) => ehTop(i) && !hoje.has(i.id)).sort((a, b) => a.pos - b.pos);
  const resto = todos.filter((i) => !ehTop(i));
  // resto: maior comissão e desconto primeiro, intercalando subcategorias
  const porSub = new Map<string, typeof resto>();
  for (const i of resto.sort((a, b) => (b.ganhos || 0) - (a.ganhos || 0) || b.de! / b.por! - a.de! / a.por!)) {
    const k = sub(i.fontes);
    porSub.set(k, [...(porSub.get(k) || []), i]);
  }
  const filas = [...porSub.values()].sort((a, b) => b.length - a.length);
  const restoOrdenado: typeof resto = [];
  while (filas.some((f) => f.length)) for (const f of filas) if (f.length) restoOrdenado.push(f.shift()!);
  // top espalhados: um a cada ~N posts, para os mais vendidos aparecerem ao longo do dia
  const lista: typeof todos = [];
  const passo = top.length ? Math.max(2, Math.floor(meta / top.length)) : 0;
  let t = 0;
  for (const i of restoOrdenado) {
    if (passo && lista.length % passo === 0 && t < top.length) lista.push(top[t++]);
    lista.push(i);
  }
  while (t < top.length) lista.push(top[t++]);
  const escolhidos = lista.slice(0, Math.round(meta * 1.4)); // folga: a grade tira os repetidos de dias anteriores

  const base: MontagemGrade = { day, jid, candidatos: todos.length, escolhidos: Math.min(meta, escolhidos.length), top: top.length, semLink: 0 };
  if (opts.simular)
    return { ...base, amostra: escolhidos.slice(0, 15).map((i) => ({ pos: i.pos, titulo: i.titulo, por: i.por, de: i.de, ganhos: i.ganhos, sub: sub(i.fontes), top: ehTop(i) })) };

  const urls = escolhidos.map(urlDo);
  const links = await linksEmLote(urls);
  const itens: GradeInput[] = [];
  for (const i of escolhidos) {
    const link = links.get(urlDo(i));
    if (!link) {
      base.semLink++;
      continue;
    }
    itens.push({
      key: i.id,
      title: i.titulo || "",
      category: sub(i.fontes),
      source: ehTop(i) ? `Mais vendidos #${i.pos}` : i.fontes.every((f) => f.endsWith("+EXTRA")) ? "Ganhos extras" : "Mais vendidos",
      de: i.de,
      por: i.por,
      link,
      image: i.foto ? `https://http2.mlstatic.com/D_NQ_NP_2X_${i.foto}-F.jpg` : null,
      ganhos: i.ganhos,
    });
    if (itens.length >= Math.round(meta * 1.2)) break;
  }
  // a grade agenda tudo o que recebe: corta na meta, já sem os que ela tiraria por repetição
  const recentes = new Set((db().prepare("SELECT pkey FROM grade WHERE jid = ? AND status = 'sent' AND sent_at >= datetime('now', ?)").all(jid, `-${3 * 24} hours`) as { pkey: string }[]).map((r) => r.pkey));
  const topIds = new Set(top.map((i) => i.id));
  const finais = itens.filter((i) => topIds.has(i.key!) || !recentes.has(i.key!)).slice(0, meta);
  const resultado = await importGrade(jid, finais, { day, replace: false, repeatOk: topIds });
  setState(`mvgFeita:${jid}:${day}`, new Date().toISOString());
  log("info", `Grade dos Mais vendidos de ${day}: ${resultado.added} posts (${top.length} top vendidos, ${base.semLink} sem link)`);
  return { ...base, resultado };
}

/** Rotina: depois da coleta da manhã (6h em diante), monta a grade do dia de cada grupo de bebê, uma vez. */
export async function gradeDiariaTick() {
  if (!mvgLigado()) return;
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: getSettings().timezone || "America/Sao_Paulo" }).format(new Date()));
  if (h < 6 || h > 20) return;
  const day = todayTz();
  // a coleta de hoje precisa ter rodado (lista de Bebês depois das 5h locais)
  const ok = db().prepare("SELECT 1 FROM mv_runs WHERE cat = 'MLB1384' AND kind = 'lista' AND status = 'ok' AND at >= datetime('now','-3 hours') LIMIT 1").get();
  if (!ok) return;
  const grupos = db().prepare("SELECT jid FROM groups WHERE role = 'baby'").all() as { jid: string }[];
  for (const g of grupos) {
    if (getState(`mvgFeita:${g.jid}:${day}`)) continue;
    try {
      await montarGradeMaisVendidos(g.jid, { day });
    } catch (e) {
      log("error", `Grade dos Mais vendidos: ${(e as Error).message}`);
      setState(`mvgFeita:${g.jid}:${day}`, "erro");
    }
  }
}
