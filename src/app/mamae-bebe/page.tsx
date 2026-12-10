import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { dadosBebe, type Oferta } from "@/lib/landing";
import { getSettings } from "@/lib/settings";
import { nichoDoHost } from "@/lib/nichos";
import { Rastreio } from "../grupo/rastreio";
import { metaPagina, urlDoNicho, OG_BEBE, URL_SITE, JsonLd, grafoMarca, trilha } from "@/lib/seo";
import "./bebe.css";
import "./landing.css";

/* LANDING DO ACHADINHOS 2R · MAMÃE & BEBÊ — /mamae-bebe (e a raiz do subdomínio do nicho)
   =====================================================================
   UMA TELA SÓ (Arthur, 09/dez, depois do estudo dos cursos SMA/ZapiHub): o anúncio do
   Instagram abre aqui e a pessoa tem que ver tudo sem rolar: logo, uma promessa, a prova
   e UM botão. "Página com texto e um botão converte mais que página cheia."

   - Promessa no molde do criativo que está vendendo (Gancho C, "preço cheio ou preço do
     grupo?"): a página continua a conversa do anúncio.
   - Prova: 3 ofertas que saíram de verdade no grupo, com a foto e o preço de antes e de
     agora. Nada de número inventado nem "fulana entrou".
   - Grupo ainda pequeno: em vez de esconder, avisa que é novo. Quem clica e vê 11 membros
     no convite do WhatsApp já sabia, e não desiste por achar que caiu em golpe.
   - Botão: Lead + Concluir inscrição (CompleteRegistration) no pixel e na CAPI (Rastreio
     e /entrar), com o mesmo eventID.

   Estética de sempre do nicho (creme, ameixa, rosa na "caixinha", verde no botão, Nunito).
   A vitrine indexável (/ofertas, /produto) continua separada, para o SEO. */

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

export const viewport: Viewport = { themeColor: "#E0475B" };

const LOGO = "/brand/achadinhos-2r-mamae-bebe-640.jpg";
const brl = (n: number) => `R$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** Abaixo disso o grupo é "novo": a página avisa em vez de mostrar o número. */
const GRUPO_NOVO = 100;
/** Prova da primeira tela: 3 achados, de preferência de compra do dia a dia (até R$ 150), que é o que a mãe
    compra pelo grupo; carrinho de R$ 995 com −71% impressiona menos que travesseiro de R$ 19,90. */
const PROVA = 3;
const TICKET_DIA_A_DIA = 150;

function IconeWhats() {
  return (
    <svg className="um-btn__ico" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.3Z"
      />
    </svg>
  );
}

/** Uma oferta que saiu no grupo: foto do post, preço cheio riscado e o preço do grupo. */
function Achado({ o }: { o: Oferta }) {
  return (
    <li className="um-achado">
      <div className="um-achado__foto">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={o.foto ?? `/grupo/foto/${o.id}`} alt={o.nome} width={300} height={300} decoding="async" />
        {o.pct ? <span className="um-achado__pct">−{o.pct}%</span> : null}
      </div>
      <p className="um-achado__nome">{o.nome}</p>
      <p className="um-achado__preco">
        {o.de ? <s>{brl(o.de)}</s> : null}
        <b>{brl(o.por)}</b>
      </p>
    </li>
  );
}

export default async function MamaeBebePage() {
  const host = (await headers()).get("host");
  const entrar = nichoDoHost(host) ? "/entrar" : "/mamae-bebe/entrar";
  const dados = await dadosBebe(12);
  const { membros, postsHoje } = dados;
  const baratas = dados.ofertas.filter((o) => o.por <= TICKET_DIA_A_DIA);
  const ofertas = [...baratas, ...dados.ofertas.filter((o) => o.por > TICKET_DIA_A_DIA)].slice(0, PROVA);
  const { metaPixelId } = getSettings();

  const contexto =
    membros && membros >= GRUPO_NOVO ? (
      <>
        <b>{membros.toLocaleString("pt-BR")} mamães</b> já recebem
      </>
    ) : (
      <>
        Grupo novo: você chega <b>entre as primeiras</b> 💗
      </>
    );

  return (
    <>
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
        ]}
      />
      <Rastreio pixelId={metaPixelId} nicho="bebe" />

      <main className="mb um">
        <header className="um-marca">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="um-marca__logo" src={LOGO} alt="" width={640} height={640} fetchPriority="high" />
          <p>
            <b>Achadinhos 2R</b>
            <span>Mamãe &amp; Bebê · grupo no WhatsApp</span>
          </p>
        </header>

        <section className="um-promessa" aria-labelledby="um-titulo">
          <h1 id="um-titulo">
            Preço cheio ou <span className="mb-marca">preço do grupo?</span>
          </h1>
          <p>Todo dia a gente garimpa as promoções de bebê e manda no grupo, com o link do Mercado Livre.</p>
        </section>

        {ofertas.length ? (
          <section className="um-prova" aria-labelledby="um-prova">
            <h2 id="um-prova">
              {postsHoje && postsHoje >= 3 ? `Saíram ${postsHoje} promoções hoje. Algumas:` : "Saiu no grupo esses dias:"}
            </h2>
            <ul>
              {ofertas.map((o) => (
                <Achado o={o} key={o.chave ?? o.id} />
              ))}
            </ul>
          </section>
        ) : null}

        <section className="um-acao" id="entrar" aria-label="Entrar no grupo">
          <p className="um-contexto">{contexto}</p>
          <a className="um-btn" href={entrar} data-lead="">
            <IconeWhats />
            <span>Quero entrar no grupo</span>
          </a>
          <p className="um-passo">
            Abre no WhatsApp: é só tocar em <b>Entrar no grupo</b>
          </p>
          <p className="um-garantia">🔒 Grátis · só os admins postam · sai quando quiser</p>
        </section>
      </main>
    </>
  );
}
