/* Pedaços do site da marca usados na página inicial e na de privacidade. */

export const INSTAGRAM = "https://www.instagram.com/achadinhos2r/";

export function LogoSite({ claro = false }: { claro?: boolean }) {
  return (
    <span className={`s-logo${claro ? " s-logo--claro" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="s-logo__tag" src="/brand/2r-tag.png" alt="" width={1138} height={570} />
      <span className="s-logo__nome">Achadinhos 2R</span>
    </span>
  );
}

export function IconeInsta() {
  return (
    <svg className="s-ico" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="17.3" cy="6.7" r="1.2" fill="currentColor" />
    </svg>
  );
}

export function IconeWhats() {
  return (
    <svg className="s-ico" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.3Z"
      />
    </svg>
  );
}

/** Rodapé claro em caixa arredondada (como o da referência). `inicio` = caminho da home ("" na própria home). */
export function RodapeSite({ inicio = "", bebe }: { inicio?: string; bebe?: string }) {
  return (
    <footer className="s-rodape">
      <div className="s-wrap">
        <div className="s-rodape__caixa">
          <div className="s-rodape__marca">
            <LogoSite />
            <p>Os melhores achadinhos da internet, todo dia no seu WhatsApp.</p>
            <a className="s-btn s-btn--prim s-btn--peq" href={INSTAGRAM} target="_blank" rel="noopener">
              <IconeInsta />
              Seguir no Instagram
            </a>
          </div>
          <nav className="s-rodape__cols" aria-label="Links do rodapé">
            <div>
              <h3>Grupos</h3>
              <a href={bebe ?? `${inicio}#grupos`}>Mamãe & Bebê</a>
              <a href={`${inicio}#grupos`}>Casa (em breve)</a>
            </div>
            <div>
              <h3>Achadinhos 2R</h3>
              <a href={`${inicio}#quem-somos`}>Quem somos</a>
              <a href={`${inicio}#como`}>Como funciona</a>
              <a href={INSTAGRAM} target="_blank" rel="noopener">
                Instagram
              </a>
            </div>
            <div>
              <h3>Ajuda</h3>
              <a href={`${inicio}#duvidas`}>Dúvidas</a>
              <a href="/privacidade">Privacidade</a>
              {/* vitrine indexável (SEO): na coluna que tinha 2 links, então o rodapé não muda de altura */}
              <a href={`${bebe ?? "https://mamaebebe.achadinhos2r.com.br"}/ofertas`}>Ofertas de bebê</a>
            </div>
          </nav>
        </div>
        <p className="s-rodape__aviso">
          Participamos do Programa de Afiliados do Mercado Livre: quando você compra pelo nosso link, recebemos uma comissão e o
          preço pra você é o mesmo. Não somos o Mercado Livre. Preço e estoque podem mudar a qualquer momento.
        </p>
        <p className="s-rodape__copy">© {new Date().getFullYear()} Achadinhos 2R</p>
      </div>
    </footer>
  );
}
