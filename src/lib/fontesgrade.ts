/**
 * Posts das fontes (Arthur, 10/dez: "trocar nossos produtos pelos dos grupos... não é só mandar no grupo depois de pegar
 * todas as infos e os agentes trabalharem?").
 *
 * Com a chave ligada (tela /fontes), a oferta que um grupo de fonte manda vira o nosso post (nicho, link nosso, foto escolhida
 * pelo agente e o texto no nosso formato, com o preço, o DE e o cupom do grupo) e sai no grupo assim que fica pronta
 * (respiro e teto da config em lib/grade, hoje zerados). Com a chave ligada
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
 * Só entra na fila a oferta que o grupo mandou há até isso: ligar a chave ou reiniciar o painel não puxa oferta velha.
 * Depois de entrar, a oferta espera na fila do grupo o quanto precisar (Arthur, 10/dez: "espera os 3 minutos... deixa na fila").
 */
const RECENTE_MS = 7 * 60e3; // pouco acima da espera da galeria: depois de um deploy não despeja o que chegou antes
/** Quanto a oferta espera o robô da VPS ler a galeria para o agente de fotos escolher; depois sai com a foto principal. */
const ESPERA_FOTO_MS = 5 * 60e3;
/**
 * Só espera a galeria se o robô da VPS está dando conta: pedido pendente há mais de 8 min = robô parado (fora do ar,
 * verificação do ML, outro robô usando a conta), e aí nenhum post fica segurando (Arthur, 10/dez: "tá tudo muito bugado").
 */
function roboEmDia(): boolean {
  try {
    const r = db().prepare("SELECT MIN(pedido_at) t FROM produto_detalhes WHERE status = 'pendente'").get() as { t: string | null } | undefined;
    return !r?.t || Date.now() - Date.parse(r.t.replace(" ", "T") + "Z") < 8 * 60e3;
  } catch {
    return false; // sem a tabela do robô: não espera
  }
}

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


/**
 * Fluxo das fontes (Arthur, 10/dez): a oferta chega da fonte, vira o nosso layout e, pronta, entra na fila do grupo
 * (linha da grade com o horário em que ficou pronta), que manda na ordem de chegada com o respiro e o teto da config
 * (hoje 0 e 0: "ficou pronto pode postar"). Não repete produto postado nos últimos repeatDays nem o que já entrou hoje.
 */
export function enfileirarFontes(day: string, aberto: (jid: string) => boolean): number {
  const previa = previaPronta();
  const destino = fontesNaGradeLigado() ? destinoDasFontes() : null;
  // fora do horário do grupo (antes das 7:30, depois das 23h) a oferta não entra: não acumula fila para a manhã
  const grupos = [destino].filter((j): j is string => !!j && aberto(j));
  if (!previa || !grupos.length) return 0;
  const d = db();
  const c = gradeConfig();
  const agora = Date.now();
  const espera = roboEmDia() ? ESPERA_FOTO_MS : 0;
  const novas = previa.itens.filter((i) => pronta(i) && agora - ultimaVez(i) <= RECENTE_MS && (!i.fotoPendente || agora - ultimaVez(i) >= espera)).sort((a, b) => ultimaVez(a) - ultimaVez(b));
  let n = 0;
  for (const jid of grupos) {
    for (const it of novas) {
      const pkey = normKey(it.pkey!);
      if (d.prepare("SELECT 1 FROM grade WHERE day = ? AND jid = ? AND pkey = ? AND source LIKE ? LIMIT 1").get(day, jid, pkey, `${FONTE_PREFIXO}%`)) continue;
      if (d.prepare("SELECT 1 FROM grade WHERE jid = ? AND pkey = ? AND status IN ('sent','sending') AND sent_at >= datetime('now', ?) LIMIT 1").get(jid, pkey, `-${Math.max(1, c.repeatDays) * 24} hours`)) continue;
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
