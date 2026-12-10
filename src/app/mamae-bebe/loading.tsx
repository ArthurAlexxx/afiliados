import "./bebe.css";
import "./landing.css";

/** Skeleton com a mesma forma e posição da landing de uma tela (marca, promessa, 3 ofertas, botão). */
export default function Carregando() {
  return (
    <div className="mb um" aria-busy="true" aria-label="Carregando">
      <div className="um-marca">
        <span className="um-sk um-sk--logo" />
        <div>
          <span className="um-sk um-sk--nome" />
          <span className="um-sk um-sk--sub" />
        </div>
      </div>
      <div>
        <span className="um-sk um-sk--titulo" />
        <span className="um-sk um-sk--titulo" />
        <span className="um-sk um-sk--linha" />
        <span className="um-sk um-sk--linha um-sk--curto" />
      </div>
      <div className="um-prova">
        <span className="um-sk um-sk--h2" />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "0.5rem" }}>
          {[0, 1, 2].map((i) => (
            <span className="um-sk um-sk--card" key={i} />
          ))}
        </div>
      </div>
      <div>
        <span className="um-sk um-sk--meio" />
        <span className="um-sk um-sk--btn" />
        <span className="um-sk um-sk--meio" style={{ marginTop: "0.6rem", marginBottom: 0 }} />
        <span className="um-sk um-sk--meio" style={{ marginTop: "0.35rem", marginBottom: 0 }} />
      </div>
    </div>
  );
}
