import "../bebe.css";
import "./vitrine.css";

/** Skeleton das páginas da vitrine: mesmo topo, título e grade (ou foto do produto) no lugar certo. */
export function Esqueleto({ produto = false }: { produto?: boolean }) {
  return (
    <div className="mb vt" aria-busy="true" aria-label="Carregando">
      <p className="mb-faixa">💗 Ofertas de bebê de mãe pra mãe 💗</p>
      <div className="vt-topo">
        <span className="vt-sk" style={{ width: 160, height: 40 }} />
        <span className="vt-sk" style={{ width: 76, height: 34, borderRadius: 999 }} />
      </div>
      <div className="mb-col vt-col">
        <span className="vt-sk vt-sk--linha vt-sk--curto" />
        {produto ? (
          <>
            <span className="vt-sk vt-sk--foto" />
            <span className="vt-sk vt-sk--h1" />
            <span className="vt-sk vt-sk--linha" />
            <span className="vt-sk" style={{ height: 52 }} />
          </>
        ) : (
          <>
            <span className="vt-sk vt-sk--h1" />
            <span className="vt-sk vt-sk--linha" />
            <span className="vt-sk vt-sk--linha vt-sk--curto" />
            <div className="vt-grade">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <span key={i} className="vt-sk vt-sk--card" />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
