import { arquivoDaCena } from "@/lib/cenas";
import { db } from "@/lib/db";
import { brandedPostPhoto, fetchPostPhoto } from "@/lib/productpost";

export const dynamic = "force-dynamic";

/**
 * GET ?url=<foto da mensagem da fonte (fonte:jid/id), do mlstatic ou de cena>&pct=<desconto>&jid=<grupo nosso> → a foto do post com as etiquetas do grupo.
 * Só foto do mlstatic ou foto de cena nossa (fetchPostPhoto): nunca a foto do grupo de origem.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const url = q.get("url") || "";
  const pct = Number(q.get("pct") || 0) || null;
  const jid = q.get("jid") || "";
  const g = db().prepare("SELECT 1 FROM groups WHERE jid = ? AND role IN ('baby','men','general','destination')").get(jid);
  if (!g || !(/^https:\/\/http2\.mlstatic\.com\//.test(url) || /^fonte:/.test(url) || arquivoDaCena(url))) return new Response("not found", { status: 404 });
  try {
    const out = await brandedPostPhoto(jid, await fetchPostPhoto(url), pct);
    return new Response(new Uint8Array(out), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" } });
  } catch (e) {
    return new Response((e as Error).message, { status: 502 });
  }
}
