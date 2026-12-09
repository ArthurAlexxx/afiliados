import type { Metadata } from "next";
import { headers } from "next/headers";
import { ehSite } from "@/lib/nichos";
import { MenuSite } from "../site/menu";
import { MovimentoSite } from "../site/movimento";
import { INSTAGRAM, LogoSite, RodapeSite } from "../site/partes";
import { metaPagina, URL_SITE } from "@/lib/seo";
import "../site/site.css";

export const metadata: Metadata = metaPagina({
  url: `${URL_SITE}/privacidade`,
  titulo: "Política de privacidade | Achadinhos 2R",
  descricao: "Como o Achadinhos 2R trata os seus dados no site, nos grupos de WhatsApp e no Instagram.",
});

/* Política de privacidade do site da marca (exigida pelo Meta para anúncios e pelo
   Instagram). Texto simples, do jeito que a gente opera hoje: não pedimos cadastro,
   os grupos são de aviso, o site usa o Pixel do Meta para medir os anúncios. */
export default async function Privacidade() {
  // no domínio da marca a home é "/"; no painel (Railway), "/" é o painel e o site mora em /site
  const inicio = ehSite((await headers()).get("host")) ? "/" : "/site";
  return (
    <div className="s">
      <MovimentoSite />
      <header className="s-head">
        <div className="s-wrap s-head__in">
          <a href={inicio} className="s-head__marca" aria-label="Achadinhos 2R, início">
            <LogoSite />
          </a>
          <MenuSite instagram={INSTAGRAM} entrar={`${inicio}#grupos`} inicio={inicio} />
        </div>
      </header>
      <main className="s-sec">
        <article className="s-wrap s-wrap--estreito s-texto">
          <h1 className="s-sec__titulo">Política de privacidade</h1>
          <p className="s-texto__data">Atualizada em 6 de dezembro de 2026</p>

          <h2>Quem somos</h2>
          <p>
            O Achadinhos 2R divulga ofertas de produtos vendidos no Mercado Livre em grupos de WhatsApp, no Instagram e neste
            site. Participamos do Programa de Afiliados do Mercado Livre.
          </p>

          <h2>Quais dados a gente usa</h2>
          <ul>
            <li>
              <b>No site:</b> não pedimos cadastro. Usamos cookies e o Pixel do Meta para saber quantas pessoas chegam pelos
              anúncios e clicam para entrar nos grupos.
            </li>
            <li>
              <b>Nos grupos de WhatsApp:</b> o seu nome e número ficam visíveis para os administradores do grupo, como em
              qualquer grupo. Não usamos o seu número para outra finalidade nem passamos para ninguém.
            </li>
            <li>
              <b>No Instagram:</b> quando você comenta ou manda mensagem, usamos essas informações só para responder.
            </li>
          </ul>

          <h2>Compras</h2>
          <p>
            A compra acontece no Mercado Livre. Pagamento, entrega e dados de cadastro são tratados por ele, de acordo com a
            política de privacidade do próprio Mercado Livre. A gente não recebe os seus dados de compra.
          </p>

          <h2>Seus direitos</h2>
          <p>
            Você pode sair de qualquer grupo a qualquer momento. Para pedir a remoção de alguma informação ou tirar dúvidas
            sobre esta política, fale com a gente por mensagem no Instagram{" "}
            <a href={INSTAGRAM} target="_blank" rel="noopener">
              @achadinhos2r
            </a>
            .
          </p>
        </article>
      </main>
      <RodapeSite inicio={inicio} />
    </div>
  );
}
