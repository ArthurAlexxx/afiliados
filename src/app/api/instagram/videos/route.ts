import { createPost, deleteVideo, saveVideo } from "@/lib/instagram";
import { getPlan, linkPlan, linkPreview, planPostAlive } from "@/lib/igplan";

export const dynamic = "force-dynamic";

/**
 * multipart/form-data: title, storyNo, script, captionHint, offers (JSON [{title, de, por}]),
 * reels (mp4 9:16, obrigatório na criação), feed (mp4 4:5), cover (jpg). Com id, atualiza.
 * planId: id do registro da pauta. O vídeo é ligado ao registro e já nasce o post (rascunho, esperando aprovação)
 * no horário data_post, com a legenda_post do registro como primeira versão.
 * planId + preview=1: é a prévia em motion SEM áudio. Só liga ao registro (status "previa"), não cria post.
 */
export async function POST(req: Request) {
  try {
    const fd = await req.formData();
    const planId = String(fd.get("planId") || "");
    const plan = planId ? getPlan(planId) : null;
    if (planId && !plan) throw new Error("registro da pauta não encontrado");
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
    const preview = fd.get("preview") === "1";
    if (preview && !plan) throw new Error("prévia precisa de planId");
    // regra do Arthur (06/12): a voz (vídeo final) só depois que ele aprovar a prévia sem áudio
    if (plan && !preview && !plan.preview_video_id) throw new Error("o vídeo final só sobe depois que o Arthur aprovar a prévia sem áudio");
    if (preview) fd.set("title", `[prévia] ${fd.get("title")}`);
    const id = await saveVideo(fd);
    let postId: number | null = null;
    if (plan && preview) linkPreview(planId, id);
    else if (plan) {
      const when = plan.data_post && Date.parse(plan.data_post) > Date.now() ? new Date(plan.data_post).toISOString() : null;
      // refazer depois de um post recusado: o vídeo novo vira um post novo
      // o Arthur já aprovou a prévia: o post do vídeo final nasce agendado no horário da pauta
      if (!planPostAlive(plan.post_id)) postId = await createPost(id, when, { approved: Boolean(when && plan.preview_video_id) });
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
