/**
 * Grade do dia (Arthur, 05/dez): a lista de produtos que o robô posta sozinho num grupo nosso.
 *
 * - A lista chega pronta da coleta (Mais vendidos do ML + Radar Hub, com De/Por e link meli.la),
 *   por arquivo na tela /grade ou pelo POST /api/grade.
 * - Não repete: produto (anúncio/catálogo/link) já postado no grupo nos últimos dias fica de fora,
 *   e a mesma lista não aceita o mesmo produto duas vezes.
 * - Horários aleatórios, sem ritmo fixo (Arthur): sorteados entre 2 min depois do bom dia e
 *   2 min antes do boa noite do grupo, com um respiro mínimo entre dois posts.
 * - O robô de cada grupo começa desligado; liga na tela /grade.
 */
import { codigoDoProduto, comCupom, comSelo } from "./cuponsrobo.ts";
import { db, log } from "./db.ts";
import { estrategia, estrategiaLigada, tipoProduto } from "./estrategia.ts";
import { tituloDoPost } from "./nomescurtos.ts";
import { extrasDoProduto } from "./ofertas.ts";
import { extrasDaPagina } from "./detalhes.ts";
import { fraseDoProduto } from "./frases.ts";
import { getSettings, getState, setState } from "./settings.ts";
import { formatPrice, manchete, renderTemplate } from "./parser.ts";
import { coverFor, saveGallery } from "./gradephotos.ts";

export type GradeInput = {
  /** anúncio (MLB...) ou catálogo; sem isso, vale o link */
  key?: string | null;
  title: string;
  category?: string | null;
  source?: string | null;
  store?: string | null;
  de?: number | null;
  por?: number | null;
  pct?: number | null;
  link?: string | null;
  image?: string | null;
  /** todas as fotos do anúncio no ML (galeria), para escolher a capa na tela de fotos */
  images?: string[] | null;
  /** % de comissão do selo Ganhos extras do ML (null = comissão normal da categoria) */
  ganhos?: number | null;
  /** legenda pronta; sem ela, o painel monta no formato padrão */
  text?: string | null;
  /** nota da estratégia (0 a 100), para trocar os piores por ofertas novas durante o dia */
  score?: number | null;
};

export type GradeRow = {
  id: number;
  day: string;
  jid: string;
  pos: number;
  slot_at: string | null;
  pkey: string;
  title: string;
  category: string | null;
  source: string | null;
  store: string | null;
  de: number | null;
  por: number | null;
  pct: number | null;
  link: string | null;
  image_url: string | null;
  ganhos?: number | null;
  text: string;
  status: string;
  error: string | null;
  sent_at: string | null;
  created_at: string;
};

export type GradeConfig = {
  /** respiro mínimo entre dois posts do robô, em segundos */
  minGapSec: number;
  /** distância do bom dia / boa noite, em minutos */
  marginMin: number;
  /** não repete o mesmo produto no grupo por tantos dias */
  repeatDays: number;
  /** passou disso do horário sorteado (painel fora do ar etc.), o post é pulado em vez de sair atrasado */
  lateMaxMin: number;
  /** teto de posts por hora no grupo (Arthur, 10/dez: "ficar de olho se começar a spamar"); passou, espera a hora esvaziar */
  maxPorHora: number;
  /** horários com mais posts (Arthur: ~12h e ~17h) */
  peakHours: string[];
};

export const DEFAULT_GRADE_CONFIG: GradeConfig = { minGapSec: 300, marginMin: 2, repeatDays: 3, lateMaxMin: 10, maxPorHora: 12, peakHours: ["12:00", "13:00", "20:00", "21:00"] };

export function gradeConfig(): GradeConfig {
  try {
    return { ...DEFAULT_GRADE_CONFIG, ...JSON.parse(getState("gradeConfig") || "{}") };
  } catch {
    return DEFAULT_GRADE_CONFIG;
  }
}

export function saveGradeConfig(p: Partial<GradeConfig>) {
  const next = { ...gradeConfig() };
  for (const k of ["minGapSec", "marginMin", "repeatDays", "lateMaxMin", "maxPorHora"] as const) {
    const v = Number(p[k]);
    if (p[k] != null && Number.isFinite(v) && v >= 0) next[k] = v;
  }
  if (Array.isArray(p.peakHours)) next.peakHours = p.peakHours.filter((h) => /^\d{2}:\d{2}$/.test(String(h)));
  setState("gradeConfig", JSON.stringify(next));
  return next;
}

/* ---------------- liga / desliga por grupo ---------------- */

