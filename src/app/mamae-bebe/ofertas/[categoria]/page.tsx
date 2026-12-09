import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { CATEGORIAS, brl, categoriaPorSlug, produtosBebe } from "@/lib/vitrine";
import { metaPagina, OG_BEBE, URL_SITE, JsonLd, grafoMarca, trilha, faqSchema } from "@/lib/seo";
import { caminhos, Cartao, ChamadaGrupo, Moldura, Trilha, URL_BEBE } from "../../_vitrine/partes";

/* /ofertas/[categoria] — uma página por categoria ("fraldas em promoção", "brinquedos de bebê
   em promoção"). Texto próprio da categoria + a grade do que saiu + as perguntas visíveis.
   Categoria com menos de 4 produtos fica fora do índice (página rala derruba o site todo). */

export const dynamic = "force-dynamic";

const MES = () => new Date().toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });

export async function generateMetadata({ params }: { params: Promise<{ categoria: string }> }): Promise<Metadata> {
  const { categoria } = await params;
  const cat = categoriaPorSlug(categoria);
  if (!cat) return {};
  const lista = produtosBebe().filter((p) => p.categoria === cat.slug);
  const menor = lista.length ? Math.min(...lista.map((p) => p.por)) : null;
  return metaPagina({
    url: `${URL_BEBE}/ofertas/${cat.slug}`,
    titulo: `${cat.h1} no Mercado Livre (${MES()}) | Achadinhos 2R`,
    descricao: `${lista.length} ${cat.nome.toLowerCase()} que saíram em promoção no nosso grupo${menor ? `, a partir de ${brl(menor)}` : ""}. Preço de quando saiu, menor preço já visto e link direto do Mercado Livre.`,
    imagem: OG_BEBE,
    icone: "bebe",
    noindex: lista.length < 4,
  });
}

export default async function CategoriaPage({ params }: { params: Promise<{ categoria: string }> }) {
  const { categoria } = await params;
  const cat = categoriaPorSlug(categoria);
  if (!cat) notFound();
  const c = caminhos((await headers()).get("host"));
  const todos = produtosBebe();
  const lista = todos.filter((p) => p.categoria === cat.slug);
  const url = `${URL_BEBE}/ofertas/${cat.slug}`;
  const comDesconto = lista.filter((p) => p.pct);
  const maiorPct = comDesconto.length ? Math.max(...comDesconto.map((p) => p.pct!)) : 0;
  const outras = CATEGORIAS.filter((x) => x.slug !== cat.slug && todos.some((p) => p.categoria === x.slug));

  return (
    <Moldura c={c}>
      <JsonLd
        grafo={[
          ...grafoMarca(),
          { "@type": "CollectionPage", "@id": `${url}#pagina`, url, name: cat.h1, description: cat.intro, inLanguage: "pt-BR", isPartOf: { "@id": `${URL_SITE}/#site` } },
          trilha(`${URL_SITE}/`, [
            { nome: "Mamãe & Bebê", url: `${URL_BEBE}/` },
            { nome: "Ofertas", url: `${URL_BEBE}/ofertas` },
            { nome: cat.nome, url },
          ]),
          {
            "@type": "ItemList",
            name: cat.h1,
            numberOfItems: lista.length,
            itemListElement: lista.slice(0, 30).map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${URL_BEBE}/produto/${p.slug}`, name: p.curto })),
          },
          ...(cat.dicas.length ? [faqSchema(cat.dicas)] : []),
        ]}
      />
      <Trilha itens={[{ nome: "Mamãe & Bebê", href: c.inicio }, { nome: "Ofertas", href: c.ofertas }, { nome: cat.nome }]} />

      <nav className="vt-chips" aria-label="Categorias">
        {CATEGORIAS.filter((x) => x.slug === cat.slug || outras.includes(x)).map((x) => (
          <Link key={x.slug} href={c.categoria(x.slug)} aria-current={x.slug === cat.slug ? "page" : undefined}>
            {x.emoji} {x.nome}
          </Link>
        ))}
      </nav>

      <header className="vt-cab" data-hero-cta="">
        <h1>
          {cat.emoji} {cat.h1}
        </h1>
        <p>{cat.intro}</p>
        {lista.length ? (
          <p className="vt-resumo">
            {lista.length} {lista.length === 1 ? "oferta" : "ofertas"}
            {maiorPct >= 10 ? ` · desconto de até ${maiorPct}%` : ""} · atualizado agora
          </p>
        ) : null}
      </header>

      {lista.length ? (
        <ul className="vt-grade">
          {lista.slice(0, 60).map((p, i) => (
            <Cartao key={p.id} p={p} c={c} prioridade={i < 4} />
          ))}
        </ul>
      ) : (
        <p className="vt-vazio">Nenhuma oferta desta categoria saiu nos últimos meses. Entra no grupo pra receber a próxima.</p>
      )}

      <ChamadaGrupo c={c} titulo={<>Avisamos a próxima de <span className="mb-marca">{cat.nome.toLowerCase()}</span></>} />

      {cat.dicas.length ? (
        <section className="mb-sec" aria-labelledby="vt-duvidas">
          <h2 id="vt-duvidas" className="mb-sec__titulo">
            Dúvidas de <span className="mb-marca">mãe</span>
          </h2>
          <div className="mb-faq">
            {cat.dicas.map(([p, r], i) => (
              <details className="mb-faq__item" key={i} open={i === 0}>
                <summary>
                  <h3>{p}</h3>
                  <span className="mb-faq__seta" aria-hidden="true" />
                </summary>
                <p>{r}</p>
              </details>
            ))}
          </div>
        </section>
      ) : null}
    </Moldura>
  );
}
