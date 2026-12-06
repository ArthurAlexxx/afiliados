"use client";

import * as React from "react";
import Lenis from "lenis";

/**
 * Movimento do site da marca (Arthur, 06/dez: "animações, motions com rolamento da página,
 * rolamento suave com continuidade").
 *
 * 1. Rolagem suave com inércia (Lenis). Ela move a rolagem de verdade da janela, então
 *    âncoras, teclado e leitor de tela seguem funcionando. Os links #ancora deslizam até
 *    a seção descontando o topo fixo.
 * 2. Revelação: cada bloco listado em REVELA entra subindo e aparecendo quando chega na
 *    tela, com atraso em cascata entre irmãos (cartões, perguntas, ofertas).
 * 3. Movimento ligado à rolagem: todo elemento com data-par="velocidade" recebe --p, de
 *    -1 (abaixo da tela) a 1 (acima), a cada quadro; o CSS transforma isso em deslocamento.
 *    Também atualiza --rolou (0 a 1) no .s para a barra de progresso do topo.
 *
 * Quem pede "reduzir movimento" no sistema fica sem nada disso: rolagem nativa, tudo visível.
 */
const REVELA = [
  ".s-faixa__titulo",
  ".s-cardcel",
  ".s-sec__titulo",
  ".s-sec__frase",
  ".s-grupo",
  ".s-achado",
  ".s-nota",
  ".s-valores li",
  ".s-faq__item",
  ".s-insta .s-centro",
  ".s-rodape__caixa",
  ".s-texto > *",
].join(",");

export function MovimentoSite() {
  React.useEffect(() => {
    const raiz = document.querySelector<HTMLElement>(".s");
    if (!raiz || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.documentElement.classList.add("s-js");

    // ---------- revelação ----------
    const alvos = [...raiz.querySelectorAll<HTMLElement>(REVELA)];
    for (const el of alvos) {
      const irmaos = el.parentElement ? [...el.parentElement.children].filter((c) => c.matches(REVELA)) : [];
      el.style.setProperty("--i", String(Math.min(6, Math.max(0, irmaos.indexOf(el)))));
      el.setAttribute("data-rev", "");
    }
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es)
          if (e.isIntersecting) {
            e.target.setAttribute("data-visto", "");
            io.unobserve(e.target);
          }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    alvos.forEach((a) => io.observe(a));

    // ---------- rolagem suave ----------
    const lenis = new Lenis({
      lerp: 0.085,
      wheelMultiplier: 0.95,
      smoothWheel: true,
      anchors: true, // o Lenis já respeita o scroll-padding-top de 76px do html
    });

    // ---------- movimento ligado à rolagem ----------
    const par = [...raiz.querySelectorAll<HTMLElement>("[data-par]")];
    const cabeca = raiz.querySelector<HTMLElement>(".s-head");
    const atualiza = () => {
      const vh = innerHeight;
      for (const el of par) {
        const r = (el.parentElement ?? el).getBoundingClientRect();
        if (r.bottom < -vh * 0.5 || r.top > vh * 1.5) continue;
        const p = Math.max(-1, Math.min(1, (vh / 2 - (r.top + r.height / 2)) / vh));
        el.style.setProperty("--p", p.toFixed(4));
      }
      const max = document.documentElement.scrollHeight - vh;
      raiz.style.setProperty("--rolou", max > 0 ? (scrollY / max).toFixed(4) : "0");
      if (cabeca) cabeca.toggleAttribute("data-rolou", scrollY > 8);
    };

    let id = 0;
    const quadro = (t: number) => {
      lenis.raf(t);
      atualiza();
      id = requestAnimationFrame(quadro);
    };
    id = requestAnimationFrame(quadro);

    return () => {
      cancelAnimationFrame(id);
      lenis.destroy();
      io.disconnect();
      document.documentElement.classList.remove("s-js");
    };
  }, []);

  return <div className="s-progresso" aria-hidden="true" />;
}
