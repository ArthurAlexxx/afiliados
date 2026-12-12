/**
 * Grade diária automática dos Mais vendidos (Arthur, 06/dez):
 * "sempre rodar todas as categorias do nicho, separando alguns produtos, tentando não repetir tanto,
 *  mas os que mais vendem devem aparecer no grupo, mais chances de serem vendidos".
 *
 * - Fonte: tudo que a mineração viu nas últimas horas (Mais vendidos de Bebês + Ganhos extras), sem repetir.
 * - Só com De/Por e sem fórmula infantil.
 * - Agente do nicho (nichofiltro.ts): o Claude confere se cada produto é mesmo do nicho do grupo antes de entrar.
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
import { encurtarFila } from "./nomescurtos.ts";
import { FORMULA_INFANTIL, limparFilaForaDoNicho, nichoDoGrupo, verificarNicho } from "./nichofiltro.ts";
import { categoriaDo, chaveProduto, ehFraldaLenco, escolher, tipoProduto, estrategia, estrategiaLigada, intercalar, NOME_CAT, nota, pctDe, type Candidato, type CatId, type FonteId } from "./estrategia.ts";

export const MVG = { porHora: 20, top: 50 };
const FORMULA = FORMULA_INFANTIL;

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
        body: JSON.stringify({ urls: lote, tag: s.meliTag || process.env.MELI_TAG || "alexarthur20231126113536" }),
        signal: AbortSignal.timeout(20000),
      });
      const j = (await r.json().catch(() => null)) as unknown;
      // resposta: { urls: [{ origin_url, short_url, text, ... }] }. Usa short_url (o "text" traz outros meli.la, ex.: o perfil social)
      const norm = (v: string) => { try { return decodeURIComponent(v).replace(/\/$/, ""); } catch { return v.replace(/\/$/, ""); } };
      const lista = ((j as { urls?: unknown[] } | null)?.urls || []) as { origin_url?: string; short_url?: string }[];
      for (const x of lista) {
        if (!x?.short_url || !/^https?:\/\/meli\.la\/[A-Za-z0-9_-]+$/.test(x.short_url) || !x.origin_url) continue;
        const orig = lote.find((u) => u === x.origin_url || norm(u) === norm(x.origin_url!));
        if (orig) out.set(orig, x.short_url);
      }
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

export type MontagemGrade = {
  day: string;
  jid: string;
  candidatos: number;
  escolhidos: number;
  top: number;
  semLink: number;
  foraDoNicho: number;
  amostraFora?: { titulo: string | null; motivo: string }[];
  resultado?: unknown;
  amostra?: unknown;
};

/** Monta a grade do dia do grupo a partir da mineração. simular=true não grava nem gera links. */
export async function montarGradeMaisVendidos(jid: string, opts: { day?: string; simular?: boolean; porHora?: number; refazer?: boolean } = {}): Promise<MontagemGrade> {
  if (estrategiaLigada()) return montarGradeNota(jid, opts);
  const day = opts.day || todayTz();
  // refazer: tira da fila o que esta rotina pôs hoje e ainda não saiu
  if (opts.refazer && !opts.simular)
    db().prepare("DELETE FROM grade WHERE day = ? AND jid = ? AND status IN ('queued','extra') AND (source LIKE 'Mais vendidos%' OR source = 'Ganhos extras' OR source LIKE 'Ofertas%')").run(day, jid);
  const w = await groupWindow(jid, day);
  const horas = Math.max(1, (w.end.getTime() - Math.max(w.start.getTime(), Date.now())) / 3600e3);
  const meta = Math.round(horas * (opts.porHora || mvgPorHora()));

  const comPreco = mvTodos().filter((i) => i.de && i.por && i.de > i.por && !FORMULA.test(i.titulo || ""));
  // agente do nicho: só entra o que é mesmo do nicho do grupo
  const nicho = nichoDoGrupo(jid);
  const vered = nicho ? await verificarNicho(nicho, comPreco.map((i) => ({ key: i.id, titulo: i.titulo || "", categoria: sub(i.fontes) }))) : null;
  const todos = vered ? comPreco.filter((i) => vered.get(i.id)?.ok !== false && !vered.get(i.id)?.duvida) : comPreco;
  const fora = vered ? comPreco.filter((i) => vered.get(i.id)?.ok === false || vered.get(i.id)?.duvida) : [];
  // enviados nas últimas 20h (top pode repetir de um dia para o outro, mas não no mesmo dia)
  const hoje = new Set((db().prepare("SELECT pkey FROM grade WHERE jid = ? AND status IN ('sent','queued') AND (sent_at >= datetime('now','-20 hours') OR day = ?)").all(jid, day) as { pkey: string }[]).map((r) => r.pkey));
  const ehTop = (i: (typeof todos)[number]) => i.fontes.includes("MLB1384") && i.pos <= MVG.top;
  const top = todos.filter((i) => ehTop(i) && !hoje.has(i.id)).sort((a, b) => a.pos - b.pos);
  // Ofertas do dia (página do ML, lida pelo app do PC): o coração do grupo, entram antes do resto, maior desconto primeiro
  const ehOferta = (i: (typeof todos)[number]) => i.fontes.includes("OFERTAS");
  const ofertas = todos.filter((i) => ehOferta(i) && !ehTop(i)).sort((a, b) => b.de! / b.por! - a.de! / a.por!);
  const resto = todos.filter((i) => !ehTop(i) && !ehOferta(i));
  // resto: maior comissão e desconto primeiro, intercalando subcategorias
  const porSub = new Map<string, typeof resto>();
  for (const i of resto.sort((a, b) => (b.ganhos || 0) - (a.ganhos || 0) || b.de! / b.por! - a.de! / a.por!)) {
    const k = sub(i.fontes);
    porSub.set(k, [...(porSub.get(k) || []), i]);
  }
  const filas = [...porSub.values()].sort((a, b) => b.length - a.length);
  const restoOrdenado: typeof resto = [...ofertas];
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

  const base: MontagemGrade = {
    day,
    jid,
    candidatos: todos.length,
    escolhidos: Math.min(meta, escolhidos.length),
    top: top.length,
    semLink: 0,
    foraDoNicho: fora.length,
    amostraFora: fora.slice(0, 20).map((i) => ({ titulo: i.titulo, motivo: vered?.get(i.id)?.motivo || "" })),
  };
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
      source: ehTop(i) ? `Mais vendidos #${i.pos}` : ehOferta(i) ? "Ofertas do dia" : i.fontes.every((f) => f === "OFERTAS+HUB") ? "Ofertas (hub)" : i.fontes.every((f) => f.endsWith("+EXTRA")) ? "Ganhos extras" : "Mais vendidos",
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
  await encurtarFila(jid, day).catch((e) => log("warn", `Nomes curtos: ${(e as Error).message}`));
  log("info", `Grade dos Mais vendidos de ${day}: ${resultado.added} posts (${top.length} top vendidos, ${base.semLink} sem link, ${fora.length} fora do nicho)`);
  return { ...base, resultado };
}

