import { db, log } from "./db.ts";
import { getSettings, getState, setState } from "./settings.ts";

/**
 * Custos do sistema: Meta Ads (gasto real das campanhas), ElevenLabs (assinatura e caracteres)
 * e Claude (custo exato com a Admin API key; sem ela, estimativa pelo uso registrado aqui).
 * Tudo no mês corrente (fuso de São Paulo). Valores em dólar são convertidos para real.
 */

/* ---------- registro de uso do Claude ---------- */

type Usage = { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };

/** Chamado logo depois de cada resposta da API da Anthropic. Nunca derruba a chamada. */
export function trackClaude(feature: string, resp: unknown) {
  try {
    const r = resp as { model?: string; usage?: Usage };
    const u = r?.usage;
    if (!u) return;
    if (getState("claudeSemCredito")) setState("claudeSemCredito", "");
    db()
      .prepare("INSERT INTO ai_usage (provider, model, feature, input_tokens, output_tokens, cache_read, cache_write) VALUES ('anthropic', ?, ?, ?, ?, ?, ?)")
      .run(String(r.model || ""), feature, u.input_tokens || 0, u.output_tokens || 0, u.cache_read_input_tokens || 0, u.cache_creation_input_tokens || 0);
  } catch {
    /* registro de custo nunca atrapalha o fluxo */
  }
}

/** Chamado quando a API da Anthropic responde com erro: marca "sem crédito" para o alerta de saldo (saldos.ts). */
export async function claudeErro(res: Response) {
  try {
    const t = await res.clone().text();
    if (/credit balance/i.test(t)) {
      if (!getState("claudeSemCredito")) log("error", "Claude sem crédito: a API recusou a chamada (credit balance is too low)");
      setState("claudeSemCredito", new Date().toISOString());
    }
  } catch {
    /* nunca atrapalha */
  }
}

/** US$ por 1 milhão de tokens (entrada, saída), preço de tabela da Anthropic. */
const PRICES: [RegExp, number, number][] = [
  [/haiku-5/, 0.1, 0.5],
  [/haiku-4/, 1, 5],
  [/sonnet-5/, 2, 10],
  [/sonnet-4/, 3, 15],
  [/opus-5-5/, 4, 20],
  [/opus/, 5, 25],
  [/fable-5-2|mythos-5-2/, 8, 40],
  [/fable|mythos/, 10, 50],
];
export function price(model: string): [number, number] {
  const hit = PRICES.find(([re]) => re.test(model));
  return hit ? [hit[1], hit[2]] : [2, 10];
}

/* ---------- datas e câmbio ---------- */

const SP_OFFSET = 3 * 3600e3;
function spNow() {
  return new Date(Date.now() - SP_OFFSET);
}
/** Mês corrente em São Paulo: início (UTC), dia de hoje, dias no mês. */
export function monthInfo() {
  const n = spNow();
  const y = n.getUTCFullYear(), m = n.getUTCMonth();
  const startSp = `${y}-${String(m + 1).padStart(2, "0")}-01`;
  const today = n.toISOString().slice(0, 10);
  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const day = n.getUTCDate();
  // 00:00 de São Paulo = 03:00 UTC
  const startUtc = new Date(Date.UTC(y, m, 1, 3)).toISOString();
  return { startSp, today, day, daysInMonth, startUtc, label: n.toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }) };
}

