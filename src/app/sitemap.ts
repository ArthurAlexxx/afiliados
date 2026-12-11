import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { lugarDoHost } from "@/lib/seo";
import { NICHOS } from "@/lib/nichos";
import { urlDoNicho } from "@/lib/seo";

/* sitemap.xml por host (08/dez). Datas de verdade: página que muda a cada post (vitrine
   de ofertas) leva a hora atual; texto fixo leva a data em que foi editado. Sitemap que diz
   "tudo mudou agora" o Google aprende a ignorar (lição do Supercopa). */
const EDITADO = { privacidade: new Date("2026-12-06") };

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lugar = lugarDoHost((await headers()).get("host"));
  const agora = new Date();
  if (lugar.tipo === "site") {
    return [
      { url: `${lugar.base}/`, lastModified: agora, changeFrequency: "hourly", priority: 1 },
      { url: `${lugar.base}/privacidade`, lastModified: EDITADO.privacidade, changeFrequency: "yearly", priority: 0.2 },
    ];
  }
  if (lugar.tipo === "nicho") {
    const lista: MetadataRoute.Sitemap = [
      { url: `${lugar.base}/`, lastModified: agora, changeFrequency: "hourly", priority: 1 },
      { url: `${lugar.base}/ofertas`, lastModified: agora, changeFrequency: "hourly", priority: 0.9 },
    ];
    return lista;
  }
  // painel: aponta pros endereços públicos, mas o robots do painel é fechado
  return NICHOS.map((n) => ({ url: `${urlDoNicho(n.slug)}/`, lastModified: agora }));
}