// ───────────────────────── grade pela nota (estrategia.ts) ─────────────────────────

const FOTO = (f: string | null) => (f ? `https://http2.mlstatic.com/D_NQ_NP_2X_${f}-F.jpg` : null);
const ROTULO: Record<FonteId, string> = { ofertas: "Ofertas do dia", vendidos: "Mais vendidos", extra: "Ganhos extras", hub: "Ofertas (hub)" };

type CandMv = Candidato & { nota: number; catalogo: string | null; foto: string | null; sub: string; caro: boolean; aval: number | null };

function fonteDo(i: { fontes: string[]; pos: number; ganhos: number | null }): FonteId {
  if (i.fontes.includes("OFERTAS")) return "ofertas";
  if (i.pos < 9999) return "vendidos"; // está na lista dos Mais vendidos de Bebês
  if (i.ganhos && i.fontes.some((f) => f.endsWith("+EXTRA"))) return "extra";
  if (i.fontes.includes("OFERTAS+HUB")) return "hub";
  return "vendidos";
}

/** Histórico de envio no grupo: quantas vezes saiu em 7 dias, o último preço e se saiu hoje. */
function historico(jid: string, day: string, dias: number) {
  const rows = db()
    .prepare(
      `SELECT pkey, COUNT(*) n, MAX(sent_at) ult, (SELECT por FROM grade g2 WHERE g2.jid = g.jid AND g2.pkey = g.pkey AND g2.status = 'sent' ORDER BY sent_at DESC LIMIT 1) por
       FROM grade g WHERE jid = ? AND status = 'sent' AND sent_at >= datetime('now', ?) GROUP BY pkey`,
    )
    .all(jid, `-${Math.max(dias, 7) * 24} hours`) as { pkey: string; n: number; ult: string; por: number | null }[];
  const hoje = new Set((db().prepare("SELECT pkey FROM grade WHERE jid = ? AND day = ? AND status IN ('queued','sent','sending')").all(jid, day) as { pkey: string }[]).map((r) => r.pkey));
  return { porKey: new Map(rows.map((r) => [r.pkey, r])), hoje };
}