export async function usdBrl(): Promise<{ rate: number; source: string }> {
  const cached = getState("fxUsdBrl");
  if (cached) {
    try {
      const c = JSON.parse(cached) as { rate: number; at: number };
      if (Date.now() - c.at < 6 * 3600e3 && c.rate > 0) return { rate: c.rate, source: (c as { name?: string }).name || "AwesomeAPI" };
    } catch {
      /* refaz */
    }
  }
  const sources: [string, string, (j: unknown) => number][] = [
    ["AwesomeAPI", "https://economia.awesomeapi.com.br/json/last/USD-BRL", (j) => Number((j as { USDBRL?: { bid?: string } }).USDBRL?.bid)],
    ["ExchangeRate-API", "https://open.er-api.com/v6/latest/USD", (j) => Number((j as { rates?: { BRL?: number } }).rates?.BRL)],
  ];
  for (const [name, url, pick] of sources) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
      const rate = pick(await r.json());
      if (rate > 0) {
        setState("fxUsdBrl", JSON.stringify({ rate, at: Date.now(), name }));
        return { rate, source: name };
      }
    } catch {
      /* tenta a próxima */
    }
  }
  if (cached) {
    try {
      return { rate: (JSON.parse(cached) as { rate: number }).rate, source: "último valor salvo" };
    } catch {
      /* padrão */
    }
  }
  return { rate: 5.5, source: "valor padrão" };
}

/* ---------- tipos da resposta ---------- */

export type CostSource = "api" | "estimativa" | "sem-chave" | "erro";
export type CostBlock = {
  status: CostSource;
  /** gasto do mês até hoje, na moeda original */
  spent: number;
  /** previsão até o fim do mês */
  forecast: number;
  currency: "BRL" | "USD";
  note: string;
  error?: string;
};

export type MetaCampaign = { id: string; name: string; status: string; dailyBudget: number | null; spent: number };
export type MetaCost = CostBlock & { account?: { id: string; name: string; currency: string }; campaigns: MetaCampaign[]; days: { day: string; spend: number }[] };
export type ElevenCost = CostBlock & {
  tier?: string;
  chars?: number;
  limit?: number;
  resetAt?: number | null;
  nextInvoiceAt?: number | null;
};
export type ClaudeCost = CostBlock & {
  calls: number;
  tokensIn: number;
  tokensOut: number;
  byFeature: { feature: string; calls: number; usd: number }[];
  byModel: { model: string; calls: number; usd: number }[];
  days: { day: string; usd: number }[];
};

/* ---------- Meta Ads ---------- */

// a API de anúncios exige versão explícita e recente (a padrão do app foi recusada)
const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v27.0"}`;

async function graph<T>(path: string, token: string, params: Record<string, string> = {}): Promise<T> {
  const r = await fetch(`${GRAPH}/${path}?${new URLSearchParams({ ...params, access_token: token })}`, { signal: AbortSignal.timeout(15000) });
  const j = (await r.json()) as T & { error?: { message?: string } };
  if (!r.ok || j.error) throw new Error(j.error?.message || `HTTP ${r.status}`);
  return j;
}

