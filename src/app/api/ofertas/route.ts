import { log } from "@/lib/db";
import { planoRobo, registrarRodada, resumoOfertas, salvarOfertas, setRoboOfertas, varrerHub, ofertasNaFila, type Oferta } from "@/lib/ofertas";
import { setState } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Ofertas do dia (ver lib/ofertas.ts).
 * GET                → resumo para a tela + o plano do robô do PC
 * POST {acao:"status", estado, detalhe, versao}         robô do PC
 * POST {acao:"pagina", cat, pagina, ofertas:[...]}      produtos de uma página de Ofertas do dia (robô do PC)
 * POST {acao:"fim", cat, paginas, produtos}             fim da leitura de uma categoria (robô do PC)
 * POST {acao:"hub"}                                     varre o hub agora (em segundo plano)
 * POST {acao:"hubLigado", ligado}
 */
export function GET() {
  return Response.json({ ...resumoOfertas(), plano: planoRobo() });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  switch (b.acao) {
    case "status":
      setRoboOfertas({ estado: String(b.estado || "?").slice(0, 30), detalhe: b.detalhe ? String(b.detalhe).slice(0, 300) : undefined, versao: b.versao ? String(b.versao).slice(0, 20) : undefined });
      return Response.json({ ok: true });
    case "pagina": {
      const cat = String(b.cat || "todas").slice(0, 20);
      const r = salvarOfertas("pagina", cat, Array.isArray(b.ofertas) ? (b.ofertas as Oferta[]).slice(0, 200) : []);
      return Response.json({ ok: true, ...r });
    }
    case "fim": {
      const cat = String(b.cat || "todas").slice(0, 20);
      const produtos = Number(b.produtos) || 0;
      registrarRodada("pagina", cat, String(b.status || "ok").slice(0, 20), produtos, Number(b.novos) || 0, `${Number(b.paginas) || 0} página(s)`);
      log("info", `Ofertas do dia (${cat === "MLB1384" ? "Bebês" : cat}): ${produtos} produtos lidos pelo app do PC`);
      if (cat === "MLB1384") ofertasNaFila().catch((e) => log("warn", `Ofertas na fila: ${(e as Error).message}`));
      return Response.json({ ok: true });
    }
    case "hub":
      varrerHub().catch((e) => log("warn", `Ofertas pelo hub: ${(e as Error).message}`));
      return Response.json({ ok: true });
    case "hubLigado":
      setState("ofertasHubOff", b.ligado ? "0" : "1");
      return Response.json({ ok: true });
  }
  return Response.json({ ok: false, error: "Ação desconhecida" }, { status: 400 });
}
