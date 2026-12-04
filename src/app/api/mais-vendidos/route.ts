import { CATEGORIAS, acharAnuncio, ranking, textoPost, type Tipo } from "@/lib/bestsellers";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** GET ?cat=MLB23332 → ranking (Começando, Explodindo, Campeões). Sem cat: lista as categorias. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const cat = u.searchParams.get("cat");
  if (!cat) return Response.json({ categorias: CATEGORIAS });
  try {
    const r = await ranking(cat, { fresh: u.searchParams.get("fresh") === "1" });
    return Response.json(r);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

/**
 * POST { cat, tipo, key } → acha o anúncio no ML, gera o link e devolve a prévia do post.
 * Não envia nada para o WhatsApp.
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { cat?: string; tipo?: Tipo; key?: string; gerarLink?: boolean };
  if (!b.cat || !b.tipo || !b.key) return Response.json({ error: "informe cat, tipo e key" }, { status: 400 });
  try {
    const r = await ranking(b.cat);
    const p = r[b.tipo].find((x) => x.key === b.key);
    if (!p) return Response.json({ error: "produto não está mais no ranking" }, { status: 404 });
    const achado = await acharAnuncio(p, { gerarLink: b.gerarLink !== false });
    const texto = achado.escolhido ? textoPost(b.tipo, r.categoria, p, achado) : null;
    return Response.json({ ok: true, achado, texto, foto: achado.anuncio?.foto ?? null });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
