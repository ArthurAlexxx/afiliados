/**
 * Posts das fontes (Arthur, 10/dez: "trocar nossos produtos pelos dos grupos... não é só mandar no grupo depois de pegar
 * todas as infos e os agentes trabalharem?").
 *
 * Com a chave ligada (tela /fontes), a oferta que um grupo de fonte manda vira o nosso post (nicho, link nosso, foto principal
 * do anúncio com a nossa marca d'água e o texto no nosso formato, com o preço, o DE e o cupom do grupo) e sai no grupo assim que fica pronta
 * (respiro e teto da config em lib/grade, hoje zerados). Com a chave ligada
 * a grade minerada não posta (Arthur, 10/dez: "não iremos mais usar mineração, tudo é vindo das fontes").
 *
 * Cada nicho (lib/nichosfonte) tem a sua chave, o seu grupo e a sua prévia: nada de um nicho vai para o grupo do outro.
 */
import { db, log } from "./db.ts";
import { getState, setState } from "./settings.ts";
import { gradeConfig, todayTz, type GradeRow } from "./grade.ts";
import { normKey } from "./gradephotos.ts";
import { chaveProduto, previaPronta, type PreviaItem } from "./fontesprevia.ts";
import { grupoDoNicho, LISTA_NICHOS_FONTE, NICHOS_FONTE, type NichoFonteId } from "./nichosfonte.ts";

export const FONTE_PREFIXO = "Fontes · ";
export const fontesNaGradeLigado = (nicho: NichoFonteId) => getState(NICHOS_FONTE[nicho].chave) === "1";
export function setFontesNaGrade(nicho: NichoFonteId, on: boolean) {
  const n = NICHOS_FONTE[nicho];
  setState(n.chave, on ? "1" : "0");
  if (on) setState(`${n.chave}:desde`, String(Date.now()));
  log("info", `Posts das fontes (${n.nome}) ${on ? "ligados: as ofertas dos grupos de fonte vão direto para o grupo" : "desligados: a grade volta a ser só a mineração"}`);
}

/**
 * Só entra na fila a oferta que o grupo mandou há poucos minutos: o post sai assim que fica pronto (Arthur, 10/dez:
 * "como vier a gente posta"), e um deploy ou a chave ligada não despejam o que chegou antes.
 */
const RECENTE_MS = 8 * 60e3; // a prévia leva 2 a 3 min para ficar pronta (link, nicho, nome e frase) quando chegam várias juntas
/**
 * E só a que chegou depois que o painel subiu e a chave foi ligada: deploy ou chave ligada nunca postam o que já tinha
 * chegado (Arthur, 10/dez: "a partir de agora só, se não vai spamar muito").
 */
const SUBIU = Date.now();
const desde = (nicho: NichoFonteId) =>
  Math.max(SUBIU, Number(getState(`${NICHOS_FONTE[nicho].chave}:desde`) || (nicho === "bebe" ? getState("fontesNaGradeDesde") : 0) || 0));

const ultimaVez = (i: PreviaItem) => Math.max(...i.fontes.map((f) => f.quando));

/** Fonte que só vale para um tema (Arthur, 10/dez: "o grupo além dos relógios, se eles colocarem sapato lá, não precisa
 *  postar no nosso"). A oferta que veio só dessas fontes precisa ser do tema; vinda também de outra fonte, vale. */
const FONTES_DE_TEMA: { grupo: RegExp; titulo: RegExp; tema: string }[] = [
  { grupo: /al[ée]m dos rel[óo]gios/i, titulo: /rel[óo]gio|smartwatch|smart ?band/i, tema: "relógio" },
];

function foraDoTemaDaFonte(i: PreviaItem): string | null {
  for (const f of FONTES_DE_TEMA) {
    const soDela = i.fontes.length > 0 && i.fontes.every((x) => f.grupo.test(x.grupo));
    if (soDela && !f.titulo.test(i.titulo || "")) return `Dessa fonte só vai ${f.tema}`;
  }
  return null;
}

