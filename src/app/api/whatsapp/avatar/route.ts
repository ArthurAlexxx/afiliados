import { avatarOf } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

/** Foto de perfil de um contato do WhatsApp (cópia do painel, renovada sozinha). 404 quando a pessoa não mostra a foto. */
export async function GET(req: Request) {
  const jid = new URL(req.url).searchParams.get("jid") || "";
  if (!/@(s\.whatsapp\.net|lid|g\.us)$/.test(jid)) return new Response("jid inválido", { status: 400 });
  const a = await avatarOf(jid).catch(() => null);
  if (!a) return new Response(null, { status: 404, headers: { "cache-control": "private, max-age=600" } });
  return new Response(new Uint8Array(a.buf), { headers: { "content-type": a.type, "cache-control": "private, max-age=3600" } });
}
