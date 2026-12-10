import { NextResponse, type NextRequest } from "next/server";
import { isValidSession, SESSION_COOKIE } from "@/lib/auth";
import { ehSite, nichoDoHost } from "@/lib/nichos";

// Rotas públicas: login e o webhook (protegido pelo WEBHOOK_TOKEN).
const PUBLIC = ["/robots.txt", "/sitemap.xml", "/manifest.webmanifest", "/sw.js", "/icons/", "/lp/", "/login", "/api/auth/login", "/api/webhook", "/api/health", "/api/mv-ponte", "/api/fragram", "/api/instagram/media/", "/api/cenas/", "/brand/"];

// Landing page do anúncio: /grupo e o que mora embaixo dela (/grupo/entrar, /grupo/foto/123); /masculino/entrar é o link da DM dos Reels masculinos.
// Comparação exata, não startsWith("/grupo"): isso abriria também /grupos, que é do painel.
const isLanding = (p: string) =>
  p === "/grupo" || p.startsWith("/grupo/") || p === "/mamae-bebe" || p.startsWith("/mamae-bebe/") || p === "/masculino/entrar" || p === "/site" || p === "/privacidade";

// No subdomínio de um nicho (ex.: mamaebebe.achadinhos2r.com.br) só existe a landing dele:
// "/" é a página, "/entrar" é o botão. Fotos, fontes e logos passam; o resto volta pra "/".
const LP_ARQUIVOS = ["/robots.txt", "/sitemap.xml", "/grupo/foto/", "/grupo/visita", "/lp/", "/brand/", "/icons/", "/favicon.ico", "/icon.png", "/_next/"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const host = req.headers.get("host");
  // Raiz do domínio da marca (achadinhos2r.com.br): só o site institucional e a privacidade.
  if (ehSite(host)) {
    if (pathname === "/") {
      const url = req.nextUrl.clone();
      url.pathname = "/site";
      return NextResponse.rewrite(url);
    }
    if (pathname === "/privacidade" || LP_ARQUIVOS.some((p) => pathname.startsWith(p))) return NextResponse.next();
    const url = req.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }
  const nicho = nichoDoHost(host);
  if (nicho) {
    const base = `/${nicho.slug}`;
    // "/" é a landing; "/entrar" o botão; "/ofertas" e "/produto/..." a vitrine indexável (SEO)
    if (pathname === "/" || pathname === "/entrar" || pathname === "/ofertas" || pathname.startsWith("/ofertas/") || pathname.startsWith("/produto/")) {
      const url = req.nextUrl.clone();
      url.pathname = pathname === "/" ? base : `${base}${pathname}`;
      return NextResponse.rewrite(url);
    }
    if (pathname === base || pathname.startsWith(`${base}/`) || LP_ARQUIVOS.some((p) => pathname.startsWith(p))) return NextResponse.next();
    const url = req.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }
  if (isLanding(pathname) || PUBLIC.some((p) => pathname.startsWith(p))) return NextResponse.next();
  // agente de vídeos do Instagram (sessão na nuvem): a pauta e o envio de vídeos; só leitura (GET) da grade, dos resultados e dos Reels de referência
  const agent = process.env.IG_AGENT_TOKEN;
  if (agent && agent.length >= 24 && (pathname === "/api/instagram/plan" || pathname === "/api/instagram/videos" || (req.method === "GET" && (pathname === "/api/grade" || pathname === "/api/instagram/insights" || pathname === "/api/ads/insights" || pathname === "/api/analise-grupo" || pathname.startsWith("/api/instagram/referencias")))) && req.headers.get("authorization") === `Bearer ${agent}`)
    return NextResponse.next();
  // scripts nossos (mineração, importações): token próprio no cabeçalho, só quando configurado
  const api = process.env.PANEL_API_TOKEN;
  if (api && api.length >= 24 && pathname.startsWith("/api/") && req.headers.get("authorization") === `Bearer ${api}`) return NextResponse.next();
  const ok = await isValidSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (ok) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  // volta para a página que a pessoa tentou abrir depois de entrar
  url.search = pathname === "/" ? "" : `?de=${encodeURIComponent(pathname + req.nextUrl.search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
