import { NextResponse } from "next/server";
import { fixosStatus, queueCard, queueFixos } from "@/lib/stories";
import { storyCard, type StoryInput } from "@/lib/storycard";

export const dynamic = "force-dynamic";

/** Stories fixos para os destaques do perfil (artes em public/brand/stories). */
export async function GET() {
  return NextResponse.json({ fixos: fixosStatus() });
}

/** Põe as artes na fila para sair agora, uma por vez: { files: ["grupos", "duvidas"] }. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { files?: string[]; card?: StoryInput; label?: string; preview?: boolean };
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
