import { igInsights, type Period } from "@/lib/iginsights";

export const dynamic = "force-dynamic";

/** Resultados do Instagram: ?period=1|7|30 (dias) e ?force=1 para buscar de novo na Meta agora. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const p = Number(u.searchParams.get("period"));
  const period: Period = p === 1 || p === 30 ? p : 7;
  try {
    return Response.json(await igInsights(period, u.searchParams.get("force") === "1"));
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
