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
  ".s-numeros li",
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

    // ---------- contagem dos números (sobe de 0 até o valor quando aparece) ----------
    const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");
    const contadores = [...raiz.querySelectorAll<HTMLElement>("[data-conta]")];
    contadores.forEach((c) => (c.textContent = "0"));
    const ioConta = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          if (!e.isIntersecting) continue;
          ioConta.unobserve(e.target);
          const el = e.target as HTMLElement;
          const fim = Number(el.dataset.conta) || 0;
          const t0 = performance.now();
          const dur = 1600;
          const passo = (t: number) => {
            const k = Math.min(1, (t - t0) / dur);
            el.textContent = fmt(fim * (1 - Math.pow(1 - k, 4)));
            if (k < 1) requestAnimationFrame(passo);
          };
          requestAnimationFrame(passo);
        }
      },
      { threshold: 0.6 },
    );
    contadores.forEach((c) => ioConta.observe(c));

    // ---------- rolagem suave ----------
    const lenis = new Lenis({
      lerp: 0.12,
      wheelMultiplier: 0.95,
      smoothWheel: true,
      anchors: true, // o Lenis já respeita o scroll-padding-top de 76px do html
    });

    // ---------- movimento ligado à rolagem ----------
    // Sem ler layout a cada quadro (isso travava a rolagem): a posição de cada bloco é medida
    // uma vez (e de novo ao redimensionar) e o quadro só faz conta com o scrollY. Só escreve
    // --p quando muda, e a barra de progresso recebe a variável nela mesma (na raiz, ela
    // recalculava o estilo da página inteira a cada quadro).
    const par = [...raiz.querySelectorAll<HTMLElement>("[data-par]")].map((el) => ({ el, meio: 0, ult: NaN }));
    const cabeca = raiz.querySelector<HTMLElement>(".s-head");
    const barra = raiz.querySelector<HTMLElement>(".s-progresso");
    let vh = innerHeight;
    let max = 1;
    const mede = () => {
      vh = innerHeight;
      max = Math.max(1, document.documentElement.scrollHeight - vh);
      const y = scrollY;
      for (const it of par) {
        const r = (it.el.parentElement ?? it.el).getBoundingClientRect();
        it.meio = r.top + y + r.height / 2;
      }
    };
    mede();
    const ro = new ResizeObserver(() => mede());
    ro.observe(document.body);
    addEventListener("load", mede);

    let ultY = -1;
    let rolou = false;
    const atualiza = (y: number) => {
      if (y === ultY) return;
      ultY = y;
      for (const it of par) {
        const p = Math.round(Math.max(-1, Math.min(1, (y + vh / 2 - it.meio) / vh)) * 1000) / 1000;
        if (p !== it.ult) {
          it.ult = p;
          it.el.style.setProperty("--p", String(p));
        }
      }
      barra?.style.setProperty("--rolou", (y / max).toFixed(4));
      const r = y > 8;
      if (r !== rolou && cabeca) {
        rolou = r;
        cabeca.toggleAttribute("data-rolou", r);
      }
    };

    let id = 0;
    const quadro = (t: number) => {
      lenis.raf(t);
      atualiza(lenis.animatedScroll);
      id = requestAnimationFrame(quadro);
    };
    id = requestAnimationFrame(quadro);

    return () => {
      cancelAnimationFrame(id);
      ro.disconnect();
      removeEventListener("load", mede);
      lenis.destroy();
      io.disconnect();
      ioConta.disconnect();
      document.documentElement.classList.remove("s-js");
    };
  }, []);

  return <div className="s-progresso" aria-hidden="true" />;
}
