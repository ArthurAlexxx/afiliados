import type { Metadata } from "next";
import { NICHOS, ehSite, nichoDoHost } from "./nichos.ts";

/* =====================================================================
   SEO do site Achadinhos 2R — tudo em um lugar só (08/dez).

   Mesma receita do Supercopa (copastreamers.com.br, +300 mil acessos
   orgânicos): metadados completos em todas as páginas por um helper só,
   JSON-LD com Organization + WebSite, sitemap com datas verdadeiras e
   canonical apontando sempre pro domínio de verdade.

   Por que o helper: no Next, quando uma página declara `openGraph`, o
   objeto inteiro substitui o herdado. Página que esquece um campo sai sem
   og:image. E sem metadataBase o Next monta a imagem como
   http://localhost:3000/... (era o que estava no ar até hoje: link
   compartilhado no WhatsApp saía sem foto).
   ===================================================================== */

export const DOMINIO = "achadinhos2r.com.br";
export const URL_SITE = `https://${DOMINIO}`;
export const NOME_SITE = "Achadinhos 2R";
export const INSTAGRAM_URL = "https://www.instagram.com/achadinhos2r/";

/** Endereço público de cada nicho: o primeiro host da lista (mamaebebe.achadinhos2r.com.br). */
export function urlDoNicho(slug: string): string {
  const n = NICHOS.find((x) => x.slug === slug);
  return n ? `https://${n.hosts[0]}${DOMINIO}` : URL_SITE;
}

/** Nome comercial de cada nicho (usado em títulos e no schema). */
export const NOME_NICHO: Record<string, string> = { "mamae-bebe": "Achadinhos 2R · Mamãe & Bebê" };

/** Quem é este host: o site da marca, um nicho, ou o painel (que nunca deve ser indexado). */
export type Lugar = { tipo: "site"; base: string } | { tipo: "nicho"; slug: string; base: string } | { tipo: "painel" };

export function lugarDoHost(host: string | null | undefined): Lugar {
  const h = (host || "").toLowerCase().split(":")[0];
  if (ehSite(h)) return { tipo: "site", base: URL_SITE };
  const n = nichoDoHost(h);
  if (n) return { tipo: "nicho", slug: n.slug, base: urlDoNicho(n.slug) };
  return { tipo: "painel" };
}

type Opcoes = {
  /** URL absoluta da página (vira canonical e og:url). */
  url: string;
  titulo: string;
  descricao: string;
  /** Título do cartão do WhatsApp/Instagram, quando deve ser diferente da aba. */
  tituloSocial?: string;
  /** Imagem 1200x630 (absoluta ou relativa a `url`). */
  imagem?: string;
  imagemAlt?: string;
  noindex?: boolean;
  /** "bebe" usa a logo do Mamãe & Bebê no favicon. */
  icone?: "marca" | "bebe";
};

export const OG_SITE = "/brand/og/achadinhos2r-og.jpg";
export const OG_BEBE = "/brand/og/mamae-bebe-og.jpg";

export function metaPagina({ url, titulo, descricao, tituloSocial, imagem = OG_SITE, imagemAlt = NOME_SITE, noindex, icone = "marca" }: Opcoes): Metadata {
  const base = new URL(url).origin;
  const social = tituloSocial ?? titulo;
  const fav = icone === "bebe" ? "/brand/favicon-bebe" : "/brand/favicon";
  return {
    metadataBase: new URL(base),
    title: titulo,
    description: descricao,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      locale: "pt_BR",
      siteName: NOME_SITE,
      url,
      title: social,
      description: descricao,
      images: [{ url: imagem, width: 1200, height: 630, alt: imagemAlt }],
    },
    twitter: { card: "summary_large_image", title: social, description: descricao, images: [imagem] },
    robots: noindex
      ? { index: false, follow: true }
      : { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
    // Favicon com URL fixa e tamanhos múltiplos de 48 (regra do Google pro ícone no resultado).
    icons: {
      icon: [
        { url: `${fav}-48.png`, sizes: "48x48", type: "image/png" },
        { url: `${fav}-96.png`, sizes: "96x96", type: "image/png" },
        { url: `${fav}-192.png`, sizes: "192x192", type: "image/png" },
      ],
      apple: icone === "bebe" ? "/brand/achadinhos-2r-mamae-bebe-640.jpg" : { url: "/icons/apple-touch-icon.png", sizes: "180x180" },
    },
    ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
  };
}

/** Organization + WebSite: a marca no Google (nome do site acima do título, logo, Instagram). */
export function grafoMarca() {
  return [
    {
      "@type": "Organization",
      "@id": `${URL_SITE}/#organizacao`,
      name: NOME_SITE,
      alternateName: ["Achadinhos2R", "Achadinhos 2R Ofertas", "Achadinhos 2R Mamãe & Bebê"],
      url: URL_SITE,
      logo: `${URL_SITE}/brand/favicon-192.png`,
      image: `${URL_SITE}/brand/achadinhos2r-perfil.jpg`,
      description:
        "Grupos de WhatsApp de achadinhos e promoções do Mercado Livre, separados por nicho. Curadoria de preço de verdade, grátis.",
      sameAs: [INSTAGRAM_URL],
    },
    {
      "@type": "WebSite",
      "@id": `${URL_SITE}/#site`,
      url: URL_SITE,
      name: NOME_SITE,
      alternateName: ["Achadinhos2R"],
      inLanguage: "pt-BR",
      publisher: { "@id": `${URL_SITE}/#organizacao` },
    },
  ];
}

/** FAQPage a partir das perguntas que ESTÃO visíveis na página (marcação de FAQ invisível é enganosa pro Google). */
export function faqSchema(perguntas: [string, string][]) {
  return {
    "@type": "FAQPage",
    mainEntity: perguntas.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
}

/** BreadcrumbList: o Google troca a URL crua do resultado pela trilha. */
export function trilha(base: string, itens: { nome: string; url: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [{ nome: "Início", url: base }, ...itens].map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.nome,
      item: it.url,
    })),
  };
}

/** <script type="application/ld+json"> com vários nós num @graph só. Escapa "<" pra não fechar a tag. */
export function JsonLd({ grafo }: { grafo: unknown[] }) {
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": grafo }).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