/**
 * Pode voltar? Arthur, 08/dez: só não repete no mesmo dia; no dia seguinte pode
 * (produto que vende, com boa comissão e bom desconto tem que ser postado).
 */
function podeRepetir(c: { id: string }, h: ReturnType<typeof historico>) {
  return !h.hoje.has(c.id);
}

/** Candidatos de hoje com nota (filtros da estratégia + agente do nicho), sem os que não podem repetir. */
async function candidatosNota(jid: string, day: string) {
  const e = estrategia("bebe", day);
  const h = historico(jid, day, e.repeatDias);
  let comCupom = new Set<string>();
  try {
    comCupom = new Set(
      (db().prepare("SELECT id FROM ofertas_dia WHERE cupom IS NOT NULL AND cupom != '' AND last_seen >= datetime('now','-8 hours')").all() as { id: string }[]).map((r) => r.id),
    );
  } catch {
    /* tabela das ofertas ainda não criada */
  }
  const dia = Date.now() - 24 * 3600e3;
  const base = mvTodos()
    // sem foto não entra (Arthur, 08/dez: post saiu só com texto)
    .filter((i) => i.de && i.por && i.de > i.por && !!i.foto && !FORMULA.test(i.titulo || ""))
    .map((i) => {
      const fonte = fonteDo(i);
      const s = sub(i.fontes);
      const c: CandMv = {
        id: i.id,
        titulo: i.titulo || "",
        de: i.de!,
        por: i.por!,
        pos: i.pos,
        ganhos: i.ganhos,
        fonte,
        cat: categoriaDo(i.titulo || "", s === "Bebês" ? null : s),
        cupom: comCupom.has(i.id),
        novo: Date.parse(i.first_seen.replace(" ", "T") + "Z") >= dia,
        nota: 0,
        catalogo: i.catalogo,
        foto: i.foto,
        sub: s,
        aval: i.aval ?? null,
        caro: i.por! > e.caro,
      };
      c.nota = nota(c, e);
      return c;
    })
    .filter(
      (c) =>
        c.por >= e.precoMin &&
        // Arthur, 08/dez: Ofertas do dia aceita qualquer desconto; Mais vendidos só a partir de 10%
        (e.qualquerDesconto.includes(c.fonte) ? pctDe(c) >= (c.fonte === "vendidos" ? (e.minPctVendidos ?? 1) : 1) : pctDe(c) >= (c.pos <= MVG.top ? e.minPctTop : e.minPct)) &&
        // nota de avaliação no ML: só barra quando a coleta trouxe a nota
        (c.aval == null || c.aval >= (e.avalMin ?? 0)) &&
        podeRepetir(c, h),
    );
  const nicho = nichoDoGrupo(jid);
  const vered = nicho ? await verificarNicho(nicho, base.map((i) => ({ key: i.id, titulo: i.titulo, categoria: i.sub }))) : null;
  const nicho2 = vered ? base.filter((i) => vered.get(i.id)?.ok !== false && !vered.get(i.id)?.duvida) : base;
  // mesmo produto em outra cor/tamanho: fica só a variação de melhor nota, e nada do que já está no dia
  // (nem o que foi tirado hoje à mão, pelo agente do nicho ou pela checagem de preço)
  const vistas = new Set(
    (db().prepare("SELECT title FROM grade WHERE jid = ? AND day = ? AND (status IN ('queued','sent','sending') OR (status = 'removed' AND COALESCE(error, '') NOT LIKE 'Trocado%'))").all(jid, day) as { title: string }[]).map((r) => chaveProduto(r.title)),
  );
  const dentro = [...nicho2]
    .sort((a, b) => b.nota - a.nota)
    .filter((c) => {
      const k = chaveProduto(c.titulo);
      if (!k || vistas.has(k)) return false;
      vistas.add(k);
      return true;
    });
  return { e, dentro, fora: base.length - nicho2.length };
}