export async function metaCost(): Promise<MetaCost> {
  const s = getSettings();
  const token = s.metaAdsToken || process.env.IG_ACCESS_TOKEN || "";
  const empty: MetaCost = { status: "sem-chave", spent: 0, forecast: 0, currency: "BRL", note: "", campaigns: [], days: [] };
  if (!token) return { ...empty, note: "Falta o token do Meta com permissão ads_read." };
  const mi = monthInfo();
  try {
    let accId = s.metaAdAccountId.trim();
    let account: MetaCost["account"];
    if (accId && !accId.startsWith("act_")) accId = `act_${accId}`;
    if (accId) {
      const a = await graph<{ id: string; name: string; currency: string }>(accId, token, { fields: "id,name,currency" });
      account = { id: a.id, name: a.name, currency: a.currency };
    } else {
      const list = await graph<{ data: { id: string; name: string; currency: string }[] }>("me/adaccounts", token, { fields: "id,name,currency", limit: "25" });
      const a = list.data?.[0];
      if (!a) return { ...empty, status: "erro", note: "O token não enxerga nenhuma conta de anúncios.", error: "sem conta de anúncios" };
      account = { id: a.id, name: a.name, currency: a.currency };
      accId = a.id;
    }
    const range = JSON.stringify({ since: mi.startSp, until: mi.today });
    const [daily, camps] = await Promise.all([
      graph<{ data: { spend?: string; date_start: string }[] }>(`${accId}/insights`, token, { fields: "spend", time_range: range, time_increment: "1", limit: "40" }),
      graph<{ data: { id: string; name: string; effective_status: string; daily_budget?: string; insights?: { data: { spend?: string }[] } }[] }>(`${accId}/campaigns`, token, {
        fields: `id,name,effective_status,daily_budget,insights.time_range(${range}){spend}`,
        limit: "50",
      }),
    ]);
    const days = (daily.data || []).map((d) => ({ day: d.date_start, spend: Number(d.spend || 0) }));
    const spent = days.reduce((a, d) => a + d.spend, 0);
    // orçamento diário vem em centavos da moeda da conta
    const campaigns: MetaCampaign[] = (camps.data || []).map((c) => ({
      id: c.id,
      name: c.name,
      status: c.effective_status,
      dailyBudget: c.daily_budget ? Number(c.daily_budget) / 100 : null,
      spent: Number(c.insights?.data?.[0]?.spend || 0),
    }));
    const activeDaily = campaigns.filter((c) => c.status === "ACTIVE").reduce((a, c) => a + (c.dailyBudget || 0), 0);
    const left = mi.daysInMonth - mi.day;
    const forecast = spent + activeDaily * left;
    const currency = account?.currency === "USD" ? "USD" : "BRL";
    return {
      status: "api",
      spent,
      forecast,
      currency,
      account,
      campaigns,
      days,
      note: activeDaily ? `Previsão: gasto até hoje + orçamento diário das campanhas ativas nos ${left} dias que faltam.` : "Nenhuma campanha ativa agora: a previsão é o que já foi gasto.",
    };
  } catch (e) {
    const msg = (e as Error).message;
    const perm = /permission|ads_read|ads_management|OAuthException|#10|#200|#100/i.test(msg);
    return {
      ...empty,
      status: perm && !s.metaAdsToken ? "sem-chave" : "erro",
      note: perm ? "O token atual não tem permissão de leitura de anúncios (ads_read)." : "Não consegui ler o Meta Ads agora.",
      error: msg.slice(0, 200),
    };
  }
}

/* ---------- ElevenLabs ---------- */

/** Preço mensal de tabela por plano (US$), usado só se a API não trouxer a próxima fatura. */
const ELEVEN_TIERS: Record<string, number> = { free: 0, starter: 5, creator: 22, pro: 99, scale: 330, business: 1320 };

export async function elevenCost(): Promise<ElevenCost> {
  const key = getSettings().elevenlabsApiKey;
  const empty: ElevenCost = { status: "sem-chave", spent: 0, forecast: 0, currency: "USD", note: "Falta a chave da API do ElevenLabs." };
  if (!key) return empty;
  try {
    const r = await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": key }, signal: AbortSignal.timeout(15000) });
    const j = (await r.json()) as {
      tier?: string;
      character_count?: number;
      character_limit?: number;
      next_character_count_reset_unix?: number;
      billing_period?: string;
      next_invoice?: { amount_due_cents?: number; next_payment_attempt_unix?: number } | null;
      detail?: { message?: string } | string;
    };
    if (!r.ok) throw new Error(typeof j.detail === "string" ? j.detail : j.detail?.message || `HTTP ${r.status}`);
    const tier = String(j.tier || "").toLowerCase();
    const invoice = j.next_invoice?.amount_due_cents;
    const yearly = /annual|year/i.test(j.billing_period || "");
    const plan = typeof invoice === "number" ? invoice / 100 / (yearly ? 12 : 1) : ELEVEN_TIERS[tier.replace(/_.*/, "")] ?? 0;
    return {
      status: "api",
      spent: plan,
      forecast: plan,
      currency: "USD",
      tier: j.tier,
      chars: j.character_count || 0,
      limit: j.character_limit || 0,
      resetAt: j.next_character_count_reset_unix || null,
      nextInvoiceAt: j.next_invoice?.next_payment_attempt_unix || null,
      note: typeof invoice === "number" ? "Valor da próxima fatura da assinatura." : "Preço de tabela do plano (a API não trouxe a fatura).",
    };
  } catch (e) {
    return { ...empty, status: "erro", note: "Não consegui ler o ElevenLabs agora.", error: (e as Error).message.slice(0, 200) };
  }
}