export const robotOn = (jid: string) => getState(`gradeOn:${jid}`) === "1";
export function setRobot(jid: string, on: boolean) {
  setState(`gradeOn:${jid}`, on ? "1" : "0");
  log("info", `Robô da grade ${on ? "ligado" : "desligado"} em ${groupName(jid)}`);
}

function groupName(jid: string) {
  return (db().prepare("SELECT name FROM groups WHERE jid = ?").get(jid) as { name: string } | undefined)?.name || jid;
}

/* ---------------- horários ---------------- */

const tz = () => getSettings().timezone || "America/Sao_Paulo";
export const todayTz = (t = tz()) => new Intl.DateTimeFormat("en-CA", { timeZone: t }).format(new Date());

/** Diferença (ms) entre o relógio do fuso e o UTC agora; São Paulo não tem horário de verão. */
function tzOffsetMs(t: string, at = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: t, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** "2026-12-05" + "07:30" no fuso do painel → Date (UTC). */
export function localToDate(day: string, hhmm: string, t = tz()) {
  const [y, m, d] = day.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  return new Date(guess - tzOffsetMs(t, new Date(guess)));
}

export function fmtTime(iso: string | null, t = tz()) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: t, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

/** Janela de posts do grupo: do bom dia ao boa noite (Mensagens do dia), com a margem. */
export async function groupWindow(jid: string, day: string) {
  const { getDaily } = await import("./daily.ts");
  // o grupo espelho de teste não tem Mensagens do dia: segue a janela do grupo de destino das fontes
  const fontes = await import("./fontesgrade.ts");
  const { previaPronta } = await import("./fontesprevia.ts");
  const ref = jid === fontes.espelhoJid() ? previaPronta()?.destino || jid : jid;
  const list = (getDaily().groups[ref] || []).filter((m) => m.enabled);
  const morning = list.find((m) => m.kind === "morning")?.time || "07:30";
  const night = list.find((m) => m.kind === "night")?.time || "22:00";
  const c = gradeConfig();
  const start = new Date(localToDate(day, morning).getTime() + c.marginMin * 60e3);
  const end = new Date(localToDate(day, night).getTime() - c.marginMin * 60e3);
  return { morning, night, start, end };
}

/**
 * Horários do dia (Arthur, 09/dez: "bem distribuído com os horários de pico").
 * Primeiro reparte os `n` posts pelas horas da janela, com peso por hora: 1 para uma hora comum,
 * +0,7 na hora de cada pico e +0,2 nas horas vizinhas, proporcional ao pedaço da hora que está dentro
 * da janela; cada hora leva no máximo o que cabe com o respiro. Depois sorteia os minutos dentro de
 * cada hora e garante o respiro mínimo entre um post e o próximo. Assim nenhuma hora fica vazia e os
 * picos recebem mais, sem o acaso juntar posts num lugar só.
 */
export function randomSlots(
  n: number,
  start: number,
  end: number,
  gapMs: number,
  opts: { peaks?: number[]; pinStart?: boolean; pinEnd?: boolean } = {},
): number[] {
  if (n <= 0 || end <= start) return [];
  const maxN = Math.floor((end - start) / gapMs) + 1;
  if (n > maxN) n = maxN;
  const { peaks = [], pinStart = true, pinEnd = true } = opts;
  const H = 3600e3;
  // faixas de 1 hora cheia (no relógio), cortadas pela janela
  const faixas: { de: number; ate: number; peso: number; cabe: number; n: number }[] = [];
  for (let h = Math.floor(start / H) * H; h < end; h += H) {
    const de = Math.max(h, start);
    const ate = Math.min(h + H, end);
    if (ate <= de) continue;
    let peso = 1;
    for (const p of peaks) {
      const dist = Math.floor(p / H) - h / H;
      peso += dist === 0 ? 0.7 : Math.abs(dist) === 1 ? 0.2 : 0;
    }
    faixas.push({ de, ate, peso: peso * ((ate - de) / H), cabe: Math.max(1, Math.floor((ate - de) / gapMs)), n: 0 });
  }
  // maiores restos, respeitando o que cabe em cada hora
  let resta = n;
  while (resta > 0) {
    const abertas = faixas.filter((f) => f.n < f.cabe);
    if (!abertas.length) break;
    const soma = abertas.reduce((a, f) => a + f.peso, 0);
    const alvo = abertas.map((f) => ({ f, q: (f.peso / soma) * resta }));
    let dado = 0;
    for (const { f, q } of alvo) {
      const k = Math.min(Math.floor(q), f.cabe - f.n);
      f.n += k;
      dado += k;
    }
    if (dado === 0) {
      alvo.sort((x, y) => (y.q % 1) - (x.q % 1));
      alvo[0].f.n++;
      dado = 1;
    }
    resta -= dado;
  }
  const pts: number[] = [];
  for (const f of faixas) for (let i = 0; i < f.n; i++) pts.push(f.de + Math.random() * (f.ate - f.de));
  pts.sort((a, b) => a - b);
  const m = pts.length;
  if (!m) return [];
  if (pinStart) pts[0] = start;
  if (pinEnd && m >= 2) pts[m - 1] = end;
  // respiro mínimo: empurra para frente e, se estourar o fim, puxa de volta
  for (let i = 1; i < m; i++) pts[i] = Math.max(pts[i], pts[i - 1] + gapMs);
  pts[m - 1] = Math.min(pts[m - 1], end);
  for (let i = m - 2; i >= 0; i--) pts[i] = Math.min(pts[i], pts[i + 1] - gapMs);
  return pts.map((p) => Math.round(p / 1000) * 1000);
}

/** Assinatura do jeito de sortear: se mudar (ex.: novos picos), a grade do dia é sorteada de novo uma vez. */
const SHAPE_VERSION = "horas-120"; // 09/dez: 120 posts repartidos por hora, picos 12h, 13h, 20h e 21h; antes "respiro-5min" // 08/dez: 5 min entre posts (antes 45 s); antes "picos-2" // picos mais suaves (08/dez): com 4x o vale da tarde ficou 1h sem post
const shapeSig = () => `${SHAPE_VERSION}:${gradeConfig().peakHours.join(",")}`;
const shapeKey = (jid: string, day: string) => `gradeShape:${jid}:${day}`;

/** Horários de pico do grupo (hoje: 12h e 17h para todos) como instantes do dia. */
export function peakTimes(day: string): number[] {
  return gradeConfig().peakHours.map((h) => localToDate(day, h).getTime());
}

/* ---------------- texto do post ---------------- */

const CAT_EMOJI: Record<string, string> = {
  brinquedos: "🧸",
  quarto: "🛏️",
  maternidade: "🤱",
  alimentação: "🍼",
  alimentacao: "🍼",
  banho: "🛁",
  passeio: "🚼",
  higiene: "🧴",
  fraldas: "👶",
  roupas: "👕",
  segurança: "🛡️",
  seguranca: "🛡️",
  cadeiras: "💺",
  chupetas: "🍭",
};

/**
 * Post da grade no mesmo formato dos outros posts (Arthur, 05/dez: "quero que seja nesse estilo"):
 * o template do painel (Template e teste), com "📉 Baixou X%", DE/POR, LOJA e "LINK DO PRODUTO".
 */
export function buildText(i: GradeInput, cupom = "", extras: { frete?: boolean; parcelas?: string | null; frase?: string | null } = {}): string {
  const pct = i.pct ?? (i.de && i.por && i.de > i.por ? Math.round((1 - i.por / i.de) * 100) : null);
  const d: Record<string, string> = {
    titulo: i.title.trim(),
    preco: i.por ? formatPrice(i.por) : "",
    preco_antigo: i.de && i.por && i.de > i.por ? formatPrice(i.de) : "",
    desconto_pct: pct ? String(pct) : "",
    desconto: pct ? `(-${pct}%)` : "",
    // código no lugar do nome (Arthur, 10/dez: "LOJA: C20250603113329") não vira loja: a linha sai do post
    loja_nome: /^[A-Z]{0,3}\d{6,}$/i.test((i.store || "").trim()) ? "" : (i.store || "").trim(),
    link: (i.link || "").trim(),
    links: (i.link || "").trim(),
    historico: "",
    cupom,
    // só o que o card do ML mostrou (nada inventado)
    frete_tag: extras.frete ? "(frete grátis)" : "",
    // frase do agente (lib/frases.ts): citação em itálico logo abaixo do nome (Arthur, 09/dez)
    frase: extras.frase ? `> _${extras.frase.replace(/[_*~`]/g, "").trim()}_` : "",
    parcelamento: extras.parcelas ? `PARCELADO SEM JUROS (${extras.parcelas.replace(/\s*sem juros\s*/i, "").replace(/^em\s+/i, "").trim()})` : "",
  };
  d.manchete = manchete(d);
  let tpl = getSettings().template;
  // o modelo não tem linha de parcelamento: entra logo abaixo do POR
  if (d.parcelamento && !/\{parcelamento\??\}/.test(tpl)) tpl = tpl.replace(/^(.*\{preco\}.*)$/m, "$1\n💳 {parcelamento}");
  // o modelo não tem {frase}: entra depois do nome, com uma linha em branco antes
  if (d.frase && !/\{frase\??\}/.test(tpl)) tpl = tpl.replace(/^(.*\{titulo\}.*)$/m, "$1\n\n{frase}");
  return renderTemplate(tpl, d);
}

/** Texto do post na hora de enviar: com título, preço e link, monta no formato padrão (espaçado); senão, a legenda pronta. */
export function rowText(r: GradeRow): string {
  // post das fontes (lib/fontesgrade): sai como veio do grupo, no nosso formato, sem ler a página do anúncio
  if ((r.source || "").startsWith("Fontes · ") && r.text) return r.text;
  // Cupom só quando o robô de cupons (app do PC) viu, na página DESTE produto e perto do envio, um cupom
  // valendo (Arthur, 08/dez: o MUNDOINFANTIL dos sites saiu em todos os posts já esgotado).
  // Código de site de cupons (Promobit, Cuponomia, Méliuz) nunca entra sozinho no post de um produto.
  const codigo = codigoDoProduto(r.pkey, r.por);
  // nome curto do produto (agente de nomes, guardado por produto; sem ele, regra)
  // frete grátis, parcelas sem juros e loja: só quando o card das Ofertas do dia mostrou (Arthur, 08/dez)
  // a página do produto (robô da VPS) vale mais; o card das Ofertas do dia completa o que faltar
  const pg = extrasDaPagina(r.pkey);
  const card = extrasDoProduto(r.pkey);
  const ex = pg || card ? { loja: pg?.loja || card?.loja || null, frete: (pg?.frete ?? card?.frete) || false, parcelas: pg?.parcelas || card?.parcelas || null } : null;
  const texto =
    r.title && r.por && r.link
      ? buildText({ ...r, title: tituloDoPost(r.pkey, r.title), image: r.image_url, store: r.store || ex?.loja || null }, codigo, { frete: ex?.frete, parcelas: ex?.parcelas, frase: fraseDoProduto(r.pkey) })
      : r.text;
  return comSelo(comCupom(texto, r.pkey, r.por), r.pkey);
}

function keyOf(i: GradeInput) {
  const k = (i.key || "").toString().trim().toUpperCase().replace(/^MLB-/, "MLB");
  return k || (i.link || "").trim() || i.title.trim().toLowerCase();
}

/* ---------------- montar a grade ---------------- */

export type ImportResult = { day: string; received: number; added: number; repeated: number; duplicated: number; invalid: number; extra: number; first: string | null; last: string | null; /** cortados pelo teto de posts do dia */ cortados?: number };

/**
 * Monta (ou remonta) a grade do dia de um grupo com a lista recebida, na ordem dela.
 * replace=true apaga o que ainda não saiu da grade desse dia; o que já saiu fica.
 */
export async function importGrade(
  jid: string,
  items: GradeInput[],
  opts: {
    day?: string;
    replace?: boolean;
    /** produtos que podem voltar antes de repeatDays (ex.: os mais vendidos) */
    repeatOk?: Set<string>;
    /** teto de posts do dia no grupo (estratégia): o que passar disso fica de fora */
    cap?: number;
  } = {},
): Promise<ImportResult> {
  const day = opts.day || todayTz();
  const c = gradeConfig();
  const d = db();
  if (opts.replace !== false) d.prepare("DELETE FROM grade WHERE day = ? AND jid = ? AND status IN ('queued','extra')").run(day, jid);

  const recent = new Set(
    (
      d
        .prepare("SELECT pkey FROM grade WHERE jid = ? AND status = 'sent' AND sent_at >= datetime('now', ?)")
        .all(jid, `-${Math.max(0, c.repeatDays) * 24} hours`) as { pkey: string }[]
    ).map((r) => r.pkey),
  );
  const already = new Set((d.prepare("SELECT pkey FROM grade WHERE day = ? AND jid = ? AND status IN ('queued','sent','extra')").all(day, jid) as { pkey: string }[]).map((r) => r.pkey));

  let repeated = 0,
    duplicated = 0,
    invalid = 0;
  const keep: (GradeInput & { pkey: string })[] = [];
  for (const raw of items) {
    if (!raw || !raw.title || (!raw.link && !raw.text)) {
      invalid++;
      continue;
    }
    const pkey = keyOf(raw);
    if (recent.has(pkey) && !opts.repeatOk?.has(pkey)) {
      repeated++;
      continue;
    }
    if (already.has(pkey)) {
      duplicated++;
      continue;
    }
    already.add(pkey);
    keep.push({ ...raw, pkey });
    if (raw.images?.length) saveGallery(pkey, raw.images);
  }

  // teto do dia: conta o que já saiu e o que está na fila
  let cortados = 0;
  if (opts.cap != null) {
    const ja = (d.prepare("SELECT COUNT(*) n FROM grade WHERE day = ? AND jid = ? AND status IN ('queued','sent','sending')").get(day, jid) as { n: number }).n;
    const cabe = Math.max(0, opts.cap - ja);
    if (keep.length > cabe) {
      cortados = keep.length - cabe;
      keep.splice(cabe);
    }
  }

  // horários: da janela do grupo (ou de agora + margem, se o dia já começou)
  const w = await groupWindow(jid, day);
  const start = Math.max(w.start.getTime(), Date.now() + c.marginMin * 60e3);
  const lastSent = d.prepare("SELECT MAX(slot_at) t FROM grade WHERE day = ? AND jid = ? AND status = 'sent'").get(day, jid) as { t: string | null };
  const from = Math.max(start, lastSent.t ? new Date(lastSent.t).getTime() + c.minGapSec * 1000 : 0);
  const slots = randomSlots(keep.length, from, w.end.getTime(), c.minGapSec * 1000, { peaks: peakTimes(day), pinStart: from <= w.start.getTime() });
  setState(shapeKey(jid, day), shapeSig());

  const posBase = (d.prepare("SELECT COALESCE(MAX(pos), -1) + 1 p FROM grade WHERE day = ? AND jid = ?").get(day, jid) as { p: number }).p;
  const ins = d.prepare(
    `INSERT INTO grade (day, jid, pos, slot_at, pkey, title, category, source, store, de, por, pct, link, image_url, text, status, ganhos, score)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  d.exec("BEGIN");
  try {
    keep.forEach((i, k) => {
      const slot = slots[k];
      const pct = i.pct ?? (i.de && i.por && i.de > i.por ? Math.round((1 - i.por / i.de) * 100) : null);
      ins.run(
        day,
        jid,
        posBase + k,
        slot ? new Date(slot).toISOString() : null,
        i.pkey,
        i.title.trim(),
        i.category || null,
        i.source || null,
        i.store || null,
        i.de ?? null,
        i.por ?? null,
        pct,
        i.link || null,
        coverFor(i.pkey) || i.image || null,
        (i.text || "").trim() || buildText(i),
        slot ? "queued" : "extra",
        i.ganhos ?? null,
        i.score ?? null,
      );
    });
    d.exec("COMMIT");
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
  const r: ImportResult = {
    day,
    received: items.length,
    added: slots.length,
    repeated,
    duplicated,
    invalid,
    extra: keep.length - slots.length,
    first: slots.length ? fmtTime(new Date(slots[0]).toISOString()) : null,
    last: slots.length ? fmtTime(new Date(slots[slots.length - 1]).toISOString()) : null,
    cortados,
  };
  if (estrategiaLigada()) espacarTipos(jid, day);
  log("info", `Grade de ${day} em ${groupName(jid)}: ${r.added} produtos de ${r.first} a ${r.last} (${repeated} repetidos e ${duplicated} duplicados ficaram de fora${cortados ? `, ${cortados} cortados pelo teto do dia` : ""})`);
  return r;
}

