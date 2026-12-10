import { db } from "@/lib/db";
import { capaManual, covers, galleries } from "@/lib/gradephotos";
import { ehNichoFonte, grupoDoNicho, NICHOS_FONTE } from "@/lib/nichosfonte";

export const dynamic = "force-dynamic";

/**
 * Biblioteca de produtos (Arthur, 10/dez: "separar cada produto... criar um modal ao clicar em cima da foto... para eu
 * conseguir adicionar uma foto a ele, mais profissional, para a próxima vez que ele for publicado").
 *
 * GET ?nicho=bebe|masculino&dias=1|7|30&q= → cada produto (anúncio do ML) que saiu no grupo do nicho, um por linha,
 * do que saiu por último para o primeiro: a foto com que saiu, a galeria do anúncio e a foto que o Arthur deixou.
 * A troca da foto usa as ações de /api/fotos-dia (cover, cena, clear).
 * &lista=depois → só os produtos que o Arthur deixou para ajustar depois (qualquer data), na ordem em que foram marcados.
 * Marcar para depois não muda nada no post: o produto continua saindo normalmente com a foto de sempre.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const nicho = ehNichoFonte(q.get("nicho")) ? (q.get("nicho") as keyof typeof NICHOS_FONTE) : "bebe";
  const dias = Math.min(60, Math.max(1, Number(q.get("dias") || 7)));
  const busca = String(q.get("q") || "")
    .trim()
    .toLowerCase();
  const depois = q.get("lista") === "depois";
  const g = grupoDoNicho(NICHOS_FONTE[nicho]);
  if (!g) return Response.json({ nicho, lista: depois ? "depois" : "todos", grupo: null, itens: [], total: 0, comFoto: 0, paraDepois: 0 });
  const rows = db()
    .prepare(
      depois
        ? `SELECT x.*, d.em marcado FROM (SELECT pkey, title, de, por, pct, link, image_url, source, MAX(sent_at) ultimo, COUNT(*) vezes
             FROM (SELECT * FROM grade WHERE jid = ? AND status = 'sent' ORDER BY sent_at) GROUP BY pkey) x
           JOIN produto_depois d ON d.pkey = x.pkey ORDER BY d.em DESC LIMIT 300`
        : `SELECT pkey, title, de, por, pct, link, image_url, source, MAX(sent_at) ultimo, COUNT(*) vezes
           FROM (SELECT * FROM grade WHERE jid = ? AND status = 'sent' AND sent_at >= datetime('now', ?) ORDER BY sent_at)
           GROUP BY pkey ORDER BY ultimo DESC LIMIT 300`,
    )
    .all(...(depois ? [g.jid] : [g.jid, `-${dias} days`])) as {
    pkey: string;
    title: string;
    de: number | null;
    por: number | null;
    pct: number | null;
    link: string | null;
    image_url: string | null;
    source: string | null;
    ultimo: string;
    vezes: number;
  }[];
  const lista = busca ? rows.filter((r) => r.title.toLowerCase().includes(busca) || r.pkey.toLowerCase().includes(busca)) : rows;
  const keys = lista.map((r) => r.pkey);
  const gal = galleries(keys);
  const cov = covers(keys);
  const marcados = new Set((db().prepare("SELECT pkey FROM produto_depois").all() as { pkey: string }[]).map((r) => r.pkey));
  const paraDepois = (db().prepare("SELECT COUNT(DISTINCT d.pkey) n FROM produto_depois d JOIN grade gr ON gr.pkey = d.pkey AND gr.jid = ? AND gr.status = 'sent'").get(g.jid) as { n: number }).n;
  const itens = lista.map((r) => {
    const manual = capaManual(r.pkey);
    const c = cov.get(r.pkey);
    const fotos = [...new Set([...(gal.get(r.pkey) || []), ...(r.image_url && /^https?:/.test(r.image_url) ? [r.image_url] : [])])];
    return {
      pkey: r.pkey,
      titulo: r.title,
      de: r.de,
      por: r.por,
      pct: r.pct,
      link: r.link,
      fonte: String(r.source || "").replace(/^Fontes · /, ""),
      saiuEm: r.ultimo.replace(" ", "T") + "Z",
      vezes: r.vezes,
      fotoDoPost: r.image_url,
      manual: manual ? { url: manual, tipo: c?.by === "cena" ? "enviada" : "galeria", em: c?.chosen_at ? c.chosen_at.replace(" ", "T") + "Z" : null } : null,
      fotos,
      depois: marcados.has(r.pkey),
    };
  });
  return Response.json({ nicho, lista: depois ? "depois" : "todos", grupo: g.name, jid: g.jid, itens, total: rows.length, comFoto: rows.filter((r) => capaManual(r.pkey)).length, paraDepois });
}

/** POST {pkey, depois: true|false} → deixa o produto para ajustar depois, ou tira da lista. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { pkey?: string; depois?: boolean };
  if (!b.pkey || !/^[A-Za-z0-9-]+$/.test(b.pkey)) return Response.json({ ok: false, error: "produto inválido" }, { status: 400 });
  if (b.depois) db().prepare("INSERT OR IGNORE INTO produto_depois (pkey) VALUES (?)").run(b.pkey);
  else db().prepare("DELETE FROM produto_depois WHERE pkey = ?").run(b.pkey);
  return Response.json({ ok: true, depois: !!b.depois });
}
