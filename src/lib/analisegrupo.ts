/**
 * Análise grupo x anúncios x resultados (Arthur, 09/dez).
 *
 * Junta quatro fontes num período (dias no fuso de São Paulo):
 * - entradas e saídas do grupo (group_events, gravadas por membros.ts);
 * - o que nós mandamos no grupo (mensagens da Evolution, fromMe), para ver se as saídas vêm depois de rajadas;
 * - gasto, impressões, cliques e visualizações da landing de cada hora (API de Marketing do Meta);
 * - visitas e cliques no "entrar" das landings (lp_events).
 *
 * Tudo que depende de entradas/saídas só conta a partir do início da medição do grupo:
 * gasto de antes disso não entra no custo por entrada (não tinha como saber quem entrou).
 */
import { db } from "./db.ts";
import { Evolution } from "./evolution.ts";
import { getSettings } from "./settings.ts";
import { extractText } from "./pipeline.ts";
import { nossosGrupos } from "./membros.ts";

const H = 3600_000;
const SP_OFFSET = -3; // Brasil sem horário de verão desde 2019
const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v27.0"}`;

/** "2026-12-09 13:05:00" (UTC do SQLite) → ms */
const sqlMs = (s: string) => Date.parse(s.replace(" ", "T") + "Z");
/** ms → hora cheia em SP "2026-12-09 10" */
const horaSP = (ms: number) => new Date(ms + SP_OFFSET * H).toISOString().slice(0, 13).replace("T", " ");
const diaSP = (ms: number) => new Date(ms + SP_OFFSET * H).toISOString().slice(0, 10);
const hDoDia = (ms: number) => new Date(ms + SP_OFFSET * H).getUTCHours();
const diaSemana = (ms: number) => new Date(ms + SP_OFFSET * H).getUTCDay();
/** "2026-12-09" (SP) → ms da meia-noite em SP */
const inicioDia = (d: string) => Date.parse(`${d}T00:00:00Z`) - SP_OFFSET * H;
const toSql = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace("T", " ");

export type Faixa = { rotulo: string; horas: number; saidas: number; porHora: number };
export type Saida = { at: string; membro: string; acao: string; minDesdeMsg: number | null; msgs30: number; ultimo: string | null; ficou: number | null };
export type Bucket = { t: string; entradas: number | null; saidas: number | null; gasto: number; mensagens: number; membros: number | null; anuncio: boolean };

export type Analise = {
  grupos: { jid: string; name: string }[];
  jid: string | null;
  de: string;
  ate: string;
  granularidade: "hora" | "dia";
  medicaoDesde: string | null; // ISO
  landingDesde: string | null;
  resumo: {
    entradas: number;
    saidas: number;
    removidos: number;
    liquido: number;
    membrosAgora: number | null;
    gastoTotal: number;
    gastoMedido: number;
    custoEntrada: number | null;
    custoSaida: number | null;
    custoLiquido: number | null;
    ficaram: number;
    retencao: number | null;
    saidas24h: number; // saídas de quem tinha entrado há menos de 24 h
    medianaPermanenciaH: number | null;
  };
  funil: { impressoes: number; cliquesLink: number; lpvMeta: number; visitas: number; visitantes: number; visitasMeta: number; cliquesEntrar: number; entradas: number; ficaram: number };
  origens: { src: string; visitas: number; cliques: number }[];
  serie: Bucket[];
  porHora: { h: number; entradas: number; saidas: number; horas: number }[];
  semana: { entradas: number[][]; saidas: number[][] }; // [dia da semana][hora]
  anuncio: {
    ativoAgora: boolean | null;
    com: { horas: number; entradas: number; saidas: number };
    sem: { horas: number; entradas: number; saidas: number };
    campanhas: { nome: string; status: string; gasto: number; cliques: number; lpv: number; impressoes: number }[];
    erro: string | null;
  };
  mensagens: {
    total: number;
    porDensidade: Faixa[];
    janela10: { pctSaidas: number | null; pctTempo: number | null };
    saidasPor100: number | null;
    postsAntes: { titulo: string; saidas: number }[];
    erro: string | null;
  };
  saidasLista: Saida[];
};

/* ---------------- Meta ---------------- */

