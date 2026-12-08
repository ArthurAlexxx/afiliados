/* Service worker do app no celular (PWA).
 * Guarda só o que não muda: os arquivos do Next com hash no nome (/_next/static) e as fontes;
 * ícones, logos e o CSS das fontes saem do cache e se atualizam por trás.
 * Páginas e /api SEMPRE vêm ao vivo do servidor (nada de dado velho nem de sessão guardada);
 * sem internet, a navegação mostra a página "Sem internet" em vez da tela de erro do navegador.
 * Ao mudar a lógica do cache, suba a VERSAO: o activate apaga os caches antigos. */
const VERSAO = "v2";
const ESTATICO = `estatico-${VERSAO}`;
const PRECACHE = ["/icons/icon-192.png", "/brand/2r-tag.png"];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(ESTATICO).then((c) => c.addAll(PRECACHE)).catch(() => undefined));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      const nomes = await caches.keys();
      await Promise.all(nomes.filter((n) => n !== ESTATICO).map((n) => caches.delete(n)));
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => undefined);
      await self.clients.claim();
    })(),
  );
});

const OFFLINE = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#eef1ef"><title>Sem internet · Achadinhos 2R</title>
<body style="margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#eef1ef;color:#121a16;font-family:Inter,system-ui,-apple-system,sans-serif;text-align:center;padding:24px env(safe-area-inset-right) calc(24px + env(safe-area-inset-bottom)) env(safe-area-inset-left);box-sizing:border-box">
<div style="background:#fff;border-radius:28px;padding:32px 24px;max-width:340px;width:100%;box-sizing:border-box">
<img src="/brand/2r-tag.png" alt="" style="height:44px;width:auto">
<p style="font-weight:700;font-size:18px;margin:20px 0 6px">Sem internet</p>
<p style="font-size:14px;color:#737d78;margin:0 0 20px;line-height:1.45">O painel precisa de conexão para mostrar os dados ao vivo. Assim que a internet voltar, toque em tentar de novo.</p>
<button onclick="location.reload()" style="width:100%;padding:12px 18px;border-radius:999px;border:0;background:#17804a;color:#fff;font-weight:600;font-size:15px">Tentar de novo</button>
</div></body></html>`;

/** Arquivos que nunca mudam no mesmo endereço: pode servir do cache direto. */
function imutavel(url) {
  if (url.origin === self.location.origin) return url.pathname.startsWith("/_next/static/");
  return url.hostname === "fonts.gstatic.com";
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (req.mode === "navigate") {
    e.respondWith(
      (async () => {
        try {
          return (await e.preloadResponse) || (await fetch(req));
        } catch {
          return new Response(OFFLINE, { headers: { "content-type": "text/html; charset=utf-8" } });
        }
      })(),
    );
    return;
  }

  if (imutavel(url)) {
    e.respondWith(
      caches.open(ESTATICO).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok || res.type === "opaque") c.put(req, res.clone()).catch(() => undefined);
        return res;
      }),
    );
    return;
  }

  // ícones, logos e o CSS das fontes do Google: usa o guardado e atualiza por trás
  if (url.hostname === "fonts.googleapis.com" || (url.origin === self.location.origin && (url.pathname.startsWith("/icons/") || url.pathname.startsWith("/brand/")))) {
    e.respondWith(
      caches.open(ESTATICO).then(async (c) => {
        const hit = await c.match(req);
        const rede = fetch(req)
          .then((res) => {
            if (res.ok) c.put(req, res.clone()).catch(() => undefined);
            return res;
          })
          .catch(() => hit);
        return hit || rede;
      }),
    );
  }
  // o resto (/api, páginas, imagens dinâmicas) segue direto para a rede
});

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { title: "Afiliados", body: e.data ? e.data.text() : "" };
  }
  e.waitUntil(
    self.registration.showNotification(d.title || "Afiliados", {
      body: d.body || "",
      icon: d.image || "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: d.tag,
      renotify: Boolean(d.tag),
      data: { url: d.url || "/fila" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/fila";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) if ("focus" in c) return c.navigate(url).then((w) => (w || c).focus());
      return self.clients.openWindow(url);
    }),
  );
});
