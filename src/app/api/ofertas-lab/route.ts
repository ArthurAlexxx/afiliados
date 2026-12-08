import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Laboratório das Ofertas do dia (Arthur, 07/dez): abre URLs do ML pela Railway de vários jeitos
 * (sem cookie, com o cookie de afiliado, user-agents de celular/app/robô) e diz o que voltou:
 * status, para onde redirecionou, se caiu na verificação e quantos produtos vieram.
 * POST { probes: [{ url, cookie?: "none"|"meli"|"<string>", ua?: "desktop"|"mobile"|"app"|"googlebot"|"<string>", headers?, method?, body?, redirect?: "follow"|"manual" }] }
 */
const UAS: Record<string, string> = {
  desktop: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36",
  mobile: "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  app: "MercadoLibre-Android/10.380.0 (SM-S918B; Android 14; build 1038000)",
  googlebot: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  facebook: "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  whatsapp: "WhatsApp/2.24.1 A",
};

type Probe = { url: string; cookie?: string; ua?: string; headers?: Record<string, string>; method?: string; body?: string; redirect?: "follow" | "manual"; full?: boolean; /** devolve o corpo em base64 (imagens) */ b64?: boolean };

async function run(p: Probe) {
  const t0 = Date.now();
  const cookie = !p.cookie || p.cookie === "none" ? "" : p.cookie === "meli" ? getSettings().meliCookie || "" : p.cookie;
  const h: Record<string, string> = {
    "user-agent": UAS[p.ua || "desktop"] || p.ua || UAS.desktop,
    accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "accept-language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
    ...(cookie ? { cookie } : {}),
    ...(p.headers || {}),
  };
  try {
    const r = await fetch(p.url, { method: p.method || "GET", headers: h, body: p.body, redirect: p.redirect || "follow", signal: AbortSignal.timeout(25000) });
    if (p.b64) {
      const buf = Buffer.from(await r.arrayBuffer());
      return { url: p.url, status: r.status, tipo: r.headers.get("content-type"), tamanho: buf.length, b64: buf.toString("base64") };
    }
    const text = await r.text();
    const ids = new Set(text.match(/MLB-?\d{6,}/g) || []);
    const out: Record<string, unknown> = {
      url: p.url,
      ua: p.ua || "desktop",
      cookie: p.cookie || "none",
      status: r.status,
      final: r.url,
      location: r.headers.get("location"),
      ms: Date.now() - t0,
      tamanho: text.length,
      verificacao: /web-risk|captcha|account-verification|security\/challenge/i.test(r.url + text.slice(0, 3000)),
      polycards: (text.match(/"polycard"|polycard_client|"polycards"/g) || []).length,
      mlbIds: ids.size,
      precos: (text.match(/"previous_price"|andes-money-amount--previous/g) || []).length,
      setCookies: (r.headers.getSetCookie?.() || []).map((c) => c.split("=")[0]),
      titulo: text.match(/<title>([^<]{0,120})/)?.[1] || null,
    };
    if (p.full) out.corpo = text.slice(0, 200000);
    else out.inicio = text.slice(0, 600);
    return out;
  } catch (e) {
    return { url: p.url, erro: String(e), ms: Date.now() - t0 };
  }
}

export async function POST(req: Request) {
  const { probes, pausaMs } = (await req.json()) as { probes: Probe[]; pausaMs?: number };
  const res = [];
  for (const p of (probes || []).slice(0, 30)) {
    if (!/^https:\/\/[\w.-]*(mercadoli[vb]re|mlstatic|meli)\.(com|la)(\.br)?\//.test(p.url)) {
      res.push({ url: p.url, erro: "só domínios do ML" });
      continue;
    }
    res.push(await run(p));
    await new Promise((r) => setTimeout(r, pausaMs ?? 800));
  }
  return Response.json({ resultados: res });
}
