import { bookmarklet, categoria, couponText, destaque, babyGroups, queueCouponPost, storedBabyCoupons } from "@/lib/cuponsliberados";
import { couponCard } from "@/lib/couponcard";
import { getSettings, getState, setState } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** GET: cupons de bebê guardados + prévia do post + código do favorito. ?img=1 devolve a imagem do 1º. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const { at, rows } = storedBabyCoupons();
  if (u.searchParams.get("img")) {
    const c = rows[0];
    const img = await couponCard({ categoria: c ? categoria(c) : "Bebês", destaque: c ? destaque(c) : undefined, logo: "baby" });
    return new Response(new Uint8Array(img), { headers: { "content-type": "image/jpeg", "cache-control": "no-store" } });
  }
  const s = getSettings();
  const base = (s.publicUrl || u.origin).replace(/\/+$/, "");
  const groups = babyGroups().map((g) => ({
    ...g,
    announced: rows.filter((c) => getState(`cuponsLiberados:${g.jid}:${c.campaignId}`)).map((c) => c.campaignId),
    lastDay: getState(`cuponsLiberadosDay:${g.jid}`),
  }));
  return Response.json({
    rows,
    at,
    preview: rows[0] ? couponText(rows[0], "meli.la/…") : null,
    groups,
    off: getState("cuponsLiberadosOff") === "1",
    bookmarklet: bookmarklet(`${base}/api/webhook/cupons?token=${encodeURIComponent(s.webhookToken)}`),
  });
}

/** { action: "send" } põe o post na fila agora (marca todos); { action: "toggle", off } liga/desliga o automático. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { action?: string; off?: boolean };
  if (b.action === "toggle") {
    setState("cuponsLiberadosOff", b.off ? "1" : "0");
    return Response.json({ ok: true });
  }
  if (b.action === "send") {
    const r = await queueCouponPost({ force: true }).catch((e) => `erro: ${(e as Error).message}`);
    const bad = /^erro|sem grupo|nenhum cupom/.test(r);
    return Response.json({ ok: !bad, result: r, error: bad ? r : undefined }, { status: bad ? 400 : 200 });
  }
  return Response.json({ ok: false, error: "Ação desconhecida" }, { status: 400 });
}
