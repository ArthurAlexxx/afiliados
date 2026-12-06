import { listPlan, planAction, upsertPlan, getPlan } from "@/lib/igplan";
import { claim, filaAutomatica, filaErro, MAX_GERANDO } from "@/lib/igfila";

export const dynamic = "force-dynamic";

/** Calendário da pauta. ?from=AAAA-MM-DD&to=AAAA-MM-DD (pela data de data_post). */
export async function GET(req: Request) {
  const u = new URL(req.url);
  return Response.json({
    items: listPlan(u.searchParams.get("from") || undefined, u.searchParams.get("to") || undefined),
    fila: { automatica: filaAutomatica(), max_gerando: MAX_GERANDO, problema: filaErro() },
  });
}

/**
 * Tela: approve {id} (aprova o roteiro e põe na fila de geração) · regenerate {id, motivo?} · skip {id} · move {id, data_post}
 * Agente: upsert {registro} (cria ou substitui o registro inteiro) · claim {id?} (pega um item para gerar, respeitando o máximo de 2)
 *         · fail {id, motivo} (não conseguiu gerar: vira erro e libera a vaga)
 */
export async function POST(req: Request) {
  const b = (await req.json()) as { action: string; id?: string; data_post?: string; motivo?: string; registro?: Record<string, unknown> };
  try {
    if (b.action === "claim") {
      const c = claim(b.id ? String(b.id) : undefined);
      return Response.json({ ok: true, ...c, item: c.id ? getPlan(c.id) : null });
    }
    if (b.action === "upsert") {
      if (!b.registro) throw new Error("registro obrigatório");
      const r = upsertPlan(b.registro);
      return Response.json({ ok: true, ...r, item: getPlan(r.id) });
    }
    return Response.json({ ok: true, item: planAction({ action: b.action, id: String(b.id || ""), data_post: b.data_post, motivo: b.motivo }) });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
