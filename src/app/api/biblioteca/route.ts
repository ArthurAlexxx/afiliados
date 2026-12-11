import { db } from "@/lib/db";
import { fotoDoBanco } from "@/lib/bancofotos";
import { descartarDaBiblioteca, ESPERA_FOTO_MIN, enviarDaBiblioteca, relogioSaiSozinho } from "@/lib/fontesgrade";
import { fotoEscolhida } from "@/lib/fotofonte";
import { covers, galleries, manualDoProduto } from "@/lib/gradephotos";
import { DUVIDA_ORIGEM } from "@/lib/origemperfume";
import { ehNichoFonte, grupoDoNicho, NICHOS_FONTE } from "@/lib/nichosfonte";

export const dynamic = "force-dynamic";

/**
 * Biblioteca de produtos (Arthur, 10/dez: "separar cada produto... criar um modal ao clicar em cima da foto... para eu
 * conseguir adicionar uma foto a ele, mais profissional, para a próxima vez que ele for publicado"; 11/dez: "os produtos
 * que forem chegando manda pro Biblioteca de produtos antes de ir pro grupo... dai coloca um botao pra eu mandar pro grupo").
 *
 * GET ?nicho=bebe|masculino&lista=enviar|enviados|depois&dias=1|7|30&q= → um produto (anúncio do ML) por linha:
 * - enviar: o que chegou das fontes e espera o botão "Enviar para o grupo" (grade.status = 'biblioteca'), do mais novo;
 * - enviados: o que saiu no grupo nos últimos `dias`, do que saiu por último;
 * - depois: o que o Arthur deixou para ajustar a foto mais tarde (qualquer data), na ordem em que marcou.
 * A troca da foto usa as ações de /api/fotos-dia (cover, cena, clear).
 */
type Linha = {
  pkey: string;
  title: string;
  de: number | null;
  por: number | null;
  pct: number | null;
  link: string | null;
  image_url: string | null;
  source: string | null;
  text: string;
  error: string | null;
  pendente: number | null;
  chegou: string;
  ultimo: string | null;
  vezes: number;
};