/** Sorteia de novo os horários do que ainda não saiu (mesma ordem). */
export async function reshuffle(jid: string, day = todayTz()) {
  const d = db();
  const c = gradeConfig();
  const rows = d.prepare("SELECT id FROM grade WHERE day = ? AND jid = ? AND status IN ('queued','extra') ORDER BY pos").all(day, jid) as { id: number }[];
  const w = await groupWindow(jid, day);
  const lastSent = d.prepare("SELECT MAX(slot_at) t FROM grade WHERE day = ? AND jid = ? AND status = 'sent'").get(day, jid) as { t: string | null };
  const from = Math.max(w.start.getTime(), Date.now() + c.marginMin * 60e3, lastSent.t ? new Date(lastSent.t).getTime() + c.minGapSec * 1000 : 0);
  const slots = randomSlots(rows.length, from, w.end.getTime(), c.minGapSec * 1000, { peaks: peakTimes(day), pinStart: from <= w.start.getTime() });
  setState(shapeKey(jid, day), shapeSig());
  const up = d.prepare("UPDATE grade SET slot_at = ?, status = ? WHERE id = ?");
  rows.forEach((r, k) => up.run(slots[k] ? new Date(slots[k]).toISOString() : null, slots[k] ? "queued" : "extra", r.id));
  if (estrategiaLigada()) espacarTipos(jid, day);
  return { scheduled: slots.length, extra: rows.length - slots.length };
}

