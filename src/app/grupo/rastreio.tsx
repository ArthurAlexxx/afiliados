"use client";

import Script from "next/script";
import * as React from "react";

/** Eventos do clique no botão (os mesmos que a CAPI manda em lib/capi.ts). */
const EVENTOS_CLIQUE = ["Lead", "CompleteRegistration"] as const;

type Fbq = ((...a: unknown[]) => void) & { callMethod?: unknown; queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown };

/** De onde a pessoa veio: anúncio do Meta, Google, busca orgânica ou direto. */
function origem(): { src: string; campaign: string | null } {
  const q = new URLSearchParams(location.search);
  const utm = (q.get("utm_source") || "").toLowerCase();
  const ref = document.referrer.toLowerCase();
  const campaign = q.get("utm_campaign");
  if (q.has("fbclid") || /^(fb|facebook|ig|instagram|meta)/.test(utm) || /facebook\.com|instagram\.com|fb\.com/.test(ref)) return { src: "meta", campaign };
  if (q.has("gclid") || utm.startsWith("google")) return { src: "google", campaign };
  if (/google\.|bing\.|duckduckgo\.|yahoo\./.test(ref)) return { src: "busca", campaign };
  if (utm || (ref && !ref.includes(location.host))) return { src: "outro", campaign };
  return { src: "direto", campaign };
}

/**
 * Rastreio da landing page:
 * - visita no painel (beacon em /grupo/visita): conta visitas e visitantes por origem, para o funil anúncio → landing → grupo;
 * - a origem fica num cookie de 1 dia, e o botão "entrar" (/entrar) grava o clique com a mesma origem;
 * - pixel do Meta (sem ID configurado, não carrega): PageView ao abrir e, em todo clique num `[data-lead]`,
 *   Lead (campanhas de Cadastro) e Concluir inscrição / CompleteRegistration (campanhas de Vendas), como manda o curso.
 */
export function Rastreio({ pixelId, nicho }: { pixelId: string; nicho: "bebe" | "perfume" }) {
  React.useEffect(() => {
    let vid = localStorage.getItem("lp_vid");
    if (!vid) {
      vid = Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem("lp_vid", vid);
    }
    // a origem da primeira página da visita vale para os cliques seguintes (navegar na vitrine não vira "direto")
    const ja = document.cookie.match(/(?:^|; )lp_src=([^;]*)/)?.[1];
    const o = ja ? (JSON.parse(decodeURIComponent(ja)) as { src: string; campaign: string | null }) : origem();
    document.cookie = `lp_src=${encodeURIComponent(JSON.stringify(o))}; path=/; max-age=86400; samesite=lax`;
    document.cookie = `lp_vid=${vid}; path=/; max-age=31536000; samesite=lax`;
    const body = JSON.stringify({ nicho, page: location.pathname, src: o.src, campaign: o.campaign, visitor: vid });
    const envia = () => {
      if (!navigator.sendBeacon?.("/grupo/visita", new Blob([body], { type: "application/json" })))
        fetch("/grupo/visita", { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => {});
    };
    // O Instagram pré-carrega a landing em segundo plano quando mostra o anúncio: só conta a visita
    // quando a página aparece de verdade na tela (sem isso as visitas saíam quase 3x o "ver página" da Meta).
    if (document.visibilityState === "visible") return envia();
    const aoVer = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", aoVer);
      envia();
    };
    document.addEventListener("visibilitychange", aoVer);
    return () => document.removeEventListener("visibilitychange", aoVer);
  }, [nicho]);

  React.useEffect(() => {
    if (!pixelId) return;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("[data-lead]");
      const fbq = (window as unknown as { fbq?: Fbq }).fbq;
      if (!a) return;
      // mesmo eventID no pixel e na CAPI (o /entrar lê o eid da URL): a Meta conta cada evento uma vez só
      const eid = crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36);
      const href = a.getAttribute("href");
      if (href) {
        const u = new URL(href, location.href);
        u.searchParams.set("eid", eid);
        const fbclid = new URLSearchParams(location.search).get("fbclid");
        if (fbclid) u.searchParams.set("fbclid", fbclid);
        a.setAttribute("href", u.pathname + u.search + u.hash);
      }
      if (fbq) for (const ev of EVENTOS_CLIQUE) fbq("track", ev, { content_name: "grupo-whatsapp" }, { eventID: eid });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [pixelId]);

  if (!/^\d{5,20}$/.test(pixelId)) return null;
  return (
    <Script id="meta-pixel" strategy="afterInteractive">
      {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixelId}');fbq('track','PageView');`}
    </Script>
  );
}
