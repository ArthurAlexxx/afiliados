import "./bebe.css";

/** Skeleton com a mesma forma e posição da página carregada (cartão do topo, vitrine, passos). */
export default function Carregando() {
  return (
    <div className="mb" aria-busy="true" aria-label="Carregando">
      <p className="mb-faixa">💗 Ofertas de bebê de mãe pra mãe 💗</p>
      <div className="mb-col">
        <section className="mb-hero">
          <span className="mb-sk mb-sk--logo" />
          <span className="mb-sk mb-sk--chip" />
          <span className="mb-sk mb-sk--titulo" />
          <span className="mb-sk mb-sk--titulo mb-sk--curto" />
          <span className="mb-sk mb-sk--linha" />
          <span className="mb-sk mb-sk--linha mb-sk--curto" />
          <span className="mb-sk mb-sk--tags" />
          <span className="mb-sk mb-sk--btn" />
          <span className="mb-sk mb-sk--linha mb-sk--curto" />
        </section>
        <section className="mb-sec">
          <span className="mb-sk mb-sk--h2" />
          <span className="mb-sk mb-sk--linha mb-sk--curto" />
          <div className="mb-vitrine">
            {[0, 1].map((i) => (
              <div className="mb-vitrine__item" key={i}>
                <span className="mb-sk mb-sk--meta" />
                <span className="mb-sk mb-sk--balao" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
