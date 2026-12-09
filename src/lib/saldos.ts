/**
 * Saldo de cada serviço pago (Arthur, 09/dez: "preciso de um alerta quando tiver acabando o meu saldo dentro da api
 * ... tanto meta, eleven, claude e etc").
 *
 * - Claude: a API da Anthropic não mostra o saldo de créditos (nem a Admin API). O Arthur informa o valor que
 *   recarregou e quando; o saldo é esse valor menos o gasto registrado no painel desde então (preço de tabela).
 *   Também avisa na hora se alguma chamada voltar com "credit balance is too low".
 * - Meta Ads: conta pré-paga mostra o saldo disponível em funding_source_details; com limite de gasto (spend_cap),
 *   o que falta até o limite. Conta no cartão sem limite não tem saldo.
 * - ElevenLabs: caracteres que faltam no plano até a renovação.
 * - Apify: quanto falta do limite de uso do mês.
 * Cada um tem um limite de alerta; abaixo dele aparece no sininho e vai um aviso no celular (alertas.ts).
 */
import { db } from "./db.ts";
import { getSettings, getState, setState } from "./settings.ts";
import { price } from "./costs.ts";

export type Servico = "claude" | "meta" | "eleven" | "apify";
export type Saldo = {
  servico: Servico;
  nome: string;
  /** api = lido do serviço; manual = recarga informada menos o gasto registrado; sem = não dá para saber */
  fonte: "api" | "manual" | "sem";
  /** saldo que sobra (na unidade), null se não dá para saber */
  saldo: number | null;
  /** total do período/recarga, para a barra (null se não tem) */
  total: number | null;
  unidade: "USD" | "BRL" | "caracteres";
  limite: number;
  baixo: boolean;
  nota: string;
  /** só Claude: a API recusou por falta de crédito nas últimas horas */
  esgotado?: boolean;
  /** só manual: recarga informada */
  recarga?: { valor: number; em: string } | null;
};

type Cfg = Partial<Record<Servico, { limite?: number; recarga?: number; em?: string }>>;
const cfg = (): Cfg => {
  try {
    return JSON.parse(getState("saldosConfig") || "{}") as Cfg;
  } catch {
    return {};
  }
};

const LIMITE_PADRAO: Record<Servico, number> = { claude: 2, meta: 30, eleven: 10000, apify: 1 };

export function configurarSaldo(servico: Servico, v: { limite?: number | null; recarga?: number | null; em?: string | null }) {
  const c = cfg();
  const atual = { ...(c[servico] || {}) };
  if (v.limite != null && Number.isFinite(v.limite) && v.limite >= 0) atual.limite = v.limite;
  if (v.recarga != null && Number.isFinite(v.recarga) && v.recarga >= 0) {
    atual.recarga = v.recarga;
    atual.em = v.em && !Number.isNaN(Date.parse(v.em)) ? new Date(v.em).toISOString() : new Date().toISOString();
  }
  c[servico] = atual;
  setState("saldosConfig", JSON.stringify(c));
  cache = null;
}

/* ---------- Claude ---------- */

/** Gasto registrado (US$) desde uma data ISO. */
function gastoClaudeDesde(isoUtc: string): number {
  const desde = isoUtc.replace("T", " ").slice(0, 19);
  const rows = db()
    .prepare("SELECT model, SUM(input_tokens) i, SUM(output_tokens) o, SUM(cache_read) cr, SUM(cache_write) cw FROM ai_usage WHERE provider='anthropic' AND created_at >= ? GROUP BY model")
    .all(desde) as { model: string; i: number; o: number; cr: number; cw: number }[];
  let usd = 0;
  for (const r of rows) {
    const [pi, po] = price(r.model);
    usd += ((r.i || 0) * pi + (r.o || 0) * po + (r.cr || 0) * pi * 0.1 + (r.cw || 0) * pi * 1.25) / 1e6;
  }
  return usd;
}

/** A última chamada ao Claude voltou "sem crédito"? (marcado por claudeErro, limpo na próxima resposta boa; ou erro no log nas últimas 3h) */
function claudeSemCredito(): boolean {
  const at = getState("claudeSemCredito");
  if (at && Date.now() - Date.parse(at) < 24 * 3600e3) return true;
  try {
    return !!db()
      .prepare("SELECT 1 FROM logs WHERE created_at >= datetime('now','-3 hours') AND message LIKE '%credit balance%' LIMIT 1")
      .get();
  } catch {
    return false;
  }
}

function saldoClaude(c: Cfg): Saldo {
  const k = c.claude || {};
  const limite = k.limite ?? LIMITE_PADRAO.claude;
  const esgotado = claudeSemCredito();
  if (k.recarga == null || !k.em) {
    return {
      servico: "claude", nome: "Claude", fonte: "sem", saldo: null, total: null, unidade: "USD", limite, baixo: esgotado, esgotado, recarga: null,
      nota: esgotado ? "A API recusou chamadas por falta de crédito. Recarregue no console da Anthropic." : "A Anthropic não mostra o saldo pela API. Informe quanto você recarregou para o painel acompanhar.",
    };
  }
  const gasto = gastoClaudeDesde(k.em);
  const saldo = Math.max(0, k.recarga - gasto);
  return {
    servico: "claude", nome: "Claude", fonte: "manual", saldo, total: k.recarga, unidade: "USD", limite, esgotado,
    baixo: esgotado || saldo <= limite,
    recarga: { valor: k.recarga, em: k.em },
    nota: esgotado
      ? "A API recusou chamadas por falta de crédito. Recarregue no console da Anthropic."
      : `Recarga de US$ ${k.recarga.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} menos o gasto registrado desde ${new Date(k.em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} (estimativa pelo preço de tabela).`,
  };
}

