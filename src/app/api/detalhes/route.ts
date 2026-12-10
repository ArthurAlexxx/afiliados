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
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  if (q.get("pendentes")) return Response.json({ itens: pendentes(Math.min(50, Number(q.get("pendentes")) || 20)) });
  const ids = (q.get("ids") || "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 300);
  if (ids.length) return Response.json({ itens: Object.fromEntries(detalhesDe(ids)) });
  const { getState } = await import("@/lib/settings");
  return Response.json({ resumo: resumoDetalhes(), robo: JSON.parse(getState("detalhesRobo") || "null"), diag: getState("detalhesDiag") || null });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { acao?: string; itens?: unknown[] };
  const itens = Array.isArray(b.itens) ? b.itens : [];
  if (b.acao === "ler") {
    const salvos = salvarDetalhes(itens as Leitura[]);
    // galeria de post das fontes esperando na fila: escolhe a foto já (lib/fotofonte)
    const { decidirFotos } = await import("@/lib/fotofonte");
    void decidirFotos((itens as Leitura[]).map((x) => String(x?.id || "")).filter(Boolean)).catch(() => {});
    return Response.json({ ok: true, salvos });
  }
  if (b.acao === "estado") {
    const { setRoboDetalhes } = await import("@/lib/alertas");
    const e = b as { estado?: string; detalhe?: string };
    setRoboDetalhes(String(e.estado || ""), String(e.detalhe || "").slice(0, 200));
    const diag = (b as { diag?: string }).diag;
    if (diag) {
      const { setState } = await import("@/lib/settings");
      setState("detalhesDiag", String(diag).slice(0, 2000));
    }
    return Response.json({ ok: true });
  }
  if (b.acao === "limpar") return Response.json({ ok: true, removidos: limparPendentes() });
  if (b.acao === "pedir") return Response.json({ ok: true, entraram: pedirDetalhes(itens as { id: string; url: string }[]) });
  return Response.json({ error: "acao inválida" }, { status: 400 });
}
