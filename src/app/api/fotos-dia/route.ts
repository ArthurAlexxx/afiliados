import { ourGroups } from "@/lib/daily";
import { db } from "@/lib/db";
import { todayTz, type GradeRow } from "@/lib/grade";
import { chooseCover, clearCover, covers, galleries, importGalleries } from "@/lib/gradephotos";

export const dynamic = "force-dynamic";

/** Fotos dos produtos da grade de um dia: cada post com a galeria do ML e a capa atual. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const groups = ourGroups();
  const jid = u.searchParams.get("jid") || groups.find((g) => g.role === "baby")?.jid || groups[0]?.jid || "";
  const today = todayTz();
  const days = (
    db().prepare("SELECT day, COUNT(*) n FROM grade WHERE jid = ? AND status != 'removed' GROUP BY day ORDER BY day DESC LIMIT 14").all(jid) as {
      day: string;
      n: number;
    }[]
  ).map((d) => ({ day: d.day, n: d.n }));
  const day = u.searchParams.get("day") || (days.find((d) => d.day === today) ? today : days[0]?.day || today);
  const rows = db()
    .prepare("SELECT * FROM grade WHERE jid = ? AND day = ? AND status != 'removed' ORDER BY COALESCE(slot_at, '9999'), pos")
    .all(jid, day) as GradeRow[];
  const keys = [...new Set(rows.map((r) => r.pkey))];
  const gal = galleries(keys);
  const cov = covers(keys);
  const items = rows.map((r) => {
    const g = gal.get(r.pkey) || [];
    const photos = r.image_url && !g.includes(r.image_url) ? [r.image_url, ...g] : g;
    const c = cov.get(r.pkey);
    return {
      id: r.id,
      pkey: r.pkey,
      title: r.title,
      category: r.category,
      store: r.store,
      de: r.de,
      por: r.por,
      pct: r.pct,
      link: r.link,
      slot_at: r.slot_at,
      sent_at: r.sent_at,
      status: r.status,
      cover: r.image_url,
      chosen: c ? { by: c.by, at: c.chosen_at } : null,
      photos,
      gallery: g.length,
    };
  });
  return Response.json({
    day,
    jid,
    group: groups.find((g) => g.jid === jid)?.name || "",
    groups,
    days,
    stats: {
      total: items.length,
      chosen: items.filter((i) => i.chosen).length,
      withGallery: items.filter((i) => i.gallery > 1).length,
      sent: items.filter((i) => i.status === "sent").length,
    },
    items,
  });
}

/**
 * Ações:
 * - cover {pkey, url}: escolhe a capa (troca nos posts que ainda não saíram)
 * - cena {pkey, base64}: foto já enquadrada no quadrado (editor da Biblioteca) vira a capa do produto (lib/cenas)
 * - baixar {urls}: baixa a imagem arrastada do navegador e devolve como data URL para o editor (lib/baixarimagem)
 * - clear {pkey}: volta para a capa do anúncio
 * - galleries {items: [{key, images: [...]}]}: importa as galerias da mineração do ML
 * - agente-ligar / agente-desligar: liga ou desliga o agente de fotos nos próximos posts
 * - avaliar {url: título, items: [fotos]}: só avalia (com nitidez e resolução de cada foto), sem gravar
 * - agente {jid?, day?, horas?, limite?, aplicar?, pkeys?}: roda o agente de fotos (aplicar=false só avalia)
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as {
    action?: string; pkey?: string; url?: string; items?: unknown[];
    jid?: string; day?: string; horas?: number | null; limite?: number; aplicar?: boolean; pkeys?: string[]; refazer?: boolean;
  };
  try {
    if (b.action === "cover") {
      if (!b.pkey || !b.url) throw new Error("faltou o produto ou a foto");
      return Response.json({ ok: true, changed: chooseCover(b.pkey, b.url) });
    }
    if (b.action === "cena") {
      const x = b as { pkey?: string; base64?: string };
      if (!x.pkey || !x.base64) throw new Error("faltou o produto ou a foto");
      const { salvarCena } = await import("@/lib/cenas");
      const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url).host;
      const proto = req.headers.get("x-forwarded-proto") || new URL(req.url).protocol.replace(":", "");
      const r = await salvarCena(x.pkey, Buffer.from(x.base64.replace(/^data:[^,]+,/, ""), "base64"), `${proto}://${host}`);
      // foto ajustada: sai do "para depois" da Biblioteca
      db().prepare("DELETE FROM produto_depois WHERE pkey = ?").run(x.pkey);
      return Response.json({ ok: true, ...r });
    }
    if (b.action === "baixar") {
      const urls = ((b as { urls?: unknown[] }).urls || []).filter((u): u is string => typeof u === "string" && u.length < 4000);
      const { baixarImagem } = await import("@/lib/baixarimagem");
      return Response.json({ ok: true, ...(await baixarImagem(urls)) });
    }
    if (b.action === "clear") {
      if (!b.pkey) throw new Error("faltou o produto");
      clearCover(b.pkey);
      return Response.json({ ok: true });
    }
    if (b.action === "galleries") {
      if (!Array.isArray(b.items) || !b.items.length) throw new Error("lista vazia");
      return Response.json({ ok: true, result: importGalleries(b.items) });
    }
    if (b.action === "agente-ligar" || b.action === "agente-desligar") {
      const { setState } = await import("@/lib/settings");
      setState("fotoAgenteLigado", b.action === "agente-ligar" ? "1" : "0");
      return Response.json({ ok: true, ligado: b.action === "agente-ligar" });
    }
    if (b.action === "avaliar") {
      // avalia uma lista de fotos sem gravar nada (conferência): {titulo, fotos: [...]}
      const { avaliarFotos } = await import("@/lib/fotoagente");
      const fotos = (b.items || []).filter((u): u is string => typeof u === "string");
      const r = await avaliarFotos(String(b.url || ""), fotos);
      const { ultimasMedidas } = await import("@/lib/fotoagente");
      return Response.json({ ok: true, result: r, medidas: ultimasMedidas });
    }
    if (b.action === "agente") {
      const { escolherFotosDaFila } = await import("@/lib/fotoagente");
      const groups = ourGroups();
      const jid = b.jid || groups.find((g) => g.role === "baby")?.jid || groups[0]?.jid || "";
      const r = await escolherFotosDaFila(jid, b.day || todayTz(), { horas: b.horas ?? null, limite: Math.min(60, b.limite ?? 8), aplicar: b.aplicar, pkeys: b.pkeys, refazer: b.refazer });
      return Response.json({ ok: true, result: r });
    }
    return Response.json({ ok: false, error: "ação desconhecida" }, { status: 400 });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
