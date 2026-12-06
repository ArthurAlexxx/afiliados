import { listComments, privateReply, replyComment } from "@/lib/iginbox";

export const dynamic = "force-dynamic";

/** Comentários dos últimos 25 posts, do mais novo para o mais antigo. */
export async function GET() {
  try {
    return Response.json({ ok: true, comments: await listComments() });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}

/** { id, text } responde o comentário em público · { id, dm: true, text } manda no direct de quem comentou (1 vez, até 7 dias). */
export async function POST(req: Request) {
  const b = (await req.json()) as { id: string; text: string; dm?: boolean };
  try {
    if (b.dm) await privateReply(b.id, b.text);
    else await replyComment(b.id, b.text);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
