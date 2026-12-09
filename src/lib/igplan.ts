import { db } from "./db.ts";
import { filaTick, posicoesFila } from "./igfila.ts";

/**
 * Pauta do Instagram: cada vídeo é um registro (formato em instagram/formato-video-diario.md).
 * O agente diário cria e avança os registros; o painel mostra o calendário e aprova.
 * Quando o vídeo renderizado sobe (POST /api/instagram/videos com planId) e vira post, o status acompanha o post.
 */

/**
 * Fluxo (Arthur, 08/12): o agente escreve o roteiro e ele já entra aprovado na fila de geração (ver igfila.ts);
 * o vídeo sai pronto, com a voz da Bea, sem prévia. O post nasce em rascunho e chega no app para o Arthur aceitar
 * a postagem ou pedir para refazer (com motivo). Nada é postado sem o aceite.
 * ideia (agente escrevendo) → aprovado (na fila) → gerando → renderizado (esperando o aceite) → agendado → publicado.
 * Refazer volta para a fila com o motivo em `erro` ("refazer: ..."). Falha ou post cancelado aparece como "erro".
 * Recusar (Arthur, 09/12) descarta o vídeo de vez: vira "recusado", o post é cancelado, nada é gerado de novo com esse id
 * e o horário fica livre para a rotina escrever outro roteiro (com outro id). "pulado" é o nome antigo, só em registros velhos.
 */
export const PLAN_STATUS = ["ideia", "roteiro", "aprovado", "gerando", "renderizado", "agendado", "publicado", "erro", "recusado", "pulado"] as const;
const DESCARTADO = ["recusado", "pulado"];

type Row = { id: string; data_post: string | null; status: string; aprovado_em?: string | null; gerando_desde?: string | null; tentativas?: number; data_json: string; video_id: number | null; post_id: number | null; erro: string | null; regenerate: number; updated_at: string };

function postInfo(postId: number | null) {
  if (!postId) return null;
  return db().prepare("SELECT status, scheduled_at, permalink, error, reject_reason FROM ig_posts WHERE id = ?").get(postId) as
    | { status: string; scheduled_at: string | null; permalink: string | null; error: string | null; reject_reason: string | null }
    | undefined;
}

function hasFile(videoId: number | null, col: "feed_path" | "cover_path") {
  if (!videoId) return false;
  const r = db().prepare(`SELECT ${col} AS f FROM ig_videos WHERE id = ?`).get(videoId) as { f: string | null } | undefined;
  return Boolean(r?.f);
}

function toItem(r: Row) {
  let rec: Record<string, unknown> = {};
  try {
    rec = JSON.parse(r.data_json);
  } catch {
    /* registro quebrado: devolve só as colunas */
  }
  const post = postInfo(r.post_id);
  let status = r.status;
  let erro = r.erro;
  if (post) {
    if (post.status === "published") status = "publicado";
    else if (post.status === "failed" || post.status === "held") [status, erro] = ["erro", post.error || erro];
    else if (post.status === "scheduled" || post.status === "publishing") status = "agendado";
    else if (post.status === "rejected") [status, erro] = ["erro", `vídeo recusado: ${post.reject_reason || "sem motivo"}`];
    else if (post.status === "canceled" && !DESCARTADO.includes(status)) [status, erro] = ["erro", "post cancelado"];
  }
  const v = r.video_id;
  return {
    ...rec,
    id: r.id,
    data_post: r.data_post,
    status,
    erro,
    regenerar: Boolean(r.regenerate),
    video_id: v,
    post_id: r.post_id,
    permalink: post?.permalink ?? null,
    reels_url: v ? `/api/instagram/media/${v}?kind=reels` : null,
    feed_url: hasFile(v, "feed_path") ? `/api/instagram/media/${v}?kind=feed` : null,
    thumb_url: hasFile(v, "cover_path") ? `/api/instagram/media/${v}?kind=cover` : null,
    aprovado_em: r.aprovado_em ?? null,
    gerando_desde: r.gerando_desde ?? null,
    updated_at: r.updated_at,
  };
}

export function listPlan(from?: string, to?: string) {
  const rows = db()
    // vídeo esperando o aceite sempre aparece, mesmo com o horário fora do período
    .prepare("SELECT * FROM ig_plan WHERE status = 'renderizado' OR data_post IS NULL OR (substr(data_post,1,10) >= ? AND substr(data_post,1,10) <= ?) ORDER BY data_post")
    .all(from || "0000", to || "9999") as Row[];
  const fila = posicoesFila();
  return rows.map((r) => ({ ...toItem(r), fila_posicao: fila[r.id] ?? null }));
}

