import { NextResponse } from "next/server";
import { fixosStatus, queueFixos } from "@/lib/stories";

export const dynamic = "force-dynamic";

/** Stories fixos para os destaques do perfil (artes em public/brand/stories). */
export async function GET() {
  return NextResponse.json({ fixos: fixosStatus() });
}

/** Põe as artes na fila para sair agora, uma por vez: { files: ["grupos", "duvidas"] }. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { files?: string[] };
  if (!Array.isArray(b.files) || !b.files.length) return NextResponse.json({ error: "files obrigatório" }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, result: queueFixos(b.files.map(String)) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
