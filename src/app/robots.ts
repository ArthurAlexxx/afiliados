import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { lugarDoHost } from "@/lib/seo";

/* robots.txt por host (08/dez). O mesmo app responde o site da marca, o subdomínio de cada
   nicho e o painel (Railway). Site e nicho: tudo liberado menos a API e o botão /entrar
   (que só redireciona pro WhatsApp). Painel: fechado inteiro, pra landing do painel
   (/mamae-bebe, /site, /grupo) não competir com o domínio de verdade. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const lugar = lugarDoHost((await headers()).get("host"));
  if (lugar.tipo === "painel") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/entrar", "/login"] },
    sitemap: `${lugar.base}/sitemap.xml`,
  };
}
