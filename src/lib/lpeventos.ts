/**
 * Visitas e cliques das landing pages (funil anúncio → landing → grupo).
 * A visita chega pelo beacon da página (/grupo/visita); o clique, pelo botão /entrar,
 * com a origem guardada no cookie lp_src pela primeira página da visita.
 */
import { db } from "./db.ts";
import { rotuloAparelho } from "./convite.ts";

const ORIGENS = new Set(["meta", "google", "busca", "direto", "outro"]);
const limpa = (v: unknown, max = 120) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

export function registrarLp(kind: "visita" | "clique", e: { nicho: string; page?: unknown; src?: unknown; campaign?: unknown; visitor?: unknown; ua?: string | null }) {
  try {
    const src = typeof e.src === "string" && ORIGENS.has(e.src) ? e.src : "direto";
    db()
      .prepare("INSERT INTO lp_events (kind, nicho, page, src, campaign, visitor, aparelho) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(kind, e.nicho, limpa(e.page), src, limpa(e.campaign), limpa(e.visitor, 40), rotuloAparelho(e.ua ?? null));
  } catch {
    /* contagem nunca derruba a landing */
  }
}

/** Origem e visitante gravados pelo rastreio da página (cookies lp_src e lp_vid). */
export function cliqueDoPedido(req: Request, nicho: string) {
  const c = req.headers.get("cookie") || "";
  const get = (k: string) => c.match(new RegExp(`(?:^|; )${k}=([^;]*)`))?.[1];
  let o: { src?: string; campaign?: string | null } = {};
  try {
    o = JSON.parse(decodeURIComponent(get("lp_src") || "%7B%7D"));
  } catch {}
  registrarLp("clique", { nicho, page: new URL(req.url).pathname, src: o.src, campaign: o.campaign, visitor: get("lp_vid"), ua: req.headers.get("user-agent") });
}