const paraGrade = (c: CandMv, link: string): GradeInput => ({
  key: c.id,
  title: c.titulo,
  category: NOME_CAT[c.cat],
  source: c.fonte === "vendidos" && c.pos <= MVG.top ? `Mais vendidos #${c.pos}` : ROTULO[c.fonte],
  de: c.de,
  por: c.por,
  link,
  image: FOTO(c.foto),
  ganhos: c.ganhos,
  score: c.nota,
});

/** O que já está no dia (saiu ou na fila), para as cotas contarem junto. */
function jaNoDia(jid: string, day: string) {
  const e = estrategia("bebe", day);
  return (db().prepare("SELECT title, category, source, por FROM grade WHERE jid = ? AND day = ? AND status IN ('queued','sent','sending')").all(jid, day) as {
    title: string;
    category: string | null;
    source: string | null;
    por: number | null;
  }[]).map((r) => {
    const cat = (Object.entries(NOME_CAT).find(([, v]) => v === r.category)?.[0] as CatId | undefined) || categoriaDo(r.title, r.category);
    const s = r.source || "";
    const fonte: FonteId = /^Ofertas do dia/.test(s) ? "ofertas" : /hub/i.test(s) ? "hub" : /Ganhos/.test(s) ? "extra" : "vendidos";
    return { cat, fonte, caro: (r.por || 0) > e.caro, tipo: tipoProduto(r.title), fralda: ehFraldaLenco(r.title) && cat === "higiene" };
  });
}

/**
 * Grade do dia pela nota: ~150 posts (teto do dia), cotas por categoria e fonte, intercalando categorias.
 * refazer (e a montagem automática da manhã) tira da fila tudo o que ainda não saiu hoje, de qualquer fonte.
 */
export async function montarGradeNota(jid: string, opts: { day?: string; simular?: boolean; refazer?: boolean } = {}): Promise<MontagemGrade> {
  const day = opts.day || todayTz();
  if (opts.refazer && !opts.simular) db().prepare("DELETE FROM grade WHERE day = ? AND jid = ? AND status IN ('queued','extra')").run(day, jid);
  const { e, dentro, fora } = await candidatosNota(jid, day);
  const w = await groupWindow(jid, day);
  const total = w.end.getTime() - w.start.getTime();
  const resta = Math.max(0, w.end.getTime() - Math.max(w.start.getTime(), Date.now()));
  const ja = jaNoDia(jid, day);
  // refazer no meio do dia (Arthur pediu): completa o teto do dia no que resta da janela
  const meta = Math.max(0, opts.refazer ? e.porDia - ja.length : Math.min(e.porDia - ja.length, Math.round((e.porDia * resta) / Math.max(total, 1))));
  const escolhidos = intercalar(escolher(dentro, Math.round(meta * 1.15), e, ja));

  const conta = <K extends string>(xs: K[]) => xs.reduce((m, k) => ({ ...m, [k]: (m[k] || 0) + 1 }), {} as Record<string, number>);
  const base: MontagemGrade = {
    day,
    jid,
    candidatos: dentro.length,
    escolhidos: Math.min(meta, escolhidos.length),
    top: escolhidos.filter((c) => c.pos <= MVG.top).length,
    semLink: 0,
    foraDoNicho: fora,
  };
  const mix = {
    meta,
    porCategoria: conta(escolhidos.slice(0, meta).map((c) => NOME_CAT[c.cat])),
    porFonte: conta(escolhidos.slice(0, meta).map((c) => ROTULO[c.fonte])),
    candidatosPorCategoria: conta(dentro.map((c) => NOME_CAT[c.cat])),
    candidatosPorFonte: conta(dentro.map((c) => ROTULO[c.fonte])),
    notaMediana: escolhidos.length ? escolhidos.map((c) => c.nota).sort((a, b) => a - b)[escolhidos.length >> 1] : null,
  };
  if (opts.simular)
    return {
      ...base,
      resultado: mix,
      amostra: escolhidos.slice(0, meta).map((c) => ({
        id: c.id,
        catalogo: c.catalogo,
        foto: FOTO(c.foto),
        url: urlDo(c),
        nota: c.nota,
        cat: NOME_CAT[c.cat],
        fonte: ROTULO[c.fonte],
        pos: c.pos,
        de: c.de,
        por: c.por,
        pct: pctDe(c),
        ganhos: c.ganhos,
        cupom: c.cupom,
        titulo: c.titulo,
      })),
    };

  const links = await linksEmLote(escolhidos.map(urlDo));
  const itens: GradeInput[] = [];
  for (const c of escolhidos) {
    const link = links.get(urlDo(c));
    if (!link) {
      base.semLink++;
      continue;
    }
    itens.push(paraGrade(c, link));
    if (itens.length >= meta) break;
  }
  const resultado = await importGrade(jid, itens, { day, replace: false, repeatOk: new Set(itens.map((i) => i.key!)), cap: e.porDia });
  setState(`mvgFeita:${jid}:${day}`, new Date().toISOString());
  log("info", `Grade pela nota de ${day}: ${resultado.added} posts (meta ${meta}; ${JSON.stringify(mix.porFonte)}; ${base.semLink} sem link, ${fora} fora do nicho)`);
  return { ...base, resultado: { ...resultado, mix } };
}

