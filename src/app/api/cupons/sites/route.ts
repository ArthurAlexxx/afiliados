import { coletarSites, cuponsValendo, FONTES, nomeCategoria, ultimaColeta } from "@/lib/cuponssites";

export const dynamic = "force-dynamic";

/** Códigos de cupom do ML lidos dos sites de cupons (Promobit, Cuponomia, Méliuz) a cada 2h pela Railway. */
export function GET() {
  return Response.json({
    fontes: FONTES.map((f) => ({ id: f.id, nome: f.nome, url: f.url })),
    coleta: ultimaColeta(),
    cupons: cuponsValendo().map((c) => ({ ...c, categoriaNome: nomeCategoria(c.categoria) })),
  });
}

/** { acao: "coletar" } lê as fontes agora. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { acao?: string };
  if (b.acao !== "coletar") return Response.json({ ok: false, error: "Ação desconhecida" }, { status: 400 });
  const res = await coletarSites();
  return Response.json({ ok: true, res });
}
