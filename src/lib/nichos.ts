/**
 * Landing pages por nicho (Arthur, 06/dez): cada nicho tem a sua página, com a
 * estética do próprio grupo, e mora num subdomínio do domínio Achadinhos 2R
 * (ex.: mamaebebe.achadinhos2r.com.br). No painel ela também abre pelo caminho
 * (/mamae-bebe), que é o que serve enquanto o domínio não existe.
 *
 * O proxy olha o host: subdomínio que começa com um dos `hosts` mostra a página
 * do nicho na raiz ("/") e o botão em "/entrar". Fica sem dependência de Node
 * porque o proxy roda antes de tudo.
 */
export type Nicho = { slug: string; hosts: string[] };

/** Estilo Masculino (a landing mora em /grupo); Mamãe & Bebê foi encerrado em 11/dez. */
export const NICHOS: Nicho[] = [{ slug: "grupo", hosts: ["masculino."] }];

export function nichoDoHost(host: string | null | undefined): Nicho | null {
  const h = (host || "").toLowerCase().split(":")[0];
  if (!h || h.endsWith(".railway.app") || h === "localhost") return null;
  const extra = (process.env.LP_HOSTS || "") // "dominio.com.br=mamae-bebe,outro.com=mamae-bebe"
    .split(",")
    .map((x) => x.trim().split("="))
    .find(([d]) => d && d.toLowerCase() === h);
  if (extra?.[1]) return NICHOS.find((n) => n.slug === extra[1]) ?? null;
  return NICHOS.find((n) => n.hosts.some((p) => h.startsWith(p))) ?? null;
}

/**
 * Site da marca (Arthur, 06/dez): a raiz do domínio (achadinhos2r.com.br e www.) mostra o
 * site institucional, que no painel mora em /site. SITE_HOSTS (vírgulas) acrescenta outros.
 */
const SITE_HOSTS = ["achadinhos2r.com.br", "www.achadinhos2r.com.br"];

export function ehSite(host: string | null | undefined): boolean {
  const h = (host || "").toLowerCase().split(":")[0];
  if (!h) return false;
  const extra = (process.env.SITE_HOSTS || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  return SITE_HOSTS.includes(h) || extra.includes(h);
}

/**
 * Link para a landing de um nicho a partir do site da marca: no domínio de verdade vai
 * para o subdomínio do nicho (mamaebebe.achadinhos2r.com.br); no painel, para o caminho.
 */
export function linkDoNicho(slug: string, host: string | null | undefined): string {
  const nicho = NICHOS.find((n) => n.slug === slug);
  const h = (host || "").toLowerCase().split(":")[0];
  if (nicho && ehSite(h) && h.endsWith("achadinhos2r.com.br")) return `https://${nicho.hosts[0]}achadinhos2r.com.br`;
  return `/${slug}`;
}