/**
 * Mesmo tipo de produto (bicicleta, trocador...) com pelo menos espacoTipoH horas entre os posts:
 * troca o horário do post que está perto demais com o de outro tipo que ainda vai sair.
 */
export function espacarTipos(jid: string, day = todayTz()) {
  const d = db();
  const gap = (estrategia("bebe", day).espacoTipoH ?? 3) * 3600e3;
  const limite = Date.now() + 5 * 60e3;
  const rows = d
    .prepare("SELECT id, title, slot_at, status FROM grade WHERE day = ? AND jid = ? AND status IN ('queued','sent','sending') AND slot_at IS NOT NULL ORDER BY slot_at")
    .all(day, jid) as { id: number; title: string; slot_at: string; status: string }[];
  const it = rows.map((r) => ({ id: r.id, tipo: tipoProduto(r.title), t: Date.parse(r.slot_at), t0: Date.parse(r.slot_at), movel: r.status === "queued" && Date.parse(r.slot_at) > limite }));
  const ok = (x: (typeof it)[number], t: number) => !x.tipo || it.every((o) => o === x || o.tipo !== x.tipo || Math.abs(o.t - t) >= gap);
  let trocas = 0;
  for (let volta = 0; volta < 4; volta++) {
    let mudou = false;
    for (const x of it) {
      if (!x.movel || ok(x, x.t)) continue;
      let alvo: (typeof it)[number] | null = null;
      for (const y of it) {
        if (y === x || !y.movel || y.tipo === x.tipo || !ok(x, y.t)) continue;
        if (ok(y, y.t) && !ok(y, x.t)) continue; // não cria conflito novo
        if (!alvo || Math.abs(y.t - x.t) < Math.abs(alvo.t - x.t)) alvo = y;
      }
      if (!alvo) continue;
      [x.t, alvo.t] = [alvo.t, x.t];
      trocas++;
      mudou = true;
    }
    if (!mudou) break;
  }
  if (trocas) {
    const up = d.prepare("UPDATE grade SET slot_at = ? WHERE id = ?");
    for (const x of it) if (x.t !== x.t0) up.run(new Date(x.t).toISOString(), x.id);
  }
  return trocas;
}

