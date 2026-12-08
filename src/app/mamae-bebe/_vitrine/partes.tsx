import Link from "next/link";
import { IconeWhats } from "../../site/partes";
import { GrupoPixel } from "../../grupo/grupo-pixel";
import { GrupoFixo } from "../../grupo/grupo-fixo";
import { getSettings } from "@/lib/settings";
import { nichoDoHost } from "@/lib/nichos";
import { urlDoNicho } from "@/lib/seo";
import { brl, dataBR, type Ponto, type Produto } from "@/lib/vitrine";
import "../bebe.css";
import "./vitrine.css";

/* Peças das páginas indexáveis do Mamãe & Bebê (/ofertas, /ofertas/[categoria], /produto/[slug]).
   Mesma estética da landing (creme, ameixa, rosa, Nunito) e o mesmo botão verde do grupo:
   quem chega pelo Google também é convidada a entrar no grupo. */

export const LOGO = "/brand/achadinhos-2r-mamae-bebe-640.jpg";
export const URL_BEBE = urlDoNicho("mamae-bebe");

/** No subdomínio os caminhos são curtos ("/ofertas"); no painel ficam embaixo de /mamae-bebe. */
export function caminhos(host: string | null) {
  const base = nichoDoHost(host) ? "" : "/mamae-bebe";
  return {
    inicio: base || "/",
    entrar: `${base}/entrar`,
    ofertas: `${base}/ofertas`,
    categoria: (slug: string) => `${base}/ofertas/${slug}`,
    produto: (slug: string) => `${base}/produto/${slug}`,
  };
}
export type Caminhos = ReturnType<typeof caminhos>;

export function Topo({ c }: { c: Caminhos }) {
  return (
    <header className="vt-topo">
      <Link href={c.inicio} className="vt-topo__marca" aria-label="Achadinhos 2R · Mamãe & Bebê, início">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={LOGO} alt="" width={40} height={40} />
        <span>
          Achadinhos 2R <small>Mamãe &amp; Bebê</small>
        </span>
      </Link>
      <Link href={c.ofertas} className="vt-topo__link">
        Ofertas
      </Link>
    </header>
  );
}

export function Botao({ c, children = "Receber as ofertas no WhatsApp", grande = false }: { c: Caminhos; children?: React.ReactNode; grande?: boolean }) {
  return (
    <a className={`mb-btn${grande ? " mb-btn--grande" : ""}`} href={c.entrar} data-lead="" rel="nofollow">
      <IconeWhats />
      <span>{children}</span>
    </a>
  );
}

/** Chamada pro grupo no meio/fim das páginas. `id="entrar"` esconde o botão fixo quando aparece. */
export function ChamadaGrupo({ c, titulo }: { c: Caminhos; titulo?: React.ReactNode }) {
  return (
    <section className="mb-final vt-chamada" id="entrar" aria-label="Entrar no grupo">
      <h2 className="mb-sec__titulo">{titulo ?? <>Quer receber as próximas <span className="mb-marca">no WhatsApp?</span></>}</h2>
      <p className="mb-sec__frase">Todo dia a gente garimpa as promoções de bebê e manda no grupo. Grátis, só os admins postam.</p>
      <Botao c={c} grande />
      <p className="mb-garantia">🔒 Grátis · só os admins postam · sai quando quiser</p>
    </section>
  );
}

export function Moldura({ c, children }: { c: Caminhos; children: React.ReactNode }) {
  const { metaPixelId } = getSettings();
  return (
    <div className="mb vt">
      <GrupoPixel pixelId={metaPixelId} />
      <p className="mb-faixa">💗 Ofertas de bebê de mãe pra mãe 💗</p>
      <Topo c={c} />
      <main className="mb-col vt-col">{children}</main>
      <footer className="mb-rodape">
        <p>
          Participamos do Programa de Afiliados do Mercado Livre: quando você compra pelo nosso link, recebemos uma comissão e o preço pra você é o
          mesmo. Não somos o Mercado Livre. Preço e estoque podem mudar a qualquer momento; o preço mostrado é o de quando a oferta saiu no grupo.
        </p>
        <p>
          <Link href={c.inicio}>Grupo Mamãe &amp; Bebê</Link> · <Link href={c.ofertas}>Todas as ofertas</Link> ·{" "}
          <a href="https://achadinhos2r.com.br/privacidade">Privacidade</a>
        </p>
        <p>© {new Date().getFullYear()} Achadinhos 2R</p>
      </footer>
      <GrupoFixo>
        <Botao c={c} />
      </GrupoFixo>
    </div>
  );
}

export function Trilha({ itens }: { itens: { nome: string; href?: string }[] }) {
  return (
    <nav className="vt-trilha" aria-label="Você está em">
      <ol>
        {itens.map((it, i) => (
          <li key={i}>{it.href ? <Link href={it.href}>{it.nome}</Link> : <span aria-current="page">{it.nome}</span>}</li>
        ))}
      </ol>
    </nav>
  );
}

/** Cartão de produto da grade (categoria, hub e "parecidos"). */
export function Cartao({ p, c, prioridade = false }: { p: Produto; c: Caminhos; prioridade?: boolean }) {
  return (
    <li className="vt-card">
      <Link href={c.produto(p.slug)} className="vt-card__link">
        <span className="vt-card__foto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.foto!} alt={p.curto} width={300} height={300} loading={prioridade ? "eager" : "lazy"} decoding="async" />
          {p.pct ? <span className="vt-card__pct">−{p.pct}%</span> : null}
        </span>
        <span className="vt-card__nome">{p.curto}</span>
        <span className="vt-card__preco">
          {p.de ? <s>{brl(p.de)}</s> : null}
          <b>{brl(p.por)}</b>
        </span>
        <span className="vt-card__quando">saiu {dataBR(p.quando)}</span>
      </Link>
    </li>
  );
}

/** Histórico de preço em SVG puro (sai no HTML, o Google lê; sem JavaScript). */
export function Grafico({ pontos }: { pontos: Ponto[] }) {
  if (pontos.length < 2) return null;
  const W = 320;
  const H = 120;
  const P = 10;
  const vs = pontos.map((p) => p.por);
  const min = Math.min(...vs);
  const max = Math.max(...vs);
  const faixa = max - min || 1;
  const x = (i: number) => P + (i * (W - 2 * P)) / (pontos.length - 1);
  const y = (v: number) => H - P - ((v - min) / faixa) * (H - 2 * P);
  const linha = pontos.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.por).toFixed(1)}`).join(" ");
  const area = `${linha} L${x(pontos.length - 1).toFixed(1)},${H} L${x(0).toFixed(1)},${H} Z`;
  const iMin = vs.indexOf(min);
  return (
    <figure className="vt-grafico">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Preço entre ${brl(min)} e ${brl(max)} nas vezes em que saiu no grupo`}>
        <path d={area} className="vt-grafico__area" />
        <path d={linha} className="vt-grafico__linha" />
        {pontos.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.por)} r={i === iMin ? 5 : 3} className={i === iMin ? "vt-grafico__min" : "vt-grafico__ponto"} />
        ))}
      </svg>
      <figcaption>
        <span>{dataBR(pontos[0].dia + "T15:00:00Z")}</span>
        <span>{dataBR(pontos[pontos.length - 1].dia + "T15:00:00Z")}</span>
      </figcaption>
    </figure>
  );
}
