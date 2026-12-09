import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { brl, categoriaPorSlug, dataBR, parecidos, produtoIndexavel, produtoPorSlug, type Produto } from "@/lib/vitrine";
import { metaPagina, URL_SITE, JsonLd, grafoMarca, trilha } from "@/lib/seo";
import { caminhos, Cartao, ChamadaGrupo, Grafico, Moldura, Trilha, URL_BEBE } from "../../_vitrine/partes";

/* /produto/[slug] — uma página por produto que saiu no grupo ("fralda pompom xxg promoção").
   O que ela tem que o anúncio do ML não tem: quantas vezes saiu em promoção, o menor preço que
   já vimos, o gráfico e a tabela do histórico e um veredito ("tá no menor preço" ou "já esteve
   mais barato"). Produto visto uma vez só e sem desconto fica noindex (página rala). */

export const dynamic = "force-dynamic";

function veredito(p: Produto) {
  if (p.historico.length < 2) return p.pct && p.pct >= 15 ? `Saiu com ${p.pct}% de desconto sobre o preço cheio do anúncio.` : null;
  if (p.por <= p.menor) return "Na última vez que saiu, estava no menor preço que a gente já viu pra ele.";
  const dif = Math.round((1 - p.menor / p.por) * 100);
  return dif >= 5 ? `Já esteve ${dif}% mais barato: o menor preço que vimos foi ${brl(p.menor)}.` : "O último preço ficou bem perto do menor que já vimos.";
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = produtoPorSlug(slug);
  if (!p) return {};
  const desc = `${p.curto}: saiu por ${brl(p.por)} no grupo em ${dataBR(p.quando)}${p.de ? ` (de ${brl(p.de)})` : ""}. ${
    p.historico.length >= 2 ? `Já apareceu ${p.vezes} vezes; o menor preço foi ${brl(p.menor)}.` : "Veja o link do Mercado Livre e receba as próximas no WhatsApp."
  }`;
  return {
    ...metaPagina({
      url: `${URL_BEBE}/produto/${p.slug}`,
      titulo: `${p.curto} em promoção: menor preço ${brl(p.menor)} | Achadinhos 2R`,
      descricao: desc.slice(0, 300),
      imagem: p.foto ?? undefined,
      imagemAlt: p.curto,
      icone: "bebe",
      noindex: !produtoIndexavel(p),
    }),
  };
}

export default async function ProdutoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = produtoPorSlug(slug);
  if (!p) notFound();
  const c = caminhos((await headers()).get("host"));
  // nome do produto mudou (título do anúncio): manda pro endereço certo, sem duplicar página
  if (p.slug !== slug) permanentRedirect(c.produto(p.slug));
  const cat = categoriaPorSlug(p.categoria)!;
  const url = `${URL_BEBE}/produto/${p.slug}`;
  const irmaos = parecidos(p, 6);
  const v = veredito(p);
  const hist = [...p.historico].reverse().slice(0, 12);

  return (
    <Moldura c={c}>
      <JsonLd
        grafo={[
          ...grafoMarca(),
          {
            "@type": "Product",
            "@id": `${url}#produto`,
            name: p.nome,
            image: p.foto ? [p.foto] : undefined,
            sku: p.id.toUpperCase(),
            category: cat.nome,
            url,
            offers: {
              "@type": "AggregateOffer",
              priceCurrency: "BRL",
              lowPrice: p.menor.toFixed(2),
              highPrice: p.maior.toFixed(2),
              offerCount: p.vezes,
              url,
            },
          },
          { "@type": "WebPage", "@id": `${url}#pagina`, url, name: `${p.curto} em promoção`, inLanguage: "pt-BR", isPartOf: { "@id": `${URL_SITE}/#site` }, mainEntity: { "@id": `${url}#produto` } },
          trilha(`${URL_SITE}/`, [
            { nome: "Mamãe & Bebê", url: `${URL_BEBE}/` },
            { nome: cat.nome, url: `${URL_BEBE}/ofertas/${cat.slug}` },
            { nome: p.curto, url },
          ]),
        ]}
      />
      <Trilha itens={[{ nome: "Ofertas", href: c.ofertas }, { nome: cat.nome, href: c.categoria(cat.slug) }, { nome: p.curto }]} />

      <article className="vt-prod">
        <div className="vt-prod__foto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.foto!} alt={p.nome} width={600} height={600} fetchPriority="high" />
        </div>
        <h1>{p.nome}</h1>
        <div className="vt-prod__preco">
          {p.de ? <s>{brl(p.de)}</s> : null}
          <b>{brl(p.por)}</b>
          {p.pct ? <span className="vt-card__pct">−{p.pct}%</span> : null}
        </div>
        <p className="vt-prod__nota">
          Preço de quando saiu no grupo, em {dataBR(p.quando)}{p.loja ? ` · loja ${p.loja}` : ""}. No Mercado Livre pode estar diferente agora.
        </p>
        {p.link ? (
          <a className="vt-ml" data-hero-cta="" href={p.link} rel="sponsored nofollow noopener" target="_blank">
            Ver preço de hoje no Mercado Livre
          </a>
        ) : null}
      </article>

      <dl className="vt-numeros">
        <div>
          <dt>Menor preço</dt>
          <dd>{brl(p.menor)}</dd>
        </div>
        <div>
          <dt>Saiu no grupo</dt>
          <dd>
            {p.vezes} {p.vezes === 1 ? "vez" : "vezes"}
          </dd>
        </div>
        <div>
          <dt>Desde</dt>
          <dd>{dataBR(p.primeiro)}</dd>
        </div>
      </dl>

      <section className="vt-sec" aria-labelledby="vt-hist">
        <h2 id="vt-hist">Histórico de preço</h2>
        <div className="vt-texto">
          <p>
            A gente acompanha este produto desde {dataBR(p.primeiro)}. {p.vezes > 1 ? `Ele saiu ${p.vezes} vezes no grupo, ` : "Ele saiu uma vez no grupo, "}
            {p.menor !== p.maior ? `com preço entre ${brl(p.menor)} e ${brl(p.maior)}.` : `por ${brl(p.por)}.`}
          </p>
          {v ? <p>{v}</p> : null}
          <p>Quer saber quando ele baixar de novo? No grupo, a oferta chega no seu WhatsApp na hora que sai.</p>
        </div>
        <Grafico pontos={p.historico} />
        {hist.length >= 2 ? (
          <table className="vt-hist">
            <thead>
              <tr>
                <th scope="col">Dia</th>
                <th scope="col">Preço no grupo</th>
              </tr>
            </thead>
            <tbody>
              {hist.map((h) => (
                <tr key={h.dia}>
                  <td>{dataBR(h.dia + "T15:00:00Z")}</td>
                  <td>{brl(h.por)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </section>

      <ChamadaGrupo c={c} titulo={<>Receba a próxima baixa <span className="mb-marca">no WhatsApp</span></>} />

      {irmaos.length ? (
        <section className="vt-sec" aria-labelledby="vt-irmaos">
          <h2 id="vt-irmaos">Mais ofertas de {cat.nome.toLowerCase()}</h2>
          <ul className="vt-grade">
            {irmaos.map((x) => (
              <Cartao key={x.id} p={x} c={c} />
            ))}
          </ul>
          <Link className="vt-topo__link" href={c.categoria(cat.slug)} style={{ alignSelf: "center" }}>
            Ver todas de {cat.nome.toLowerCase()} →
          </Link>
        </section>
      ) : null}
    </Moldura>
  );
}
