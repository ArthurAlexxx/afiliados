import { getSettings, getState, setState } from "@/lib/settings";
import { Evolution } from "@/lib/evolution";
import { db } from "@/lib/db";

const VALIDADE = 6 * 3600_000;

/**
 * Link de convite do nosso grupo de um nicho (groups.role), para os botões "entrar" (hoje o /masculino/entrar, que a DM do Instagram manda):
 * 1) o link fixo colado em Configurações, se houver;
 * 2) senão, o painel pede o convite à Evolution (o número é admin do grupo) e guarda por 6 h em `cache`.
 * Grupo lotou e trocou? Quem aponta para o botão segue igual, só muda o destino aqui.
 */
export async function conviteDoGrupo(o: { role: string; cache: string; fixo?: string }): Promise<string | null> {
  if (o.fixo && /^https:\/\//.test(o.fixo.trim())) return o.fixo.trim();
  try {
    const c = JSON.parse(getState(o.cache) || "null") as { url: string; em: number } | null;
    if (c?.url && Date.now() - c.em < VALIDADE) return c.url;
  } catch {}
  try {
    const g = db().prepare("SELECT jid FROM groups WHERE role = ? ORDER BY size DESC LIMIT 1").get(o.role) as { jid: string } | undefined;
    if (!g) return null;
    const r = await new Evolution(getSettings()).inviteCode(g.jid);
    const url = r?.inviteUrl || (r?.inviteCode ? `https://chat.whatsapp.com/${r.inviteCode}` : "");
    if (/^https:\/\/chat\.whatsapp\.com\//.test(url)) {
      setState(o.cache, JSON.stringify({ url, em: Date.now() }));
      return url;
    }
  } catch {}
  try {
    const c = JSON.parse(getState(o.cache) || "null") as { url: string } | null; // vencido, mas melhor que nada
    if (c?.url) return c.url;
  } catch {}
  return null;
}
