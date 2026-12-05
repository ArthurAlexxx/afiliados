import { getSettings } from "@/lib/settings";
import { couponTick, saveBabyCoupons } from "@/lib/cuponsliberados";
import { log } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Recebe os cupons de bebê lidos pelo favorito na página de Cupons do ML (navegador do Arthur). */
export async function POST(req: Request) {
  const s = getSettings();
  const token = new URL(req.url).searchParams.get("token") || "";
  if (!s.webhookToken || token !== s.webhookToken) return Response.json({ ok: false, error: "token inválido" }, { status: 401 });
  let body: { rows?: unknown } = {};
  try {
    body = JSON.parse(await req.text());
  } catch {
    return Response.json({ ok: false, error: "JSON inválido" }, { status: 400 });
  }
  const n = saveBabyCoupons(Array.isArray(body.rows) ? (body.rows as never[]) : []);
  log("info", `Cupons liberados: ${n} cupom(ns) de bebê recebidos do favorito`);
  const tick = await couponTick({ now: true }).catch((e) => `erro: ${(e as Error).message}`);
  return Response.json({ ok: true, saved: n, tick });
}