export function listGrade(jid: string, day = todayTz()): GradeRow[] {
  return db().prepare("SELECT * FROM grade WHERE day = ? AND jid = ? ORDER BY slot_at IS NULL, slot_at, pos").all(day, jid) as GradeRow[];
}

/* ---------------- o robô ---------------- */

/**
 * Respiro mínimo e teto por hora do grupo, para todos os posts (Arthur, 08/dez: "2 promoções no mesmo horário...";
 * 10/dez: "tá ficando muito spam, 1 a 2 min" e "não precisa ter teto, apenas delay").
 */
function folga(jid: string, c: GradeConfig): boolean {
  const d = db();
  const ultimo = (d.prepare("SELECT MAX(sent_at) t FROM grade WHERE jid = ? AND status = 'sent'").get(jid) as { t: string | null }).t;
  if (ultimo && Date.now() - Date.parse(ultimo.replace(" ", "T") + "Z") < c.minGapSec * 1000) return false;
  if (c.maxPorHora <= 0) return true;
  const naHora = (d.prepare("SELECT COUNT(*) n FROM grade WHERE jid = ? AND status = 'sent' AND sent_at >= datetime('now', '-60 minutes')").get(jid) as { n: number }).n;
  return naHora < c.maxPorHora;
}

let busy = false;

