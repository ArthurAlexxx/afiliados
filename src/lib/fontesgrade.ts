/**
 * Posts das fontes (Arthur, 10/dez: "trocar nossos produtos pelos dos grupos... nosso sistema apenas iria nichar o produto,
 * escolher imagem e texto do post").
 *
 * Com a chave ligada (tela /fontes), as ofertas que os grupos de fonte mandam viram posts do nosso grupo de bebê:
 * cada oferta nova (já no nicho, com foto oficial e o texto da prévia) toma o horário do próximo post minerado da grade.
 * O ritmo da grade (horários, picos, respiro) fica igual; a mineração vira reserva e só sai nas horas em que as fontes
 * não mandam nada. Desligar a chave para as trocas na hora; o que ainda está na grade segue normal.
 */
import { db, log } from "./db.ts";
import { getState, setState } from "./settings.ts";
import { gradeConfig, groupWindow, todayTz } from "./grade.ts";
import { normKey } from "./gradephotos.ts";
import type { Previa, PreviaItem } from "./fontesprevia.ts";

export const FONTE_PREFIXO = "Fontes · ";
export const fontesNaGradeLigado = () => getState("fontesNaGrade") === "1";
export function setFontesNaGrade(on: boolean) {
  setState("fontesNaGrade", on ? "1" : "0");
  log("info", `Posts das fontes ${on ? "ligados: as ofertas dos grupos de fonte tomam o lugar dos posts minerados" : "desligados: a grade volta a ser só a mineração"}`);
}

/** Oferta que um grupo mandou há mais que isso não entra (pode ter acabado). */
const FRESCA_MS = 3 * 3600e3;
/** Só toma horários dos próximos 45 min: a oferta sai enquanto está quente; as outras esperam a próxima rodada. */
const HORIZONTE_MS = 45 * 60e3;

const ultimaVez = (i: PreviaItem) => Math.max(...i.fontes.map((f) => f.quando));
const pronta = (i: PreviaItem) => i.ok && !!i.pkey && !!i.linkNosso && !!i.texto && !!i.foto && !!i.por && i.nicho?.ok === true;

/** Situação de cada produto das fontes na grade de hoje (para a tela /fontes). */
export function fontesNaGradeHoje(jid: string | null, day = todayTz()) {
  if (!jid) return {};
  const rows = db()
    .prepare("SELECT pkey, status, slot_at, sent_at FROM grade WHERE day = ? AND jid = ? AND source LIKE ? ORDER BY id")
    .all(day, jid, `${FONTE_PREFIXO}%`) as { pkey: string; status: string; slot_at: string | null; sent_at: string | null }[];
  return Object.fromEntries(rows.map((r) => [r.pkey, { status: r.status, slot_at: r.slot_at }]));
}

export async function fontesNaGrade(previa: Previa): Promise<{ trocados: number }> {
  const jid = previa.destino;
  if (!fontesNaGradeLigado() || !jid) return { trocados: 0 };
  const d = db();
  const day = todayTz();
  const agora = Date.now();
  const w = await groupWindow(jid, day);
  if (agora < w.start.getTime() - 30 * 60e3 || agora > w.end.getTime()) return { trocados: 0 };

  const c = gradeConfig();
  const recentes = new Set(
    (
      d.prepare("SELECT pkey FROM grade WHERE jid = ? AND status IN ('sent','sending') AND sent_at >= datetime('now', ?)").all(jid, `-${Math.max(1, c.repeatDays) * 24} hours`) as { pkey: string }[]
    ).map((r) => r.pkey),
  );
  const hoje = d.prepare("SELECT id, status, source FROM grade WHERE day = ? AND jid = ? AND pkey = ? AND status IN ('queued','sent','sending')");

  const candidatos = previa.itens
    .filter((i) => pronta(i) && agora - ultimaVez(i) <= FRESCA_MS && !recentes.has(normKey(i.pkey!)))
    .sort((a, b) => ultimaVez(b) - ultimaVez(a));
  if (!candidatos.length) return { trocados: 0 };

  // horários livres: os próximos posts minerados (não das fontes) que ainda vão sair
  const livres = d
    .prepare(
      `SELECT id, slot_at, pos FROM grade WHERE day = ? AND jid = ? AND status = 'queued' AND slot_at > ? AND slot_at <= ?
         AND COALESCE(source, '') NOT LIKE ? ORDER BY slot_at`,
    )
    .all(day, jid, new Date(agora + 2 * 60e3).toISOString(), new Date(agora + HORIZONTE_MS).toISOString(), `${FONTE_PREFIXO}%`) as { id: number; slot_at: string; pos: number }[];

  const reserva = d.prepare("UPDATE grade SET status = 'removed', error = ? WHERE id = ?");
  const ins = d.prepare(
    `INSERT INTO grade (day, jid, pos, slot_at, pkey, title, category, source, store, de, por, pct, link, image_url, text, status)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?, NULL, ?, ?, ?, ?, ?, ?, 'queued')`,
  );
  let trocados = 0;
  for (const it of candidatos) {
    const pkey = normKey(it.pkey!);
    const ja = hoje.all(day, jid, pkey) as { id: number; status: string; source: string | null }[];
    if (ja.some((r) => r.status !== "queued" || (r.source || "").startsWith(FONTE_PREFIXO))) continue; // já saiu ou já está como fonte
    const slot = livres.shift();
    if (!slot) break;
    d.exec("BEGIN");
    try {
      // o mesmo produto minerado mais tarde no dia sai daqui (vai pelas fontes, agora)
      for (const r of ja) reserva.run("Saiu pelas fontes", r.id);
      reserva.run("Reserva: o horário foi para uma oferta das fontes", slot.id);
      ins.run(day, jid, slot.pos, slot.slot_at, pkey, it.titulo, `${FONTE_PREFIXO}${it.fontes[0].grupo}`.slice(0, 120), it.de, it.por, it.pct, it.linkNosso, it.foto, it.texto);
      d.exec("COMMIT");
      trocados++;
    } catch (e) {
      d.exec("ROLLBACK");
      log("warn", `Posts das fontes: ${(e as Error).message}`);
    }
  }
  if (trocados) log("info", `Posts das fontes: ${trocados} oferta(s) dos grupos tomaram o horário de posts minerados (${candidatos.length} frescas no nicho)`);
  return { trocados };
}