/**
 * Ofertas do dia que chegam durante o dia (estratégia ligada): entram se couber no teto; se não couber,
 * trocam de lugar com os posts de nota mais baixa que ainda vão sair (daqui a 20 min ou mais).
 */
export async function ofertasNovasNaGrade(jid: string, day = todayTz()) {
  const { e, dentro } = await candidatosNota(jid, day);
  // tipo de produto: no máximo maxPorTipo no dia (contando o que já está na grade)
  const nTipo: Record<string, number> = {};
  for (const r of db().prepare("SELECT title FROM grade WHERE day = ? AND jid = ? AND status IN ('queued','sent','sending')").all(day, jid) as { title: string }[]) {
    const t = tipoProduto(r.title);
    if (t) nTipo[t] = (nTipo[t] || 0) + 1;
  }
  const novas = dentro
    .filter((c) => c.fonte === "ofertas")
    .sort((a, b) => b.nota - a.nota)
    .filter((c) => {
      const t = tipoProduto(c.titulo);
      if (t && (nTipo[t] || 0) >= (e.maxPorTipo ?? 2)) return false;
      if (t) nTipo[t] = (nTipo[t] || 0) + 1;
      return true;
    })
    .slice(0, 20);
  if (!novas.length) return { added: 0, trocados: 0 };
  const ja = (db().prepare("SELECT COUNT(*) n FROM grade WHERE day = ? AND jid = ? AND status IN ('queued','sent','sending')").get(day, jid) as { n: number }).n;
  let cabe = Math.max(0, e.porDia - ja);
  let trocados = 0;
  if (cabe < novas.length) {
    const limite = new Date(Date.now() + 20 * 60e3).toISOString();
    const piores = db()
      .prepare(
        `SELECT id, COALESCE(score, 0) score FROM grade WHERE day = ? AND jid = ? AND status = 'queued' AND slot_at > ?
           AND COALESCE(source, '') NOT LIKE 'Ofertas do dia%' ORDER BY COALESCE(score, 0) LIMIT ?`,
      )
      .all(day, jid, limite, novas.length - cabe) as { id: number; score: number }[];
    const tira = db().prepare("UPDATE grade SET status = 'removed', error = 'Trocado por uma oferta do dia mais nova' WHERE id = ?");
    for (const p of piores) {
      const melhor = novas[cabe];
      if (!melhor || melhor.nota <= p.score) break;
      tira.run(p.id);
      cabe++;
      trocados++;
    }
  }
  const lista = novas.slice(0, cabe);
  if (!lista.length) return { added: 0, trocados };
  const links = await linksEmLote(lista.map(urlDo));
  const itens = lista.filter((c) => links.get(urlDo(c))).map((c) => paraGrade(c, links.get(urlDo(c))!));
  const r = await importGrade(jid, itens, { day, replace: false, repeatOk: new Set(itens.map((i) => i.key!)), cap: e.porDia });
  if (r.added) await encurtarFila(jid, day).catch((e) => log("warn", `Nomes curtos: ${(e as Error).message}`));
  if (r.added) log("info", `Ofertas do dia: ${r.added} novas na grade (${trocados} posts de nota mais baixa trocados)`);
  return { added: r.added, trocados };
}