/** Roda a cada 15s com o worker: em cada grupo com o robô ligado, manda o post cujo horário chegou. */
export async function gradeTick(): Promise<string> {
  if (busy) return "ocupado";
  busy = true;
  try {
    const d = db();
    const day = todayTz();
    const c = gradeConfig();
    const jids = (d.prepare("SELECT DISTINCT jid FROM grade WHERE day = ? AND status = 'queued'").all(day) as { jid: string }[]).map((r) => r.jid);
    const { groupOpen } = await import("./daily.ts");
    const fontes = await import("./fontesgrade.ts");
    // fontes (lib/fontesgrade): oferta pronta entra na fila do grupo de teste e na do de produção ao mesmo tempo
    const { destino, espelho } = fontes.gruposDasFontes();
    // o grupo de teste não tem Mensagens do dia: segue o horário do grupo de produção (7:30 às 23h)
    const aberto = (j: string) => groupOpen(j === espelho && destino ? destino : j);
    fontes.enfileirarFontes(day, aberto);
    for (const j of [destino, espelho]) if (j && !jids.includes(j)) jids.push(j);
    for (const jid of jids) {
      if (!robotOn(jid) && jid !== espelho) continue; // o espelho de teste segue a chave das fontes, não o robô da grade
      // posts das fontes ligados: o grupo posta só o que vem das fontes (Arthur, 10/dez: "não iremos mais usar mineração")
      if (jid === destino || jid === espelho) {
        const tirados = d
          .prepare("UPDATE grade SET status = 'removed', error = 'Só fontes: a mineração não posta' WHERE day = ? AND jid = ? AND status = 'queued' AND COALESCE(source, '') NOT LIKE ?")
          .run(day, jid, `${fontes.FONTE_PREFIXO}%`);
        if (tirados.changes) log("info", `Grade: ${tirados.changes} post(s) minerado(s) tirados da fila em ${groupName(jid)} (só fontes)`);
        if (!aberto(jid)) continue;
        if (jid === espelho) {
          // grupo de teste: tudo que está pronto sai na hora, sem respiro nem teto
          for (let r = fontes.proximaDaFila(jid, day); r; r = fontes.proximaDaFila(jid, day)) {
            await sendRow(r);
            if ((d.prepare("SELECT status FROM grade WHERE id = ?").get(r.id) as { status: string }).status === "queued") break;
          }
          continue;
        }
        // grupo de produção: um por vez, na ordem de chegada, só depois do respiro desde o último post (sem teto se maxPorHora = 0)
        if (!folga(jid, c)) continue;
        const r = fontes.proximaDaFila(jid, day);
        if (r) await sendRow(r);
        continue;
      }
      // grade montada com outro jeito de sortear (ex.: antes dos picos de 12h e 17h): sorteia de novo o que falta, uma vez
      if (getState(shapeKey(jid, day)) !== shapeSig()) {
        const r = await reshuffle(jid, day);
        log("info", `Grade: horários de hoje sorteados de novo em ${groupName(jid)} com os picos ${gradeConfig().peakHours.join(" e ")} (${r.scheduled} posts)`);
      }
      // painel ficou fora do ar: o que passou muito da hora é pulado (não despeja vários de uma vez)
      const lateCut = new Date(Date.now() - c.lateMaxMin * 60e3).toISOString();
      const missed = d.prepare("UPDATE grade SET status = 'missed', error = 'Passou do horário (painel fora do ar ou robô desligado)' WHERE day = ? AND jid = ? AND status = 'queued' AND slot_at < ?").run(day, jid, lateCut);
      if (missed.changes) log("warn", `Grade: ${missed.changes} post(s) pularam o horário em ${groupName(jid)}`);
      if (!groupOpen(jid)) continue;
      if (!folga(jid, c)) continue;
      let row = d.prepare("SELECT * FROM grade WHERE day = ? AND jid = ? AND status = 'queued' AND slot_at <= ? ORDER BY slot_at LIMIT 1").get(day, jid, new Date().toISOString()) as GradeRow | undefined;
      // Arthur, 08/dez: post pulado (oferta acabou, preço subiu, sem foto) não pode deixar buraco no grupo:
      // o próximo da fila (até 30 min à frente) sai no lugar dele, na mesma hora. No máximo 4 tentativas por rodada.
      for (let tent = 0; row && tent < 4; tent++) {
        const motivo = precoMudou(row);
        if (motivo) {
          d.prepare("UPDATE grade SET status = 'removed', error = ? WHERE id = ?").run(motivo, row.id);
          log("info", `Grade: pulado em ${groupName(jid)} · ${row.title.slice(0, 60)}: ${motivo}`);
        } else {
          await sendRow(row);
          const st = (d.prepare("SELECT status FROM grade WHERE id = ?").get(row.id) as { status: string } | undefined)?.status;
          if (st !== "removed") break; // enviado ou falhou no WhatsApp: não puxa outro
        }
        const ate = new Date(Date.now() + 30 * 60e3).toISOString();
        row = d.prepare("SELECT * FROM grade WHERE day = ? AND jid = ? AND status = 'queued' AND slot_at <= ? ORDER BY slot_at LIMIT 1").get(day, jid, ate) as GradeRow | undefined;
        if (row) {
          const agora = new Date().toISOString();
          d.prepare("UPDATE grade SET slot_at = ? WHERE id = ?").run(agora, row.id);
          row = { ...row, slot_at: agora };
        }
      }
    }
    return "ok";
  } finally {
    busy = false;
  }
}

