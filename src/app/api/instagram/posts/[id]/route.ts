import { listPosts, updatePost } from "@/lib/instagram";

export const dynamic = "force-dynamic";

/**
 * Edita e age sobre um post.
 * { caption?, firstComment?, scheduledAt?: ISO|null, variant?: índice da versão da IA,
 *   action?: approve | unapprove | regenerate | publishNow | retry | cancel }
 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  try {
    await updatePost(id, await req.json());
    return Response.json({ ok: true, post: listPosts().find((p) => p.id === id) ?? null });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await updatePost(Number((await ctx.params).id), { action: "cancel" });
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
