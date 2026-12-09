import { log } from "@/lib/db";
import {
  contagem,
  lerPaginaCupons,
  cuponsNosPosts,
  pendentes,
  resumoProdutos,
  roboStatus,
  salvarCuponsPagina,
  salvarMeusCupons,
  salvarProdutos,
  setCuponsNosPosts,
  setRoboStatus,
} from "@/lib/cuponsrobo";

export const dynamic = "force-dynamic";

const PAGINAS_DE_PRODUTO = false;

/**
 * Robô de cupons (o app do PC lê o ML com o IP de casa; a Railway cai na verificação).
 * GET              → o que o app precisa: produtos pendentes; e o que a tela mostra: status, contagens, produtos
 * POST {acao:"status", estado, detalhe, versao}
 * POST {acao:"pagina", cupons:[...]}   cupons da página de Cupons do ML
 * POST {acao:"meus", cupons:[...]}     códigos ativados em Meus cupons
 * POST {acao:"produtos", produtos:[{pkey,url,linhas,campanhas,raw}]}
 * POST {acao:"posts", ligado}          liga/desliga a linha de cupom nos posts
 */
export function GET() {
  return Response.json({
    // Página de produto só com a chave "Cupom nos posts" ligada, e no máximo 10 por rodada:
    // cada página a mais pesa no limite do ML (o Arthur não quer ~150 páginas extras por dia).
    // Desligado por enquanto (08/dez): o cupom do post vem do card das Ofertas do dia, lido pela VPS.
    pendentes: PAGINAS_DE_PRODUTO && cuponsNosPosts() ? pendentes(10) : [],
    lerPagina: lerPaginaCupons(),
    status: roboStatus(),
    nosPosts: cuponsNosPosts(),
    contagem: contagem(),
    produtos: resumoProdutos(60),
  });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  switch (b.acao) {
    case "status":
      setRoboStatus({ estado: String(b.estado || "?").slice(0, 30), detalhe: b.detalhe ? String(b.detalhe).slice(0, 300) : undefined, versao: b.versao ? String(b.versao).slice(0, 20) : undefined });
      return Response.json({ ok: true });
    case "pagina": {
      const r = salvarCuponsPagina(Array.isArray(b.cupons) ? (b.cupons as never[]) : []);
      log("info", `Robô de cupons: ${r.recebidos} cupom(ns) da página de Cupons do ML (${r.bebe} de bebê)`);
      if (r.bebe) {
        const { couponTick } = await import("@/lib/cuponsliberados");
        await couponTick().catch(() => {});
      }
      return Response.json({ ok: true, ...r });
    }
    case "meus":
      salvarMeusCupons(Array.isArray(b.cupons) ? (b.cupons as never[]) : []);
      return Response.json({ ok: true });
    case "produtos": {
      const r = salvarProdutos(Array.isArray(b.produtos) ? (b.produtos as never[]) : []);
      log("info", `Robô de cupons: ${r.recebidos} produto(s) conferido(s), ${r.comCupom} com cupom`);
      return Response.json({ ok: true, ...r });
    }
    case "posts":
      setCuponsNosPosts(!!b.ligado);
      return Response.json({ ok: true, nosPosts: cuponsNosPosts() });
  }
  return Response.json({ ok: false, error: "Ação desconhecida" }, { status: 400 });
}
