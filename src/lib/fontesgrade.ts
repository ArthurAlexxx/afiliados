/**
 * Posts das fontes (Arthur, 10/dez: "trocar nossos produtos pelos dos grupos... não é só mandar no grupo depois de pegar
 * todas as infos e os agentes trabalharem?").
 *
 * Com a chave ligada (tela /fontes), a oferta que um grupo de fonte manda vira o nosso post (nicho, link nosso, foto escolhida
 * pelo agente e o texto no nosso formato, com o preço, o DE e o cupom do grupo) e entra na fila do grupo de teste, que manda
 * na hora, e na do grupo de produção, que manda na ordem de chegada com o respiro de 3 min (lib/grade). Com a chave ligada
 * a grade minerada não posta (Arthur, 10/dez: "não iremos mais usar mineração, tudo é vindo das fontes").
 */
import { db, log } from "./db.ts";
import { getState, setState } from "./settings.ts";
import { gradeConfig, todayTz, type GradeRow } from "./grade.ts";
import { normKey } from "./gradephotos.ts";
import { previaPronta, type PreviaItem } from "./fontesprevia.ts";
import { feedGroup } from "./telegram.ts";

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

/**
 * Só entra na fila a oferta que o grupo mandou há até isso: ligar a chave ou reiniciar o painel não puxa oferta velha.
 * Depois de entrar, a oferta espera na fila do grupo o quanto precisar (Arthur, 10/dez: "espera os 3 minutos... deixa na fila").
 */
const RECENTE_MS = 15 * 60e3;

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

/** Grupo de destino com os posts das fontes ligados: só as fontes postam nele, a grade minerada não sai. */
export function postaSoFontes(jid: string) {
  return fontesNaGradeLigado() && destinoDasFontes() === jid;
}

/**
 * Grupo de produção das fontes, lido da configuração dos grupos (não da prévia): logo depois de um deploy a prévia ainda
 * não está pronta, e sem isto a grade minerada voltava a postar até ela ficar pronta.
 */
export const destinoDasFontes = () => feedGroup("baby")?.jid || null;

/** Grupos que recebem as ofertas das fontes: o de produção (destino da prévia) e o espelho de teste. */
export function gruposDasFontes(): { destino: string | null; espelho: string | null } {
  if (!fontesNaGradeLigado()) return { destino: null, espelho: null };
  return { destino: destinoDasFontes(), espelho: espelhoJid() };
}

/**
 * Fluxo das fontes (Arthur, 10/dez): a oferta chega da fonte, vira o nosso layout e, pronta, entra ao mesmo tempo na fila
 * do grupo de teste e na do grupo de produção (linha da grade com o horário em que ficou pronta). O teste manda na hora;
 * a produção manda na ordem de chegada, respeitando o respiro desde o último post (lib/grade).
 * Não repete produto postado no grupo nos últimos repeatDays nem o que já entrou na fila de hoje.
 */
export function enfileirarFontes(day: string, aberto: (jid: string) => boolean): number {
  const previa = previaPronta();
  const { destino, espelho } = gruposDasFontes();
  // fora do horário do grupo (antes das 7:30, depois das 23h) a oferta não entra: não acumula fila para a manhã
  const grupos = [destino, espelho].filter((j): j is string => !!j && aberto(j));
  if (!previa || !grupos.length) return 0;
  const d = db();
  const c = gradeConfig();
  const agora = Date.now();
  const novas = previa.itens.filter((i) => pronta(i) && agora - ultimaVez(i) <= RECENTE_MS).sort((a, b) => ultimaVez(a) - ultimaVez(b));
  let n = 0;
  for (const jid of grupos) {
    for (const it of novas) {
      const pkey = normKey(it.pkey!);
      if (d.prepare("SELECT 1 FROM grade WHERE day = ? AND jid = ? AND pkey = ? AND source LIKE ? LIMIT 1").get(day, jid, pkey, `${FONTE_PREFIXO}%`)) continue;
      // produto já postado no grupo de produção (ou neste) nos últimos repeatDays é pulado: o teste mostra só o que a produção mandaria
      if (d.prepare("SELECT 1 FROM grade WHERE jid IN (?, ?) AND pkey = ? AND status IN ('sent','sending') AND sent_at >= datetime('now', ?) LIMIT 1").get(jid, destino || jid, pkey, `-${Math.max(1, c.repeatDays) * 24} hours`)) continue;
      const pos = (d.prepare("SELECT COALESCE(MAX(pos), -1) + 1 p FROM grade WHERE day = ? AND jid = ?").get(day, jid) as { p: number }).p;
      d.prepare(
        `INSERT INTO grade (day, jid, pos, slot_at, pkey, title, source, de, por, pct, link, image_url, text, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued')`,
      ).run(day, jid, pos, new Date().toISOString(), pkey, it.titulo, `${FONTE_PREFIXO}${it.fontes[0].grupo}`.slice(0, 120), it.de, it.por, it.pct, it.linkNosso, it.foto, it.texto);
      n++;
    }
  }
  return n;
}

/** Próxima oferta das fontes na fila do grupo (a que entrou primeiro), ou null. */
export function proximaDaFila(jid: string, day = todayTz()): GradeRow | null {
  return (db().prepare("SELECT * FROM grade WHERE day = ? AND jid = ? AND status = 'queued' AND source LIKE ? ORDER BY slot_at, id LIMIT 1").get(day, jid, `${FONTE_PREFIXO}%`) as GradeRow | undefined) || null;
}
