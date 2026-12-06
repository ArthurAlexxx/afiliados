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

export const NICHOS: Nicho[] = [{ slug: "mamae-bebe", hosts: ["mamaebebe.", "mamae-bebe.", "bebe."] }];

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
