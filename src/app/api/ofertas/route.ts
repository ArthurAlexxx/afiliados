import { log } from "@/lib/db";
import { saudeRobo, destinoDaCategoria, removerCategoria, salvarCategoria, ofertasDaCategoria, pedidoFeito, pedidoOfertas, pedirOfertas, planoRobo, registrarRodada, resumoOfertas, salvarOfertas, setRoboOfertas, varrerHub, ofertasNaFila, type Oferta } from "@/lib/ofertas";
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
 * POST {acao:"pedir", cat:"MLB1234"|"todas", maxPaginas}  pede ao app da VPS para ler essa categoria agora
 * POST {acao:"pedidoFeito", id}                         app terminou o pedido
 * POST {acao:"categoria", cat, nome?, maxPaginas?, cadaHoras?, ativo?, destino?}  cria/altera uma categoria do robô
 * POST {acao:"removerCategoria", cat}
 * GET ?saude=1      → o robô da VPS está lendo? (sininho do painel)
 * GET ?pedido=1      → só o pedido pendente (o app consulta a cada minuto)
 * GET ?cat=MLB1234   → ofertas lidas dessa categoria
 */
/** App do PC (Windows): o robô de Ofertas roda só na VPS (Linux); versões antigas do app do PC ainda tentam ler. */
const ehAppDoPc = (req: Request) => {
  const ua = req.headers.get("user-agent") || "";
  return /Electron\//.test(ua) && /Windows/.test(ua);
};

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  if (ehAppDoPc(req) && (q.get("pedido") || !q.toString())) return Response.json({ ...resumoOfertas(), plano: { paginas: [], pedido: null }, pedido: null });
  if (q.get("pedido")) return Response.json({ pedido: pedidoOfertas() });
  if (q.get("saude")) {
    // sininho: todas as coletas (Ofertas, página do produto, Mais vendidos)
    const { alertasAtivos } = await import("@/lib/alertas");
    const alertas = await alertasAtivos();
    return Response.json({ ...saudeRobo(), alertas, motivo: alertas[0]?.motivo || null });
  }
  const cat = q.get("cat");
  if (cat) return Response.json(ofertasDaCategoria(cat === "todas" ? cat : cat.toUpperCase()));
  return Response.json({ ...resumoOfertas(), plano: planoRobo() });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  // o que o robô manda (status, páginas, fim) só vale da VPS; o app do PC não lê mais
  if (ehAppDoPc(req) && ["status", "pagina", "fim", "pedidoFeito"].includes(String(b.acao))) return Response.json({ ok: true, ignorado: true });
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
      log("info", `Ofertas do dia (${cat}): ${produtos} produtos lidos pelo app do PC`);
      if (destinoDaCategoria(cat) === "baby") ofertasNaFila().catch((e) => log("warn", `Ofertas na fila: ${(e as Error).message}`));
      return Response.json({ ok: true });
    }
    case "hub":
      varrerHub().catch((e) => log("warn", `Ofertas pelo hub: ${(e as Error).message}`));
      return Response.json({ ok: true });
    case "pedir":
      try {
        return Response.json({ ok: true, pedido: pedirOfertas(String(b.cat || ""), Number(b.maxPaginas) || 3) });
      } catch (e) {
        return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
      }
    case "categoria":
      try {
        return Response.json({ ok: true, categoria: await salvarCategoria(b as Parameters<typeof salvarCategoria>[0]) });
      } catch (e) {
        return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
      }
    case "removerCategoria":
      try {
        removerCategoria(String(b.cat || ""));
        return Response.json({ ok: true });
      } catch (e) {
        return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
      }
    case "pedidoFeito":
      pedidoFeito(String(b.id || ""));
      return Response.json({ ok: true });
    case "hubLigado":
      setState("ofertasHubOff", b.ligado ? "0" : "1");
      return Response.json({ ok: true });
  }
  return Response.json({ ok: false, error: "Ação desconhecida" }, { status: 400 });
}
