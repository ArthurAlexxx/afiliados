import { db, log } from "./db.ts";
import { getState, setState } from "./settings.ts";

/**
 * Fila de geração dos vídeos (Arthur, 08/12): todo roteiro escrito entra aprovado na fila e o vídeo é gerado direto,
 * com a voz masculina (Marcio, ElevenLabs), sem prévia. O vídeo pronto espera o aceite do Arthur (ver igplan.ts).
 * No máximo 2 gerando ao mesmo tempo; os outros esperam, na ordem em que foram aprovados.
 *
 * Quem gera é uma sessão do Claude Code na nuvem (rotina "Gerador de vídeo do Instagram"), disparada pela API
 * de rotinas (IG_VIDEO_ROUTINE_URL + IG_VIDEO_ROUTINE_TOKEN no Railway). Cada disparo leva o id de um item.
 * Economia (Arthur, 11/12): nenhuma rotina roda de hora em hora nem de madrugada; uma sessão só abre quando há
 * item na fila, e só para vídeos de hoje e amanhã (os da semana esperam a véspera, com o preço da oferta mais perto do post).
 *
 * aprovado (na fila) → gerando → renderizado (esperando o aceite)
 * erro: o agente desistiu ou 2 tentativas sem terminar.
 */

export const MAX_GERANDO = 2;
const TIMEOUT_MIN = 100; // voz + render + conferência levam ~20 a 40 min; sessão parada volta para a fila
const MAX_TENTATIVAS = 2;

type FilaRow = { id: string; status: string; data_post: string | null; data_json: string; erro: string | null; aprovado_em: string | null; gerando_desde: string | null; tentativas: number };

const routine = () => ({ url: process.env.IG_VIDEO_ROUTINE_URL || "", token: process.env.IG_VIDEO_ROUTINE_TOKEN || "" });
export const filaAutomatica = () => Boolean(routine().url && routine().token);
/** Último erro ao disparar o gerador (vazio quando o último disparo deu certo), para a tela avisar. */
export const filaErro = () => {
  const erro = getState("igFilaErro") || "";
  const ate = Number(getState("igFilaPausa") || 0);
  return erro ? { erro, tenta_de_novo: ate > Date.now() ? new Date(ate).toISOString() : null } : null;
};

function gerandoAgora(): number {
  return (db().prepare("SELECT COUNT(*) n FROM ig_plan WHERE status = 'gerando'").get() as { n: number }).n;
}

