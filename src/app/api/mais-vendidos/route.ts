import { log } from "@/lib/db";
import { buscarGaleria, coletarCategoria, coletarTodasAgora, hubMaisVendidos, mvItens, mvStatus, setMvLigado } from "@/lib/maisvendidos";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Mineração 24h dos Mais vendidos (roda sozinha na Railway; ver startMaisVendidos).
 * GET                       → status: ligado, pausa (CAPTCHA), contagens, últimas rodadas
 * GET ?itens=MLB1384        → produtos atuais da categoria, com De/Por, Ganhos extras e galeria
 * GET ?cat=MLB1384&paginas=3 → teste do hub sem gravar (&amostra=1 traz o 1º card cru)
 * GET ?galeria=MLB...&catalogo=MLB... → teste da galeria de um produto, sem gravar
 * GET ?nicho=bebe[&fora=1]  → últimos julgamentos do agente do nicho
 * POST {acao:"coletar", cat} | {acao:"ligar"} | {acao:"desligar"}
 * POST {acao:"nicho", aplicar?} → passa o agente do nicho na fila de hoje do grupo de bebê (aplicar=true tira o que é de fora)
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const nicho = u.searchParams.get("nicho");
  if (nicho) {
    const { ultimosVereditos } = await import("@/lib/nichofiltro");
    return Response.json({ vereditos: ultimosVereditos(nicho, { soFora: !!u.searchParams.get("fora"), limite: 300 }) });
  }
  const itens = u.searchParams.get("itens");
  if (itens) return Response.json({ itens: mvItens(itens.toUpperCase()) });
  const gal = u.searchParams.get("galeria");
  if (gal) return Response.json(await buscarGaleria({ id: gal.toUpperCase(), catalogo: u.searchParams.get("catalogo") || null }));
  // estudo de cupons (07/dez): hub cru com filtros livres e página do ML aberta pela Railway
  const hub = u.searchParams.get("hubcru");
  if (hub) {
    const { hubCru } = await import("@/lib/maisvendidos");
    const filters = JSON.parse(u.searchParams.get("filtros") || "[]");
    const r = await hubCru({ search: u.searchParams.get("q") || "", filters, offset: Number(u.searchParams.get("offset") || 0) });
    if (hub === "full" || !r.json) return Response.json(r);
    const cards = (r.json.polycard_client_model?.polycards || []) as { components?: { type: string; id: string }[] }[];
    const comps: Record<string, number> = {};
    const exemplos: Record<string, unknown> = {};
    for (const c of cards)
      for (const x of c.components || []) {
        const k = `${x.type}:${x.id}`;
        comps[k] = (comps[k] || 0) + 1;
        if (!exemplos[k] && !/^(title|price|review_compacted|action_links)/.test(x.type)) exemplos[k] = x;
      }
    const { polycard_client_model: _p, ...resto } = r.json; // eslint-disable-line @typescript-eslint/no-unused-vars
    return Response.json({ status: r.status, cards: cards.length, comps, exemplos, resto });
  }
  const pagina = u.searchParams.get("pagina");
  if (pagina && /^https:\/\/[\w.-]*mercadoli[vb]re\.com(\.br)?\//.test(pagina)) {
    const { paginaCrua } = await import("@/lib/maisvendidos");
    return Response.json(await paginaCrua(pagina));
  }
  const cat = u.searchParams.get("cat");
  if (cat) {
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
    log(r.ok ? "info" : "error", `Teste Mais vendidos ${cat} pela Railway: ${JSON.stringify(resumo)}`);
    return Response.json({ ...resumo, itens: r.itens.slice(0, 20), amostra: u.searchParams.get("amostra") ? r.amostra : undefined });
  }
  return Response.json(mvStatus());
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { acao?: string; cat?: string };
  if (b.acao === "ligar" || b.acao === "desligar") {
    setMvLigado(b.acao === "ligar");
    return Response.json(mvStatus());
  }
  if (b.acao === "ponte") {
    const { novoTokenPonte } = await import("@/lib/maisvendidos");
    return Response.json({ token: novoTokenPonte() });
  }
  if (b.acao === "grade") {
    const { montarGradeMaisVendidos } = await import("@/lib/mvgrade");
    const { db } = await import("@/lib/db");
    const g = db().prepare("SELECT jid FROM groups WHERE role = 'baby' LIMIT 1").get() as { jid: string } | undefined;
    if (!g) return Response.json({ error: "nenhum grupo de bebê" }, { status: 400 });
    const x = b as { simular?: boolean; refazer?: boolean; day?: string };
    // day: simular outro dia (ex.: amanhã) para ver a grade inteira pela nota
    const day = x.day && /^\d{4}-\d{2}-\d{2}$/.test(x.day) ? x.day : undefined;
    return Response.json(await montarGradeMaisVendidos(g.jid, { simular: !!x.simular, refazer: !!x.refazer, day: x.simular ? day : undefined }));
  }
  if (b.acao === "nomes") {
    // nome curto de toda a fila de hoje que ainda não saiu (agente de nomes)
    const { encurtarFila } = await import("@/lib/nomescurtos");
    const { todayTz } = await import("@/lib/grade");
    const { db } = await import("@/lib/db");
    const g = db().prepare("SELECT jid FROM groups WHERE role = 'baby' LIMIT 1").get() as { jid: string } | undefined;
    if (!g) return Response.json({ error: "nenhum grupo de bebê" }, { status: 400 });
    return Response.json(await encurtarFila(g.jid, todayTz()));
  }
  if (b.acao === "nicho") {
    const { limparFilaForaDoNicho } = await import("@/lib/nichofiltro");
    const { todayTz } = await import("@/lib/grade");
    const { db } = await import("@/lib/db");
    const g = db().prepare("SELECT jid FROM groups WHERE role = 'baby' LIMIT 1").get() as { jid: string } | undefined;
    if (!g) return Response.json({ error: "nenhum grupo de bebê" }, { status: 400 });
    return Response.json(await limparFilaForaDoNicho(g.jid, todayTz(), { aplicar: !!(b as { aplicar?: boolean }).aplicar }));
  }
  if (b.acao === "coletarTodas") return Response.json({ iniciou: coletarTodasAgora() });
  if (b.acao === "coletar") {
    const r = await coletarCategoria((b.cat || "MLB1384").toUpperCase());
    return Response.json({ status: r.status, produtos: r.itens.length, chamadas: r.chamadas, erro: r.erro });
  }
  return Response.json({ error: "ação inválida" }, { status: 400 });
}
