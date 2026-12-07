import { NextResponse } from "next/server";
import { fixosStatus, overlayFixo, queueRepost, storiesOfDay, queueCard, queueFixos, queueOverlay, type OverlayReq } from "@/lib/stories";
import { storyCard, type StoryInput } from "@/lib/storycard";

export const dynamic = "force-dynamic";

/** Stories fixos para os destaques do perfil (artes em public/brand/stories). */
export async function GET() {
  return NextResponse.json({ fixos: fixosStatus(), today: storiesOfDay() });
}

/** Põe as artes na fila para sair agora, uma por vez: { files: ["grupos", "duvidas"] }. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { files?: string[]; card?: StoryInput; overlay?: OverlayReq; label?: string; preview?: boolean };
  // publicar de novo a arte de um story que já saiu: { repost: id }
  if ((b as { repost?: number }).repost) {
    try {
      return NextResponse.json({ ok: true, result: await queueRepost(Number((b as { repost?: number }).repost)) });
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 400 });
    }
  }
  // arte pronta com fotos por cima: { overlay: { file, spots: [{ image, cx, cy, r }] }, label, preview? }
  if (b.overlay?.file) {
    try {
      if (b.preview) return new Response(new Uint8Array(await overlayFixo(b.overlay)), { headers: { "content-type": "image/jpeg" } });
      return NextResponse.json({ ok: true, result: queueOverlay(b.overlay, String(b.label || b.overlay.file)) });
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 400 });
    }
  }
  // story montado com um dos modelos: { card: { model: "top3", offers: [...] }, label, preview? }
  if (b.card && ["oferta", "relampago", "top3", "convite"].includes(b.card.model)) {
    if (b.preview) return new Response(new Uint8Array(await storyCard(b.card)), { headers: { "content-type": "image/jpeg" } });
    return NextResponse.json({ ok: true, result: queueCard(b.card, String(b.label || b.card.model)) });
  }
  if (!Array.isArray(b.files) || !b.files.length) return NextResponse.json({ error: "files obrigatório" }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, result: queueFixos(b.files.map(String)) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
