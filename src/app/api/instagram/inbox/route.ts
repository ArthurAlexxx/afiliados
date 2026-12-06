import { listThreads, sendDm } from "@/lib/iginbox";

export const dynamic = "force-dynamic";

const fail = (e: unknown) => Response.json({ ok: false, error: (e as Error).message }, { status: 400 });

/** Conversas do direct. */
export async function GET() {
  try {
    return Response.json({ ok: true, threads: await listThreads() });
  } catch (e) {
    return fail(e);
  }
}

/** Responde uma conversa: { thread, text } (a Meta só deixa até 24 h depois da última mensagem da pessoa). */
export async function POST(req: Request) {
  const b = (await req.json()) as { thread: string; text: string };
  try {
    await sendDm(b.thread, b.text);
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
