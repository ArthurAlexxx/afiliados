import { listRefs, refsByLinks } from "@/lib/igrefs";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Reels de referência (para o agente de vídeos fazer engenharia reversa).
 * ?perfis=usuario1,usuario2&limit=12&force=1 → {reels:[{id, perfil, url, legenda, views, curtidas, comentarios, duracao, postado, views_por_dia, video, capa}], erros, atualizado}
 * ?links=url1,url2 → os Reels avulsos desses links, no mesmo formato (o mp4 sai por /api/instagram/referencias/video?id=).
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  try {
    const links = u.searchParams.get("links");
    if (links) return Response.json({ ok: true, ...(await refsByLinks(links.split(","), { force: u.searchParams.get("force") === "1" })) });
    const perfis = (u.searchParams.get("perfis") || "").split(",");
    return Response.json({ ok: true, ...(await listRefs(perfis, { limit: Number(u.searchParams.get("limit")) || undefined, force: u.searchParams.get("force") === "1" })) });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
