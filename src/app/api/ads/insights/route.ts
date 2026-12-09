import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v27.0"}`;
const dia = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const hojeSP = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

/**
 * Insights dos anúncios do Meta, por anúncio (só leitura), para o agente de anúncios acompanhar
 * as campanhas sem depender do navegador. ?de=AAAA-MM-DD&ate=AAAA-MM-DD (padrão: hoje em SP)
 * &nivel=ad|adset|campaign (padrão ad) &campanha=<id opcional>.
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const ate = dia(u.searchParams.get("ate")) || hojeSP();
  const de = dia(u.searchParams.get("de")) || ate;
  const nivel = ["ad", "adset", "campaign"].includes(u.searchParams.get("nivel") || "") ? u.searchParams.get("nivel")! : "ad";
  const campanha = (u.searchParams.get("campanha") || "").replace(/\D/g, "");
  const s = getSettings();
  const token = s.metaAdsToken || process.env.IG_ACCESS_TOKEN || "";
  if (!token) return Response.json({ error: "Falta o token do Meta (ads_read)." }, { status: 400 });
  let acc = s.metaAdAccountId.trim();
  if (acc && !acc.startsWith("act_")) acc = `act_${acc}`;
  const alvo = campanha || acc;
  if (!alvo) return Response.json({ error: "Falta a conta de anúncios." }, { status: 400 });
  const params = new URLSearchParams({
    level: nivel,
    time_range: JSON.stringify({ since: de, until: ate }),
    fields:
      "campaign_name,adset_name,ad_name,ad_id,spend,impressions,reach,frequency,cpm,inline_link_clicks,inline_link_click_ctr,cost_per_inline_link_click,ctr,actions,cost_per_action_type,video_thruplay_watched_actions,video_p25_watched_actions,video_p50_watched_actions,video_p100_watched_actions",
    limit: "200",
    access_token: token,
  });
  const detalhe = u.searchParams.get("posicionamento") === "1";
  if (detalhe) params.set("breakdowns", "publisher_platform,platform_position");
  try {
    const r = await fetch(`${GRAPH}/${alvo}/insights?${params}`, { signal: AbortSignal.timeout(20000) });
    const j = (await r.json()) as { data?: unknown[]; error?: { message?: string } };
    if (!r.ok || j.error) return Response.json({ error: j.error?.message || `HTTP ${r.status}` }, { status: 502 });
    const status = await fetch(
      `${GRAPH}/${alvo}/${nivel === "ad" ? "ads" : nivel === "adset" ? "adsets" : "campaigns"}?${new URLSearchParams({ fields: "id,name,effective_status", limit: "200", access_token: token })}`,
      { signal: AbortSignal.timeout(20000) },
    )
      .then((x) => x.json() as Promise<{ data?: { id: string; name: string; effective_status: string }[] }>)
      .catch(() => ({ data: [] }));
    return Response.json({ de, ate, nivel, linhas: j.data || [], status: status.data || [] });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
