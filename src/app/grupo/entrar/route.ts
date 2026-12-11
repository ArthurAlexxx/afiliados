import { guardarCliqueCapi } from "@/lib/capi";
import { getSettings } from "@/lib/settings";
import { cliqueDoPedido } from "@/lib/lpeventos";
import { abrirConvite } from "@/lib/convite";
import { db } from "@/lib/db";
import { Evolution } from "@/lib/evolution";

export const dynamic = "force-dynamic";

/**
 * O botão da landing page nunca aponta direto pro chat.whatsapp.com: passa por aqui.
 * Assim, quando o grupo lotar, troca-se o link em Configurações e todo anúncio no ar
 * já manda pro grupo novo (é o que os grupos grandes fazem com /df/fb01, sndflw etc).
 * No celular abre o convite direto no app do WhatsApp (lib/convite).
 * Cada clique é gravado com a origem da visita (tela Análise: funil anúncio → landing → grupo).
 */

let cache: { url: string; at: number } | null = null;

/** Link do convite: o que está em Configurações; sem ele, o da própria Evolution para o grupo masculino (guardado 1 h). */
async function conviteDoGrupo(): Promise<string> {
  const manual = getSettings().groupInviteUrl.trim();
  if (manual) return manual;
  if (cache && Date.now() - cache.at < 3600_000) return cache.url;
  try {
    const g = db().prepare("SELECT jid FROM groups WHERE role = 'men' LIMIT 1").get() as { jid: string } | undefined;
    if (!g) return "";
    const r = await new Evolution(getSettings()).inviteCode(g.jid);
    const url = r.inviteUrl || (r.inviteCode ? `https://chat.whatsapp.com/${r.inviteCode}` : "");
    if (/^https:\/\//.test(url)) cache = { url, at: Date.now() };
    return url;
  } catch {
    return "";
  }
}

export async function GET(req: Request) {
  guardarCliqueCapi(req, "perfume");
  const url = (await conviteDoGrupo()).trim();
  cliqueDoPedido(req, "perfume");
  if (!/^https:\/\//.test(url)) return Response.redirect(new URL("/grupo#entrar", req.url), 302);
  return abrirConvite(req, url);
}
