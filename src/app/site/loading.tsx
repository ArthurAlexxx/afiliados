import "./site.css";

/** Skeleton com a forma da página carregada: topo com título e celular, faixa escura e cartões. */
export default function Carregando() {
  return (
    <div className="s" aria-busy="true" aria-label="Carregando">
      <header className="s-head">
        <div className="s-wrap s-head__in">
          <span className="s-sk s-sk--logo" />
          <span className="s-sk s-sk--btn-peq" />
        </div>
      </header>
      <section className="s-hero">
        <div className="s-wrap s-hero__in">
          <div className="s-hero__texto">
            <span className="s-sk s-sk--h1" />
            <span className="s-sk s-sk--h1" />
            <span className="s-sk s-sk--h1 s-sk--curto" />
            <span className="s-sk s-sk--linha" />
            <span className="s-sk s-sk--linha" />
            <span className="s-sk s-sk--linha s-sk--curto" />
            <span className="s-sk s-sk--btn" />
          </div>
          <div className="s-hero__cel">
            <span className="s-sk s-sk--cel" />
          </div>
        </div>
      </section>
      <section className="s-faixa">
        <div className="s-faixa__fundo">
          <div className="s-wrap">
            <span className="s-sk s-sk--h2 s-sk--escuro" />
          </div>
        </div>
      </section>
    </div>
  );
}