type MetaHora = { spend: number; impressions: number; clicks: number; lpv: number };
type MetaDados = { horas: Map<string, MetaHora>; campanhas: Analise["anuncio"]["campanhas"]; ativoAgora: boolean | null; erro: string | null };

const cache = new Map<string, { em: number; v: unknown }>();
async function cached<T>(k: string, ms: number, fn: () => Promise<T>): Promise<T> {
  const c = cache.get(k);
  if (c && Date.now() - c.em < ms) return c.v as T;
  const v = await fn();
  cache.set(k, { em: Date.now(), v });
  return v;
}

async function graph<T>(path: string, token: string, params: Record<string, string> = {}): Promise<T> {
  const url = path.startsWith("http") ? path : `${GRAPH}/${path}?${new URLSearchParams({ ...params, access_token: token })}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  const j = (await r.json()) as T & { error?: { message?: string } };
  if (!r.ok || j.error) throw new Error(j.error?.message || `HTTP ${r.status}`);
  return j;
}

const acao = (list: { action_type: string; value: string }[] | undefined, tipo: string) => Number(list?.find((a) => a.action_type === tipo)?.value || 0);

async function metaDados(de: string, ate: string): Promise<MetaDados> {
  const s = getSettings();
  const token = s.metaAdsToken || process.env.IG_ACCESS_TOKEN || "";
  const vazio: MetaDados = { horas: new Map(), campanhas: [], ativoAgora: null, erro: null };
  if (!token) return { ...vazio, erro: "Falta o token do Meta com permissão ads_read (Configurações)." };
  try {
    let acc = s.metaAdAccountId.trim();
    if (acc && !acc.startsWith("act_")) acc = `act_${acc}`;
    if (!acc) acc = (await graph<{ data: { id: string }[] }>("me/adaccounts", token, { fields: "id" })).data?.[0]?.id || "";
    if (!acc) return { ...vazio, erro: "O token não enxerga nenhuma conta de anúncios." };
    const conta = await graph<{ timezone_offset_hours_utc?: number }>(acc, token, { fields: "timezone_offset_hours_utc" }).catch(() => ({}) as { timezone_offset_hours_utc?: number });
    // hora da conta → hora de SP
    const ajuste = SP_OFFSET - Number(conta.timezone_offset_hours_utc ?? SP_OFFSET);
    const range = JSON.stringify({ since: de, until: ate });
    const horas = new Map<string, MetaHora>();
    type Linha = { date_start: string; hourly_stats_aggregated_by_advertiser_time_zone?: string; spend?: string; impressions?: string; inline_link_clicks?: string; actions?: { action_type: string; value: string }[] };
    let pag: { data: Linha[]; paging?: { next?: string } } | null = await graph(`${acc}/insights`, token, {
      fields: "spend,impressions,inline_link_clicks,actions",
      time_range: range,
      time_increment: "1",
      breakdowns: "hourly_stats_aggregated_by_advertiser_time_zone",
      limit: "500",
    });
    for (let i = 0; pag && i < 20; i++) {
      for (const l of pag.data || []) {
        const hh = Number((l.hourly_stats_aggregated_by_advertiser_time_zone || "00").slice(0, 2));
        const ms = Date.parse(`${l.date_start}T00:00:00Z`) + (hh + ajuste) * H;
        const k = new Date(ms).toISOString().slice(0, 13).replace("T", " ");
        const v = horas.get(k) || { spend: 0, impressions: 0, clicks: 0, lpv: 0 };
        v.spend += Number(l.spend || 0);
        v.impressions += Number(l.impressions || 0);
        v.clicks += Number(l.inline_link_clicks || 0);
        v.lpv += acao(l.actions, "landing_page_view");
        horas.set(k, v);
      }
      pag = pag.paging?.next ? await graph<typeof pag>(pag.paging.next, token) : null;
    }
    const camps = await graph<{ data: { name: string; effective_status: string; insights?: { data: { spend?: string; impressions?: string; inline_link_clicks?: string; actions?: { action_type: string; value: string }[] }[] } }[] }>(
      `${acc}/campaigns`,
      token,
      { fields: `name,effective_status,insights.time_range(${range}){spend,impressions,inline_link_clicks,actions}`, limit: "50" },
    );
    const campanhas = (camps.data || [])
      .map((c) => {
        const i = c.insights?.data?.[0];
        return { nome: c.name, status: c.effective_status, gasto: Number(i?.spend || 0), cliques: Number(i?.inline_link_clicks || 0), lpv: acao(i?.actions, "landing_page_view"), impressoes: Number(i?.impressions || 0) };
      })
      .filter((c) => c.gasto > 0 || c.status === "ACTIVE")
      .sort((a, b) => b.gasto - a.gasto);
    return { horas, campanhas, ativoAgora: campanhas.some((c) => c.status === "ACTIVE"), erro: null };
  } catch (e) {
    return { ...vazio, erro: `Não consegui ler o Meta Ads: ${(e as Error).message.slice(0, 140)}` };
  }
}

/* ---------------- mensagens nossas no grupo ---------------- */

type Msg = { ms: number; titulo: string };

/** Nome do produto (ou a primeira linha) de um post: a linha em negrito que não é selo ("Baixou 57%", "MAIS VENDIDO"). */
function tituloDe(texto: string): string {
  const linhas = texto.split("\n").map((l) => l.trim()).filter(Boolean);
  const negrito = linhas
    .map((l) => l.match(/^[^*\w]*\*([^*]+)\*/)?.[1]?.trim())
    .filter((l): l is string => !!l && !/baixou|mais vendido|cupom|^por\b|^de\b/i.test(l));
  return (negrito[0] || linhas[0] || "(sem texto)").replace(/[*_~]/g, "").slice(0, 70);
}

async function mensagens(jid: string, desdeMs: number, ateMs: number): Promise<{ list: Msg[]; erro: string | null }> {
  const evo = new Evolution(getSettings());
  if (!evo.configured) return { list: [], erro: "Evolution não configurada." };
  try {
    const out: Msg[] = [];
    const vistos = new Set<string>();
    let paginas = 1;
    for (let p = 1; p <= paginas && p <= 40; p++) {
      const r = await evo.findMessagesSince(jid, Math.floor(desdeMs / 1000), 250, p);
      paginas = r.pages;
      for (const m of r.list as { key?: { id?: string; fromMe?: boolean }; messageTimestamp?: number | string; message?: Record<string, unknown>; messageType?: string }[]) {
        if (!m.key?.fromMe || m.messageType === "reactionMessage" || m.messageType === "protocolMessage") continue;
        const id = m.key.id || "";
        if (vistos.has(id)) continue;
        vistos.add(id);
        const ms = Number(m.messageTimestamp) * 1000;
        if (!ms || ms < desdeMs || ms > ateMs) continue;
        out.push({ ms, titulo: tituloDe(extractText(m.message as never)) });
      }
      if (!r.list.length) break;
    }
    return { list: out.sort((a, b) => a.ms - b.ms), erro: null };
  } catch (e) {
    return { list: [], erro: `Não consegui ler as mensagens do grupo: ${(e as Error).message.slice(0, 120)}` };
  }
}

/* ---------------- análise ---------------- */

const mascara = (m: string) => {
  const n = m.split("@")[0].replace(/\D/g, "");
  return m.endsWith("@lid") || n.length < 8 ? "número oculto" : `(${n.slice(2, 4)}) •••• ${n.slice(-4)}`;
};

export async function analisar(opts: { jid?: string | null; de: string; ate: string }): Promise<Analise> {
  const grupos = nossosGrupos();
  const jid = opts.jid && grupos.some((g) => g.jid === opts.jid) ? opts.jid : grupos[0]?.jid || null;
  const de = opts.de;
  const ate = opts.ate < de ? de : opts.ate;
  const iniMs = inicioDia(de);
  const fimMs = Math.min(inicioDia(ate) + 24 * H, Date.now());
  const d = db();

  const base = d.prepare("SELECT MIN(at) at FROM group_size WHERE jid = ?").get(jid) as { at: string | null };
  const medMs = base.at ? sqlMs(base.at) : null;
  const lpBase = d.prepare("SELECT MIN(at) at FROM lp_events").get() as { at: string | null };
  // a medição começa na primeira conferência; janela medida = período ∩ [medição, agora]
  const mIni = medMs ? Math.max(iniMs, medMs) : fimMs;
  const medido = mIni < fimMs;

  const eventos = (jid ? d.prepare("SELECT member, action, at FROM group_events WHERE jid = ? AND at >= ? AND at < ? ORDER BY at").all(jid, toSql(iniMs), toSql(fimMs)) : []) as { member: string; action: string; at: string }[];
  const ev = eventos.map((e) => ({ ...e, ms: sqlMs(e.at) }));
  const entradas = ev.filter((e) => e.action === "entrou");
  const saidas = ev.filter((e) => e.action !== "entrou");

  const [meta, msgs] = await Promise.all([
    cached(`meta:${de}:${ate}`, 5 * 60_000, () => metaDados(de, ate)),
    jid ? cached(`msgs:${jid}:${de}:${ate}`, 3 * 60_000, () => mensagens(jid, iniMs - 2 * H, fimMs)) : Promise.resolve({ list: [] as Msg[], erro: null }),
  ]);

  // anúncio ligado na hora = teve impressão; as últimas horas sem dado ainda (o Meta atrasa) seguem o status atual da campanha
  const ultimaMeta = [...meta.horas.keys()].sort().pop() || "";
  const anuncioNa = (k: string) => {
    const v = meta.horas.get(k);
    if (v) return v.impressions > 0 || v.spend > 0;
    return k > ultimaMeta && Date.parse(k.replace(" ", "T") + ":00:00Z") - SP_OFFSET * H > Date.now() - 4 * H ? !!meta.ativoAgora : false;
  };

  // gasto: total do período e só das horas medidas (é este que divide as entradas)
  let gastoTotal = 0;
  let gastoMedido = 0;
  for (const [k, v] of meta.horas) {
    const ms = Date.parse(k.replace(" ", "T") + ":00:00Z") - SP_OFFSET * H;
    if (ms < iniMs || ms >= fimMs) continue;
    gastoTotal += v.spend;
    if (medido && ms + H > mIni) gastoMedido += v.spend * Math.min(1, (ms + H - mIni) / H);
  }

  // permanência e retenção
  const estado = new Map((jid ? (d.prepare("SELECT member, in_group FROM group_members WHERE jid = ?").all(jid) as { member: string; in_group: number }[]) : []).map((r) => [r.member, r.in_group]));
  const ultimaEntrada = new Map<string, number>();
  for (const e of (jid ? d.prepare("SELECT member, at FROM group_events WHERE jid = ? AND action = 'entrou' AND at < ? ORDER BY at").all(jid, toSql(fimMs)) : []) as { member: string; at: string }[])
    ultimaEntrada.set(e.member, sqlMs(e.at));
  const ficaram = new Set(entradas.filter((e) => estado.get(e.member) === 1).map((e) => e.member)).size;
  const permanencias: number[] = [];
  const permDe = new Map<number, number>();
  for (const s of saidas) {
    const ent = ultimaEntrada.get(s.member);
    if (ent && ent < s.ms) {
      permanencias.push(s.ms - ent);
      permDe.set(s.ms, s.ms - ent);
    }
  }
  permanencias.sort((a, b) => a - b);
  const membrosAgora = jid ? (d.prepare("SELECT size FROM group_size WHERE jid = ? ORDER BY at DESC LIMIT 1").get(jid) as { size: number } | undefined)?.size ?? null : null;

  // série (hora a hora até 3 dias, senão por dia)
  const gran: "hora" | "dia" = fimMs - iniMs <= 3 * 24 * H ? "hora" : "dia";
  const passo = gran === "hora" ? H : 24 * H;
  const tamanhos = (jid ? d.prepare("SELECT at, size FROM group_size WHERE jid = ? ORDER BY at").all(jid) : []) as { at: string; size: number }[];
  const serie: Bucket[] = [];
  for (let t = iniMs; t < fimMs; t += passo) {
    const fim = t + passo;
    const k = gran === "hora" ? horaSP(t) : diaSP(t);
    const dentro = medido && fim > mIni;
    let gasto = 0;
    let anuncio = false;
    for (let h = t; h < fim; h += H) {
      const hk = horaSP(h);
      gasto += meta.horas.get(hk)?.spend || 0;
      if (anuncioNa(hk)) anuncio = true;
    }
    let membros: number | null = null;
    for (const s of tamanhos) if (sqlMs(s.at) < fim) membros = s.size;
    serie.push({
      t: k,
      entradas: dentro ? entradas.filter((e) => e.ms >= t && e.ms < fim).length : null,
      saidas: dentro ? saidas.filter((e) => e.ms >= t && e.ms < fim).length : null,
      gasto,
      mensagens: msgs.list.filter((m) => m.ms >= t && m.ms < fim).length,
      membros,
      anuncio,
    });
  }

  // horas medidas: por hora do dia, por dia da semana, com e sem anúncio, densidade de mensagens
  const porHora = Array.from({ length: 24 }, (_, h) => ({ h, entradas: 0, saidas: 0, horas: 0 }));
  const semana = { entradas: Array.from({ length: 7 }, () => Array(24).fill(0)), saidas: Array.from({ length: 7 }, () => Array(24).fill(0)) };
  const com = { horas: 0, entradas: 0, saidas: 0 };
  const sem = { horas: 0, entradas: 0, saidas: 0 };
  const faixas = [
    { rotulo: "Nenhuma", min: 0, max: 0 },
    { rotulo: "1 a 4", min: 1, max: 4 },
    { rotulo: "5 a 9", min: 5, max: 9 },
    { rotulo: "10 ou +", min: 10, max: Infinity },
  ].map((f) => ({ ...f, horas: 0, saidas: 0 }));
  if (medido) {
    for (let t = Math.floor(mIni / H) * H; t < fimMs; t += H) {
      const fim = t + H;
      const frac = (Math.min(fim, fimMs) - Math.max(t, mIni)) / H;
      if (frac <= 0) continue;
      const ent = entradas.filter((e) => e.ms >= t && e.ms < fim).length;
      const sai = saidas.filter((e) => e.ms >= t && e.ms < fim).length;
      const h = hDoDia(t);
      porHora[h].entradas += ent;
      porHora[h].saidas += sai;
      porHora[h].horas += frac;
      semana.entradas[diaSemana(t)][h] += ent;
      semana.saidas[diaSemana(t)][h] += sai;
      const alvo = anuncioNa(horaSP(t)) ? com : sem;
      alvo.horas += frac;
      alvo.entradas += ent;
      alvo.saidas += sai;
      const n = msgs.list.filter((m) => m.ms >= t && m.ms < fim).length;
      const f = faixas.find((x) => n >= x.min && n <= x.max)!;
      f.horas += frac;
      f.saidas += sai;
    }
  }

  // saídas x mensagens: quanto do tempo fica "até 10 min depois de uma mensagem" e quantas saídas caem nele
  const JAN = 10 * 60_000;
  let coberto = 0;
  let fimJan = 0;
  for (const m of msgs.list) {
    const a = Math.max(m.ms, mIni, fimJan);
    const b = Math.min(m.ms + JAN, fimMs);
    if (b > a) coberto += b - a;
    fimJan = Math.max(fimJan, m.ms + JAN);
  }
  const antesDe = (ms: number) => {
    let ult: Msg | null = null;
    let n30 = 0;
    for (const m of msgs.list) {
      if (m.ms > ms) break;
      ult = m;
      if (ms - m.ms <= 30 * 60_000) n30++;
    }
    return { ult, n30 };
  };
  const postsAntes = new Map<string, number>();
  let saidasNaJanela = 0;
  const saidasLista: Saida[] = saidas
    .slice()
    .reverse()
    .map((s) => {
      const { ult, n30 } = antesDe(s.ms);
      const min = ult ? Math.round((s.ms - ult.ms) / 60_000) : null;
      return { at: new Date(s.ms).toISOString(), membro: mascara(s.member), acao: s.action, minDesdeMsg: min, msgs30: n30, ultimo: ult?.titulo || null, ficou: permDe.has(s.ms) ? Math.round(permDe.get(s.ms)! / 60_000) : null };
    });
  for (const s of saidas) {
    const { ult } = antesDe(s.ms);
    if (ult && s.ms - ult.ms <= JAN) {
      saidasNaJanela++;
      postsAntes.set(ult.titulo, (postsAntes.get(ult.titulo) || 0) + 1);
    }
  }
  const tempoMedido = medido ? fimMs - mIni : 0;
  const msgsMedidas = msgs.list.filter((m) => m.ms >= mIni).length;
  const saidasMedidas = saidas.filter((s) => s.ms >= mIni).length;

  // landing
  const lp = d.prepare("SELECT kind, src, visitor FROM lp_events WHERE at >= ? AND at < ?").all(toSql(iniMs), toSql(fimMs)) as { kind: string; src: string; visitor: string | null }[];
  const origensMap = new Map<string, { visitas: number; cliques: number }>();
  for (const e of lp) {
    const o = origensMap.get(e.src) || { visitas: 0, cliques: 0 };
    if (e.kind === "visita") o.visitas++;
    else o.cliques++;
    origensMap.set(e.src, o);
  }
  const visitas = lp.filter((e) => e.kind === "visita");

  const somaMeta = [...meta.horas.entries()].filter(([k]) => {
    const ms = Date.parse(k.replace(" ", "T") + ":00:00Z") - SP_OFFSET * H;
    return ms >= iniMs && ms < fimMs;
  });
  const sum = (f: (v: MetaHora) => number) => somaMeta.reduce((a, [, v]) => a + f(v), 0);
  const liquido = entradas.length - saidas.length;

  return {
    grupos: grupos.map((g) => ({ jid: g.jid, name: g.name })),
    jid,
    de,
    ate,
    granularidade: gran,
    medicaoDesde: medMs ? new Date(medMs).toISOString() : null,
    landingDesde: lpBase.at ? new Date(sqlMs(lpBase.at)).toISOString() : null,
    resumo: {
      entradas: entradas.length,
      saidas: saidas.filter((s) => s.action === "saiu").length,
      removidos: saidas.filter((s) => s.action === "removido").length,
      liquido,
      membrosAgora,
      gastoTotal,
      gastoMedido,
      // sem o Meta, custo fica em branco (R$ 0 seria mentira)
      custoEntrada: !meta.erro && entradas.length ? gastoMedido / entradas.length : null,
      custoSaida: !meta.erro && saidas.length ? gastoMedido / saidas.length : null,
      custoLiquido: !meta.erro && liquido > 0 ? gastoMedido / liquido : null,
      ficaram,
      retencao: entradas.length ? ficaram / new Set(entradas.map((e) => e.member)).size : null,
      saidas24h: [...permDe.values()].filter((p) => p < 24 * H).length,
      medianaPermanenciaH: permanencias.length ? permanencias[Math.floor(permanencias.length / 2)] / H : null,
    },
    funil: {
      impressoes: sum((v) => v.impressions),
      cliquesLink: sum((v) => v.clicks),
      lpvMeta: sum((v) => v.lpv),
      visitas: visitas.length,
      visitantes: new Set(visitas.map((v) => v.visitor).filter(Boolean)).size,
      visitasMeta: visitas.filter((v) => v.src === "meta").length,
      // pessoas, não toques: a mesma pessoa que volta do WhatsApp e toca de novo conta uma vez só
      cliquesEntrar: (() => {
        const c = lp.filter((e) => e.kind === "clique");
        return new Set(c.map((e) => e.visitor).filter(Boolean)).size + c.filter((e) => !e.visitor).length;
      })(),
      entradas: entradas.length,
      ficaram,
    },
    origens: [...origensMap.entries()].map(([src, v]) => ({ src, ...v })).sort((a, b) => b.visitas - a.visitas),
    serie,
    porHora,
    semana,
    anuncio: { ativoAgora: meta.ativoAgora, com, sem, campanhas: meta.campanhas, erro: meta.erro },
    mensagens: {
      total: msgs.list.length,
      porDensidade: faixas.map((f) => ({ rotulo: f.rotulo, horas: f.horas, saidas: f.saidas, porHora: f.horas ? f.saidas / f.horas : 0 })),
      janela10: { pctSaidas: saidasMedidas ? saidasNaJanela / saidasMedidas : null, pctTempo: tempoMedido ? coberto / tempoMedido : null },
      saidasPor100: msgsMedidas ? (saidasMedidas / msgsMedidas) * 100 : null,
      postsAntes: [...postsAntes.entries()].map(([titulo, n]) => ({ titulo, saidas: n })).sort((a, b) => b.saidas - a.saidas).slice(0, 8),
      erro: msgs.erro,
    },
    saidasLista: saidasLista.slice(0, 60),
  };
}
