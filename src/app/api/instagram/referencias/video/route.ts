import { refSource } from "@/lib/igrefs";

export const dynamic = "force-dynamic";

/** Serve o mp4 de um Reels de referência já listado (?id=shortCode). O agente não alcança o CDN do Instagram. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") || "";
  const src = refSource(id);
  if (!src) return Response.json({ ok: false, error: "Reels não encontrado: liste os perfis em /api/instagram/referencias antes" }, { status: 404 });
  const r = await fetch(src, { signal: AbortSignal.timeout(60_000) });
  if (!r.ok || !r.body) return Response.json({ ok: false, error: `o Instagram respondeu ${r.status} (o link expira; liste de novo com force=1)` }, { status: 502 });
  return new Response(r.body, { headers: { "content-type": r.headers.get("content-type") || "video/mp4", "cache-control": "no-store" } });
}
