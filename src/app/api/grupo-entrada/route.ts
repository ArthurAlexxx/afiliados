import { getSettings, getState } from "@/lib/settings";
import { Evolution } from "@/lib/evolution";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Diagnóstico do último passo do funil (só leitura, painel logado): para qual grupo o botão
 * "Entrar no grupo" da landing Mamãe & Bebê está mandando e como esse grupo está configurado
 * (só admins falam, aprovação de novos membros, quantos membros). Não gera convite novo.
 */
export async function GET() {
  const s = getSettings();
  const grupos = db().prepare("SELECT jid, name, size FROM groups WHERE role = 'baby' ORDER BY size DESC").all() as { jid: string; name: string; size: number }[];
  let cache: { url?: string; em?: number } | null = null;
  try {
    cache = JSON.parse(getState("lpBebeConvite") || "null");
  } catch {}
  const convite = s.bebeInviteUrl.trim() || cache?.url || null;
  const code = convite?.match(/chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9]+)/)?.[1] || null;
  const evo = new Evolution(s);
  const pega = async <T,>(f: () => Promise<T>) => {
    try {
      return await f();
    } catch (e) {
      return { erro: (e as Error).message?.slice(0, 200) };
    }
  };
  const doConvite = code ? await pega(() => evo.inviteInfo(code)) : null;
  const infos = await Promise.all(
    grupos.map(async (g) => {
      const i = (await pega(() => evo.groupInfo(g.jid))) as Record<string, unknown>;
      const { participants, ...resto } = i;
      return { ...g, info: { ...resto, participantes: Array.isArray(participants) ? participants.length : undefined } };
    }),
  );
  return Response.json({
    convite: convite ? { url: convite, origem: s.bebeInviteUrl.trim() ? "configuracoes" : "evolution", geradoEm: cache?.em ? new Date(cache.em).toISOString() : null } : null,
    doConvite,
    grupos: infos,
  });
}
