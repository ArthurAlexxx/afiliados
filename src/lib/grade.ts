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
import { db, log } from "./db.ts";
import { getSettings, getState, setState } from "./settings.ts";
import { formatPrice, manchete, renderTemplate } from "./parser.ts";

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
  /** legenda pronta; sem ela, o painel monta no formato padrão */
  text?: string | null;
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
  text: string;
  status: string;
  error: string | null;
  sent_at: string | null;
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
};

export const DEFAULT_GRADE_CONFIG: GradeConfig = { minGapSec: 45, marginMin: 2, repeatDays: 3, lateMaxMin: 10 };

export function gradeConfig(): GradeConfig {
  try {
    return { ...DEFAULT_GRADE_CONFIG, ...JSON.parse(getState("gradeConfig") || "{}") };
  } catch {
    return DEFAULT_GRADE_CONFIG;
  }
}

export function saveGradeConfig(p: Partial<GradeConfig>) {
  const next = { ...gradeConfig() };
  for (const k of Object.keys(DEFAULT_GRADE_CONFIG) as (keyof GradeConfig)[]) {
    const v = Number(p[k]);
    if (p[k] != null && Number.isFinite(v) && v >= 0) next[k] = v;
  }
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
  const list = (getDaily().groups[jid] || []).filter((m) => m.enabled);
  const morning = list.find((m) => m.kind === "morning")?.time || "07:30";
  const night = list.find((m) => m.kind === "night")?.time || "22:00";
  const c = gradeConfig();
  const start = new Date(localToDate(day, morning).getTime() + c.marginMin * 60e3);
  const end = new Date(localToDate(day, night).getTime() - c.marginMin * 60e3);
  return { morning, night, start, end };
}

/**
 * Sorteia n horários entre start e end, todos diferentes e com pelo menos gapMs entre eles.
 * Sorteia n pontos no espaço que sobra depois de reservar os respiros e soma os respiros de volta:
 * os intervalos ficam bem variados (às vezes 1 min, às vezes 6), sem padrão de "a cada X minutos".
 */
