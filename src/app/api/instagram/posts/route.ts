import { createPost, listPosts, updatePost } from "@/lib/instagram";

export const dynamic = "force-dynamic";

/** Lista os posts. ?status=draft,scheduled (vírgulas) · ?from=&to= (ISO) para o calendário. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  return Response.json({
    posts: listPosts({
      status: u.searchParams.get("status")?.split(","),
      from: u.searchParams.get("from") || undefined,
      to: u.searchParams.get("to") || undefined,
    }),
  });
}

type Body = {
  action?: "create" | "approve" | "reject" | "edit";
  id?: number;
  videoId?: number;
  scheduledAt?: string | null;
  approved?: boolean;
  caption?: string;
  firstComment?: string;
  variant?: number;
  reason?: string;
};

/**
 * action "create" (padrão): { videoId, scheduledAt?, approved? } — a IA escreve a legenda.
 * action "approve": { id, scheduledAt? } · "reject": { id, reason? } · "edit": { id, caption?, firstComment?, scheduledAt?, variant? }
 */
export async function POST(req: Request) {
  const b = (await req.json()) as Body;
  try {
    let id = Number(b.id);
    const act = b.action || "create";
    if (act === "create") {
      id = await createPost(Number(b.videoId), b.scheduledAt ? new Date(b.scheduledAt).toISOString() : null, { approved: b.approved });
    } else if (act === "edit") {
      await updatePost(id, { caption: b.caption, firstComment: b.firstComment, scheduledAt: b.scheduledAt, variant: b.variant });
    } else if (act === "approve") {
      await updatePost(id, { scheduledAt: b.scheduledAt, action: "approve" });
    } else if (act === "reject") {
      await updatePost(id, { action: "reject", reason: b.reason });
    } else throw new Error("ação desconhecida");
    return Response.json({ ok: true, post: listPosts().find((p) => p.id === id) ?? null });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
