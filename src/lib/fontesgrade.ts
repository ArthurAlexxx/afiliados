/**
 * Posts das fontes (Arthur, 10/dez: "trocar nossos produtos pelos dos grupos... não é só mandar no grupo depois de pegar
 * todas as infos e os agentes trabalharem?").
 *
 * Com a chave ligada (tela /fontes), a oferta que um grupo de fonte manda vira o nosso post (nicho, link nosso, foto principal
 * do anúncio com a nossa marca d'água e o texto no nosso formato, com o preço, o DE e o cupom do grupo) e entra na Biblioteca
 * de produtos como pendente (grade.status = 'biblioteca'). Nada vai sozinho ao grupo (Arthur, 11/dez: "os produtos que forem
 * chegando manda pro Biblioteca de produtos antes de ir pro grupo, pra eu ir arrumando as fotos, dai coloca um botao pra eu
 * mandar pro grupo"): o botão "Enviar para o grupo" posta (`enviarDaBiblioteca`), com a foto que estiver salva na hora.
 * Exceções (Arthur, 11/dez), em `enviarProximoPronto`: relógio ou perfume com foto pronta (banco do RP PROMOS ou arrumada por ele
 * antes) sai sozinho; relógio que ele não mexeu em ESPERA_FOTO_MIN minutos também sai, com a foto 1 como veio da fonte.
 * Com a chave ligada a grade minerada não posta (Arthur, 10/dez: "não iremos mais usar mineração, tudo é vindo das fontes").
 *
 * Legenda: é a montada quando a oferta chegou (preço, DE, cupom e link da fonte naquele momento) e sai como está.
 * Pendente há mais de PENDENTE_MAX_H sai da Biblioteca sozinho (o preço da fonte já não vale).
 *
 * Cada nicho (lib/nichosfonte) tem a sua chave, o seu grupo e a sua prévia: nada de um nicho vai para o grupo do outro.
 */
import { db, log } from "./db.ts";
import { getState, setState } from "./settings.ts";
import { gradeConfig, sendRow, todayTz, type GradeRow } from "./grade.ts";
import { fotoDoBanco } from "./bancofotos.ts";
import { masculinoTenisLigado, TENIS } from "./nichofiltro.ts";
import { DUVIDA_ORIGEM, ehPerfume, motivoNacional } from "./origemperfume.ts";
import { manualDoProduto, manualInfo, nomeKey, normKey } from "./gradephotos.ts";
import { chaveProduto } from "./estrategia.ts";
import { fotoDoEnvio, pedirFoto } from "./fotofonte.ts";
import { previaPronta, type PreviaItem } from "./fontesprevia.ts";
import { foraDoTema, fonteLivre, grupoDoNicho, nichoDoGrupo, LISTA_NICHOS_FONTE, NICHOS_FONTE, type NichoFonteId } from "./nichosfonte.ts";

export const FONTE_PREFIXO = "Fontes · ";
export const fontesNaGradeLigado = (nicho: NichoFonteId) => getState(NICHOS_FONTE[nicho].chave) === "1";
export function setFontesNaGrade(nicho: NichoFonteId, on: boolean) {
  const n = NICHOS_FONTE[nicho];
  setState(n.chave, on ? "1" : "0");
  if (on) setState(`${n.chave}:desde`, String(Date.now()));
  log("info", `Posts das fontes (${n.nome}) ${on ? "ligados: as ofertas dos grupos de fonte entram na Biblioteca de produtos" : "desligados: as ofertas das fontes param de entrar na Biblioteca"}`);
}

/**
 * Só entra na Biblioteca a oferta que o grupo mandou há poucos minutos: um deploy ou a chave ligada não despejam o que
 * chegou antes.
 */
export { nomeKey };

