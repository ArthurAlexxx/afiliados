"use client";

import * as React from "react";

/** Navegação do topo: links + botão no computador; no celular, botão + menu que abre embaixo. */
export function MenuSite({ instagram, entrar, inicio = "" }: { instagram: string; entrar: string; inicio?: string }) {
  const [aberto, setAberto] = React.useState(false);
  const fechar = () => setAberto(false);
  React.useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [aberto]);
  const links = (
    <>
      <a href={`${inicio}#grupos`} onClick={fechar}>Grupos</a>
      <a href={`${inicio}#como`} onClick={fechar}>Como funciona</a>
      <a href={`${inicio}#quem-somos`} onClick={fechar}>Quem somos</a>
      <a href={instagram} target="_blank" rel="noopener" onClick={fechar}>Instagram</a>
    </>
  );
  return (
    <>
      <nav className="s-nav" aria-label="Principal">{links}</nav>
      <div className="s-head__acoes">
        <a className="s-btn s-btn--prim s-btn--peq" href={entrar}>
          Entrar no grupo
        </a>
        <button
          type="button"
          className="s-burger"
          aria-label={aberto ? "Fechar menu" : "Abrir menu"}
          aria-expanded={aberto}
          aria-controls="s-menu"
          onClick={() => setAberto((v) => !v)}
          data-aberto={aberto ? "" : undefined}
        >
          <span />
          <span />
        </button>
      </div>
      <nav id="s-menu" className="s-menu" aria-label="Menu" data-aberto={aberto ? "" : undefined} inert={!aberto}>
        {links}
        <a className="s-menu__cta" href={entrar} onClick={fechar}>
          Entrar no grupo
        </a>
      </nav>
    </>
  );
}
