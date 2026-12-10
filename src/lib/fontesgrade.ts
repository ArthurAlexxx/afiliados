/**
 * Posts das fontes (Arthur, 10/dez: "trocar nossos produtos pelos dos grupos... não é só mandar no grupo depois de pegar
 * todas as infos e os agentes trabalharem?").
 *
 * Com a chave ligada (tela /fontes), a oferta que um grupo de fonte manda vai para o nosso grupo de bebê assim que fica
 * pronta (nicho, link nosso, foto escolhida pelo agente e o texto no nosso formato, com o preço, o DE e o cupom do grupo), sem esperar horário. Só segura pelos limites do grupo
 * (respiro mínimo entre posts e teto por hora, em lib/grade). A grade minerada vira reserva: um post dela só sai se as
 * fontes ficaram QUIETO_MIN sem mandar nada; se não, o horário dele é pulado.
 */
import { db, log } from "./db.ts";
import { getState, setState } from "./settings.ts";
import { gradeConfig, todayTz, type GradeRow } from "./grade.ts";
import { normKey } from "./gradephotos.ts";
import { previaPronta, type PreviaItem } from "./fontesprevia.ts";

export const FONTE_PREFIXO = "Fontes · ";
export const fontesNaGradeLigado = () => getState("fontesNaGrade") === "1";
export function setFontesNaGrade(on: boolean) {
  setState("fontesNaGrade", on ? "1" : "0");
  log("info", `Posts das fontes ${on ? "ligados: as ofertas dos grupos de fonte vão direto para o grupo" : "desligados: a grade volta a ser só a mineração"}`);
}

/**
 * Grupo espelho de teste (Arthur, 10/dez: "crie um grupo eu e o meu número privado e poste como se não tivesse delay
 * nem teto"): recebe as mesmas ofertas das fontes, na hora em que ficam prontas, sem respiro nem teto, para ver o volume real.
 */
export const ESPELHO_NOME = "Teste fontes · sem limite";
export const espelhoJid = () => getState("fontesEspelho") || null;

export async function criarEspelho(privado: string): Promise<string> {
  const ja = espelhoJid();
  if (ja) return ja;
  const { Evolution } = await import("./evolution.ts");
  const { getSettings } = await import("./settings.ts");
  const r = await new Evolution(getSettings()).createGroup(ESPELHO_NOME, [privado]);
  const jid = r.id || r.groupJid;
  if (!jid) throw new Error(`a Evolution não devolveu o grupo: ${JSON.stringify(r).slice(0, 200)}`);
  db().prepare("INSERT INTO groups (jid, name, role) VALUES (?, ?, 'teste') ON CONFLICT(jid) DO UPDATE SET name = excluded.name, role = 'teste'").run(jid, ESPELHO_NOME);
  setState("fontesEspelho", jid);
  log("info", `Posts das fontes: grupo espelho criado (${ESPELHO_NOME})`);
  return jid;
}

/** Oferta que um grupo mandou há mais que isso não sai (pode ter acabado). */
const FRESCA_MS = 15 * 60e3; // oferta que espera mais que isso (fila do respiro, painel reiniciado) é descartada: não despeja fila
/** Sem post das fontes há esse tempo, a grade minerada volta a postar nos horários dela. */
export const QUIETO_MIN = 20;

const ultimaVez = (i: PreviaItem) => Math.max(...i.fontes.map((f) => f.quando));
/** Só oferta com DE e POR do grupo (desconto de 10%+, regra da prévia): Arthur, 10/dez "só postamos com de e por". */
const pronta = (i: PreviaItem) => i.ok && !!i.pkey && !!i.linkNosso && !!i.texto && !!i.foto && !!i.por && !!i.de && !!i.pct && i.nicho?.ok === true;

/** Situação de cada produto das fontes na grade de hoje (para a tela /fontes). */
export function fontesNaGradeHoje(jid: string | null, day = todayTz()) {
  if (!jid) return {};
  const rows = db()
    .prepare("SELECT pkey, status, slot_at FROM grade WHERE day = ? AND jid = ? AND source LIKE ? ORDER BY id")
    .all(day, jid, `${FONTE_PREFIXO}%`) as { pkey: string; status: string; slot_at: string | null }[];
  return Object.fromEntries(rows.map((r) => [r.pkey, { status: r.status, slot_at: r.slot_at }]));
}

/** As fontes postaram nos últimos QUIETO_MIN minutos neste grupo (a grade minerada espera). */
export function fontesAtivas(jid: string) {
  if (!fontesNaGradeLigado() || previaPronta()?.destino !== jid) return false;
  return !!db()
    .prepare("SELECT 1 FROM grade WHERE jid = ? AND source LIKE ? AND status IN ('sent','sending') AND sent_at >= datetime('now', ?) LIMIT 1")
    .get(jid, `${FONTE_PREFIXO}%`, `-${QUIETO_MIN} minutes`);
}

/**
 * Próxima oferta das fontes para este grupo, já como linha da grade (horário = agora), ou null.
 * A mais recente primeiro; não repete produto postado nos últimos repeatDays nem o que já está na grade de hoje.
 */
export function proximaDaFonte(jid: string, day = todayTz()): GradeRow | null {
  const previa = previaPronta();
  if (!fontesNaGradeLigado() || !previa || (previa.destino !== jid && espelhoJid() !== jid)) return null;
  const d = db();
  const c = gradeConfig();
  const agora = Date.now();
  const recentes = new Set(
    (d.prepare("SELECT pkey FROM grade WHERE jid = ? AND status IN ('sent','sending') AND sent_at >= datetime('now', ?)").all(jid, `-${Math.max(1, c.repeatDays) * 24} hours`) as { pkey: string }[]).map((r) => r.pkey),
  );
  const it = previa.itens
    .filter((i) => pronta(i) && agora - ultimaVez(i) <= FRESCA_MS && !recentes.has(normKey(i.pkey!)))
    .filter((i) => !d.prepare("SELECT 1 FROM grade WHERE day = ? AND jid = ? AND pkey = ? AND source LIKE ? LIMIT 1").get(day, jid, normKey(i.pkey!), `${FONTE_PREFIXO}%`))
    .sort((a, b) => ultimaVez(b) - ultimaVez(a))[0];
  if (!it) return null;
  const pkey = normKey(it.pkey!);
  // o mesmo produto minerado mais tarde no dia sai da grade (vai pelas fontes, agora)
  d.prepare("UPDATE grade SET status = 'removed', error = 'Saiu pelas fontes' WHERE day = ? AND jid = ? AND pkey = ? AND status = 'queued'").run(day, jid, pkey);
  const pos = (d.prepare("SELECT COALESCE(MAX(pos), -1) + 1 p FROM grade WHERE day = ? AND jid = ?").get(day, jid) as { p: number }).p;
  const r = d
    .prepare(
      `INSERT INTO grade (day, jid, pos, slot_at, pkey, title, source, de, por, pct, link, image_url, text, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued')`,
    )
    .run(day, jid, pos, new Date().toISOString(), pkey, it.titulo, `${FONTE_PREFIXO}${it.fontes[0].grupo}`.slice(0, 120), it.de, it.por, it.pct, it.linkNosso, it.foto, it.texto);
  return d.prepare("SELECT * FROM grade WHERE id = ?").get(r.lastInsertRowid) as GradeRow;
}