/**
 * Trava de repetição das fontes, num lugar só (Arthur, 11/dez: "o RP Promos e o de relógio, eles postaram, a gente posta,
 * independente de eles terem postado a mesma coisa 3 horas antes").
 *
 * - Duplicata imediata (vale para todas as fontes): o mesmo produto, pelo código do anúncio OU pelo nome, que está saindo,
 *   saiu ou foi descartado há menos de JANELA_DUPLICATA_MIN. Pega a mesma mensagem processada duas vezes e dois anúncios
 *   do mesmo perfume chegando juntos.
 * - Fonte livre (RP PROMOS e Além dos Relógios): só isso. Postaram, a gente posta.
 * - Outras fontes: o produto também não volta por `dias` dias, salvo se o preço caiu 5% ou mais.
 *
 * Devolve o motivo, ou null se pode ir. Síncrona de ponta a ponta: quem chama checa e pega o pendente sem outro envio no meio.
 */
export const JANELA_DUPLICATA_MIN = 10;
/** Quanto o preço precisa cair, em relação ao último post do produto, para ele voltar antes dos `dias` (fontes não livres). */
const PRECO_CAIU = 0.95;

export function motivoRepeticao(
  jid: string,
  pkey: string,
  titulo: string,
  por: number | null | undefined,
  opts: { livre: boolean; dias: number; ignorarId?: number },
): string | null {
  const dias = Math.max(1, opts.dias);
  const janela = opts.livre ? `-${JANELA_DUPLICATA_MIN} minutes` : `-${dias * 24} hours`;
  const rows = db()
    .prepare(
      `SELECT id, pkey, title, por, (status != 'sent' OR sent_at >= datetime('now', ?)) AS imediata FROM grade
       WHERE jid = ? AND (status = 'sending'
         OR (status = 'sent' AND sent_at >= datetime('now', ?))
         OR (status = 'removed' AND created_at >= datetime('now', ?)))`,
    )
    .all(`-${JANELA_DUPLICATA_MIN} minutes`, jid, janela, `-${JANELA_DUPLICATA_MIN} minutes`) as {
    id: number; pkey: string; title: string; por: number | null; imediata: number;
  }[];
  const nk = nomeKey(titulo);
  for (const r of rows) {
    if (r.id === opts.ignorarId) continue;
    if (!(r.pkey === pkey || (nk.length > 1 && nomeKey(r.title) === nk))) continue;
    if (r.imediata) return `Mesmo produto saiu há menos de ${JANELA_DUPLICATA_MIN} min (anúncio repetido)`;
    // preço caiu de verdade (5% ou mais abaixo do que saiu no grupo): é oferta nova, pode voltar antes do prazo
    if (!(por && r.por && por <= r.por * PRECO_CAIU)) return `Já postado no grupo nos últimos ${dias} dias`;
  }
  return null;
}

const RECENTE_MS = 8 * 60e3; // a prévia leva 2 a 3 min para ficar pronta (link, nicho, nome e frase) quando chegam várias juntas
/**
 * E só a que chegou depois que o painel subiu e a chave foi ligada: deploy ou chave ligada nunca postam o que já tinha
 * chegado (Arthur, 10/dez: "a partir de agora só, se não vai spamar muito").
 */
const SUBIU = Date.now();
const desde = (nicho: NichoFonteId) =>
  Math.max(SUBIU, Number(getState(`${NICHOS_FONTE[nicho].chave}:desde`) || 0));

const ultimaVez = (i: PreviaItem) => Math.max(...i.fontes.map((f) => f.quando));

/**
 * Por que a oferta não vai ao grupo (null = vai). A mesma regra decide a fila e o aviso de cada oferta na tela /fontes
 * (Arthur, 10/dez: "coloque no painel o porque que esses itens são colocados no nosso layout mas não sobem").
 * Só oferta com DE e POR do grupo (desconto de 10%+): "só postamos com de e por".
 */
