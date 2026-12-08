import { detalhesDe, limparPendentes, pedirDetalhes, pendentes, resumoDetalhes, salvarDetalhes, type Leitura } from "@/lib/detalhes";

export const dynamic = "force-dynamic";

/**
 * Loja e comissão dos produtos da grade, lidas pelo robô da VPS na página de cada produto (lib/detalhes.ts).
 * GET ?pendentes=20        → [{id, url}] para o robô abrir (página do produto, logado como afiliado)
 * GET ?ids=MLB1,MLB2       → o que já foi lido desses produtos
 * GET                      → resumo (pendentes, lidos, erros)
 * POST {acao:"ler", itens:[{id, loja, lojaOficial, comissao, nota, vendidos, erro?}]}   robô devolve o que leu
 * POST {acao:"pedir", itens:[{id, url}]}                                              põe produtos na fila
 */
export function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  if (q.get("pendentes")) return Response.json({ itens: pendentes(Math.min(50, Number(q.get("pendentes")) || 20)) });
  const ids = (q.get("ids") || "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 300);
  if (ids.length) return Response.json({ itens: Object.fromEntries(detalhesDe(ids)) });
  return Response.json({ resumo: resumoDetalhes() });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { acao?: string; itens?: unknown[] };
  const itens = Array.isArray(b.itens) ? b.itens : [];
  if (b.acao === "ler") return Response.json({ ok: true, salvos: salvarDetalhes(itens as Leitura[]) });
  if (b.acao === "estado") {
    const { setRoboDetalhes } = await import("@/lib/alertas");
    const e = b as { estado?: string; detalhe?: string };
    setRoboDetalhes(String(e.estado || ""), String(e.detalhe || "").slice(0, 200));
    return Response.json({ ok: true });
  }
  if (b.acao === "limpar") return Response.json({ ok: true, removidos: limparPendentes() });
  if (b.acao === "pedir") return Response.json({ ok: true, entraram: pedirDetalhes(itens as { id: string; url: string }[]) });
  return Response.json({ error: "acao inválida" }, { status: 400 });
}
