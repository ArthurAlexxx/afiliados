import { arquivoDaCena } from "@/lib/cenas";
import { db } from "@/lib/db";
import { brandedPostPhoto, fetchPostPhoto } from "@/lib/productpost";

export const dynamic = "force-dynamic";

/**
 * GET ?id=<linha da grade> → prévia da foto do post, com as etiquetas, igual à que vai para o grupo.
 * &url=<foto do mlstatic ou de cena> → a mesma prévia com outra foto (ex.: antes/depois do agente de fotos).
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const id = Number(q.get("id") || 0);
  const row = db().prepare("SELECT jid, image_url, pct FROM grade WHERE id = ?").get(id) as { jid: string; image_url: string | null; pct: number | null } | undefined;
  const outra = q.get("url");
  if (row && outra && (/^https:\/\/http2\.mlstatic\.com\//.test(outra) || arquivoDaCena(outra))) row.image_url = outra;
  if (!row?.image_url) return new Response("not found", { status: 404 });
  try {
    const out = await brandedPostPhoto(row.jid, await fetchPostPhoto(row.image_url), row.pct);
    return new Response(new Uint8Array(out), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=300" } });
  } catch (e) {
    return new Response((e as Error).message, { status: 502 });
  }
}
