import { db } from "./db.ts";
import { filaTick, posicoesFila } from "./igfila.ts";

/**
 * Pauta do Instagram: cada vídeo é um registro (formato em instagram/formato-video-diario.md).
 * O agente diário cria e avança os registros; o painel mostra o calendário e aprova.
 * Quando o vídeo renderizado sobe (POST /api/instagram/videos com planId) e vira post, o status acompanha o post.
 */

/**
 * Fluxo (Arthur, 06/12): o agente escreve o roteiro a partir da engenharia reversa de Reels que deram certo;
 * o Arthur aprova o roteiro e a prévia em motion, SEM áudio, começa a ser gerada na hora (fila com no máximo 2, ver igfila.ts);
 * o Arthur aprova a prévia e só então a voz da Bea (ElevenLabs) e o vídeo final entram na fila; o vídeo final sobe e o post
 * já nasce agendado no horário da pauta (o Arthur já aprovou o vídeo).
 * roteiro → aprovado → gerando → previa → previa_aprovada → gerando → renderizado/agendado → publicado.
 * Post recusado ou cancelado volta como "erro" com o motivo.
 */
export const PLAN_STATUS = ["ideia", "roteiro", "aprovado", "gerando", "previa", "previa_aprovada", "voz", "renderizado", "agendado", "publicado", "erro", "pulado"] as const;

type Row = { id: string; data_post: string | null; status: string; etapa?: string | null; aprovado_em?: string | null; gerando_desde?: string | null; tentativas?: number; data_json: string; video_id: number | null; preview_video_id: number | null; post_id: number | null; erro: string | null; regenerate: number; updated_at: string };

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
    else if (post.status === "canceled" && status !== "pulado") [status, erro] = ["erro", "post cancelado"];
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
    thumb_url: hasFile(v, "cover_path") ? `/api/instagram/media/${v}?kind=cover` : hasFile(r.preview_video_id, "cover_path") ? `/api/instagram/media/${r.preview_video_id}?kind=cover` : null,
    preview_video_id: r.preview_video_id,
    previa_url: r.preview_video_id ? `/api/instagram/media/${r.preview_video_id}?kind=reels` : null,
    aprovado_em: r.aprovado_em ?? null,
    etapa: r.status === "gerando" ? (r.etapa ?? "previa") : null,
    gerando_desde: r.gerando_desde ?? null,
    updated_at: r.updated_at,
  };
}

export function listPlan(from?: string, to?: string) {
  const rows = db()
    .prepare("SELECT * FROM ig_plan WHERE (data_post IS NULL OR (substr(data_post,1,10) >= ? AND substr(data_post,1,10) <= ?)) ORDER BY data_post")
    .all(from || "0000", to || "9999") as Row[];
  const fila = posicoesFila();
  return rows.map((r) => ({ ...toItem(r), fila_posicao: fila[r.id] ?? null }));
}

export function getPlan(id: string) {
  const r = db().prepare("SELECT * FROM ig_plan WHERE id = ?").get(id) as Row | undefined;
  return r ? toItem(r) : null;
}

/** O agente grava (cria ou substitui) um registro. Campos fora do formato são guardados como vieram. */
export function upsertPlan(rec: Record<string, unknown>) {
  const id = String(rec.id || "").trim();
  if (!id) throw new Error("registro sem id");
  const status = String(rec.status || "roteiro");
  if (!PLAN_STATUS.includes(status as (typeof PLAN_STATUS)[number])) throw new Error(`status inválido: ${status}`);
  const cur = db().prepare("SELECT status FROM ig_plan WHERE id = ?").get(id) as { status: string } | undefined;
  // o agente regrava o registro durante a geração (troca de preço etc.): não tira o item da fila nem da geração
  if (cur && ["aprovado", "gerando"].includes(cur.status) && ["ideia", "roteiro", "aprovado", "gerando"].includes(status)) {
    db().prepare("UPDATE ig_plan SET data_post = ?, data_json = ?, updated_at = datetime('now') WHERE id = ?").run(rec.data_post ? String(rec.data_post) : null, JSON.stringify({ ...rec, status: cur.status }), id);
    return { id, created: false };
  }
  db()
    .prepare(
      `INSERT INTO ig_plan (id, data_post, status, data_json, erro, regenerate, updated_at) VALUES (?, ?, ?, ?, ?, 0, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET data_post = excluded.data_post, status = excluded.status, data_json = excluded.data_json,
         erro = CASE WHEN ig_plan.erro LIKE 'refazer prévia%' AND ig_plan.status IN ('aprovado','gerando') THEN ig_plan.erro ELSE excluded.erro END, regenerate = 0, updated_at = excluded.updated_at`,
    )
    .run(id, rec.data_post ? String(rec.data_post) : null, status, JSON.stringify(rec), rec.erro ? String(rec.erro) : null);
  return { id, created: !cur };
}

