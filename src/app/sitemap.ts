import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { lugarDoHost } from "@/lib/seo";
import { NICHOS } from "@/lib/nichos";
import { urlDoNicho } from "@/lib/seo";
import { CATEGORIAS, produtoIndexavel, produtosBebe } from "@/lib/vitrine";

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
    if (lugar.slug === "mamae-bebe") {
      const produtos = produtosBebe();
      for (const c of CATEGORIAS) {
        const dela = produtos.filter((p) => p.categoria === c.slug);
        if (dela.length >= 4) lista.push({ url: `${lugar.base}/ofertas/${c.slug}`, lastModified: new Date(dela[0].quando), changeFrequency: "daily", priority: 0.8 });
      }
      for (const p of produtos.filter(produtoIndexavel))
        lista.push({ url: `${lugar.base}/produto/${p.slug}`, lastModified: new Date(p.quando), changeFrequency: "weekly", priority: 0.6 });
    }
    return lista;
  }
  // painel: aponta pros endereços públicos, mas o robots do painel é fechado
  return NICHOS.map((n) => ({ url: `${urlDoNicho(n.slug)}/`, lastModified: agora }));
}
