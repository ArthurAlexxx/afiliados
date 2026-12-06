import { listPlan, planAction, upsertPlan, getPlan } from "@/lib/igplan";

export const dynamic = "force-dynamic";

/** Calendário da pauta. ?from=AAAA-MM-DD&to=AAAA-MM-DD (pela data de data_post). */
export async function GET(req: Request) {
  const u = new URL(req.url);
  return Response.json({ items: listPlan(u.searchParams.get("from") || undefined, u.searchParams.get("to") || undefined) });
}

/**
 * Tela: approve {id} · regenerate {id, motivo?} · skip {id} · move {id, data_post}
 * Agente: upsert {registro} (cria ou substitui o registro inteiro)
 */
export async function POST(req: Request) {
  const b = (await req.json()) as { action: string; id?: string; data_post?: string; motivo?: string; registro?: Record<string, unknown> };
  try {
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
