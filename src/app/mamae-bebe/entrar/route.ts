import { enviarLeadCapi } from "@/lib/capi";
import { getSettings, getState, setState } from "@/lib/settings";
import { Evolution } from "@/lib/evolution";
import { db } from "@/lib/db";
import { nichoDoHost } from "@/lib/nichos";

export const dynamic = "force-dynamic";

const CACHE = "lpBebeConvite"; // {url, em}
const VALIDADE = 6 * 3600_000;

/**
 * Botão da landing Mamãe & Bebê. Nunca aponta direto pro chat.whatsapp.com:
 * 1) o link colado em Configurações (bebeInviteUrl), se houver;
 * 2) senão, o painel pede o convite do grupo Mamãe & Bebê à Evolution (o número
 *    é admin do grupo) e guarda por 6 h. Grupo lotou e trocou? Os anúncios no ar
 *    seguem iguais, só muda o destino aqui.
 * Cada clique é contado (lpBebeCliques), para comparar com os cliques do anúncio.
 */
async function convite(): Promise<string | null> {
  const s = getSettings();
  if (/^https:\/\//.test(s.bebeInviteUrl.trim())) return s.bebeInviteUrl.trim();
  try {
    const c = JSON.parse(getState(CACHE) || "null") as { url: string; em: number } | null;
    if (c?.url && Date.now() - c.em < VALIDADE) return c.url;
  } catch {}
  try {
    const g = db().prepare("SELECT jid FROM groups WHERE role = 'baby' ORDER BY size DESC LIMIT 1").get() as { jid: string } | undefined;
    if (!g) return null;
    const r = await new Evolution(s).inviteCode(g.jid);
    const url = r?.inviteUrl || (r?.inviteCode ? `https://chat.whatsapp.com/${r.inviteCode}` : "");
    if (/^https:\/\/chat\.whatsapp\.com\//.test(url)) {
      setState(CACHE, JSON.stringify({ url, em: Date.now() }));
      return url;
    }
  } catch {}
  try {
    const c = JSON.parse(getState(CACHE) || "null") as { url: string } | null; // vencido, mas melhor que nada
    if (c?.url) return c.url;
  } catch {}
  return null;
}

export async function GET(req: Request) {
  enviarLeadCapi(req, "mamae-bebe");
  try {
    setState("lpBebeCliques", String(Number(getState("lpBebeCliques") || 0) + 1));
  } catch {}
  const url = await convite();
  if (!url) {
    const volta = nichoDoHost(req.headers.get("host")) ? "/#entrar" : "/mamae-bebe#entrar";
    return new Response(null, { status: 302, headers: { location: volta, "cache-control": "no-store" } });
  }
  return new Response(null, { status: 302, headers: { location: url, "cache-control": "no-store" } });
}
