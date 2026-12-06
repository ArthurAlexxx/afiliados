import { NextResponse, type NextRequest } from "next/server";
import { isValidSession, SESSION_COOKIE } from "@/lib/auth";

// Rotas públicas: login e o webhook (protegido pelo WEBHOOK_TOKEN).
const PUBLIC = ["/manifest.webmanifest", "/sw.js", "/icons/", "/lp/", "/login", "/api/auth/login", "/api/webhook", "/api/health", "/api/fragram", "/api/instagram/media/"];

// Landing page do anúncio: /grupo e o que mora embaixo dela (/grupo/entrar, /grupo/foto/123).
// Comparação exata, não startsWith("/grupo"): isso abriria também /grupos, que é do painel.
const isLanding = (p: string) => p === "/grupo" || p.startsWith("/grupo/");

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (isLanding(pathname) || PUBLIC.some((p) => pathname.startsWith(p))) return NextResponse.next();
  // agente diário do Instagram (sessão na nuvem): só a pauta e o envio de vídeos, com o token próprio
  const agent = process.env.IG_AGENT_TOKEN;
  if (agent && agent.length >= 24 && (pathname === "/api/instagram/plan" || pathname === "/api/instagram/videos") && req.headers.get("authorization") === `Bearer ${agent}`)
    return NextResponse.next();
  // scripts nossos (mineração, importações): token próprio no cabeçalho, só quando configurado
  const api = process.env.PANEL_API_TOKEN;
  if (api && api.length >= 24 && pathname.startsWith("/api/") && req.headers.get("authorization") === `Bearer ${api}`) return NextResponse.next();
  const ok = await isValidSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (ok) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