export function getPlan(id: string) {
  const r = db().prepare("SELECT * FROM ig_plan WHERE id = ?").get(id) as Row | undefined;
  return r ? toItem(r) : null;
}

/** Vídeo descartado pelo Arthur (Recusar): nada mais sobe para esse registro. */
export function planDescartado(id: string) {
  const r = db().prepare("SELECT status FROM ig_plan WHERE id = ?").get(id) as { status: string } | undefined;
  return Boolean(r && DESCARTADO.includes(r.status));
}

/**
 * O agente grava (cria ou substitui) um registro. Campos fora do formato são guardados como vieram.
 * Roteiro escrito já entra aprovado na fila de geração (Arthur, 08/12: aceita todos os roteiros).
 */
export function upsertPlan(rec: Record<string, unknown>) {
  const id = String(rec.id || "").trim();
  if (!id) throw new Error("registro sem id");
  let status = String(rec.status || "roteiro");
  if (!PLAN_STATUS.includes(status as (typeof PLAN_STATUS)[number])) throw new Error(`status inválido: ${status}`);
  if (status === "roteiro") status = "aprovado";
  const cur = db().prepare("SELECT status FROM ig_plan WHERE id = ?").get(id) as { status: string } | undefined;
  // vídeo recusado pelo Arthur não volta: o horário está livre, mas o roteiro novo entra com outro id
  if (cur && DESCARTADO.includes(cur.status)) throw new Error(`o registro ${id} foi recusado pelo Arthur; grave o roteiro novo com outro id`);
  // o agente regrava o registro durante a geração (troca de preço etc.): não tira o item da fila nem da geração
  if (cur && ["aprovado", "gerando"].includes(cur.status) && ["ideia", "aprovado", "gerando"].includes(status)) {
    db().prepare("UPDATE ig_plan SET data_post = ?, data_json = ?, updated_at = datetime('now') WHERE id = ?").run(rec.data_post ? String(rec.data_post) : null, JSON.stringify({ ...rec, status: cur.status }), id);
    return { id, created: false };
  }
  db()
    .prepare(
      `INSERT INTO ig_plan (id, data_post, status, data_json, erro, regenerate, aprovado_em, tentativas, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, CASE WHEN ? = 'aprovado' THEN strftime('%Y-%m-%d %H:%M:%f', 'now') END, 0, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET data_post = excluded.data_post, status = excluded.status, data_json = excluded.data_json,
         erro = excluded.erro, regenerate = 0, aprovado_em = COALESCE(excluded.aprovado_em, ig_plan.aprovado_em), tentativas = 0, updated_at = excluded.updated_at`,
    )
    .run(id, rec.data_post ? String(rec.data_post) : null, status, JSON.stringify({ ...rec, status }), rec.erro ? String(rec.erro) : null, status);
  if (status === "aprovado") void filaTick(); // começa a gerar na hora se houver vaga
  return { id, created: !cur };
}

/** O post ligado ao registro ainda vale (não foi recusado nem cancelado)? Senão o vídeo novo cria outro post. */
export function planPostAlive(postId: number | null | undefined) {
  const p = postInfo(postId ?? null);
  return Boolean(p && p.status !== "rejected" && p.status !== "canceled");
}

/** Liga o vídeo final (e o post em rascunho criado com ele) ao registro: fica esperando o aceite do Arthur. */
export function linkPlan(id: string, videoId: number, postId?: number | null) {
  db()
    .prepare("UPDATE ig_plan SET video_id = ?, post_id = COALESCE(?, post_id), status = CASE WHEN status IN ('ideia','roteiro','aprovado','gerando','erro') THEN 'renderizado' ELSE status END, erro = NULL, regenerate = 0, gerando_desde = NULL, updated_at = datetime('now') WHERE id = ?")
    .run(videoId, postId ?? null, id);
  void filaTick(); // abriu vaga: o próximo da fila começa
  const titulo = (getPlan(id) as { titulo?: string } | null)?.titulo || id;
  void import("./push.ts").then((m) => m.sendPush({ title: "Vídeo pronto para aceitar 🎬", body: titulo, url: "/videos", tag: `video-${id}` })).catch(() => {});
}