/** O mesmo produto em outro anúncio (outro MLB) já saiu ou está na fila do grupo: mesmo título sem as palavras genéricas. */
function mesmoProdutoNoGrupo(jid: string, pkey: string, i: PreviaItem, repeatDays: number): boolean {
  const alvo = chaveProduto(i.titulo || "");
  if (!alvo) return false;
  const rows = db()
    .prepare(
      `SELECT title FROM grade WHERE jid = ? AND pkey <> ? AND source LIKE ?
       AND (status IN ('queued','extra','sending') OR (status = 'sent' AND sent_at >= datetime('now', ?)))`,
    )
    .all(jid, pkey, `${FONTE_PREFIXO}%`, `-${Math.max(1, repeatDays) * 24} hours`) as { title: string }[];
  return rows.some((r) => chaveProduto(r.title || "") === alvo);
}

/**
 * Por que a oferta não vai ao grupo (null = vai). A mesma regra decide a fila e o aviso de cada oferta na tela /fontes
 * (Arthur, 10/dez: "coloque no painel o porque que esses itens são colocados no nosso layout mas não sobem").
 * Só oferta com DE e POR do grupo (desconto de 10%+): "só postamos com de e por".
 */
function motivoFora(i: PreviaItem, jid: string | null, aberto: boolean, ctx: { nicho: NichoFonteId; agora: number; inicio: number; repeatDays: number }): string | null {
  if (!i.ok) return "Não deu para montar o post";
  if (i.nicho?.ok === false) return "Fora do nicho";
  if (!i.nicho) return "Ainda sem a checagem de nicho";
  const tema = foraDoTemaDaFonte(i);
  if (tema) return tema;
  if (!i.de || !i.pct) return "O grupo não mandou o preço DE (só postamos com DE e POR, 10% ou mais de desconto)";
  if (!i.foto) return "Sem foto do produto";
  if (!i.pkey || !i.linkNosso || !i.texto) return "Post incompleto (sem o nosso link ou o texto)";
  if (!fontesNaGradeLigado(ctx.nicho)) return "Posts das fontes desligados";
  if (!jid) return "Sem grupo de destino";
  const d = db();
  const pkey = normKey(i.pkey);
  if (d.prepare("SELECT 1 FROM grade WHERE jid = ? AND pkey = ? AND status IN ('sent','sending') AND sent_at >= datetime('now', ?) LIMIT 1").get(jid, pkey, `-${Math.max(1, ctx.repeatDays) * 24} hours`))
    return `Já postado no grupo nos últimos ${ctx.repeatDays} dias`;
  if (mesmoProdutoNoGrupo(jid, pkey, i, ctx.repeatDays)) return `O mesmo produto (outro anúncio) já foi ao grupo nos últimos ${ctx.repeatDays} dias`;
  if (ultimaVez(i) <= ctx.inicio) return "Chegou antes de o painel subir ou de os posts serem ligados";
  if (!aberto) return "Grupo fora do horário de postar";
  if (ctx.agora - ultimaVez(i) > RECENTE_MS) return `Passou de ${RECENTE_MS / 60e3} min desde que chegou`;
  return null;
}

/** Situação de cada produto das fontes na grade de hoje (para a tela /fontes). */
export function fontesNaGradeHoje(jid: string | null, day = todayTz()) {
  if (!jid) return {};
  const rows = db()
    .prepare("SELECT pkey, status, slot_at FROM grade WHERE day = ? AND jid = ? AND source LIKE ? ORDER BY id")
    .all(day, jid, `${FONTE_PREFIXO}%`) as { pkey: string; status: string; slot_at: string | null }[];
  return Object.fromEntries(rows.map((r) => [r.pkey, { status: r.status, slot_at: r.slot_at }]));
}