/* ---------- Meta Ads ---------- */

const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v27.0"}`;

/** "Saldo disponível (R$ 123,45)" → 123.45 */
function valorDoTexto(t: string): number | null {
  const m = t.match(/(?:R\$|US\$|\$)\s*([\d.]+,\d{2}|[\d,]+\.\d{2}|\d+)/);
  if (!m) return null;
  const s = m[1].includes(",") && /,\d{2}$/.test(m[1]) ? m[1].replace(/\./g, "").replace(",", ".") : m[1].replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

async function saldoMeta(c: Cfg): Promise<Saldo> {
  const s = getSettings();
  const limite = c.meta?.limite ?? LIMITE_PADRAO.meta;
  const base: Saldo = { servico: "meta", nome: "Meta Ads", fonte: "sem", saldo: null, total: null, unidade: "BRL", limite, baixo: false, nota: "" };
  const token = s.metaAdsToken || process.env.IG_ACCESS_TOKEN || "";
  if (!token) return { ...base, nota: "Falta o token do Meta com permissão ads_read." };
  try {
    let acc = s.metaAdAccountId.trim();
    const q = (path: string, fields: string) =>
      fetch(`${GRAPH}/${path}?${new URLSearchParams({ fields, access_token: token })}`, { signal: AbortSignal.timeout(15000) }).then(async (r) => {
        const j = (await r.json()) as Record<string, unknown> & { error?: { message?: string } };
        if (!r.ok || j.error) throw new Error(j.error?.message || `HTTP ${r.status}`);
        return j;
      });
    if (acc && !acc.startsWith("act_")) acc = `act_${acc}`;
    if (!acc) {
      const l = (await q("me/adaccounts", "id")) as { data?: { id: string }[] };
      acc = l.data?.[0]?.id || "";
      if (!acc) return { ...base, nota: "O token não enxerga nenhuma conta de anúncios." };
    }
    type Conta = { currency?: string; is_prepay_account?: boolean; spend_cap?: string; amount_spent?: string; funding_source_details?: { display_string?: string } };
    // alguns campos pedem permissão a mais no token; tenta do mais completo ao mais simples
    let a: Conta | null = null;
    for (const f of ["currency,is_prepay_account,spend_cap,amount_spent,funding_source_details", "currency,is_prepay_account,spend_cap,amount_spent", "currency,spend_cap,amount_spent", "currency"]) {
      try {
        a = (await q(acc, f)) as Conta;
        break;
      } catch {
        /* tenta com menos campos */
      }
    }
    if (!a) a = {};
    const unidade = a.currency === "USD" ? "USD" : "BRL";
    const disp = a.funding_source_details?.display_string || "";
    // conta pré-paga: "Saldo disponível (R$ 50,00)"
    const pre = a.is_prepay_account || /saldo|balance|fundos|funds/i.test(disp) ? valorDoTexto(disp) : null;
    if (pre != null) return { ...base, unidade, fonte: "api", saldo: pre, baixo: pre <= limite, nota: `Saldo pré-pago da conta de anúncios (${disp}).` };
    const cap = Number(a.spend_cap || 0) / 100;
    if (cap > 0) {
      const gasto = Number(a.amount_spent || 0) / 100;
      const resta = Math.max(0, cap - gasto);
      return { ...base, unidade, fonte: "api", saldo: resta, total: cap, baixo: resta <= limite, nota: "Quanto falta até o limite de gasto da conta de anúncios." };
    }
    // sem saldo pela API: usa a recarga informada (Pix/boleto) menos o gasto das campanhas desde então
    const k = c.meta || {};
    if (k.recarga != null && k.em) {
      const desde = new Date(k.em).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      const ins = (await fetch(`${GRAPH}/${acc}/insights?${new URLSearchParams({ fields: "spend", time_range: JSON.stringify({ since: desde, until: hoje }), access_token: token })}`, {
        signal: AbortSignal.timeout(15000),
      })
        .then((r) => r.json())
        .catch(() => null)) as { data?: { spend?: string }[] } | null;
      const gasto = (ins && ins.data ? ins.data : []).reduce((t, x) => t + Number(x.spend || 0), 0);
      const saldo = Math.max(0, k.recarga - gasto);
      return {
        ...base, unidade, fonte: "manual", saldo, total: k.recarga, baixo: saldo <= limite, recarga: { valor: k.recarga, em: k.em },
        nota: `Recarga de ${unidade === "USD" ? "US$" : "R$"} ${k.recarga.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} menos o gasto das campanhas desde ${new Date(k.em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}.`,
      };
    }
    return { ...base, unidade, nota: disp ? `Conta paga no ${disp}. Se você coloca saldo por Pix, informe a recarga para o painel acompanhar.` : "A Meta não mostra o saldo para este token. Se você coloca saldo por Pix, informe a recarga para o painel acompanhar." };
  } catch (e) {
    return { ...base, nota: `Não consegui ler a conta de anúncios: ${(e as Error).message.slice(0, 120)}` };
  }
}

/* ---------- ElevenLabs ---------- */

async function saldoEleven(c: Cfg): Promise<Saldo> {
  const key = getSettings().elevenlabsApiKey;
  const limite = c.eleven?.limite ?? LIMITE_PADRAO.eleven;
  const base: Saldo = { servico: "eleven", nome: "ElevenLabs", fonte: "sem", saldo: null, total: null, unidade: "caracteres", limite, baixo: false, nota: "" };
  if (!key) return { ...base, nota: "Falta a chave da API do ElevenLabs." };
  try {
    const r = await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": key }, signal: AbortSignal.timeout(15000) });
    const j = (await r.json()) as { character_count?: number; character_limit?: number; next_character_count_reset_unix?: number };
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const total = j.character_limit || 0;
    const saldo = Math.max(0, total - (j.character_count || 0));
    const reset = j.next_character_count_reset_unix ? new Date(j.next_character_count_reset_unix * 1000).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : null;
    return { ...base, fonte: "api", saldo, total, baixo: saldo <= limite, nota: `Caracteres de voz que faltam no plano${reset ? ` até renovar em ${reset}` : ""}.` };
  } catch (e) {
    return { ...base, nota: `Não consegui ler o ElevenLabs: ${(e as Error).message.slice(0, 120)}` };
  }
}

/* ---------- Apify ---------- */

async function saldoApify(c: Cfg): Promise<Saldo> {
  const token = process.env.APIFY_TOKEN;
  const limite = c.apify?.limite ?? LIMITE_PADRAO.apify;
  const base: Saldo = { servico: "apify", nome: "Apify", fonte: "sem", saldo: null, total: null, unidade: "USD", limite, baixo: false, nota: "" };
  if (!token) return { ...base, nota: "Sem token do Apify configurado." };
  try {
    const r = await fetch("https://api.apify.com/v2/users/me/limits", { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
    const j = (await r.json()) as { data?: { limits?: { maxMonthlyUsageUsd?: number }; current?: { monthlyUsageUsd?: number }; monthlyUsageCycle?: { endAt?: string } } };
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const total = j.data?.limits?.maxMonthlyUsageUsd ?? 0;
    const usado = j.data?.current?.monthlyUsageUsd ?? 0;
    const saldo = Math.max(0, total - usado);
    const fim = j.data?.monthlyUsageCycle?.endAt ? new Date(j.data.monthlyUsageCycle.endAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : null;
    return { ...base, fonte: "api", saldo, total, baixo: saldo <= limite, nota: `Quanto falta do limite de uso do mês${fim ? ` (renova em ${fim})` : ""}.` };
  } catch (e) {
    return { ...base, nota: `Não consegui ler o Apify: ${(e as Error).message.slice(0, 120)}` };
  }
}

/* ---------- tudo ---------- */

let cache: { at: number; data: Saldo[] } | null = null;

/** Saldos de todos os serviços. Lê as APIs no máximo a cada 30 min (o alerta confere a cada 5). */
export async function saldos(force = false): Promise<Saldo[]> {
  if (!force && cache && Date.now() - cache.at < 30 * 60e3) {
    // Claude é local (barato): sempre recalcula, para pegar o "sem crédito" na hora
    return cache.data.map((x) => (x.servico === "claude" ? saldoClaude(cfg()) : x));
  }
  const c = cfg();
  const data = [saldoClaude(c), ...(await Promise.all([saldoMeta(c), saldoEleven(c), saldoApify(c)]))];
  cache = { at: Date.now(), data };
  return data;
}

const fmt = (x: Saldo, v: number) =>
  x.unidade === "caracteres" ? `${Math.round(v).toLocaleString("pt-BR")} caracteres` : `${x.unidade === "USD" ? "US$" : "R$"} ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Para o sininho e o aviso no celular: um alerta por serviço com saldo baixo. */
export async function alertasDeSaldo(): Promise<{ chave: string; titulo: string; motivo: string }[]> {
  const out: { chave: string; titulo: string; motivo: string }[] = [];
  for (const x of await saldos()) {
    if (!x.baixo) continue;
    if (x.esgotado) out.push({ chave: `saldo-${x.servico}`, titulo: `${x.nome} sem crédito`, motivo: "A API recusou chamadas por falta de crédito. Recarregue no console da Anthropic." });
    else if (x.saldo != null) out.push({ chave: `saldo-${x.servico}`, titulo: `Saldo do ${x.nome} acabando`, motivo: `Restam ${fmt(x, x.saldo)} (alerta abaixo de ${fmt(x, x.limite)}).` });
  }
  return out;
}
