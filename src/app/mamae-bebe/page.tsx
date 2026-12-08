import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { dadosBebe, type Oferta } from "@/lib/landing";
import { getSettings } from "@/lib/settings";
import { nichoDoHost } from "@/lib/nichos";
import { GrupoPixel } from "../grupo/grupo-pixel";
import { GrupoFixo } from "../grupo/grupo-fixo";
import { metaPagina, urlDoNicho, OG_BEBE, URL_SITE, JsonLd, grafoMarca, faqSchema, trilha } from "@/lib/seo";
import "./bebe.css";

/* LANDING DO ACHADINHOS 2R · MAMÃE & BEBÊ — /mamae-bebe (e a raiz do subdomínio do nicho)
   =====================================================================
   Quase só celular: o anúncio do Meta e a DM do Instagram abrem aqui.

   ESTÉTICA: a dos vídeos e da foto do grupo. Creme #FFF6EC, ameixa #2B1F2E/#4A2333
   nos textos, rosa #E0475B no destaque (a "caixinha" atrás da palavra, como nos
   vídeos), blush #F8C8D4, lavanda #ECE0F6/#A283BE, verde do WhatsApp no botão.
   Nunito pesado, cantos bem redondos. Logo oficial Achadinhos 2R (mãe com bebê).

   ESTRUTURA: a das landings de grupo de mamãe que rodam há mais tempo na Biblioteca
   de Anúncios (Cupom da Mamãe VIP desde jun/2026, Dica pra Mães, Mãe Festou): a primeira
   tela é um cartão só com logo, promessa, selos e UM botão verde, sem rolar. Depois
   vem a prova (posts reais do grupo), como funciona, "é confiável?" e o botão de novo,
   que também fica fixo no rodapé. Diferente delas: a prova é o post que saiu de verdade. */

export const dynamic = "force-dynamic";

const TITULO = "Achadinhos 2R · Mamãe & Bebê | Grupo de ofertas no WhatsApp";
const DESCRICAO =
  "Fralda, lenço, roupinha e enxoval com desconto de verdade, todo dia no seu WhatsApp. Grupo grátis, só os admins postam, link do Mercado Livre.";

const URL_NICHO = `${urlDoNicho("mamae-bebe")}/`;

export const metadata: Metadata = metaPagina({
  url: URL_NICHO,
  titulo: TITULO,
  descricao: DESCRICAO,
  tituloSocial: "Ofertas de bebê de mãe pra mãe 💗",
  imagem: OG_BEBE,
  imagemAlt: "Achadinhos 2R · Mamãe & Bebê",
  icone: "bebe",
});

export const viewport: Viewport = { themeColor: "#FFF6EC" };

const LOGO = "/brand/achadinhos-2r-mamae-bebe-640.jpg";
const brl = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

function haQuanto(iso: string) {
  const min = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
}

/** Formatação do WhatsApp (*negrito*, _itálico_, ~riscado~) em HTML. Escapa antes. */
function waHtml(texto: string) {
  const esc = texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  return esc
    .replace(/https?:\/\/\S+/g, (u) => `<span class="mb-wa__link">${u.length > 32 ? u.slice(0, 30) + "…" : u}</span>`)
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:]|$)/gm, "$1<b>$2</b>")
    .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:]|$)/gm, "$1<i>$2</i>")
    .replace(/(^|[\s(])~([^~\n]+)~(?=[\s).,!?:]|$)/gm, "$1<s>$2</s>");
}

function IconeWhats() {
  return (
    <svg className="mb-btn__ico" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.3Z"
      />
    </svg>
  );
}

/** Um post do grupo do jeito que saiu: foto inteira + o texto do WhatsApp. */
function Balao({ o }: { o: Oferta }) {
  return (
    <div className="mb-wa">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className="mb-wa__foto"
        src={o.foto ?? `/grupo/foto/${o.id}`}
        alt={o.nome}
        width={o.largura ?? 600}
        height={o.altura ?? 600}
        loading="lazy"
        decoding="async"
      />
      <p className="mb-wa__texto" dangerouslySetInnerHTML={{ __html: waHtml(o.texto) }} />
      <span className="mb-wa__hora">{hora(o.quando)}</span>
    </div>
  );
}

