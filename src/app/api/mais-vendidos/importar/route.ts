import { importarLote, type PostPronto } from "@/lib/bestsellers";

export const dynamic = "force-dynamic";

/**
 * POST { posts } com "Authorization: Bearer BESTSELLERS_IMPORT_TOKEN" (ou SESSION_SECRET) → grava o lote gerado no PC do Arthur
 * (scripts/mais-vendidos-pc.ts). Fica fora do login do painel, por isso exige o token. Não envia nada.
 */
export async function POST(req: Request) {
  const token = process.env.BESTSELLERS_IMPORT_TOKEN || process.env.SESSION_SECRET;
  if (!token || token.length < 16 || req.headers.get("authorization") !== `Bearer ${token}`) {
    return Response.json({ error: "não autorizado" }, { status: 401 });
  }
  const b = (await req.json().catch(() => ({}))) as { posts?: PostPronto[] };
  if (!Array.isArray(b.posts) || !b.posts.length) return Response.json({ error: "lote vazio" }, { status: 400 });
  return Response.json({ ok: true, ...importarLote(b.posts) });
}