export function planAction(b: { action: string; id: string; data_post?: string; motivo?: string }) {
  const r = db().prepare("SELECT * FROM ig_plan WHERE id = ?").get(b.id) as Row | undefined;
  if (!r) throw new Error("registro não encontrado");
  const up = (sql: string, ...a: (string | number | null)[]) => db().prepare(`UPDATE ig_plan SET ${sql}, updated_at = datetime('now') WHERE id = ?`).run(...a, b.id);
  switch (b.action) {
    case "approve":
      // gerar de novo depois de um erro (ou aprovar um roteiro antigo que ficou parado)
      if (!["ideia", "roteiro", "erro"].includes(r.status)) throw new Error(`não dá para mandar para a fila no status ${r.status}`);
      up("status = 'aprovado', erro = NULL, aprovado_em = strftime('%Y-%m-%d %H:%M:%f', 'now'), tentativas = 0, gerando_desde = NULL");
      void filaTick();
      break;
    case "fail":
      // o agente não conseguiu gerar o vídeo: vira erro com o motivo e libera a vaga
      if (r.status !== "gerando") throw new Error(`o item não está gerando (status ${r.status})`);
      up("status = 'erro', gerando_desde = NULL, erro = ?", `geração falhou: ${b.motivo || "sem motivo"}`);
      void filaTick();
      break;
    case "accept": {
      // aceite do Arthur: o post sai no horário da pauta (ou agora, se o horário já passou)
      const p = postInfo(r.post_id);
      if (r.status !== "renderizado" || !p || p.status !== "draft") throw new Error("não há vídeo esperando o aceite");
      const at = r.data_post && Date.parse(r.data_post) > Date.now() ? new Date(r.data_post).toISOString() : new Date().toISOString();
      db().prepare("UPDATE ig_posts SET status = 'scheduled', scheduled_at = ?, error = NULL, reject_reason = NULL WHERE id = ?").run(at, r.post_id);
      up("status = 'agendado'");
      break;
    }
    case "redo": {
      // refazer: o vídeo volta para a fila do agente com o motivo; o post antigo é recusado
      const motivo = (b.motivo || "").trim();
      if (!motivo) throw new Error("diga o que precisa mudar");
      if (r.post_id && postInfo(r.post_id)?.status === "published") throw new Error("já publicado");
      if (["gerando", "aprovado"].includes(r.status)) throw new Error("o vídeo já está na fila para ser gerado");
      if (r.post_id) db().prepare("UPDATE ig_posts SET status = 'rejected', reject_reason = ? WHERE id = ? AND status IN ('draft','scheduled','held','failed')").run(motivo.slice(0, 500), r.post_id);
      up("status = 'aprovado', post_id = NULL, video_id = NULL, erro = ?, regenerate = 0, aprovado_em = strftime('%Y-%m-%d %H:%M:%f', 'now'), tentativas = 0, gerando_desde = NULL", `refazer: ${motivo}`);
      void filaTick();
      break;
    }
    case "regenerate":
      // outro roteiro do zero: volta para o agente de roteiros
      if (r.post_id && postInfo(r.post_id)?.status === "published") throw new Error("já publicado");
      if (r.status === "gerando") throw new Error("o vídeo está sendo gerado agora; espere terminar");
      if (r.post_id) db().prepare("UPDATE ig_posts SET status = 'canceled' WHERE id = ? AND status IN ('draft','scheduled','held','failed')").run(r.post_id);
      up("status = 'ideia', post_id = NULL, video_id = NULL, regenerate = 1, erro = ?", b.motivo ? `refazer o roteiro: ${b.motivo}` : null);
      break;
    case "reject":
      // recusar: descarta o vídeo de vez, sem gerar de novo; o post é cancelado e o horário fica livre para outro roteiro
      if (r.post_id && postInfo(r.post_id)?.status === "published") throw new Error("já publicado");
      if (r.status === "gerando") throw new Error("o vídeo está sendo gerado agora; espere terminar");
      if (r.post_id) db().prepare("UPDATE ig_posts SET status = 'canceled' WHERE id = ? AND status IN ('draft','scheduled','held','failed')").run(r.post_id);
      up("status = 'recusado', erro = NULL, regenerate = 0, gerando_desde = NULL");
      break;
    case "move": {
      if (!b.data_post || isNaN(Date.parse(b.data_post))) throw new Error("data_post inválida");
      const rec = JSON.parse(r.data_json || "{}");
      rec.data_post = b.data_post;
      up("data_post = ?, data_json = ?", b.data_post, JSON.stringify(rec));
      if (r.post_id) db().prepare("UPDATE ig_posts SET scheduled_at = ? WHERE id = ? AND status IN ('draft','scheduled','held')").run(new Date(b.data_post).toISOString(), r.post_id);
      break;
    }
    default:
      throw new Error("ação desconhecida");
  }
  return getPlan(b.id);
}