export function randomSlots(n: number, start: number, end: number, gapMs: number): number[] {
  if (n <= 0 || end <= start) return [];
  const free = end - start - (n - 1) * gapMs;
  if (free < 0) return randomSlots(Math.floor((end - start) / gapMs) + 1, start, end, gapMs);
  // o primeiro sai logo depois do bom dia e o último logo antes do boa noite (Arthur); o meio é sorteado
  const pts = Array.from({ length: n }, () => Math.random() * free).sort((a, b) => a - b);
  if (n >= 2) {
    pts[0] = 0;
    pts[n - 1] = free;
  } else pts[0] = 0;
  return pts.map((p, i) => Math.round((start + p + i * gapMs) / 1000) * 1000);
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
export function buildText(i: GradeInput): string {
  const pct = i.pct ?? (i.de && i.por && i.de > i.por ? Math.round((1 - i.por / i.de) * 100) : null);
  const d: Record<string, string> = {
    titulo: i.title.trim(),
    preco: i.por ? formatPrice(i.por) : "",
    preco_antigo: i.de && i.por && i.de > i.por ? formatPrice(i.de) : "",
    desconto_pct: pct ? String(pct) : "",
    desconto: pct ? `(-${pct}%)` : "",
    loja_nome: (i.store || "").trim(),
    link: (i.link || "").trim(),
    links: (i.link || "").trim(),
    historico: "",
  };
  d.manchete = manchete(d);
  return renderTemplate(getSettings().template, d);
}

/** Texto do post na hora de enviar: com título, preço e link, monta no formato padrão (espaçado); senão, a legenda pronta. */
export function rowText(r: GradeRow): string {
  if (r.title && r.por && r.link) return buildText({ ...r, image: r.image_url });
  return r.text;
}

function keyOf(i: GradeInput) {
  const k = (i.key || "").toString().trim().toUpperCase().replace(/^MLB-/, "MLB");
  return k || (i.link || "").trim() || i.title.trim().toLowerCase();
}

/* ---------------- montar a grade ---------------- */

export type ImportResult = { day: string; received: number; added: number; repeated: number; duplicated: number; invalid: number; extra: number; first: string | null; last: string | null };

/**
 * Monta (ou remonta) a grade do dia de um grupo com a lista recebida, na ordem dela.
 * replace=true apaga o que ainda não saiu da grade desse dia; o que já saiu fica.
 */
export async function importGrade(jid: string, items: GradeInput[], opts: { day?: string; replace?: boolean } = {}): Promise<ImportResult> {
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
    if (recent.has(pkey)) {
      repeated++;
      continue;
    }
    if (already.has(pkey)) {
      duplicated++;
      continue;
    }
    already.add(pkey);
    keep.push({ ...raw, pkey });
  }

  // horários: da janela do grupo (ou de agora + margem, se o dia já começou)
  const w = await groupWindow(jid, day);
  const start = Math.max(w.start.getTime(), Date.now() + c.marginMin * 60e3);
  const lastSent = d.prepare("SELECT MAX(slot_at) t FROM grade WHERE day = ? AND jid = ? AND status = 'sent'").get(day, jid) as { t: string | null };
  const from = Math.max(start, lastSent.t ? new Date(lastSent.t).getTime() + c.minGapSec * 1000 : 0);
  const slots = randomSlots(keep.length, from, w.end.getTime(), c.minGapSec * 1000);

  const posBase = (d.prepare("SELECT COALESCE(MAX(pos), -1) + 1 p FROM grade WHERE day = ? AND jid = ?").get(day, jid) as { p: number }).p;
  const ins = d.prepare(
    `INSERT INTO grade (day, jid, pos, slot_at, pkey, title, category, source, store, de, por, pct, link, image_url, text, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        i.image || null,
        (i.text || "").trim() || buildText(i),
        slot ? "queued" : "extra",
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
  };
  log("info", `Grade de ${day} em ${groupName(jid)}: ${r.added} produtos de ${r.first} a ${r.last} (${repeated} repetidos e ${duplicated} duplicados ficaram de fora)`);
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
  const slots = randomSlots(rows.length, from, w.end.getTime(), c.minGapSec * 1000);
  const up = d.prepare("UPDATE grade SET slot_at = ?, status = ? WHERE id = ?");
  rows.forEach((r, k) => up.run(slots[k] ? new Date(slots[k]).toISOString() : null, slots[k] ? "queued" : "extra", r.id));
  return { scheduled: slots.length, extra: rows.length - slots.length };
}

export function listGrade(jid: string, day = todayTz()): GradeRow[] {
  return db().prepare("SELECT * FROM grade WHERE day = ? AND jid = ? ORDER BY slot_at IS NULL, slot_at, pos").all(day, jid) as GradeRow[];
}

/* ---------------- o robô ---------------- */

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
    for (const jid of jids) {
      if (!robotOn(jid)) continue;
      // painel ficou fora do ar: o que passou muito da hora é pulado (não despeja vários de uma vez)
      const lateCut = new Date(Date.now() - c.lateMaxMin * 60e3).toISOString();
      const missed = d.prepare("UPDATE grade SET status = 'missed', error = 'Passou do horário (painel fora do ar ou robô desligado)' WHERE day = ? AND jid = ? AND status = 'queued' AND slot_at < ?").run(day, jid, lateCut);
      if (missed.changes) log("warn", `Grade: ${missed.changes} post(s) pularam o horário em ${groupName(jid)}`);
      if (!groupOpen(jid)) continue;
      const row = d.prepare("SELECT * FROM grade WHERE day = ? AND jid = ? AND status = 'queued' AND slot_at <= ? ORDER BY slot_at LIMIT 1").get(day, jid, new Date().toISOString()) as GradeRow | undefined;
      if (!row) continue;
      await sendRow(row);
    }
    return "ok";
  } finally {
    busy = false;
  }
}

export async function sendRow(row: GradeRow) {
  const d = db();
  d.prepare("UPDATE grade SET status = 'sending' WHERE id = ?").run(row.id);
  try {
    const { sendProductPost } = await import("./productpost.ts");
    try {
      await sendProductPost(row.jid, rowText(row), { imageUrl: row.image_url, discountPct: row.pct });
    } catch (e) {
      // foto que não baixa não segura o post: vai só o texto
      if (!row.image_url || !/^imagem/.test((e as Error).message)) throw e;
      await sendProductPost(row.jid, rowText(row), { discountPct: row.pct });
    }
    d.prepare("UPDATE grade SET status = 'sent', sent_at = datetime('now'), error = NULL WHERE id = ?").run(row.id);
    log("info", `Grade: enviado em ${groupName(row.jid)} · ${row.title.slice(0, 60)}`);
  } catch (e) {
    d.prepare("UPDATE grade SET status = 'failed', error = ? WHERE id = ?").run((e as Error).message.slice(0, 300), row.id);
    log("warn", `Grade: falhou em ${groupName(row.jid)} · ${row.title.slice(0, 60)}: ${(e as Error).message}`);
  }
}
