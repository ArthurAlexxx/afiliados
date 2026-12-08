import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { dadosBebe, type Oferta } from "@/lib/landing";
import { linkDoNicho } from "@/lib/nichos";
import { MenuSite } from "./menu";
import { MovimentoSite } from "./movimento";
import { Carrossel } from "./carrossel";
import { INSTAGRAM, IconeInsta, IconeWhats, LogoSite, RodapeSite } from "./partes";
import { metaPagina, URL_SITE, OG_SITE, JsonLd, grafoMarca, faqSchema } from "@/lib/seo";
import "./site.css";

/* SITE DA MARCA ACHADINHOS 2R — raiz de achadinhos2r.com.br (e /site no painel)
   =====================================================================
   Não é a landing do anúncio (essa é a de cada nicho, ex.: mamaebebe.achadinhos2r.com.br)
   nem o painel. É a "casa" da marca: o que a gente faz, os grupos de cada nicho, como a
   curadoria funciona, as últimas ofertas que saíram, quem somos e o Instagram.

   LAYOUT: o da referência que o Arthur mandou (06/dez, landing de fintech): título grande
   à esquerda com uma linha de destaque, celular à direita sobre um bloco de cor, faixa
   escura com três cartões de celular encostando nela, uma chamada com celular no centro
   e um rodapé claro em caixa arredondada.

   CORES: as do nosso app/painel (globals.css): fundo #EEF1EF, tinta #121A16, verde da
   marca #17804A, lima de destaque #C6F24E. Fonte do painel, Plus Jakarta Sans.

   Mobile first. Todo número vem do banco (pessoas no grupo, posts de hoje, posts reais);
   sem dado, o pedaço some em vez de mostrar número inventado. */

export const dynamic = "force-dynamic";

const TITULO = "Achadinhos 2R | Os melhores achadinhos da internet no seu WhatsApp";
const DESCRICAO =
  "A gente garimpa promoções de verdade no Mercado Livre e manda nos nossos grupos de WhatsApp, separados por nicho. Grátis, sem spam e com o link direto da oferta.";

export const metadata: Metadata = metaPagina({
  url: `${URL_SITE}/`,
  titulo: TITULO,
  descricao: DESCRICAO,
  tituloSocial: "Achadinhos 2R · os melhores achadinhos no seu WhatsApp",
  imagem: OG_SITE,
});

export const viewport: Viewport = { themeColor: "#EEF1EF" };

const brl = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/** Formatação do WhatsApp (*negrito*, _itálico_, ~riscado~) em HTML. Escapa antes. */
function waHtml(texto: string) {
  const esc = texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  return esc
    .replace(/https?:\/\/\S+/g, (u) => `<span class="s-wa__link">${u.length > 26 ? u.slice(0, 24) + "…" : u}</span>`)
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:]|$)/gm, "$1<b>$2</b>")
    .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:]|$)/gm, "$1<i>$2</i>")
    .replace(/(^|[\s(])~([^~\n]+)~(?=[\s).,!?:]|$)/gm, "$1<s>$2</s>");
}

const fotoDe = (o: Oferta) => o.foto ?? `/grupo/foto/${o.id}`;
const LOGO_BEBE = "/brand/achadinhos-2r-mamae-bebe-640.jpg";

/** Moldura de celular. `mini` é a dos cartões da faixa escura. */
function Celular({ children, mini = false, className = "" }: { children: React.ReactNode; mini?: boolean; className?: string }) {
  return (
    <div className={`s-cel${mini ? " s-cel--mini" : ""} ${className}`} aria-hidden="true" data-par={mini ? "" : undefined}>
      <span className="s-cel__ilha" />
      <div className="s-cel__tela">{children}</div>
    </div>
  );
}

function TopoGrupo() {
  return (
    <div className="s-app__topo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={LOGO_BEBE} alt="" width={36} height={36} />
      <span>
        <b>Achadinhos 2R · Mamãe & Bebê</b>
        <small>só admins podem enviar</small>
      </span>
    </div>
  );
}

