import { fotoDoBanco, guardarNoBanco, totalNoBanco } from "@/lib/bancofotos";

export const dynamic = "force-dynamic";

/** GET → quantas fotos o banco tem. GET ?titulo=<anúncio> → a foto limpa desse perfume (ou null). POST ?nome=Perfume X 100ml.jpg (corpo = a foto) → guarda no banco. */
export async function GET(req: Request) {
  const titulo = new URL(req.url).searchParams.get("titulo");
  if (titulo) return Response.json({ url: fotoDoBanco(titulo.slice(0, 300)) });
  return Response.json({ total: totalNoBanco() });
}

export async function POST(req: Request) {
  const nome = new URL(req.url).searchParams.get("nome") || "";
  const raw = Buffer.from(await req.arrayBuffer());
  if (!nome || raw.length < 1000 || raw.length > 15e6) return Response.json({ ok: false, motivo: "pedido inválido" }, { status: 400 });
  try {
    return Response.json(await guardarNoBanco(nome, raw));
  } catch (e) {
    return Response.json({ ok: false, motivo: (e as Error).message.slice(0, 100) }, { status: 422 });
  }
}
