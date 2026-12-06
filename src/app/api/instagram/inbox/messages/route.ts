import { listMessages } from "@/lib/iginbox";

export const dynamic = "force-dynamic";

/** Mensagens de uma conversa (?thread=), da mais antiga para a mais nova. */
export async function GET(req: Request) {
  try {
    const thread = new URL(req.url).searchParams.get("thread");
    if (!thread) throw new Error("thread obrigatório");
    return Response.json({ ok: true, messages: await listMessages(thread) });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
