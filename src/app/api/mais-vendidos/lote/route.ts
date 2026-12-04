import { gerarLote, mandarParaFila, ultimoLote } from "@/lib/bestsellers";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** GET → prévias do último lote (a página abre com tudo pronto). */
export async function GET() {
  return Response.json(ultimoLote());
}

/**
 * POST { categorias?, porLista? = 3, gerarLink? } → gera de uma vez as prévias dos N primeiros de cada lista
 *   (Explodindo, Começando, Campeões) em todas as categorias (ou nas pedidas). Não envia nada.
 * POST { fila: id, texto? } → manda a prévia para a fila como post PENDENTE (só sai depois de aprovado).
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { categorias?: string[]; porLista?: number; gerarLink?: boolean; fila?: number; texto?: string };
  try {
    if (b.fila != null) return Response.json({ ok: true, ...(await mandarParaFila(Number(b.fila), b.texto)) });
    return Response.json(await gerarLote({ categorias: b.categorias, porLista: b.porLista, gerarLink: b.gerarLink }));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
