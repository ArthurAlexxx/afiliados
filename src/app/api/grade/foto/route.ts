import { db } from "@/lib/db";
import { brandedPostPhoto, fetchMlPhoto } from "@/lib/productpost";

export const dynamic = "force-dynamic";

/** GET ?id=<linha da grade> → prévia da foto do post, com as etiquetas, igual à que vai para o grupo. */
export async function GET(req: Request) {
  const id = Number(new URL(req.url).searchParams.get("id") || 0);
  const row = db().prepare("SELECT jid, image_url, pct FROM grade WHERE id = ?").get(id) as { jid: string; image_url: string | null; pct: number | null } | undefined;
  if (!row?.image_url) return new Response("not found", { status: 404 });
  try {
    const out = await brandedPostPhoto(row.jid, await fetchMlPhoto(row.image_url), row.pct);
    return new Response(new Uint8Array(out), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=300" } });
  } catch (e) {
    return new Response((e as Error).message, { status: 502 });
  }
}
