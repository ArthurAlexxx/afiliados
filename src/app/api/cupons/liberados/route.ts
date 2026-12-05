import { babyGroups, categoria, couponText, destaque, fetchBabyCoupons, queueCouponPost } from "@/lib/cuponsliberados";
import { couponCard } from "@/lib/couponcard";
import { getState, setState } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** GET: cupons de bebê liberados agora + prévia do post. ?img=1 devolve a imagem do 1º. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  try {
    if (u.searchParams.get("debug")) {
      // diagnóstico: o que o servidor recebe da página de cupons (sem expor o cookie)
      const { getSettings } = await import("@/lib/settings");
      const { UA } = await import("@/lib/links");
      const s = getSettings();
      const out: Record<string, unknown> = { hasCookie: Boolean(s.meliCookie) };
      for (const [k, url, ck] of [
        ["comCookie", "https://www.mercadolivre.com.br/cupons/filter?all=true&tb_vertical=true", true],
        ["semCookie", "https://www.mercadolivre.com.br/cupons/filter?all=true&tb_vertical=true", false],
      ] as const) {
        const r = await fetch(url, { headers: { "user-agent": UA, "accept-language": "pt-BR,pt;q=0.9", accept: "text/html", ...(ck && s.meliCookie ? { cookie: s.meliCookie } : {}) }, signal: AbortSignal.timeout(20000) });
        const h = await r.text();
        out[k] = { status: r.status, final: r.url.split("?")[0], len: h.length, title: h.match(/<title>([^<]*)/)?.[1], cards: h.split('{"campaignId":"').length - 1, camps: h.split('{"campaign_id":"').length - 1 };
      }
      return Response.json(out);
    }
    const list = await fetchBabyCoupons();
    if (u.searchParams.get("img")) {
      const c = list[0];
      const img = await couponCard({ categoria: c ? categoria(c) : "Bebês", destaque: c ? destaque(c) : undefined, logo: "baby" });
      return new Response(new Uint8Array(img), { headers: { "content-type": "image/jpeg", "cache-control": "no-store" } });
    }
    const groups = babyGroups().map((g) => ({
      ...g,
      announced: list.filter((c) => getState(`cuponsLiberados:${g.jid}:${c.campaignId}`)).map((c) => c.campaignId),
      lastDay: getState(`cuponsLiberadosDay:${g.jid}`),
    }));
    return Response.json({
      rows: list,
      preview: list[0] ? couponText(list[0], "meli.la/…") : null,
      groups,
      off: getState("cuponsLiberadosOff") === "1",
    });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 502 });
  }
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
    return Response.json({ ok: !/^erro|sem grupo/.test(r), result: r, error: /^erro|sem grupo/.test(r) ? r : undefined });
  }
  return Response.json({ ok: false, error: "Ação desconhecida" }, { status: 400 });
}