export default async function MamaeBebePage() {
  const host = (await headers()).get("host");
  const entrar = nichoDoHost(host) ? "/entrar" : "/mamae-bebe/entrar";
  const ofertasHref = nichoDoHost(host) ? "/ofertas" : "/mamae-bebe/ofertas";
  const { ofertas, membros, postsHoje } = await dadosBebe();
  const { metaPixelId } = getSettings();
  const maiorPct = Math.max(0, ...ofertas.map((o) => o.pct || 0));

  const Botao = ({ children = "Quero entrar no grupo", grande = false }: { children?: React.ReactNode; grande?: boolean }) => (
    <a className={`mb-btn${grande ? " mb-btn--grande" : ""}`} href={entrar} data-lead="">
      <IconeWhats />
      <span>{children}</span>
    </a>
  );

  return (
    <div className="mb">
      <JsonLd
        grafo={[
          ...grafoMarca(),
          {
            "@type": "WebPage",
            "@id": `${URL_NICHO}#pagina`,
            url: URL_NICHO,
            name: TITULO,
            description: DESCRICAO,
            inLanguage: "pt-BR",
            isPartOf: { "@id": `${URL_SITE}/#site` },
            publisher: { "@id": `${URL_SITE}/#organizacao` },
          },
          trilha(`${URL_SITE}/`, [{ nome: "Mamãe & Bebê", url: URL_NICHO }]),
          faqSchema(FAQ),
        ]}
      />
      <GrupoPixel pixelId={metaPixelId} />

      <p className="mb-faixa">💗 Ofertas de bebê de mãe pra mãe 💗</p>

      <main className="mb-col">
        {/* ---------- PRIMEIRA TELA: logo, promessa, selos e o botão ---------- */}
        <section className="mb-hero" aria-labelledby="mb-titulo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="mb-hero__logo" src={LOGO} alt="Achadinhos 2R · Mamãe & Bebê" width={640} height={640} fetchPriority="high" />
          <p className="mb-chip">
            <span className="mb-chip__dot" aria-hidden="true" />
            Grupo de ofertas no WhatsApp
          </p>
          <h1 id="mb-titulo" className="mb-hero__titulo">
            Fralda e enxoval <span className="mb-marca">sem pagar caro</span>
          </h1>
          <p className="mb-hero__frase">
            Todo dia a gente garimpa as melhores promoções de bebê e manda no grupo, com o link do Mercado Livre.
            {membros && membros >= 50 ? (
              <>
                {" "}
                <b>{membros.toLocaleString("pt-BR")} mamães</b> já estão lá.
              </>
            ) : null}
          </p>
          <ul className="mb-tags" aria-label="O que chega no grupo">
            <li>🍼 Fraldas e lenços</li>
            <li>🧸 Brinquedos</li>
            <li>👶 Roupinhas e enxoval</li>
          </ul>
          <div className="mb-hero__acao" data-hero-cta="">
            <Botao grande />
            <p className="mb-garantia">🔒 Grátis · só os admins postam · sai quando quiser</p>
          </div>
        </section>

        {/* ---------- PROVA: posts reais que saíram no grupo ---------- */}
        {ofertas.length ? (
          <section className="mb-sec" aria-labelledby="mb-vitrine">
            <h2 id="mb-vitrine" className="mb-sec__titulo">
              Olha o que saiu <span className="mb-marca">no grupo</span>
            </h2>
            <p className="mb-sec__frase">
              {postsHoje ? `${postsHoje} ${postsHoje === 1 ? "promoção saiu" : "promoções saíram"} hoje. ` : ""}
              Do jeitinho que chega no seu WhatsApp. Arrasta pro lado 👉
            </p>
            <ul className="mb-vitrine">
              {ofertas.map((o) => (
                <li className="mb-vitrine__item" key={o.chave ?? o.id}>
                  <p className="mb-vitrine__meta">
                    {o.pct ? <span className="mb-vitrine__pct">−{o.pct}%</span> : null}
                    <span>{haQuanto(o.quando)}</span>
                  </p>
                  <Balao o={o} />
                </li>
              ))}
            </ul>
            {maiorPct >= 20 ? <p className="mb-nota">Teve desconto de até {maiorPct}% nesses dias.</p> : null}
            <p className="mb-nota">
              <a href={ofertasHref} className="mb-link-ofertas">
                Ver todas as ofertas e o histórico de preço →
              </a>
            </p>
          </section>
        ) : null}

        {/* ---------- COMO FUNCIONA ---------- */}
        <section className="mb-sec" aria-labelledby="mb-como">
          <h2 id="mb-como" className="mb-sec__titulo">
            Como <span className="mb-marca">funciona</span>
          </h2>
          <ol className="mb-passos">
            <li className="mb-card">
              <h3>
                <span className="mb-card__n">1</span>A gente procura
              </h3>
              <p>Olhamos as promoções de bebê de vários grupos e sites o dia inteiro, pra você não precisar.</p>
            </li>
            <li className="mb-card">
              <h3>
                <span className="mb-card__n">2</span>Fica só o que vale a pena
              </h3>
              <p>Só entra preço bom de verdade: desconto inflado e produto duvidoso ficam de fora.</p>
            </li>
            <li className="mb-card">
              <h3>
                <span className="mb-card__n">3</span>Chega no seu WhatsApp
              </h3>
              <p>Com foto, o preço de antes e o de agora e o link do Mercado Livre. É só tocar e comprar.</p>
            </li>
          </ol>
        </section>

        {/* ---------- É CONFIÁVEL? ---------- */}
        <section className="mb-sec" aria-labelledby="mb-duvidas">
          <h2 id="mb-duvidas" className="mb-sec__titulo">
            É <span className="mb-marca">confiável?</span>
          </h2>
          <div className="mb-faq">
            {FAQ.map(([p, r], i) => (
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

        {/* ---------- BOTÃO FINAL ---------- */}
        <section className="mb-final" id="entrar" aria-labelledby="mb-final">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="mb-final__logo" src={LOGO} alt="" aria-hidden="true" width={640} height={640} loading="lazy" />
          <h2 id="mb-final" className="mb-sec__titulo">
            A próxima promoção pode sair <span className="mb-marca">agora</span>
          </h2>
          <p className="mb-sec__frase">Entra no grupo e deixa que a gente procura por você.</p>
          <Botao grande />
          <p className="mb-garantia">🔒 Grátis · só os admins postam · sai quando quiser</p>
        </section>
      </main>

      <footer className="mb-rodape">
        <p>
          Participamos do Programa de Afiliados do Mercado Livre: quando você compra pelo nosso link, recebemos uma
          comissão e o preço pra você é o mesmo. Não somos o Mercado Livre. Preço e estoque podem mudar a qualquer momento.
        </p>
        <p>
          <a href={ofertasHref}>Todas as ofertas de bebê</a>
        </p>
        <p>© {new Date().getFullYear()} Achadinhos 2R</p>
      </footer>

      <GrupoFixo>
        <Botao />
      </GrupoFixo>
    </div>
  );
}

const FAQ: [string, string][] = [
  [
    "É grátis mesmo?",
    "Sim. Quando você compra pelo link do grupo, o Mercado Livre paga uma comissãozinha pra gente. O preço pra você é exatamente o mesmo.",
  ],
  [
    "Eu compro no grupo?",
    "Não. O grupo só manda a promoção com o link. A compra é no Mercado Livre, com Compra Garantida: se não chegar ou vier diferente, o dinheiro volta.",
  ],
  [
    "Vou receber spam?",
    "Não. Só os admins postam, e só promoção de bebê e mamãe. Ninguém fica conversando nem manda corrente. Dá pra silenciar ou sair quando quiser.",
  ],
  [
    "Quantas mensagens chegam por dia?",
    "Algumas. A gente só posta quando acha um preço que vale a pena, então tem dia com mais e dia com menos.",
  ],
];