const JANELA_DIAS = 1; // gera hoje e amanhã (data de Brasília)
function ateData(): string {
  const amanha = new Date(Date.now() + JANELA_DIAS * 86400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(amanha);
}

function proximos(n: number): FilaRow[] {
  return db()
    .prepare(
      `SELECT id, status, data_post, data_json, erro, aprovado_em, gerando_desde, tentativas FROM ig_plan
       WHERE status = 'aprovado' AND (data_post IS NULL OR substr(data_post, 1, 10) <= ?)
       ORDER BY data_post, COALESCE(aprovado_em, updated_at) LIMIT ?`,
    )
    .all(ateData(), n) as FilaRow[];
}

function marcarGerando(id: string) {
  db()
    .prepare(
      `UPDATE ig_plan SET status = 'gerando', gerando_desde = datetime('now'),
       tentativas = tentativas + 1, erro = CASE WHEN erro LIKE 'refazer%' THEN erro ELSE NULL END, updated_at = datetime('now') WHERE id = ? AND status = 'aprovado'`,
    )
    .run(id);
}

const voltarParaFila = "status = 'aprovado', gerando_desde = NULL";

/** Posição de cada item na fila (1 = o próximo a gerar), para a tela. */
export function posicoesFila(): Record<string, number> {
  return Object.fromEntries(proximos(100).map((r, i) => [r.id, i + 1]));
}

/** Itens gerando há tempo demais voltam para a fila (ou viram erro depois de 2 tentativas). */
function vencidos() {
  const rows = db()
    .prepare(`SELECT id, tentativas FROM ig_plan WHERE status = 'gerando' AND gerando_desde < datetime('now', '-${TIMEOUT_MIN} minutes')`)
    .all() as { id: string; tentativas: number }[];
  for (const r of rows) {
    if (r.tentativas >= MAX_TENTATIVAS) {
      db().prepare("UPDATE ig_plan SET status = 'erro', erro = ?, updated_at = datetime('now') WHERE id = ?").run(`a geração do vídeo não terminou em ${MAX_TENTATIVAS} tentativas`, r.id);
      log("error", `Vídeos: ${r.id} não terminou em ${MAX_TENTATIVAS} tentativas`);
    } else {
      db().prepare(`UPDATE ig_plan SET ${voltarParaFila}, updated_at = datetime('now') WHERE id = ?`).run(r.id);
      log("warn", `Vídeos: ${r.id} passou de ${TIMEOUT_MIN} min gerando; voltou para a fila`);
    }
  }
}

async function disparar(r: FilaRow): Promise<boolean> {
  const { url, token } = routine();
  let titulo = r.id;
  try {
    titulo = String((JSON.parse(r.data_json) as { titulo?: string }).titulo || r.id);
  } catch {
    /* usa o id */
  }
  const refazer = r.erro?.startsWith("refazer") ? ` O Arthur pediu para refazer: "${r.erro.replace(/^refazer:\s*/, "")}".` : "";
  const text = `Gerar o vídeo (voz masculina, caixa 3D) do item da pauta id=${r.id} ("${titulo}", post em ${r.data_post}).${refazer} Siga agente-instagram/GERAR-VIDEO.md só para este item.`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "anthropic-version": "2026-10-21", "content-type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const j = (await res.json()) as { claude_code_session_url?: string };
    setState("igFilaErro", "");
    log("info", `Vídeos: vídeo de "${titulo}" começou${j.claude_code_session_url ? ` (${j.claude_code_session_url})` : ""}`);
    return true;
  } catch (e) {
    setState("igFilaPausa", String(Date.now() + 10 * 60_000));
    setState("igFilaErro", (e as Error).message.slice(0, 300));
    log("error", `Vídeos: não consegui disparar a geração de "${titulo}" (${(e as Error).message}); tento de novo em 10 min`);
    return false;
  }
}

let rodando = false;
/** Anda a fila: chamada ao aprovar, quando um vídeo sobe ou falha, e pelo igTick. */
export async function filaTick() {
  if (rodando) return;
  rodando = true;
  try {
    vencidos();
    if (!filaAutomatica() || Number(getState("igFilaPausa") || 0) > Date.now()) return;
    const livres = MAX_GERANDO - gerandoAgora();
    if (livres <= 0) return;
    for (const r of proximos(livres)) {
      marcarGerando(r.id);
      if (!(await disparar(r))) {
        // não começou: volta para a frente da fila sem gastar tentativa
        db().prepare(`UPDATE ig_plan SET ${voltarParaFila}, tentativas = MAX(0, tentativas - 1) WHERE id = ?`).run(r.id);
        break;
      }
    }
  } finally {
    rodando = false;
  }
}

/**
 * O agente pede trabalho. Com id: confirma que aquele item é dele (status gerando; se ainda está na fila e há vaga, pega).
 * Sem id: pega o próximo da fila se houver vaga. Devolve o id ou null.
 */
export function claim(id?: string): { id: string | null; motivo?: string } {
  vencidos();
  if (id) {
    const r = db().prepare("SELECT status FROM ig_plan WHERE id = ?").get(id) as { status: string } | undefined;
    if (!r) return { id: null, motivo: "registro não encontrado" };
    if (r.status === "gerando") return { id };
    if (r.status !== "aprovado") return { id: null, motivo: `o item está em ${r.status}` };
    if (gerandoAgora() >= MAX_GERANDO) return { id: null, motivo: "já há 2 vídeos gerando" };
    marcarGerando(id);
    return { id };
  }
  if (gerandoAgora() >= MAX_GERANDO) return { id: null, motivo: "já há 2 vídeos gerando" };
  const next = proximos(1)[0];
  if (!next) return { id: null, motivo: "fila vazia" };
  marcarGerando(next.id);
  return { id: next.id };
}