/* ---------- Claude ---------- */

function claudeLocal(startUtc: string) {
  const d = db();
  const since = startUtc.replace("T", " ").slice(0, 19);
  const rows = d
    .prepare(
      `SELECT model, feature, date(created_at, '-3 hours') day, COUNT(*) calls,
              SUM(input_tokens) i, SUM(output_tokens) o, SUM(cache_read) cr, SUM(cache_write) cw
       FROM ai_usage WHERE provider='anthropic' AND created_at >= ? GROUP BY model, feature, day`,
    )
    .all(since) as { model: string; feature: string; day: string; calls: number; i: number; o: number; cr: number; cw: number }[];
  const feat = new Map<string, { calls: number; usd: number }>();
  const mod = new Map<string, { calls: number; usd: number }>();
  const day = new Map<string, number>();
  let calls = 0, tin = 0, tout = 0, usd = 0;
  for (const r of rows) {
    const [pi, po] = price(r.model);
    const c = (r.i * pi + r.o * po + r.cr * pi * 0.1 + r.cw * pi * 1.25) / 1e6;
    usd += c;
    calls += r.calls;
    tin += r.i + r.cr + r.cw;
    tout += r.o;
    const f = feat.get(r.feature) || { calls: 0, usd: 0 };
    feat.set(r.feature, { calls: f.calls + r.calls, usd: f.usd + c });
    const m = mod.get(r.model) || { calls: 0, usd: 0 };
    mod.set(r.model, { calls: m.calls + r.calls, usd: m.usd + c });
    day.set(r.day, (day.get(r.day) || 0) + c);
  }
  const firstAt = (d.prepare("SELECT MIN(created_at) at FROM ai_usage WHERE provider='anthropic'").get() as { at: string | null }).at;
  return {
    usd,
    calls,
    tin,
    tout,
    firstAt,
    byFeature: [...feat].map(([feature, v]) => ({ feature, ...v })).sort((a, b) => b.usd - a.usd),
    byModel: [...mod].map(([model, v]) => ({ model, ...v })).sort((a, b) => b.usd - a.usd),
    days: [...day].map(([day, usd]) => ({ day, usd })).sort((a, b) => a.day.localeCompare(b.day)),
  };
}

async function claudeAdmin(key: string, startUtc: string): Promise<{ usd: number; days: { day: string; usd: number }[] }> {
  const start = startUtc.slice(0, 10) + "T00:00:00Z";
  const end = new Date(Date.now() + 86400e3).toISOString().slice(0, 10) + "T00:00:00Z";
  const headers = { "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-beta": "analytics-usage-cost-2026-08-24" };
  const q = new URLSearchParams({ starting_at: start, ending_at: end, time_bucket_width: "1d", order_by: "time", order: "asc", limit: "1000" });
  const r = await fetch(`https://api.anthropic.com/v1/organizations/analytics/cost?${q}`, { headers, signal: AbortSignal.timeout(20000) });
  const j = (await r.json()) as { data?: { amount?: string; starting_at?: string; bucket_start?: string; time_bucket?: string }[]; error?: { message?: string } };
  if (!r.ok) throw new Error(j.error?.message || `HTTP ${r.status}`);
  const day = new Map<string, number>();
  let usd = 0;
  for (const row of j.data || []) {
    const v = Number(row.amount || 0) / 100;
    usd += v;
    const d = String(row.starting_at || row.bucket_start || row.time_bucket || "").slice(0, 10);
    if (d) day.set(d, (day.get(d) || 0) + v);
  }
  return { usd, days: [...day].map(([day, usd]) => ({ day, usd })).sort((a, b) => a.day.localeCompare(b.day)) };
}