/** Motivo de cada oferta da prévia que não entrou na grade de hoje (id da oferta → motivo), para a tela /fontes. */
export async function motivosDasFontes(nicho: NichoFonteId, itens: PreviaItem[], day = todayTz()): Promise<Record<string, string>> {
  const jid = destinoDasFontes(nicho);
  const naGrade = fontesNaGradeHoje(jid, day) as Record<string, unknown>;
  const { groupOpen } = await import("./daily.ts");
  const aberto = !!jid && groupOpen(jid);
  const ctx = { nicho, agora: Date.now(), inicio: desde(nicho), repeatDays: gradeConfig().repeatDays };
  const out: Record<string, string> = {};
  for (const i of itens) {
    if (i.pkey && naGrade[normKey(i.pkey)]) continue;
    const m = motivoFora(i, jid, aberto, ctx);
    if (m) out[i.id] = m;
  }
  return out;
}

/** Grupos de destino com os posts das fontes ligados: só as fontes postam neles, a grade minerada não sai. */
export function destinosSoFontes(): string[] {
  return LISTA_NICHOS_FONTE.filter((n) => fontesNaGradeLigado(n.id))
    .map((n) => destinoDasFontes(n.id))
    .filter((j): j is string => !!j);
}

export function postaSoFontes(jid: string) {
  return destinosSoFontes().includes(jid);
}

/**
 * Grupo de produção das fontes, lido da configuração dos grupos (não da prévia): logo depois de um deploy a prévia ainda
 * não está pronta, e sem isto a grade minerada voltava a postar até ela ficar pronta.
 */
export const destinoDasFontes = (nicho: NichoFonteId) => grupoDoNicho(NICHOS_FONTE[nicho])?.jid || null;

/**
 * Fluxo das fontes (Arthur, 10/dez): a oferta chega da fonte, vira o nosso layout e, pronta, entra na fila do grupo
 * (linha da grade com o horário em que ficou pronta), que manda na ordem de chegada com o respiro e o teto da config
 * (hoje 0 e 0: "ficou pronto pode postar"). Não repete produto postado nos últimos repeatDays nem o que já entrou hoje.
 */
export function enfileirarFontes(day: string, aberto: (jid: string) => boolean): number {
  return LISTA_NICHOS_FONTE.reduce((t, n) => t + enfileirarDoNicho(n.id, day, aberto), 0);
}

function enfileirarDoNicho(nicho: NichoFonteId, day: string, aberto: (jid: string) => boolean): number {
  const previa = previaPronta(nicho);
  const jid = fontesNaGradeLigado(nicho) ? destinoDasFontes(nicho) : null;
  // fora do horário do grupo (antes das 7:30, depois das 23h) a oferta não entra: não acumula fila para a manhã
  if (!previa || !jid || !aberto(jid)) return 0;
  const d = db();
  const ctx = { nicho, agora: Date.now(), inicio: desde(nicho), repeatDays: gradeConfig().repeatDays };
  const novas = previa.itens.filter((i) => !motivoFora(i, jid, true, ctx)).sort((a, b) => ultimaVez(a) - ultimaVez(b));
  let n = 0;
  for (const it of novas) {
    const pkey = normKey(it.pkey!);
    if (d.prepare("SELECT 1 FROM grade WHERE day = ? AND jid = ? AND pkey = ? AND source LIKE ? LIMIT 1").get(day, jid, pkey, `${FONTE_PREFIXO}%`)) continue;
    const pos = (d.prepare("SELECT COALESCE(MAX(pos), -1) + 1 p FROM grade WHERE day = ? AND jid = ?").get(day, jid) as { p: number }).p;
    d.prepare(
      `INSERT INTO grade (day, jid, pos, slot_at, pkey, title, source, de, por, pct, link, image_url, text, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued')`,
    ).run(day, jid, pos, new Date().toISOString(), pkey, it.titulo, `${FONTE_PREFIXO}${it.fontes[0].grupo}`.slice(0, 120), it.de, it.por, it.pct, it.linkNosso, it.foto, it.texto);
    n++;
  }
  return n;
}

/** Próxima oferta das fontes na fila do grupo (a que entrou primeiro), ou null. */
export function proximaDaFila(jid: string, day = todayTz()): GradeRow | null {
  return (db().prepare("SELECT * FROM grade WHERE day = ? AND jid = ? AND status = 'queued' AND source LIKE ? ORDER BY slot_at, id LIMIT 1").get(day, jid, `${FONTE_PREFIXO}%`) as GradeRow | undefined) || null;
}