/**
 * Conferência na hora do envio, só com o que os robôs já leram (sem chamar o ML):
 * - Oferta do dia que sumiu da página: houve leitura de Bebês na última hora e o produto não aparece há 8h+;
 * - preço: nunca pula; se há leitura mais nova que a montagem do post, o POR e o % saem com o preço novo.
 * Devolve o motivo para pular, ou null.
 */
export function precoMudou(row: GradeRow): string | null {
  if (!row.por || !row.pkey) return null;
  try {
    const d = db();
    if ((row.source || "").startsWith("Ofertas do dia")) {
      const of = d.prepare("SELECT last_seen FROM mv_items WHERE cat = 'OFERTAS' AND id = ?").get(row.pkey) as { last_seen: string } | undefined;
      const leitura = d.prepare("SELECT 1 FROM ofertas_runs WHERE fonte = 'pagina' AND cat = 'MLB1384' AND status = 'ok' AND at >= datetime('now','-1 hour') LIMIT 1").get();
      // 08/dez: o robô lê só as 5–6 primeiras páginas e a ordem muda o dia todo; sumir delas por 2h não quer dizer que acabou
      // (15 posts pulados à toa). Só pula se não aparece há 8h+.
      if (of && leitura && of.last_seen < (d.prepare("SELECT datetime('now','-8 hours') t").get() as { t: string }).t) return "A oferta do dia acabou (sumiu da página do ML há 8h ou mais)";
    }
    const novo = d.prepare("SELECT por FROM mv_items WHERE id = ? AND last_seen > ? AND por IS NOT NULL ORDER BY last_seen DESC LIMIT 1").get(row.pkey, row.created_at) as { por: number } | undefined;
    // Arthur, 08/dez: mudança de preço entre a coleta e o envio não pula o post ("pode postar do mesmo jeito");
    // se há preço mais novo lido, o post sai com ele (POR e % recalculados).
    if (novo && novo.por !== row.por && (!row.de || row.de > novo.por)) {
      const pct = row.de && row.de > novo.por ? Math.round((1 - novo.por / row.de) * 100) : null;
      d.prepare("UPDATE grade SET por = ?, pct = ? WHERE id = ?").run(novo.por, pct ?? row.pct, row.id);
      row.por = novo.por;
      if (pct != null) row.pct = pct;
    }
  } catch {
    /* tabela das ofertas ainda não criada: manda como está */
  }
  return null;
}