/** Rotina: depois da coleta da manhã (6h em diante), monta a grade do dia de cada grupo de bebê, uma vez. */
export async function gradeDiariaTick() {
  if (!mvgLigado()) return;
  const day = todayTz();
  const grupos = db().prepare("SELECT jid FROM groups WHERE role = 'baby'").all() as { jid: string }[];
  // fila montada antes do agente do nicho existir: passa o agente nela uma vez no dia (a qualquer hora)
  for (const g of grupos) {
    // página do produto (frete, parcelas, loja) dos posts das próximas 3h: o robô da VPS lê devagar
    if (getState(`mvgFeita:${g.jid}:${day}`)) {
      try {
        const { pedirProximos } = await import("./detalhes.ts");
        pedirProximos(g.jid, day, 3);
      } catch {
        /* tabela ainda não criada */
      }
    }
    // agente de fotos: escolhe a melhor foto do anúncio para os posts das próximas 6h (cada produto uma vez).
    // Desligado até o Arthur aprovar os exemplos (liga com POST /api/fotos-dia {action:"agente-ligar"}).
    if (getState(`mvgFeita:${g.jid}:${day}`) && getState("fotoAgenteLigado") === "1") {
      const { escolherFotosDaFila } = await import("./fotoagente.ts");
      await escolherFotosDaFila(g.jid, day, { horas: 6, limite: 8 }).catch((e) => log("warn", `Agente de fotos: ${(e as Error).message}`));
    }
    // nome curto do que entrou na fila por outro caminho (só o que ainda não tem; cada produto uma vez)
    if (getState(`mvgFeita:${g.jid}:${day}`)) await encurtarFila(g.jid, day).catch(() => {});
    if (getState(`mvgFeita:${g.jid}:${day}`) && !getState(`nichoLimpo3:${g.jid}:${day}`)) {
      setState(`nichoLimpo3:${g.jid}:${day}`, new Date().toISOString());
      await limparFilaForaDoNicho(g.jid, day, { aplicar: true }).catch((e) => log("error", `Agente do nicho na fila: ${(e as Error).message}`));
    }
  }
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: getSettings().timezone || "America/Sao_Paulo" }).format(new Date()));
  if (h < 6 || h > 20) return;
  // a coleta de hoje precisa ter rodado (lista de Bebês depois das 5h locais)
  const ok = db().prepare("SELECT 1 FROM mv_runs WHERE cat = 'MLB1384' AND kind = 'lista' AND status = 'ok' AND at >= datetime('now','-10 hours') LIMIT 1").get();
  if (!ok) return;
  // estratégia: espera a leitura das Ofertas do dia da manhã (robô da VPS); depois das 8h monta com o que tiver
  if (estrategiaLigada() && h < 8) {
    let of: unknown = null;
    try {
      of = db().prepare("SELECT 1 FROM ofertas_runs WHERE fonte = 'pagina' AND cat = 'MLB1384' AND status = 'ok' AND at >= datetime('now','-2 hours') LIMIT 1").get();
    } catch {
      /* tabela das ofertas ainda não criada */
    }
    if (!of) return;
  }
  for (const g of grupos) {
    if (getState(`mvgFeita:${g.jid}:${day}`)) continue;
    try {
      await montarGradeMaisVendidos(g.jid, { day, refazer: estrategiaLigada() });
      setState(`nichoLimpo3:${g.jid}:${day}`, new Date().toISOString()); // já montada com o agente
    } catch (e) {
      log("error", `Grade dos Mais vendidos: ${(e as Error).message}`);
      setState(`mvgFeita:${g.jid}:${day}`, "erro");
    }
  }
}
