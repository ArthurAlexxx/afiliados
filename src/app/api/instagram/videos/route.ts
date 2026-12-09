import { createPost, deleteVideo, saveVideo } from "@/lib/instagram";
import { getPlan, linkPlan, planDescartado, planPostAlive } from "@/lib/igplan";

export const dynamic = "force-dynamic";

/**
 * multipart/form-data: title, storyNo, script, captionHint, offers (JSON [{title, de, por}]),
 * reels (mp4 9:16, obrigatório na criação), feed (mp4 4:5), cover (jpg). Com id, atualiza.
 * planId: id do registro da pauta. O vídeo (já com a voz) é ligado ao registro e nasce o post em rascunho no horário
 * data_post, com a legenda_post do registro como primeira versão. Ele espera o aceite do Arthur no app (nunca sai sozinho).
 */
export async function POST(req: Request) {
  try {
    const fd = await req.formData();
    const planId = String(fd.get("planId") || "");
    const plan = planId ? getPlan(planId) : null;
    if (planId && !plan) throw new Error("registro da pauta não encontrado");
    // vídeo descartado pelo Arthur não volta para o app (ex.: sessão antiga terminando depois do Recusar)
    if (plan && planDescartado(planId)) throw new Error(`o registro ${planId} foi recusado pelo Arthur; o vídeo não sobe`);
    if (plan) {
      const p = plan as Record<string, unknown>;
      if (!fd.get("title")) fd.set("title", String(p.titulo || planId));
      if (!fd.get("script")) fd.set("script", String(p.narracao || ""));
      const tags = Array.isArray(p.hashtags) ? (p.hashtags as string[]).join(" ") : "";
      if (!fd.get("captionHint") && p.legenda_post) fd.set("captionHint", `${p.legenda_post}${tags && !String(p.legenda_post).includes("#") ? `\n\n${tags}` : ""}`);
      if (!fd.get("offers") && Array.isArray(p.ofertas))
        fd.set("offers", JSON.stringify((p.ofertas as { titulo: string; de?: number; por: number }[]).map((o) => ({ title: o.titulo, de: o.de, por: o.por }))));
      if (!fd.get("storyNo") && p.historia_id) fd.set("storyNo", String(p.historia_id));
    }
    if (fd.get("preview") === "1") throw new Error("não existe mais prévia: suba direto o vídeo com a voz");
    const id = await saveVideo(fd);
    let postId: number | null = null;
    if (plan) {
      const when = plan.data_post && Date.parse(plan.data_post) > Date.now() ? new Date(plan.data_post).toISOString() : null;
      // refazer: o vídeo novo vira um post novo; o post sempre nasce em rascunho, esperando o aceite do Arthur
      if (!planPostAlive(plan.post_id)) postId = await createPost(id, when, { draft: true });
      linkPlan(planId, id, postId);
    }
    return Response.json({ ok: true, id, postId });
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