function motivoFora(i: PreviaItem, jid: string | null, ctx: { nicho: NichoFonteId; agora: number; inicio: number; repeatDays: number }): string | null {
  if (!i.ok) return "Não deu para montar o post";
  if (!i.nicho) return "Ainda sem a checagem de nicho";
  if (!i.nicho.ok && ctx.nicho === "masculino" && i.nicho.motivo.startsWith("Perfume nacional")) return `${i.nicho.motivo}: o grupo só posta perfume importado e árabe`;
  if (!i.nicho.ok) return ctx.nicho === "masculino" ? `Fora do nicho (o grupo só posta relógios e perfumes${masculinoTenisLigado() ? " e tênis" : ""})` : "Fora do nicho";
  const tema = foraDoTema(NICHOS_FONTE[ctx.nicho], i.fontes, i.titulo || "");
  if (tema) return tema;
  if (!i.por) return "Sem preço";
  if (!NICHOS_FONTE[ctx.nicho].semDesconto && (!i.de || !i.pct)) return "Sem preço DE ou com desconto pequeno (só postamos com DE e POR, 10% ou mais)";
  if (!i.foto) return "Sem foto do produto";
  if (!i.pkey || !i.linkNosso || !i.texto) return "Post incompleto (sem o nosso link ou o texto)";
  if (!fontesNaGradeLigado(ctx.nicho)) return "Posts das fontes desligados";
  if (!jid) return "Sem grupo de destino";
  const pkey = normKey(i.pkey);
  const rep = motivoRepeticao(jid, pkey, i.titulo || "", i.por, { livre: i.fontes.some((f) => fonteLivre(NICHOS_FONTE[ctx.nicho], f.grupo)), dias: ctx.repeatDays });
  if (rep) return rep;
  if (ultimaVez(i) <= ctx.inicio) return "Chegou antes de o painel subir ou de os posts serem ligados";
  if (ctx.agora - ultimaVez(i) > RECENTE_MS) return `Passou de ${RECENTE_MS / 60e3} min desde que chegou`;
  return null;
}

/** Situação de cada produto das fontes hoje e dos pendentes na Biblioteca (para a tela /fontes). */
export function fontesNaGradeHoje(jid: string | null, day = todayTz()) {
  if (!jid) return {};
  const rows = db()
    .prepare("SELECT pkey, status, slot_at FROM grade WHERE jid = ? AND source LIKE ? AND (day = ? OR status = 'biblioteca') ORDER BY id")
    .all(jid, `${FONTE_PREFIXO}%`, day) as { pkey: string; status: string; slot_at: string | null }[];
  return Object.fromEntries(rows.map((r) => [r.pkey, { status: r.status, slot_at: r.slot_at }]));
}

