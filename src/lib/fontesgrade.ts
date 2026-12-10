/**
 * Posts das fontes (Arthur, 10/dez: "trocar nossos produtos pelos dos grupos... não é só mandar no grupo depois de pegar
 * todas as infos e os agentes trabalharem?").
 *
 * Com a chave ligada (tela /fontes), a oferta que um grupo de fonte manda vai para o nosso grupo de bebê assim que fica
 * pronta (nicho, link nosso, foto oficial, página do anúncio lida para a loja e o DE real), sem esperar horário. Só segura pelos limites do grupo
 * (respiro mínimo entre posts e teto por hora, em lib/grade). A grade minerada vira reserva: um post dela só sai se as
 * fontes ficaram QUIETO_MIN sem mandar nada; se não, o horário dele é pulado.
 */
import { db, log } from "./db.ts";
import { getState, setState } from "./settings.ts";
import { gradeConfig, todayTz, type GradeRow } from "./grade.ts";
import { normKey } from "./gradephotos.ts";
import { previaPronta, type PreviaItem } from "./fontesprevia.ts";
import { extrasDaPagina, precoDaPagina } from "./detalhes.ts";

export const FONTE_PREFIXO = "Fontes · ";
export const fontesNaGradeLigado = () => getState("fontesNaGrade") === "1";
export function setFontesNaGrade(on: boolean) {
  setState("fontesNaGrade", on ? "1" : "0");
  log("info", `Posts das fontes ${on ? "ligados: as ofertas dos grupos de fonte vão direto para o grupo" : "desligados: a grade volta a ser só a mineração"}`);
}

/** Oferta que um grupo mandou há mais que isso não sai (pode ter acabado). */
const FRESCA_MS = 3 * 3600e3;
/**
 * A página do anúncio (lida pelo robô do app) traz a loja, o frete, as parcelas e o preço riscado (DE real).
 * A oferta espera essa leitura até ESPERA_PAGINA_MS desde que chegou; depois sai com o que tiver (DE só se for real).
 */
const ESPERA_PAGINA_MS = 6 * 60e3; // uma volta do robô (confere a fila a cada 4 min)
/** Desconto mínimo para o post mostrar o DE e o "Baixou X%". */
const DESCONTO_MIN = 10;
const paginaLida = (i: PreviaItem) => !!extrasDaPagina(normKey(i.pkey!));

/** Sem post das fontes há esse tempo, a grade minerada volta a postar nos horários dela. */
export const QUIETO_MIN = 20;

const ultimaVez = (i: PreviaItem) => Math.max(...i.fontes.map((f) => f.quando));
const pronta = (i: PreviaItem) => i.ok && !!i.pkey && !!i.linkNosso && !!i.texto && !!i.foto && !!i.por && i.nicho?.ok === true;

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
  if (!fontesNaGradeLigado() || !previa || previa.destino !== jid) return null;
  const d = db();
  const c = gradeConfig();
  const agora = Date.now();
  const recentes = new Set(
    (d.prepare("SELECT pkey FROM grade WHERE jid = ? AND status IN ('sent','sending') AND sent_at >= datetime('now', ?)").all(jid, `-${Math.max(1, c.repeatDays) * 24} hours`) as { pkey: string }[]).map((r) => r.pkey),
  );
  const it = previa.itens
    .filter((i) => pronta(i) && agora - ultimaVez(i) <= FRESCA_MS && !recentes.has(normKey(i.pkey!)))
    .filter((i) => paginaLida(i) || agora - Math.min(...i.fontes.map((f) => f.quando)) >= ESPERA_PAGINA_MS)
    .filter((i) => !d.prepare("SELECT 1 FROM grade WHERE day = ? AND jid = ? AND pkey = ? AND source LIKE ? LIMIT 1").get(day, jid, normKey(i.pkey!), `${FONTE_PREFIXO}%`))
    .sort((a, b) => ultimaVez(b) - ultimaVez(a))[0];
  if (!it) return null;
  const pkey = normKey(it.pkey!);
  // DE e POR da página do anúncio valem mais (o preço riscado é o DE real); sem ela, o da prévia (grupo ou maior visto)
  const pg = precoDaPagina(pkey);
  const de = pg?.original ?? (it.de && it.de > (pg?.preco ?? it.por!) ? it.de : null);
  const por = pg?.preco ?? it.por;
  const pct0 = de && por && de > por ? Math.round((1 - por / de) * 100) : 0;
  // desconto pequeno (Arthur, 10/dez: "2%?") não vira destaque: abaixo de DESCONTO_MIN sai só com o POR
  const pct = pct0 >= DESCONTO_MIN ? pct0 : null;
  // o mesmo produto minerado mais tarde no dia sai da grade (vai pelas fontes, agora)
  d.prepare("UPDATE grade SET status = 'removed', error = 'Saiu pelas fontes' WHERE day = ? AND jid = ? AND pkey = ? AND status = 'queued'").run(day, jid, pkey);
  const pos = (d.prepare("SELECT COALESCE(MAX(pos), -1) + 1 p FROM grade WHERE day = ? AND jid = ?").get(day, jid) as { p: number }).p;
  const r = d
    .prepare(
      `INSERT INTO grade (day, jid, pos, slot_at, pkey, title, source, de, por, pct, link, image_url, text, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued')`,
    )
    .run(day, jid, pos, new Date().toISOString(), pkey, it.titulo, `${FONTE_PREFIXO}${it.fontes[0].grupo}`.slice(0, 120), pct ? de : null, por, pct, it.linkNosso, it.foto, it.texto);
  return d.prepare("SELECT * FROM grade WHERE id = ?").get(r.lastInsertRowid) as GradeRow;
}
