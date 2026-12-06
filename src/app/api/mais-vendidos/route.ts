import { log } from "@/lib/db";
import { hubMaisVendidos } from "@/lib/maisvendidos";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Teste da mineração pela Railway: GET /api/mais-vendidos?cat=MLB1384&paginas=3
 * Puxa os Mais vendidos do hub de afiliados com o cookie do painel e devolve o resumo.
 * ?amostra=1 inclui o primeiro card cru (para ver os campos que o ML manda).
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const cat = u.searchParams.get("cat") || "MLB1384";
  const paginas = Math.min(40, Math.max(1, Number(u.searchParams.get("paginas") || 3)));
  const r = await hubMaisVendidos(cat, { maxPaginas: paginas });
  const resumo = {
    status: r.status,
    conta: r.conta,
    chamadas: r.chamadas,
    segundos: Math.round(r.ms / 100) / 10,
    produtos: r.itens.length,
    comDePor: r.itens.filter((i) => i.de).length,
    comGanhosExtras: r.itens.filter((i) => i.ganhos).length,
    erro: r.erro,
  };
  log(r.ok ? "info" : "error", `Mais vendidos ${cat} pela Railway: ${JSON.stringify(resumo)}`);
  return Response.json({ ...resumo, itens: r.itens.slice(0, 20), amostra: u.searchParams.get("amostra") ? r.amostra : undefined });
}