/** Motivo de cada oferta da prévia que não entrou na grade de hoje (id da oferta → motivo), para a tela /fontes. */
export async function motivosDasFontes(nicho: NichoFonteId, itens: PreviaItem[], day = todayTz()): Promise<Record<string, string>> {
  const jid = destinoDasFontes(nicho);
  const naGrade = fontesNaGradeHoje(jid, day) as Record<string, unknown>;
  const ctx = { nicho, agora: Date.now(), inicio: desde(nicho), repeatDays: gradeConfig().repeatDays };
  const out: Record<string, string> = {};
  for (const i of itens) {
    if (i.pkey && naGrade[normKey(i.pkey)]) continue;
    const m = motivoFora(i, jid, ctx);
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

/** Pendente na Biblioteca há mais que isso sai sozinho: o preço que a fonte mandou já não vale. */
export const PENDENTE_MAX_H = 48;

let migrou = false;
/**
 * Uma vez por subida: o que estava na fila antiga das fontes (status 'queued', saía sozinho) vira pendente na Biblioteca,
 * e o pendente velho demais sai.
 */
function arrumarPendentes() {
  const d = db();
  if (!migrou) {
    const r = d.prepare("UPDATE grade SET status = 'biblioteca', slot_at = NULL WHERE status = 'queued' AND source LIKE ?").run(`${FONTE_PREFIXO}%`);
    if (r.changes) log("info", `Biblioteca: ${r.changes} oferta(s) que estavam na fila das fontes viraram pendentes de envio`);
    migrou = true;
  }
  // tênis fora do grupo masculino (chave "Aceitar tênis" desligada): o que já esperava na Biblioteca é descartado, não enviado
  const mj = grupoDoNicho(NICHOS_FONTE.masculino)?.jid;
  if (mj && !masculinoTenisLigado()) {
    const tenis = (d.prepare("SELECT id, title FROM grade WHERE jid = ? AND status = 'biblioteca'").all(mj) as { id: number; title: string }[]).filter((r) => TENIS.test(r.title));
    const tira = d.prepare("UPDATE grade SET status = 'removed', error = 'Tênis fora do grupo por enquanto' WHERE id = ? AND status = 'biblioteca'");
    for (const r of tenis) tira.run(r.id);
    if (tenis.length) log("info", `Biblioteca: ${tenis.length} tênis descartado(s) da lista Para enviar (o grupo masculino é só perfume e relógio)`);
  }
  // perfume nacional que já esperava na Biblioteca (chegou antes do agente de origem): descartado, não enviado
  if (mj) {
    const nac = (d.prepare("SELECT id, pkey, title FROM grade WHERE jid = ? AND status = 'biblioteca'").all(mj) as { id: number; pkey: string; title: string }[])
      .map((r) => ({ id: r.id, motivo: motivoNacional(r.pkey, r.title) }))
      .filter((r) => r.motivo);
    const tira = d.prepare("UPDATE grade SET status = 'removed', error = ? WHERE id = ? AND status = 'biblioteca'");
    for (const r of nac) tira.run(r.motivo, r.id);
    if (nac.length) log("info", `Biblioteca: ${nac.length} perfume(s) nacional(is) descartado(s) da lista Para enviar (o grupo masculino só posta importado e árabe)`);
  }
  d.prepare("UPDATE grade SET status = 'removed', error = ? WHERE status = 'biblioteca' AND created_at < datetime('now', ?)").run(
    `Ficou ${PENDENTE_MAX_H} h na Biblioteca sem ser enviado`,
    `-${PENDENTE_MAX_H} hours`,
  );
}

/**
 * Fluxo das fontes (Arthur, 11/dez): a oferta chega da fonte, vira o nosso layout e, pronta, entra na Biblioteca como
 * pendente de envio (linha da grade com status 'biblioteca'). Não repete produto postado nos últimos repeatDays nem o que
 * já está pendente ou entrou hoje.
 */
export function entregarNaBiblioteca(day: string): number {
  arrumarPendentes();
  return LISTA_NICHOS_FONTE.reduce((t, n) => t + entregarDoNicho(n.id, day), 0);
}

function entregarDoNicho(nicho: NichoFonteId, day: string): number {
  const previa = previaPronta(nicho);
  const jid = fontesNaGradeLigado(nicho) ? destinoDasFontes(nicho) : null;
  if (!previa || !jid) return 0;
  const d = db();
  const ctx = { nicho, agora: Date.now(), inicio: desde(nicho), repeatDays: gradeConfig().repeatDays };
  const novas = previa.itens.filter((i) => !motivoFora(i, jid, ctx)).sort((a, b) => ultimaVez(a) - ultimaVez(b));
  // só o que já espera na Biblioteca barra aqui; o que saiu antes é da trava de repetição (motivoRepeticao)
  const jaPkey = d.prepare("SELECT 1 FROM grade WHERE jid = ? AND pkey = ? AND status = 'biblioteca' LIMIT 1");
  const pendentes = d.prepare("SELECT title FROM grade WHERE jid = ? AND status = 'biblioteca'");
  let n = 0;
  for (const it of novas) {
    const pkey = normKey(it.pkey!);
    if (jaPkey.get(jid, pkey)) continue;
    // o mesmo produto em outro anúncio (outro código) que já espera na Biblioteca ou entrou hoje também não entra de novo
    const nk = nomeKey(it.titulo || "");
    if (nk.length > 1 && (pendentes.all(jid) as { title: string }[]).some((r) => nomeKey(r.title) === nk)) continue;
    const pos = (d.prepare("SELECT COALESCE(MAX(pos), -1) + 1 p FROM grade WHERE day = ? AND jid = ?").get(day, jid) as { p: number }).p;
    // perfume com foto limpa no banco (lib/bancofotos): sai com ela, por cima da manual, sem pedir a galeria ao ML;
    // senão a foto que o Arthur já deixou na Biblioteca
    const doBanco = fotoDoBanco(it.titulo || "");
    const manual = doBanco ? null : manualDoProduto(pkey, it.titulo || "");
    d.prepare(
      `INSERT INTO grade (day, jid, pos, slot_at, pkey, title, source, de, por, pct, link, image_url, text, status, error)
       VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'biblioteca', ?)`,
    ).run(day, jid, pos, pkey, it.titulo, `${FONTE_PREFIXO}${(it.fontes.find((f) => fonteLivre(NICHOS_FONTE[nicho], f.grupo)) || it.fontes[0]).grupo}`.slice(0, 120), it.de, it.por, it.pct, it.linkNosso, manual || doBanco || it.foto, it.texto,
      // origem do perfume em dúvida: espera o Arthur decidir (o envio automático do banco pula)
      it.nicho?.duvida ? it.nicho.motivo.slice(0, 300) : null);
    // nicho com agente de foto: pede a galeria do anúncio, que fica pronta na Biblioteca para o Arthur escolher
    if (!manual && !doBanco && NICHOS_FONTE[nicho].agenteFoto) pedirFoto({ pkey, titulo: it.titulo || "", foto: it.foto });
    n++;
  }
  if (n) log("info", `Biblioteca: ${n} oferta(s) das fontes chegaram para enviar (${NICHOS_FONTE[nicho].nome})`);
  return n;
}

/** Relógio ou perfume (o grupo masculino só posta isso; perfume nacional já saiu antes, e o de origem em dúvida espera o Arthur). */
const RELOGIO = /rel[óo]gio|smart ?watch|smart ?band|casio|g-?shock|orient|technos|seiko|citizen|invicta|mondaine|timex/i;
const relogioOuPerfume = (titulo: string) => RELOGIO.test(titulo) || ehPerfume(titulo);

/**
 * Foto pronta, sem o Arthur: a limpa do banco do RP PROMOS (perfume) ou a que ele já tinha arrumado à mão na Biblioteca
 * para este relógio ou perfume (mesmo código de anúncio ou mesmo nome) ANTES de o pendente chegar. A do banco vale mais
 * (Arthur, 11/dez), como no envio. Foto que ele salvou depois da chegada é ajuste em andamento: espera o botão.
 */
export function fotoPronta(pkey: string, titulo: string, chegou: string): string | null {
  const banco = fotoDoBanco(titulo);
  if (banco) return banco;
  if (!relogioOuPerfume(titulo)) return null;
  const m = manualInfo(pkey, titulo);
  return m && m.em <= chegou ? m.url : null;
}

/** Relógio (perfume, mesmo com "Orient" no nome, não conta): só ele sai sozinho depois da espera, sem foto arrumada. */
const ehRelogio = (titulo: string) => RELOGIO.test(titulo) && !ehPerfume(titulo);

/** Quanto o relógio novo espera o Arthur trocar a foto antes de sair com a foto 1 da fonte (Arthur, 11/dez: "10 minutos"). */
export const ESPERA_FOTO_MIN = 10;

/** Relógio pendente que o Arthur não mexeu: qualquer foto salva por ele (antes ou depois da chegada) já é da regra da foto pronta ou do botão. */
export const relogioSaiSozinho = (pkey: string, titulo: string): boolean => ehRelogio(titulo) && !manualInfo(pkey, titulo);

/**
 * Arthur, 11/dez: o que sai sozinho da Biblioteca, um pendente por vez, o mais antigo primeiro (quem chama respeita robô,
 * grupo aberto e o respiro entre posts; a trava de repetição vale no envio):
 * - relógio ou perfume com foto pronta (do banco do RP PROMOS ou arrumada por ele antes): sai com ela;
 * - relógio que chegou há ESPERA_FOTO_MIN min e o Arthur não trocou a foto: sai com a foto 1 como veio da fonte, sem o
 *   agente de foto do Mercado Livre.
 * Perfume sem foto pronta e produto de outro tipo ficam para o botão.
 */
export async function enviarProximoPronto(jid: string): Promise<boolean> {
  const pend = db()
    .prepare(
      `SELECT id, pkey, title, created_at, created_at <= datetime('now', ?) AS vencido FROM grade
       WHERE jid = ? AND status = 'biblioteca' AND COALESCE(error, '') NOT LIKE '${DUVIDA_ORIGEM}%' ORDER BY created_at, id`,
    )
    .all(`-${ESPERA_FOTO_MIN} minutes`, jid) as { id: number; pkey: string; title: string; created_at: string; vencido: number }[];
  let fotoDaFonte = false;
  const alvo = pend.find((p) => {
    if (fotoPronta(p.pkey, p.title, p.created_at)) return true;
    return (fotoDaFonte = !!p.vencido && relogioSaiSozinho(p.pkey, p.title));
  });
  if (!alvo) return false;
  const r = await enviarDaBiblioteca(alvo.id, { fotoDaFonte });
  if (!r.ok) log("warn", `Saída automática: não saiu "${alvo.title.slice(0, 50)}": ${r.error}`);
  return r.ok;
}

/**
 * Botão "Enviar para o grupo" da Biblioteca: posta o pendente na hora, com a foto salva agora (a enquadrada pelo Arthur,
 * senão a escolhida pelo agente, senão a do anúncio) e a legenda de quando chegou. Com `fotoDaFonte` (relógio que o Arthur
 * não mexeu em ESPERA_FOTO_MIN min) vai a foto 1 como entrou, sem o agente. Devolve como ficou.
 */
export async function enviarDaBiblioteca(id: number, opts: { fotoDaFonte?: boolean } = {}): Promise<{ ok: boolean; status: string; error: string | null }> {
  const d = db();
  // trava de repetição na hora de enviar (síncrona, junto com o pegar): outro anúncio do mesmo produto que acabou de sair barra este
  const alvo = d.prepare("SELECT jid, pkey, title, por, source FROM grade WHERE id = ? AND status = 'biblioteca'").get(id) as { jid: string; pkey: string; title: string; por: number | null; source: string } | undefined;
  const rep = alvo && motivoRepeticao(alvo.jid, alvo.pkey, alvo.title, alvo.por, { livre: fonteLivre(NICHOS_FONTE[nichoDoGrupo(alvo.jid)], alvo.source.replace(FONTE_PREFIXO, "")), dias: gradeConfig().repeatDays, ignorarId: id });
  if (rep) {
    d.prepare("UPDATE grade SET status = 'removed', error = ? WHERE id = ? AND status = 'biblioteca'").run(rep.slice(0, 300), id);
    return { ok: false, status: "removed", error: rep };
  }
  // pega o pendente de uma vez: dois cliques não mandam duas vezes
  const pego = d.prepare("UPDATE grade SET status = 'sending', day = ?, slot_at = ? WHERE id = ? AND status = 'biblioteca'").run(todayTz(), new Date().toISOString(), id);
  if (!pego.changes) {
    const r = d.prepare("SELECT status FROM grade WHERE id = ?").get(id) as { status: string } | undefined;
    return { ok: false, status: r?.status || "?", error: r ? (r.status === "sent" ? "Este produto já foi enviado" : "Este produto não está mais esperando envio") : "Produto não encontrado" };
  }
  const row = d.prepare("SELECT * FROM grade WHERE id = ?").get(id) as GradeRow;
  const foto = opts.fotoDaFonte ? row.image_url : fotoDoEnvio(row.pkey, row.image_url, row.title);
  if (foto !== row.image_url) {
    d.prepare("UPDATE grade SET image_url = ? WHERE id = ?").run(foto, id);
    row.image_url = foto;
  }
  await sendRow(row);
  const fim = d.prepare("SELECT status, error FROM grade WHERE id = ?").get(id) as { status: string; error: string | null };
  if (fim.status === "sent") {
    // pronto: sai da lista "Para depois"
    d.prepare("DELETE FROM produto_depois WHERE pkey = ?").run(row.pkey);
    return { ok: true, status: "sent", error: null };
  }
  // não saiu (WhatsApp falhou ou nenhuma foto baixou): volta para a Biblioteca com o motivo, para tentar de novo
  d.prepare("UPDATE grade SET status = 'biblioteca', slot_at = NULL WHERE id = ?").run(id);
  return { ok: false, status: "biblioteca", error: fim.error };
}

/** Tira o pendente da Biblioteca sem enviar. */
export function descartarDaBiblioteca(id: number): boolean {
  return !!db().prepare("UPDATE grade SET status = 'removed', error = 'Descartado na Biblioteca' WHERE id = ? AND status = 'biblioteca'").run(id).changes;
}
