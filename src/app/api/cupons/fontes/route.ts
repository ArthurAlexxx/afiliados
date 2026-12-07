import { UA } from "@/lib/links";

export const dynamic = "force-dynamic";

/**
 * Estudo de fontes de cupons (Arthur, 07/dez: Pelando, Cuponomia e afins): abre a página pela Railway
 * e devolve o corpo cru, para ver se o servidor consegue ler sem captcha. Só domínios de cupons.
 */
const OK = /^https:\/\/([\w-]+\.)*(pelando\.com\.br|cuponomia\.com\.br|meliuz\.com\.br|promobit\.com\.br|gatry\.com|cupomvalido\.com\.br|cupomonline\.com\.br|t\.me|thiagorodrigo\.com\.br|divulganinja\.com\.br|cuponation\.com\.br|savings\.com\.br|picodi\.com|cupons\.estadao\.com\.br|cupons\.folha\.uol\.com\.br)\//;

export async function GET(req: Request) {
  const u = new URL(req.url).searchParams.get("url") || "";
  if (!OK.test(u)) return Response.json({ error: "domínio fora da lista" }, { status: 400 });
  const t0 = Date.now();
  try {
    const r = await fetch(u, {
      headers: { "user-agent": UA, "accept-language": "pt-BR,pt;q=0.9", accept: req.headers.get("x-accept") || "text/html,application/json;q=0.9,*/*;q=0.8" },
      signal: AbortSignal.timeout(25000),
    });
    const body = await r.text();
    return new Response(body.slice(0, 3_000_000), {
      headers: { "content-type": "text/plain; charset=utf-8", "x-status": String(r.status), "x-final": r.url, "x-ms": String(Date.now() - t0) },
    });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
