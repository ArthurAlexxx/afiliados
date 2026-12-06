import { deleteVideo, saveVideo } from "@/lib/instagram";

export const dynamic = "force-dynamic";

/**
 * multipart/form-data: title, storyNo, script, captionHint, offers (JSON [{title, de, por}]),
 * reels (mp4 9:16, obrigatório na criação), feed (mp4 4:5), cover (jpg). Com id, atualiza.
 */
export async function POST(req: Request) {
  try {
    const id = await saveVideo(await req.formData());
    return Response.json({ ok: true, id });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  try {
    deleteVideo(Number(new URL(req.url).searchParams.get("id")));
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
