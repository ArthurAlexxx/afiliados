"use client";

import * as React from "react";

/**
 * Carrossel das ofertas. No celular é a rolagem lateral nativa (dedo, com snap).
 * No computador (Arthur, 06/dez: "grab nos carousel em pc"): arrasta com o mouse, com
 * cursor de mãozinha, solta com inércia e depois encaixa no cartão; setas ‹ › ao lado do
 * título. Um arrasto não abre o link/imagem embaixo do cursor.
 */
export function Carrossel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = React.useRef<HTMLUListElement>(null);
  const [pos, setPos] = React.useState<"ini" | "meio" | "fim" | "sem">("ini");

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const borda = () => {
      const max = el.scrollWidth - el.clientWidth;
      setPos(max <= 4 ? "sem" : el.scrollLeft <= 4 ? "ini" : el.scrollLeft >= max - 4 ? "fim" : "meio");
    };
    borda();
    el.addEventListener("scroll", borda, { passive: true });
    addEventListener("resize", borda);

    let ativo = false;
    let moveu = false;
    let x0 = 0;
    let s0 = 0;
    let ultX = 0;
    let ultT = 0;
    let vel = 0;
    let anim = 0;

    const solta = () => {
      el.removeAttribute("data-arrastando");
      // inércia: desacelera e, quando quase parar, devolve o snap para encaixar no cartão
      const passo = () => {
        vel *= 0.94;
        el.scrollLeft -= vel;
        if (Math.abs(vel) > 0.4) anim = requestAnimationFrame(passo);
        else el.style.scrollSnapType = "";
      };
      anim = requestAnimationFrame(passo);
    };

    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      cancelAnimationFrame(anim);
      ativo = true;
      moveu = false;
      x0 = ultX = e.clientX;
      s0 = el.scrollLeft;
      ultT = performance.now();
      vel = 0;
    };
    const move = (e: PointerEvent) => {
      if (!ativo) return;
      const dx = e.clientX - x0;
      if (!moveu && Math.abs(dx) > 4) {
        moveu = true;
        el.setAttribute("data-arrastando", "");
        el.style.scrollSnapType = "none";
        el.setPointerCapture(e.pointerId);
      }
      if (!moveu) return;
      el.scrollLeft = s0 - dx;
      const t = performance.now();
      const dt = Math.max(1, t - ultT);
      vel = ((e.clientX - ultX) / dt) * 16;
      ultX = e.clientX;
      ultT = t;
    };
    const up = (e: PointerEvent) => {
      if (!ativo) return;
      ativo = false;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      if (moveu) solta();
    };
    // depois de arrastar, o clique que vem no mouseup não conta
    const clique = (e: MouseEvent) => {
      if (moveu) {
        e.preventDefault();
        e.stopPropagation();
        moveu = false;
      }
    };
    const semFantasma = (e: DragEvent) => e.preventDefault();

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("click", clique, true);
    el.addEventListener("dragstart", semFantasma);
    return () => {
      cancelAnimationFrame(anim);
      el.removeEventListener("scroll", borda);
      removeEventListener("resize", borda);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("click", clique, true);
      el.removeEventListener("dragstart", semFantasma);
    };
  }, []);

  const anda = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>(":scope > li");
    const passo = card ? card.offsetWidth + 12 : el.clientWidth * 0.8;
    el.scrollBy({ left: dir * passo * Math.max(1, Math.floor(el.clientWidth / passo) - 1), behavior: "smooth" });
  };

  return (
    <div className="s-car" data-pos={pos}>
      <div className="s-car__setas">
        <button type="button" className="s-car__seta" aria-label="Ofertas anteriores" onClick={() => anda(-1)} disabled={pos === "ini" || pos === "sem"}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <button type="button" className="s-car__seta" aria-label="Próximas ofertas" onClick={() => anda(1)} disabled={pos === "fim" || pos === "sem"}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      <ul ref={ref} className={className}>
        {children}
      </ul>
    </div>
  );
}