/** Liga o vídeo renderizado (e o post criado com ele) ao registro. */
/** Liga a prévia sem áudio ao registro e põe o registro esperando a aprovação da prévia. */
/** O post ligado ao registro ainda vale (não foi recusado nem cancelado)? Senão o vídeo novo cria outro post. */
export function planPostAlive(postId: number | null | undefined) {
  const p = postInfo(postId ?? null);
  return Boolean(p && p.status !== "rejected" && p.status !== "canceled");
}

export function linkPreview(id: string, videoId: number) {
  db().prepare("UPDATE ig_plan SET preview_video_id = ?, status = 'previa', erro = NULL, gerando_desde = NULL, updated_at = datetime('now') WHERE id = ?").run(videoId, id);
  void filaTick(); // abriu vaga
}

export function linkPlan(id: string, videoId: number, postId?: number | null) {
  db()
    .prepare("UPDATE ig_plan SET video_id = ?, post_id = COALESCE(?, post_id), status = CASE WHEN status IN ('ideia','roteiro','aprovado','gerando','previa','previa_aprovada','voz','erro') THEN 'renderizado' ELSE status END, erro = NULL, regenerate = 0, gerando_desde = NULL, updated_at = datetime('now') WHERE id = ?")
    .run(videoId, postId ?? null, id);
  void filaTick(); // abriu vaga: o próximo da fila começa
}

export function planAction(b: { action: string; id: string; data_post?: string; motivo?: string }) {
  const r = db().prepare("SELECT * FROM ig_plan WHERE id = ?").get(b.id) as Row | undefined;
  if (!r) throw new Error("registro não encontrado");
  const up = (sql: string, ...a: (string | number | null)[]) => db().prepare(`UPDATE ig_plan SET ${sql}, updated_at = datetime('now') WHERE id = ?`).run(...a, b.id);
  switch (b.action) {
    case "approve":
      if (!["ideia", "roteiro", "erro"].includes(r.status)) throw new Error(`não dá para aprovar o roteiro no status ${r.status}`);
      up("status = 'aprovado', erro = NULL, aprovado_em = strftime('%Y-%m-%d %H:%M:%f', 'now'), tentativas = 0, gerando_desde = NULL");
      void filaTick(); // começa a gerar na hora se houver vaga
      break;
    case "fail": {
      // o agente não conseguiu gerar o vídeo: vira erro com o motivo e libera a vaga
      if (r.status !== "gerando") throw new Error(`o item não está gerando (status ${r.status})`);
      up("status = 'erro', gerando_desde = NULL, erro = ?", `geração falhou: ${b.motivo || "sem motivo"}`);
      void filaTick();
      break;
    }
    case "approve_preview":
      // aprovou o vídeo sem áudio: a voz da Bea e o vídeo final entram na fila
      if (r.status !== "previa") throw new Error(`não há prévia esperando aprovação (status ${r.status})`);
      up("status = 'previa_aprovada', erro = NULL, aprovado_em = strftime('%Y-%m-%d %H:%M:%f', 'now'), tentativas = 0, gerando_desde = NULL");
      void filaTick();
      break;
    case "reject_preview":
      // recusou a prévia: volta para a fila para refazer o motion com o motivo (sem voz)
      if (r.status !== "previa") throw new Error(`não há prévia esperando aprovação (status ${r.status})`);
      up("status = 'aprovado', erro = ?, aprovado_em = strftime('%Y-%m-%d %H:%M:%f', 'now'), tentativas = 0, gerando_desde = NULL", b.motivo ? `refazer prévia: ${b.motivo}` : "refazer prévia");
      void filaTick();
      break;
    case "regenerate":
      if (r.post_id && postInfo(r.post_id)?.status === "published") throw new Error("já publicado");
      if (r.status === "gerando") throw new Error("o vídeo está sendo gerado agora; espere terminar");
      up("status = 'ideia', regenerate = 1, erro = ?", b.motivo ? `refazer: ${b.motivo}` : null);
      break;
    case "skip":
      up("status = 'pulado'");
      if (r.post_id) db().prepare("UPDATE ig_posts SET status = 'canceled' WHERE id = ? AND status IN ('draft','scheduled','held','failed')").run(r.post_id);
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
