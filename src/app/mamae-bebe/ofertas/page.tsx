import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { CATEGORIAS, contagemPorCategoria, produtosBebe } from "@/lib/vitrine";
import { metaPagina, OG_BEBE, URL_SITE, JsonLd, grafoMarca, trilha } from "@/lib/seo";
import { caminhos, Cartao, ChamadaGrupo, Moldura, Trilha, URL_BEBE } from "../_vitrine/partes";

/* /ofertas — o hub da vitrine do Mamãe & Bebê (mamaebebe.achadinhos2r.com.br/ofertas).
   Responde "achadinhos de bebê mercado livre" / "promoção de bebê hoje" e distribui os
   links internos: categorias (hub → spoke) e as ofertas mais recentes. */

export const dynamic = "force-dynamic";

const URL = `${URL_BEBE}/ofertas`;
const TITULO = "Achadinhos de bebê no Mercado Livre: promoções de hoje | Achadinhos 2R";
const DESCRICAO =
  "As promoções de bebê que saíram hoje no nosso grupo: fraldas, lenços, brinquedos, roupinhas e enxoval do Mercado Livre, com o menor preço que já vimos de cada um.";

export const metadata: Metadata = metaPagina({ url: URL, titulo: TITULO, descricao: DESCRICAO, imagem: OG_BEBE, icone: "bebe" });

export default async function OfertasPage() {
  const c = caminhos((await headers()).get("host"));
  const produtos = produtosBebe();
  const n = contagemPorCategoria(produtos);
  const recentes = produtos.slice(0, 24);
  const cats = CATEGORIAS.filter((x) => (n[x.slug] ?? 0) > 0);

  return (
    <Moldura c={c}>
      <JsonLd
        grafo={[
          ...grafoMarca(),
          { "@type": "CollectionPage", "@id": `${URL}#pagina`, url: URL, name: TITULO, description: DESCRICAO, inLanguage: "pt-BR", isPartOf: { "@id": `${URL_SITE}/#site` } },
          trilha(`${URL_SITE}/`, [
            { nome: "Mamãe & Bebê", url: `${URL_BEBE}/` },
            { nome: "Ofertas", url: URL },
          ]),
          {
            "@type": "ItemList",
            name: "Promoções de bebê mais recentes",
            itemListElement: recentes.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${URL_BEBE}/produto/${p.slug}`, name: p.curto })),
          },
        ]}
      />
      <Trilha itens={[{ nome: "Mamãe & Bebê", href: c.inicio }, { nome: "Ofertas" }]} />
      <header className="vt-cab" data-hero-cta="">
        <h1>Achadinhos de bebê com preço bom de verdade</h1>
        <p>
          Tudo o que saiu no grupo Achadinhos 2R · Mamãe &amp; Bebê, organizado por categoria. Cada produto mostra o preço de quando saiu e o menor
          preço que a gente já viu, pra você saber se vale comprar agora.
        </p>
        {produtos.length ? <p className="vt-resumo">{produtos.length.toLocaleString("pt-BR")} produtos acompanhados nos últimos meses</p> : null}
      </header>

      {cats.length ? (
        <section className="vt-sec" aria-labelledby="vt-cats">
          <h2 id="vt-cats">Categorias</h2>
          <ul className="vt-cats">
            {cats.map((x) => (
              <li key={x.slug}>
                <Link href={c.categoria(x.slug)}>
                  <span className="vt-cats__emoji" aria-hidden="true">
                    {x.emoji}
                  </span>
                  <b>{x.nome}</b>
                  <small>{n[x.slug]} ofertas</small>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="vt-sec" aria-labelledby="vt-recentes">
        <h2 id="vt-recentes">Saiu agora no grupo</h2>
        {recentes.length ? (
          <ul className="vt-grade">
            {recentes.map((p, i) => (
              <Cartao key={p.id} p={p} c={c} prioridade={i < 4} />
            ))}
          </ul>
        ) : (
          <p className="vt-vazio">As ofertas aparecem aqui assim que saem no grupo.</p>
        )}
      </section>

      <ChamadaGrupo c={c} />
    </Moldura>
  );
}