export async function sendRow(row: GradeRow) {
  const d = db();
  d.prepare("UPDATE grade SET status = 'sending' WHERE id = ?").run(row.id);
  try {
    const { sendProductPost } = await import("./productpost.ts");
    // Arthur, 08/dez: post nunca sai sem foto. Tenta a capa, depois as outras fotos do produto; sem nenhuma, pula.
    const fotos = [
      ...new Set(
        [
          row.image_url,
          ...(d.prepare("SELECT url FROM grade_photos WHERE pkey = ? ORDER BY pos, id").all(row.pkey) as { url: string }[]).map((x) => x.url),
          ...(d.prepare("SELECT foto FROM mv_items WHERE id = ? AND foto IS NOT NULL").all(row.pkey) as { foto: string }[]).map((x) =>
            /^https?:/.test(x.foto) ? x.foto : `https://http2.mlstatic.com/D_NQ_NP_2X_${x.foto}-F.jpg`,
          ),
        ].filter((u): u is string => !!u),
      ),
    ].slice(0, 4);
    let enviado = false;
    let ultimoErro: Error | null = null;
    for (const foto of fotos) {
      try {
        await sendProductPost(row.jid, rowText(row), { imageUrl: foto, discountPct: row.pct });
        enviado = true;
        break;
      } catch (e) {
        ultimoErro = e as Error;
        if (!/^imagem/.test(ultimoErro.message)) throw e; // erro do WhatsApp: não tenta de novo aqui
      }
    }
    if (!enviado) {
      const motivo = fotos.length ? `Sem foto: nenhuma das ${fotos.length} fotos baixou (${ultimoErro?.message || "?"})` : "Sem foto: o produto veio sem foto";
      d.prepare("UPDATE grade SET status = 'removed', error = ? WHERE id = ?").run(motivo.slice(0, 300), row.id);
      log("warn", `Grade: pulado em ${groupName(row.jid)} · ${row.title.slice(0, 60)}: ${motivo}`);
      return;
    }
    d.prepare("UPDATE grade SET status = 'sent', sent_at = datetime('now'), error = NULL WHERE id = ?").run(row.id);
    log("info", `Grade: enviado em ${groupName(row.jid)} · ${row.title.slice(0, 60)}`);
  } catch (e) {
    d.prepare("UPDATE grade SET status = 'failed', error = ? WHERE id = ?").run((e as Error).message.slice(0, 300), row.id);
    log("warn", `Grade: falhou em ${groupName(row.jid)} · ${row.title.slice(0, 60)}: ${(e as Error).message}`);
  }
}