export async function claudeCost(): Promise<ClaudeCost> {
  const s = getSettings();
  const mi = monthInfo();
  const local = claudeLocal(mi.startUtc);
  const base = {
    calls: local.calls,
    tokensIn: local.tin,
    tokensOut: local.tout,
    byFeature: local.byFeature,
    byModel: local.byModel,
    currency: "USD" as const,
  };
  // dias com registro no mês (o registro começou com esta tela, então a média usa só esses dias)
  const startDay = local.firstAt && local.firstAt > mi.startUtc.replace("T", " ") ? new Date(local.firstAt.replace(" ", "T") + "Z").getTime() - SP_OFFSET : null;
  const tracked = startDay ? Math.max(1, mi.day - new Date(startDay).getUTCDate() + 1) : mi.day;
  const project = (spent: number) => spent + (spent / Math.max(1, tracked)) * (mi.daysInMonth - mi.day);
  if (s.anthropicAdminKey) {
    try {
      const a = await claudeAdmin(s.anthropicAdminKey, mi.startUtc);
      return { ...base, status: "api", spent: a.usd, forecast: project(a.usd), days: a.days, note: "Custo exato da Anthropic (os dados chegam com 4 a 24 h de atraso)." };
    } catch (e) {
      log("warn", `Custos: Admin API da Anthropic falhou (${(e as Error).message.slice(0, 120)}); mostrando estimativa`);
      return {
        ...base,
        status: "estimativa",
        spent: local.usd,
        forecast: project(local.usd),
        days: local.days,
        note: "A Admin API recusou a chave; valor estimado pelas chamadas registradas no painel.",
        error: (e as Error).message.slice(0, 200),
      };
    }
  }
  return {
    ...base,
    status: "estimativa",
    spent: local.usd,
    forecast: project(local.usd),
    days: local.days,
    note: startDay
      ? `Estimativa pelas chamadas registradas no painel desde ${new Date(startDay).toISOString().slice(8, 10)}/${new Date(startDay).toISOString().slice(5, 7)}, com preço de tabela.`
      : "Estimativa pelas chamadas registradas no painel, com preço de tabela.",
  };
}

/* ---------- tudo junto ---------- */

export type CostsReport = {
  month: { label: string; day: number; daysInMonth: number; startSp: string; today: string };
  fx: { rate: number; source: string };
  meta: MetaCost;
  eleven: ElevenCost;
  claude: ClaudeCost;
  totalBrl: { spent: number; forecast: number };
  keys: { meta: boolean; metaFromInstagram: boolean; eleven: boolean; anthropicAdmin: boolean };
  at: number;
};

type G = typeof globalThis & { __costsCache?: { at: number; data: CostsReport } };
const g = globalThis as G;

export async function costsReport(force = false): Promise<CostsReport> {
  if (!force && g.__costsCache && Date.now() - g.__costsCache.at < 5 * 60e3) return g.__costsCache.data;
  const s = getSettings();
  const mi = monthInfo();
  const [fx, meta, eleven, claude] = await Promise.all([usdBrl(), metaCost(), elevenCost(), claudeCost()]);
  const brl = (b: CostBlock, k: "spent" | "forecast") => (b.currency === "USD" ? b[k] * fx.rate : b[k]);
  const data: CostsReport = {
    month: { label: mi.label, day: mi.day, daysInMonth: mi.daysInMonth, startSp: mi.startSp, today: mi.today },
    fx,
    meta,
    eleven,
    claude,
    totalBrl: {
      spent: brl(meta, "spent") + brl(eleven, "spent") + brl(claude, "spent"),
      forecast: brl(meta, "forecast") + brl(eleven, "forecast") + brl(claude, "forecast"),
    },
    keys: {
      meta: Boolean(s.metaAdsToken),
      metaFromInstagram: !s.metaAdsToken && Boolean(process.env.IG_ACCESS_TOKEN),
      eleven: Boolean(s.elevenlabsApiKey),
      anthropicAdmin: Boolean(s.anthropicAdminKey),
    },
    at: Date.now(),
  };
  g.__costsCache = { at: Date.now(), data };
  return data;
}

export function clearCostsCache() {
  g.__costsCache = undefined;
}