const LISTAS = ["enviar", "enviados", "depois"] as const;
type Lista = (typeof LISTAS)[number];
const iso = (t: string | null) => (t ? t.replace(" ", "T") + "Z" : null);

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const nicho = ehNichoFonte(q.get("nicho")) ? (q.get("nicho") as keyof typeof NICHOS_FONTE) : "masculino";
  const lista: Lista = LISTAS.includes(q.get("lista") as Lista) ? (q.get("lista") as Lista) : "enviar";
  const dias = Math.min(60, Math.max(1, Number(q.get("dias") || 7)));
  const busca = String(q.get("q") || "")
    .trim()
    .toLowerCase();
  const g = grupoDoNicho(NICHOS_FONTE[nicho]);
  const vazio = { nicho, lista, grupo: null, itens: [], total: 0, comFoto: 0, paraEnviar: 0, paraDepois: 0 };
  if (!g) return Response.json(vazio);
  // cada produto com a linha mais recente (a pendente primeiro): título, preço, foto e legenda de agora
  const filtro =
    lista === "enviar"
      ? "WHERE a.pendente IS NOT NULL ORDER BY a.chegou DESC"
      : lista === "enviados"
        ? "WHERE a.ultimo >= datetime('now', ?) ORDER BY a.ultimo DESC"
        : "JOIN produto_depois d ON d.pkey = u.pkey ORDER BY d.em DESC";
  const rows = db()
    .prepare(
      `WITH r AS (SELECT * FROM grade WHERE jid = ? AND status IN ('sent', 'biblioteca')),
       a AS (SELECT pkey, MAX(CASE WHEN status = 'biblioteca' THEN id END) pendente, MAX(CASE WHEN status = 'biblioteca' THEN created_at END) chegou,
                    MAX(CASE WHEN status = 'sent' THEN sent_at END) ultimo, SUM(status = 'sent') vezes FROM r GROUP BY pkey),
       u AS (SELECT * FROM (SELECT r.*, ROW_NUMBER() OVER (PARTITION BY pkey ORDER BY status = 'biblioteca' DESC, id DESC) n FROM r) WHERE n = 1)
       SELECT u.pkey, u.title, u.de, u.por, u.pct, u.link, u.image_url, u.source, u.text, u.error, a.pendente, COALESCE(a.chegou, u.created_at) chegou, a.ultimo, a.vezes
       FROM u JOIN a ON a.pkey = u.pkey ${filtro} LIMIT 300`,
    )
    .all(...(lista === "enviados" ? [g.jid, `-${dias} days`] : [g.jid])) as Linha[];
  const lst = busca ? rows.filter((r) => r.title.toLowerCase().includes(busca) || r.pkey.toLowerCase().includes(busca)) : rows;
  const keys = lst.map((r) => r.pkey);
  const gal = galleries(keys);
  const cov = covers(keys);
  const marcados = new Set((db().prepare("SELECT pkey FROM produto_depois").all() as { pkey: string }[]).map((r) => r.pkey));
  const paraEnviar = (db().prepare("SELECT COUNT(DISTINCT pkey) n FROM grade WHERE jid = ? AND status = 'biblioteca'").get(g.jid) as { n: number }).n;
  const paraDepois = (
    db().prepare("SELECT COUNT(DISTINCT d.pkey) n FROM produto_depois d JOIN grade gr ON gr.pkey = d.pkey AND gr.jid = ? AND gr.status IN ('sent', 'biblioteca')").get(g.jid) as { n: number }
  ).n;
  const itens = lst.map((r) => {
    const doBanco = fotoDoBanco(r.title);
    const manual = doBanco ? null : manualDoProduto(r.pkey, r.title);
    const c = cov.get(r.pkey);
    const pendente = r.pendente != null;
    // pendente: a foto com que sairia agora (a escolhida pelo agente de foto, quando já decidiu)
    const fotoDoPost = pendente ? doBanco || fotoEscolhida(r.pkey) || r.image_url : r.image_url;
    const fotos = [...new Set([...(doBanco ? [doBanco] : []), ...(gal.get(r.pkey) || []), ...[r.image_url, fotoDoPost].filter((u): u is string => !!u && /^https?:/.test(u))])];
    return {
      pkey: r.pkey,
      titulo: r.title,
      de: r.de,
      por: r.por,
      pct: r.pct,
      link: r.link,
      fonte: String(r.source || "").replace(/^Fontes · /, ""),
      pendente: pendente ? r.pendente : null,
      erro: pendente ? r.error : null,
      legenda: pendente ? r.text : null,
      chegouEm: iso(r.chegou),
      // relógio novo que o Arthur não mexeu: sai sozinho com a foto 1 da fonte quando passar a espera
      saiSozinhoEm: pendente && !r.error?.startsWith(DUVIDA_ORIGEM) && relogioSaiSozinho(r.pkey, r.title) ? new Date(Date.parse(iso(r.chegou)!) + ESPERA_FOTO_MIN * 60e3).toISOString() : null,
      saiuEm: iso(r.ultimo),
      vezes: r.vezes,
      fotoDoPost,
      manual: manual ? { url: manual, tipo: c?.by === "cena" ? "enviada" : "galeria", em: iso(c?.chosen_at || null) } : null,
      fotos,
      depois: marcados.has(r.pkey),
    };
  });
  return Response.json({
    nicho,
    lista,
    grupo: g.name,
    jid: g.jid,
    itens,
    total: rows.length,
    comFoto: rows.filter((r) => manualDoProduto(r.pkey, r.title)).length,
    paraEnviar,
    paraDepois,
  });
}

/**
 * POST {pkey, depois: true|false} → deixa o produto para ajustar depois, ou tira da lista.
 * POST {acao: "enviar", id} → manda o pendente para o grupo agora (botão "Enviar para o grupo").
 * POST {acao: "descartar", id} → tira o pendente da Biblioteca sem enviar.
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { pkey?: string; depois?: boolean; acao?: string; id?: number };
  if (b.acao === "enviar" || b.acao === "descartar") {
    const id = Number(b.id);
    if (!Number.isInteger(id) || id <= 0) return Response.json({ ok: false, error: "produto inválido" }, { status: 400 });
    if (b.acao === "descartar") return descartarDaBiblioteca(id) ? Response.json({ ok: true }) : Response.json({ ok: false, error: "Este produto não está mais esperando envio" }, { status: 409 });
    const r = await enviarDaBiblioteca(id);
    return r.ok ? Response.json(r) : Response.json({ ...r, error: r.error || "Não deu para enviar" }, { status: 409 });
  }
  if (!b.pkey || !/^[A-Za-z0-9-]+$/.test(b.pkey)) return Response.json({ ok: false, error: "produto inválido" }, { status: 400 });
  if (b.depois) db().prepare("INSERT OR IGNORE INTO produto_depois (pkey) VALUES (?)").run(b.pkey);
  else db().prepare("DELETE FROM produto_depois WHERE pkey = ?").run(b.pkey);
  return Response.json({ ok: true, depois: !!b.depois });
}
