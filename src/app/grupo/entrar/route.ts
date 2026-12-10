import { enviarCliqueCapi } from "@/lib/capi";
import { getSettings } from "@/lib/settings";
import { cliqueDoPedido } from "@/lib/lpeventos";
import { abrirConvite } from "@/lib/convite";

export const dynamic = "force-dynamic";

/**
 * O botão da landing page nunca aponta direto pro chat.whatsapp.com: passa por aqui.
 * Assim, quando o grupo lotar, troca-se o link em Configurações e todo anúncio no ar
 * já manda pro grupo novo (é o que os grupos grandes fazem com /df/fb01, sndflw etc).
 * No celular abre o convite direto no app do WhatsApp (lib/convite).
 * Cada clique é gravado com a origem da visita (tela Análise: funil anúncio → landing → grupo).
 */
export function GET(req: Request) {
  enviarCliqueCapi(req, "grupo-whatsapp");
  const url = getSettings().groupInviteUrl.trim();
  cliqueDoPedido(req, "perfume");
  if (!/^https:\/\//.test(url)) return Response.redirect(new URL("/grupo#entrar", req.url), 302);
  return abrirConvite(req, url);
}
