/**
 * Mineração dos Mais vendidos do ML pela Railway (Arthur, 06/dez): a mesma lista que a coleta
 * puxava no Chrome dele, agora pelo servidor, com o cookie da sessão de afiliado do painel.
 *
 * - O hub da Central de afiliados (POST /affiliate-program/api/hub/search) exige o cookie
 *   e o x-csrf-token, que vem na <meta name="csrf-token"> da página /afiliados/hub.
 * - Ritmo lento de propósito (1 chamada por vez, pausa entre páginas): IP de servidor
 *   tem mais risco de CAPTCHA que o do Chrome de casa.
 */
import { UA } from "./links.ts";
import { getSettings } from "./settings.ts";

const BASE = "https://www.mercadolivre.com.br";

export type HubItem = {
  id: string;
  catalogo: string | null;
  titulo: string | null;
  de: number | null;
  por: number | null;
  off: string | null;
  /** % do selo "GANHOS EXTRAS", quando o produto tem */
  ganhos: number | null;
  foto: string | null;
  pos: number;
};

export type HubResult = {
  ok: boolean;
  status: string;
  conta: string | null;
  chamadas: number;
  ms: number;
  itens: HubItem[];
  erro?: string;
  amostra?: unknown;
};

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function headers(cookie: string, extra: Record<string, string> = {}) {
  return { "user-agent": UA, "accept-language": "pt-BR,pt;q=0.9", cookie, ...extra };
}

const isCaptcha = (status: number, body: string) =>
  status === 403 || status === 429 || /captcha|are you human|account-verification|security\/challenge/i.test(body.slice(0, 5000));

/** Abre /afiliados/hub com o cookie: devolve o csrf e, se aparecer, o apelido da conta logada. */
export async function hubSession(cookie: string): Promise<{ csrf: string | null; conta: string | null; status: number; captcha: boolean; final: string }> {
  const r = await fetch(`${BASE}/afiliados/hub`, { headers: headers(cookie, { accept: "text/html" }), signal: AbortSignal.timeout(20000) });
  const html = await r.text();
  const csrf = html.match(/<meta[^>]+name="csrf-token"[^>]+content="([^"]+)"/)?.[1] || html.match(/"csrfToken"\s*:\s*"([^"]+)"/)?.[1] || null;
  const conta = html.match(/"nickname"\s*:\s*"([^"]+)"/)?.[1] || html.match(/"nick_?name"\s*:\s*"([^"]+)"/i)?.[1] || null;
  return { csrf, conta, status: r.status, captcha: isCaptcha(r.status, html), final: r.url };
}

/** % do selo "GANHOS EXTRAS" (componente affiliates_commission_chip, ex.: label "20%"). */
function ganhosExtras(card: J): number | null {
  const chip = ((card.components || []) as J[]).find((x) => x.id === "affiliates_commission_chip");
  const m = String(chip?.chip?.label?.text || "").match(/(\d{1,2}(?:[.,]\d+)?)\s*%/);
  return m ? Number(m[1].replace(",", ".")) : null;
}

/** Puxa os Mais vendidos de uma categoria (ex.: MLB1384 Bebês) página por página. */
export async function hubMaisVendidos(categoria: string, opts: { maxPaginas?: number; pausaMs?: number } = {}): Promise<HubResult> {
  const t0 = Date.now();
  const maxPaginas = opts.maxPaginas ?? 40;
  const pausa = opts.pausaMs ?? 1500;
  const cookie = getSettings().meliCookie;
  const out: HubResult = { ok: false, status: "erro", conta: null, chamadas: 0, ms: 0, itens: [] };
  if (!cookie) return { ...out, erro: "Cookie do Mercado Livre não configurado no painel" };

  const sess = await hubSession(cookie);
  out.conta = sess.conta;
  out.chamadas++;
  if (sess.captcha) return { ...out, status: "captcha", ms: Date.now() - t0, erro: `CAPTCHA ao abrir o hub (HTTP ${sess.status})` };
  if (!sess.csrf) return { ...out, status: "sem_login", ms: Date.now() - t0, erro: `Sem csrf na página do hub (HTTP ${sess.status}, foi para ${sess.final}): cookie vencido?` };

  let offset: number | null = 0;
  for (let p = 0; p < maxPaginas && offset != null; p++) {
    const r = await fetch(`${BASE}/affiliate-program/api/hub/search?is_affiliate=true&device=desktop`, {
      method: "POST",
      headers: headers(cookie, {
        accept: "application/json, text/plain, */*",
        "content-type": "application/json",
        "x-csrf-token": sess.csrf,
        "x-custom-origin": BASE,
        origin: BASE,
        referer: `${BASE}/afiliados/hub`,
      }),
      body: JSON.stringify({
        search: "",
        sort: "relevance",
        filters: [
          { id: "best_seller", value: true },
          { id: "category", value: categoria },
        ],
        offset,
      }),
      signal: AbortSignal.timeout(20000),
    });
    out.chamadas++;
    const text = await r.text();
    if (!r.ok) {
      out.status = isCaptcha(r.status, text) ? "captcha" : "erro";
      out.erro = `Hub respondeu ${r.status} na página ${p + 1}: ${text.slice(0, 200)}`;
      break;
    }
    const j = JSON.parse(text) as J;
    const cards = (j.polycard_client_model?.polycards || []) as J[];
    if (!cards.length) break;
    if (p === 0) out.amostra = cards[0];
    for (const card of cards) {
      const c = Object.fromEntries(((card.components || []) as J[]).map((x) => [x.type, x]));
      const pr = c.price?.price || {};
      out.itens.push({
        id: card.metadata?.id,
        catalogo: card.metadata?.product_id || null,
        titulo: c.title?.title?.text || null,
        de: pr.previous_price?.value ?? null,
        por: pr.current_price?.value ?? null,
        off: pr.discount_label?.text || null,
        ganhos: ganhosExtras(card),
        foto: card.pictures?.pictures?.[0]?.id || null,
        pos: out.itens.length + 1,
      });
    }
    offset = typeof j.next_offset === "number" ? j.next_offset : null;
    if (offset != null) await new Promise((res) => setTimeout(res, pausa));
  }
  if (out.status !== "captcha" && !out.erro) {
    out.ok = true;
    out.status = "ok";
  } else if (out.itens.length) out.ok = true;
  out.ms = Date.now() - t0;
  return out;
}
