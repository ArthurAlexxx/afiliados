import { avatarOf } from "@/lib/iginbox";

export const dynamic = "force-dynamic";

/** Foto de perfil de quem conversa no Direct (?id=IGSID), cópia do painel renovada sozinha. 404 quando não há foto. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") || "";
  const a = await avatarOf(id).catch(() => null);
  if (!a) return new Response(null, { status: 404, headers: { "cache-control": "private, max-age=600" } });
  return new Response(new Uint8Array(a.buf), { headers: { "content-type": a.type, "cache-control": "private, max-age=3600" } });
}
