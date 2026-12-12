import { abrirConvite } from "@/lib/convite";
import { conviteDoGrupo } from "@/lib/convitegrupo";

export const dynamic = "force-dynamic";

/**
 * Entrada no grupo 2R Clube de Ofertas · Estilo Masculino: é o link que a DM automática do Instagram manda
 * para quem comenta GRUPO nos Reels masculinos. Pede o convite do grupo (role "men") à Evolution e guarda por 6 h;
 * no celular abre o convite direto no app do WhatsApp (lib/convite). Sem convite, volta para o site da marca.
 */
export async function GET(req: Request) {
  const url = await conviteDoGrupo({ role: "men", cache: "lpMasculinoConvite" });
  if (!url) return new Response(null, { status: 302, headers: { location: "/site", "cache-control": "no-store" } });
  return abrirConvite(req, url);
}
