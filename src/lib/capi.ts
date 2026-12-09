import { getSettings } from "./settings.ts";

/**
 * Conversions API da Meta: manda o Lead também pelo servidor, porque o pixel
 * sozinho perde quem bloqueia rastreio (iPhone, bloqueadores) e quem sai da
 * página antes do pixel terminar de enviar. O navegador manda o mesmo evento
 * com o mesmo event_id, e a Meta conta uma vez só.
 * Token: META_CAPI_TOKEN, ou o META_ADS_TOKEN do painel. Sem pixel ou token, não faz nada.
 */
export function enviarLeadCapi(req: Request, nome: string): void {
  const { metaPixelId, metaCapiToken: capi, metaAdsToken } = getSettings();
  // Sem token próprio da Conversions API, usa o token de anúncios do painel
  // (a conta dona do pixel pode mandar eventos com ele).
  const metaCapiToken = capi || metaAdsToken;
  if (!/^\d{5,20}$/.test(metaPixelId) || !metaCapiToken) return;

  const url = new URL(req.url);
  const eid = (url.searchParams.get("eid") || "").slice(0, 64);
  const cookies = Object.fromEntries(
    (req.headers.get("cookie") || "").split(";").map((c) => {
      const i = c.indexOf("=");
      return [c.slice(0, i).trim(), decodeURIComponent(c.slice(i + 1).trim())];
    }),
  );
  const fbclid = url.searchParams.get("fbclid");
  const fbc = cookies._fbc || (fbclid ? `fb.1.${Date.now()}.${fbclid}` : undefined);
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || undefined;

  const evento = {
    event_name: "Lead",
    event_time: Math.floor(Date.now() / 1000),
    action_source: "website",
    event_source_url: req.headers.get("referer") || undefined,
    ...(eid ? { event_id: eid } : {}),
    user_data: {
      client_ip_address: ip,
      client_user_agent: req.headers.get("user-agent") || undefined,
      fbp: cookies._fbp || undefined,
      fbc,
    },
    custom_data: { content_name: nome },
  };

  const versao = process.env.META_GRAPH_VERSION || "v27.0";
  const body = new URLSearchParams({ data: JSON.stringify([evento]), access_token: metaCapiToken });
  const testCode = process.env.META_CAPI_TEST_CODE;
  if (testCode) body.set("test_event_code", testCode);
  // Não segura o redirecionamento: a pessoa vai pro grupo na hora.
  fetch(`https://graph.facebook.com/${versao}/${metaPixelId}/events`, {
    method: "POST",
    body,
    signal: AbortSignal.timeout(5000),
  })
    .then(async (r) => {
      if (!r.ok) console.error("[capi] Lead recusado:", r.status, (await r.text()).slice(0, 300));
    })
    .catch((e) => console.error("[capi] falhou:", String(e)));
}
