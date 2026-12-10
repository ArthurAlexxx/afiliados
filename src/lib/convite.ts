/**
 * Saída do botão "Entrar no grupo" das landings (/entrar): leva do clique ao convite do grupo
 * dentro do app do WhatsApp, com o menor número de toques.
 *
 * Por que não um 302 direto pro chat.whatsapp.com (10/dez, funil: 19 cliques, 5 entradas):
 * o anúncio abre a landing no navegador interno do Instagram/Facebook, e ali o link https do
 * convite não abre o app (o "link universal" só dispara fora desses navegadores). A pessoa cai
 * na página web do WhatsApp, com outro botão e às vezes o "baixe o WhatsApp", e desiste.
 *
 * Então, no celular, a resposta é uma página mínima que abre o app direto no convite:
 * - Android: intent:// com o pacote do WhatsApp (abre a tela "Entrar no grupo" do app; sem o
 *   app, o próprio Android cai no link https);
 * - iPhone: whatsapp://chat?code=… (o iOS pergunta "Abrir no WhatsApp?").
 * A página mostra o passo ("toque em Entrar no grupo") e um botão, para quando o navegador
 * interno só deixa abrir app com um toque. No computador segue o 302 de sempre.
 */

export type Aparelho = "android" | "ios" | "desktop";
export type AppOrigem = "instagram" | "facebook" | null;

export function lerAparelho(ua: string | null): { aparelho: Aparelho; app: AppOrigem } {
  const u = ua || "";
  const aparelho: Aparelho = /android/i.test(u) ? "android" : /iphone|ipad|ipod/i.test(u) ? "ios" : "desktop";
  const app: AppOrigem = /instagram/i.test(u) ? "instagram" : /FBAN|FBAV|FB_IAB|FBIOS/i.test(u) ? "facebook" : null;
  return { aparelho, app };
}

/** "android-instagram", "ios", "desktop"… (vai junto do clique/visita no lp_events). */
export function rotuloAparelho(ua: string | null): string {
  const { aparelho, app } = lerAparelho(ua);
  return app ? `${aparelho}-${app}` : aparelho;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function abrirConvite(req: Request, url: string): Response {
  const code = url.match(/^https:\/\/chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9]{10,40})/)?.[1];
  const { aparelho } = lerAparelho(req.headers.get("user-agent"));
  if (!code || aparelho === "desktop") {
    return new Response(null, { status: 302, headers: { location: url, "cache-control": "no-store" } });
  }
  const web = `https://chat.whatsapp.com/${code}`;
  const app =
    aparelho === "android"
      ? `intent://chat.whatsapp.com/${code}#Intent;scheme=https;package=com.whatsapp;S.browser_fallback_url=${encodeURIComponent(web)};end`
      : `whatsapp://chat?code=${code}`;

  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex"><meta name="theme-color" content="#25a85a">
<title>Abrindo o WhatsApp…</title>
<style>
*{box-sizing:border-box;margin:0}
html,body{height:100%}
body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px 22px calc(24px + env(safe-area-inset-bottom));
font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#fff6ec;color:#4a2340;text-align:center}
.ico{width:64px;height:64px;border-radius:50%;background:#25d366;display:grid;place-items:center;animation:p 1.4s ease-in-out infinite}
.ico svg{width:36px;height:36px;fill:#fff}
h1{font-size:1.35rem;font-weight:800;line-height:1.25}
.passo{background:#fff;border:2px dashed #25a85a;border-radius:16px;padding:12px 14px;font-size:1rem;font-weight:700;max-width:340px}
.passo b{color:#1b8a47;white-space:nowrap}
a.btn{display:flex;align-items:center;justify-content:center;width:100%;max-width:340px;min-height:58px;border-radius:16px;
background:#21b35c;color:#fff;font-size:1.1rem;font-weight:800;text-decoration:none;box-shadow:0 4px 0 #0e6b35}
a.alt{font-size:.85rem;color:#7a5a70;font-weight:600}
@keyframes p{50%{transform:scale(1.08)}}
@media (prefers-reduced-motion:reduce){.ico{animation:none}}
</style></head><body>
<div class="ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm4.5 12.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.3Z"/></svg></div>
<h1>Abrindo o grupo no WhatsApp…</h1>
<p class="passo">No WhatsApp, toque em <b>Entrar no grupo</b> ✅</p>
<a class="btn" href="${esc(app)}">Abrir o WhatsApp</a>
<a class="alt" href="${esc(web)}">Não abriu? Toque aqui</a>
<script>
(function(){var app=${JSON.stringify(app)};
try{location.href=app}catch(e){}
})();
</script>
</body></html>`;
  return new Response(html, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" },
  });
}