/** Um post do grupo como chegou no WhatsApp. */
function Post({ o, curto = false }: { o: Oferta | null; curto?: boolean }) {
  if (!o)
    return (
      <div className="s-wa">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="s-wa__foto" src={LOGO_BEBE} alt="" width={640} height={640} />
        <p className="s-wa__texto">
          <b>Achadinho do dia</b> 💗{"\n"}Preço bom de verdade, com o link do Mercado Livre.
        </p>
      </div>
    );
  const texto = curto ? o.texto.split("\n").filter(Boolean).slice(0, 4).join("\n") : o.texto;
  return (
    <div className="s-wa">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="s-wa__foto" src={fotoDe(o)} alt="" width={o.largura ?? 600} height={o.altura ?? 600} />
      <p className="s-wa__texto" dangerouslySetInnerHTML={{ __html: waHtml(texto) }} />
      <span className="s-wa__hora">{hora(o.quando)}</span>
    </div>
  );
}

export default async function SitePage() {
  const host = (await headers()).get("host");
  const { ofertas, membros, postsHoje } = await dadosBebe(8);
  const bebe = linkDoNicho("mamae-bebe", host);
  const [o1, o2, o3] = [ofertas[0] ?? null, ofertas[1] ?? ofertas[0] ?? null, ofertas[2] ?? ofertas[0] ?? null];
  const comPreco = ofertas.find((o) => o.de && o.de > o.por) ?? o2;

  return (
    <div className="s">
      <JsonLd
        grafo={[
          ...grafoMarca(),
          {
            "@type": "WebPage",
            "@id": `${URL_SITE}/#pagina`,
            url: `${URL_SITE}/`,
            name: TITULO,
            description: DESCRICAO,
            inLanguage: "pt-BR",
            isPartOf: { "@id": `${URL_SITE}/#site` },
            about: { "@id": `${URL_SITE}/#organizacao` },
          },
          faqSchema(FAQ),
        ]}
      />
      <MovimentoSite />
      <header className="s-head">
        <div className="s-wrap s-head__in">
          <a href="#topo" className="s-head__marca" aria-label="Achadinhos 2R, início">
            <LogoSite />
          </a>
          <MenuSite instagram={INSTAGRAM} entrar="#grupos" />
        </div>
      </header>

      <main id="topo">
        {/* ---------- TOPO: título à esquerda, celular sobre o bloco verde à direita ---------- */}
        <section className="s-hero">
          <div className="s-wrap s-hero__in">
            <div className="s-hero__texto">
              <h1 className="s-hero__titulo">
                Cansou de pagar{" "}
                <span className="s-nowrap">
                  caro? <span className="s-brilho" aria-hidden="true">✦</span>
                </span>
                <br />
                Os melhores achadinhos
                <span className="s-hero__destaque">direto no seu WhatsApp</span>
              </h1>
              <p className="s-hero__frase">
                A gente garimpa promoções de verdade no Mercado Livre o dia inteiro e manda nos nossos grupos, separados por nicho.
                Você só recebe o que usa, com o link certinho da oferta.
              </p>
              <div className="s-hero__acoes">
                <a className="s-btn s-btn--prim" href="#grupos">
                  <IconeWhats />
                  Quero entrar no grupo
                </a>
                <a className="s-btn s-btn--claro" href="#como">
                  Como funciona
                </a>
              </div>
              <FaixaMarcas />
            </div>

            <div className="s-hero__cel">
              <span className="s-hero__bloco" aria-hidden="true" data-par="" />
              <div className="s-hero__celmov" data-par="">
              <Celular>
                <TopoGrupo />
                <div className="s-app__chat">
                  <Post o={o1} />
                </div>
              </Celular>
              </div>
              {membros && membros >= 50 ? (
                <p className="s-flutua s-flutua--a" data-par="">
                  <b>{membros.toLocaleString("pt-BR")}</b> pessoas no grupo
                </p>
              ) : null}
              {postsHoje ? (
                <p className="s-flutua s-flutua--b" data-par="">
                  <span className="s-flutua__dot" aria-hidden="true" />
                  <b>{postsHoje}</b> {postsHoje === 1 ? "oferta hoje" : "ofertas hoje"}
                </p>
              ) : null}
            </div>
          </div>
        </section>

        {/* ---------- FAIXAS DIAGONAIS + NÚMEROS ----------
            Números de vitrine (Arthur, 06/dez: "por enquanto tudo fake, mas pra dar um volume
            a mais"). Ficam todos em NUMEROS, no fim do arquivo, para trocar pelos reais. */}
        <section className="s-diag" aria-label="Achadinhos 2R em números">
          <div className="s-diag__faixa s-diag__faixa--tinta" aria-hidden="true">
            <Letreiro itens={LETREIRO_B} />
          </div>
          <div className="s-diag__faixa s-diag__faixa--lima">
            <Letreiro itens={LETREIRO_A} />
          </div>
        </section>
        <section className="s-wrap s-numeros" aria-label="Números">
          <ul>
            {NUMEROS.map((n) => (
              <li key={n.rotulo}>
                <b>
                  {n.antes}
                  <span data-conta={n.valor}>{n.valor.toLocaleString("pt-BR")}</span>
                  {n.depois}
                </b>
                <span>{n.rotulo}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* ---------- FAIXA ESCURA + TRÊS CARTÕES ---------- */}
        <section className="s-faixa" id="como" aria-labelledby="s-faixa">
          <div className="s-faixa__fundo">
            <span className="s-faixa__aneis" aria-hidden="true" data-par="" />
            <div className="s-wrap">
              <h2 id="s-faixa" className="s-faixa__titulo">
                A gente deixou economizar <span className="s-lima">fácil!</span>
              </h2>
            </div>
          </div>
          <div className="s-wrap">
            <ul className="s-cards">
              <li className="s-cardcel">
                <h3>Só o que vale, a gente garimpa por você</h3>
                <Celular mini>
                  <TopoGrupo />
                  <div className="s-app__chat">
                    <Post o={o2} curto />
                  </div>
                </Celular>
              </li>
              <li className="s-cardcel s-cardcel--meio">
                <Celular mini>
                  <div className="s-preco">
                    {comPreco ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={fotoDe(comPreco)} alt="" width={300} height={300} />
                        <p className="s-preco__nome">{comPreco.nome}</p>
                        {comPreco.de && comPreco.de > comPreco.por ? <s>R$ {brl(comPreco.de)}</s> : null}
                        <b>R$ {brl(comPreco.por)}</b>
                        {comPreco.pct ? <span className="s-preco__pct">−{comPreco.pct}%</span> : null}
                      </>
                    ) : (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={LOGO_BEBE} alt="" width={300} height={300} />
                        <p className="s-preco__nome">Preço de antes e de agora</p>
                      </>
                    )}
                    <span className="s-preco__btn">Ver no Mercado Livre</span>
                  </div>
                </Celular>
                <h3>O preço de antes e o de agora, num segundo</h3>
              </li>
              <li className="s-cardcel">
                <h3>Um grupo pra cada assunto, nada de oferta aleatória</h3>
                <Celular mini>
                  <div className="s-lista">
                    <p className="s-lista__tit">Conversas</p>
                    <div className="s-lista__item">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={LOGO_BEBE} alt="" width={32} height={32} />
                      <span>
                        <b>2R · Mamãe & Bebê</b>
                        <small>🍼 Fralda com 40% off…</small>
                      </span>
                      <i>3</i>
                    </div>
                    <div className="s-lista__item">
                      <span className="s-lista__av">🏠</span>
                      <span>
                        <b>2R · Casa</b>
                        <small>Em breve</small>
                      </span>
                    </div>
                    <div className="s-lista__item s-lista__item--apaga">
                      <span className="s-lista__av">✦</span>
                      <span>
                        <b>Próximo nicho</b>
                        <small>Siga no Instagram</small>
                      </span>
                    </div>
                  </div>
                </Celular>
              </li>
            </ul>
          </div>
        </section>

        {/* ---------- GRUPOS ---------- */}
        <section className="s-sec" id="grupos" aria-labelledby="s-grupos">
          <div className="s-wrap">
            <h2 id="s-grupos" className="s-sec__titulo">
              Nossos <span className="s-verde">grupos</span>
            </h2>
            <p className="s-sec__frase">Escolha o seu. Cada grupo fala de um assunto só.</p>
            <ul className="s-grupos">
              <li className="s-grupo">
                <div className="s-grupo__topo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="s-grupo__logo" src={LOGO_BEBE} alt="" width={640} height={640} loading="lazy" />
                  <span className="s-status s-status--on">Aberto</span>
                </div>
                <h3 className="s-grupo__nome">Mamãe & Bebê</h3>
                <p className="s-grupo__frase">Fralda, lenço, roupinha, brinquedo e enxoval com desconto de verdade, de mãe pra mãe.</p>
                <ul className="s-grupo__tags">
                  <li>🍼 Fraldas e lenços</li>
                  <li>👶 Enxoval</li>
                  <li>🧸 Brinquedos</li>
                </ul>
                {membros && membros >= 50 ? <p className="s-grupo__pessoas">{membros.toLocaleString("pt-BR")} pessoas já estão lá</p> : null}
                <a className="s-btn s-btn--prim s-btn--cheio" href={bebe}>
                  <IconeWhats />
                  Quero entrar
                </a>
              </li>
              <li className="s-grupo s-grupo--breve">
                <div className="s-grupo__topo">
                  <span className="s-grupo__logo s-grupo__logo--vazio" aria-hidden="true">
                    🏠
                  </span>
                  <span className="s-status">Em breve</span>
                </div>
                <h3 className="s-grupo__nome">Casa & Cozinha</h3>
                <p className="s-grupo__frase">Organização, cozinha, limpeza e utilidades que facilitam o dia a dia.</p>
                <ul className="s-grupo__tags">
                  <li>🍳 Cozinha</li>
                  <li>🧺 Organização</li>
                  <li>🧽 Limpeza</li>
                </ul>
                <a className="s-btn s-btn--claro s-btn--cheio" href={INSTAGRAM} target="_blank" rel="noopener">
                  <IconeInsta />
                  Avise-me pelo Instagram
                </a>
              </li>
            </ul>
          </div>
        </section>

        {/* ---------- ÚLTIMOS ACHADOS ---------- */}
        {ofertas.length ? (
          <section className="s-sec s-sec--branca" aria-labelledby="s-achados">
            <div className="s-wrap">
              <h2 id="s-achados" className="s-sec__titulo">
                Saiu agora <span className="s-verde">nos grupos</span>
              </h2>
              <p className="s-sec__frase">Posts reais, com o preço do momento em que saíram. Arrasta pro lado 👉</p>
            </div>
            <Carrossel className="s-achados">
              {ofertas.map((o) => (
                <li className="s-achado" key={o.chave ?? o.id}>
                  <div className="s-achado__img">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={fotoDe(o)} alt={o.nome} width={o.largura ?? 600} height={o.altura ?? 600} loading="lazy" decoding="async" />
                    {o.pct ? <span className="s-achado__pct">−{o.pct}%</span> : null}
                  </div>
                  <p className="s-achado__nome">{o.nome}</p>
                  <p className="s-achado__preco">
                    {o.de && o.de > o.por ? <s>R$ {brl(o.de)}</s> : null}
                    <b>R$ {brl(o.por)}</b>
                  </p>
                </li>
              ))}
            </Carrossel>
            <div className="s-wrap">
              <p className="s-nota">
                Preço e estoque mudam rápido. No grupo, a oferta chega na hora.{" "}
                <a href={`${bebe}/ofertas`} className="s-verde">
                  Ver todas as ofertas de bebê →
                </a>
              </p>
            </div>
          </section>
        ) : null}

        {/* ---------- QUEM SOMOS ---------- */}
        <section className="s-sec" id="quem-somos" aria-labelledby="s-quem">
          <div className="s-wrap s-quem">
            <div>
              <h2 id="s-quem" className="s-sec__titulo">
                Gente de verdade <span className="s-verde">caçando preço</span>
              </h2>
              <p className="s-sec__frase">
                O Achadinhos 2R nasceu de um hábito simples: comparar preço antes de comprar qualquer coisa. Viramos especialistas
                em achar a promoção boa no meio de tanta oferta falsa e decidimos dividir isso com mais gente.
              </p>
              <p className="s-sec__frase">
                Hoje juntamos tecnologia e olho humano: um sistema nosso acompanha milhares de ofertas, e a gente escolhe o que
                realmente vale a pena mandar.
              </p>
            </div>
            <ul className="s-valores">
              <li>
                <span className="s-valores__ico" aria-hidden="true">🔎</span>
                <div>
                  <h3>Preço de verdade</h3>
                  <p>Só postamos quando o preço está bom mesmo, comparado com o histórico.</p>
                </div>
              </li>
              <li>
                <span className="s-valores__ico" aria-hidden="true">🤫</span>
                <div>
                  <h3>Zero spam</h3>
                  <p>Só os admins postam. Ninguém fica conversando nem mandando corrente.</p>
                </div>
              </li>
              <li>
                <span className="s-valores__ico" aria-hidden="true">🤝</span>
                <div>
                  <h3>Transparência</h3>
                  <p>Somos afiliados do Mercado Livre. Ganhamos uma comissão e você paga o mesmo preço.</p>
                </div>
              </li>
            </ul>
          </div>
        </section>

        {/* ---------- DÚVIDAS ---------- */}
        <section className="s-sec s-sec--branca" id="duvidas" aria-labelledby="s-duvidas">
          <div className="s-wrap s-wrap--estreito">
            <h2 id="s-duvidas" className="s-sec__titulo s-centro">
              Perguntas <span className="s-verde">frequentes</span>
            </h2>
            <div className="s-faq">
              {FAQ.map(([p, r], i) => (
                <details className="s-faq__item" key={i} open={i === 0}>
                  <summary>
                    <h3>{p}</h3>
                    <span className="s-faq__seta" aria-hidden="true" />
                  </summary>
                  <p>{r}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- CHAMADA COM CELULAR NO CENTRO (Instagram) ---------- */}
        <section className="s-sec s-insta" aria-labelledby="s-insta">
          <div className="s-wrap">
            <h2 id="s-insta" className="s-sec__titulo s-centro">
              Os achados do dia também no <span className="s-verde">Instagram</span>
            </h2>
            <div className="s-insta__palco">
              <span className="s-insta__arco" aria-hidden="true" data-par="" />
              <div className="s-insta__celmov" data-par="">
              <Celular className="s-insta__cel">
                <div className="s-ig">
                  <div className="s-ig__topo">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/brand/achadinhos2r-perfil.jpg" alt="" width={72} height={72} />
                    <div className="s-ig__nums">
                      <span>
                        <b>Reels</b>todo dia
                      </span>
                      <span>
                        <b>Achados</b>reais
                      </span>
                    </div>
                  </div>
                  <p className="s-ig__nome">Achadinhos 2R</p>
                  <p className="s-ig__bio">Os melhores achadinhos da internet 💚 Grupos no WhatsApp 👇</p>
                  <span className="s-ig__seguir">Seguir</span>
                  <div className="s-ig__grade">
                    {(ofertas.length ? ofertas.slice(0, 6) : []).map((o) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={o.chave ?? o.id} src={fotoDe(o)} alt="" width={120} height={120} loading="lazy" />
                    ))}
                    {Array.from({ length: Math.max(0, 6 - Math.min(6, ofertas.length)) }).map((_, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={`v${i}`} src={i % 2 ? "/brand/achadinhos2r-perfil.jpg" : LOGO_BEBE} alt="" width={120} height={120} loading="lazy" />
                    ))}
                  </div>
                </div>
              </Celular>
              </div>
            </div>
            <div className="s-centro">
              <a className="s-btn s-btn--prim" href={INSTAGRAM} target="_blank" rel="noopener">
                <IconeInsta />
                Seguir @achadinhos2r
              </a>
            </div>
          </div>
        </section>
      </main>

      <RodapeSite bebe={bebe} />
    </div>
  );
}

/* FAIXA DE MARCAS (Arthur, 08/dez): no lugar da lista de nomes do topo, as logos das marcas
   que mais aparecem nas ofertas dos grupos, rodando devagar. São só marcas dos produtos que a
   gente divulga; o texto não sugere parceria. Arquivos em public/brand/marcas (SVG oficial
   quando existe, PNG recortado quando não). `r` é largura/altura da logo já recortada: o
   tamanho sai de uma área fixa (logo comprida fica baixa, logo quadrada fica mais alta), assim
   todas pesam parecido na faixa. */
const MARCAS: { nome: string; arquivo: string; r: number }[] = [
  { nome: "Huggies", arquivo: "huggies.svg", r: 4.341 },
  { nome: "Pampers", arquivo: "pampers.svg", r: 1.671 },
  { nome: "Johnson's", arquivo: "johnsons.svg", r: 2.76 },
  { nome: "Mustela", arquivo: "mustela.svg", r: 3.134 },
  { nome: "Fisher-Price", arquivo: "fisher-price.svg", r: 2.594 },
  { nome: "Turma da Mônica", arquivo: "turma-da-monica.svg", r: 2.396 },
  { nome: "Chicco", arquivo: "chicco.svg", r: 1.794 },
  { nome: "Granado", arquivo: "granado.svg", r: 7.671 },
  { nome: "MAM", arquivo: "mam.svg", r: 1 },
  { nome: "Philips Avent", arquivo: "philips-avent.svg", r: 2.143 },
  { nome: "Dove", arquivo: "dove.png", r: 1.415 },
  { nome: "Pom Pom", arquivo: "pompom.png", r: 1.4 },
  { nome: "Babysec", arquivo: "babysec.svg", r: 1.584 },
  { nome: "Galzerano", arquivo: "galzerano.png", r: 3.826 },
  { nome: "NUK", arquivo: "nuk.png", r: 1 },
  { nome: "Natura", arquivo: "natura.png", r: 5.116 },
];
const AREA_LOGO = 1700; // px² de cada logo no celular (o CSS aumenta no desktop)
const ALTURA_MAX = 34;

function FaixaMarcas() {
  const linha = (oculto: boolean) => (
    <ul className="s-marcas__linha" aria-hidden={oculto || undefined}>
      {MARCAS.map((m) => {
        const h = Math.min(ALTURA_MAX, Math.sqrt(AREA_LOGO / m.r));
        const w = h * m.r;
        return (
          <li key={m.arquivo}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/brand/marcas/${m.arquivo}`}
              alt={oculto ? "" : m.nome}
              width={Math.round(w)}
              height={Math.round(h)}
              loading="eager"
              decoding="async"
              draggable={false}
              style={{ "--w": w.toFixed(1), "--h": h.toFixed(1) } as React.CSSProperties}
            />
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="s-marcas">
      <p id="s-marcas-titulo">Achados das marcas que você já conhece</p>
      <div className="s-marcas__faixa" role="group" aria-labelledby="s-marcas-titulo">
        <div className="s-marcas__trilho">
          {linha(false)}
          {linha(true)}
        </div>
      </div>
    </div>
  );
}

/** Letreiro que roda na horizontal: o conteúdo vai duas vezes para emendar sem pulo. */
function Letreiro({ itens }: { itens: string[] }) {
  const linha = (oculto: boolean) => (
    <ul className="s-letreiro__linha" aria-hidden={oculto || undefined}>
      {itens.map((t, i) => (
        <li key={i}>
          {t}
          <span className="s-letreiro__sep" aria-hidden="true">
            ✦
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="s-letreiro">
      <div className="s-letreiro__trilho">
        {linha(false)}
        {linha(true)}
      </div>
    </div>
  );
}

const LETREIRO_A = [
  "+10.000 pessoas nos nossos grupos",
  "8 grupos de ofertas no WhatsApp",
  "+300 achadinhos por semana",
  "Descontos de até 70%",
  "100% links do Mercado Livre",
  "Grátis pra sempre",
];
const LETREIRO_B = ["Fralda", "Enxoval", "Brinquedos", "Cozinha", "Organização", "Casa", "Achadinho do dia", "Menor preço"];

const NUMEROS = [
  { antes: "+", valor: 10000, depois: "", rotulo: "pessoas recebendo nossas ofertas" },
  { antes: "", valor: 8, depois: "", rotulo: "grupos ativos no WhatsApp" },
  { antes: "+", valor: 15000, depois: "", rotulo: "ofertas enviadas" },
  { antes: "até ", valor: 70, depois: "%", rotulo: "de desconto nas ofertas" },
];

const FAQ: [string, string][] = [
  [
    "É grátis mesmo?",
    "Sim, os grupos são gratuitos. Quando você compra pelo nosso link, o Mercado Livre paga uma comissão pra gente. O preço pra você é exatamente o mesmo.",
  ],
  [
    "Eu compro com vocês?",
    "Não. A gente só manda a oferta com o link. A compra é no Mercado Livre, com Compra Garantida: se não chegar ou vier diferente, o dinheiro volta.",
  ],
  [
    "Vou receber muita mensagem?",
    "Não. Só os admins postam e só quando o preço vale a pena. Dá pra silenciar o grupo ou sair quando quiser, sem avisar ninguém.",
  ],
  [
    "Alguém do grupo vê meu número?",
    "Os grupos são só de aviso: ninguém conversa lá, só os admins mandam as ofertas. Ajuste a privacidade do seu WhatsApp como preferir.",
  ],
  [
    "Vão abrir grupo de outros assuntos?",
    "Sim. Cada nicho novo ganha o próprio grupo. Siga o @achadinhos2r no Instagram pra saber quando abrir.",
  ],
];
