import { db, log } from "@/lib/db";
import { Evolution } from "@/lib/evolution";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * Configuração dos nossos grupos direto pela Evolution API (Arthur, 05/dez: "não precisa do navegador").
 * GET ?jid=...  → nome, descrição, só admins falam/editam, participantes.
 * POST { jid, subject?, description?, announce?, locked?, picture? }
 *   announce: true = só admins mandam mensagem · locked: true = só admins editam os dados do grupo
 *   picture: URL https ou base64 da imagem
 */
export async function GET(req: Request) {
  const jid = new URL(req.url).searchParams.get("jid") || "";
  if (!jid.endsWith("@g.us")) return Response.json({ error: "informe o jid do grupo" }, { status: 400 });
  try {
    const info = await new Evolution(getSettings()).groupInfo(jid);
    return Response.json({
      ok: true,
      jid,
      subject: info.subject,
      description: info.desc,
      announce: info.announce,
      restrict: (info as { restrict?: boolean }).restrict,
      size: info.participants?.length ?? (info as { size?: number }).size,
      admins: (info.participants || []).filter((p) => p.admin).length,
    });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as {
    jid?: string; subject?: string; description?: string; announce?: boolean; locked?: boolean; picture?: string;
  };
  const jid = b.jid || "";
  if (!jid.endsWith("@g.us")) return Response.json({ error: "informe o jid do grupo" }, { status: 400 });
  // só mexe em grupo que é nosso no painel (destino), nunca em grupo de fonte
  const g = db().prepare("SELECT name, role FROM groups WHERE jid = ?").get(jid) as { name: string; role: string } | undefined;
  if (!g || !["destination", "deals", "general", "baby", "men"].includes(g.role)) return Response.json({ error: "só grupos de destino do painel" }, { status: 400 });
  const evo = new Evolution(getSettings());
  const done: string[] = [];
  const failed: string[] = [];
  const step = async (label: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
      done.push(label);
    } catch (e) {
      failed.push(`${label}: ${(e as Error).message}`);
    }
  };
  if (typeof b.subject === "string" && b.subject.trim()) {
    const subject = b.subject.trim().slice(0, 100);
    await step(`nome: ${subject}`, async () => {
      await evo.updateGroupSubject(jid, subject);
      db().prepare("UPDATE groups SET name = ? WHERE jid = ?").run(subject, jid);
    });
  }
  if (typeof b.description === "string") await step("descrição", () => evo.updateGroupDescription(jid, b.description!.slice(0, 2048)));
  if (typeof b.announce === "boolean") await step(b.announce ? "só admins mandam mensagem" : "todos mandam mensagem", () => evo.updateGroupSetting(jid, b.announce ? "announcement" : "not_announcement"));
  if (typeof b.locked === "boolean") await step(b.locked ? "só admins editam o grupo" : "todos editam o grupo", () => evo.updateGroupSetting(jid, b.locked ? "locked" : "unlocked"));
  if (typeof b.picture === "string" && b.picture) await step("foto", () => evo.updateGroupPicture(jid, b.picture!));
  log("info", `Config do grupo ${g.name}: ${done.join(", ") || "nada"}${failed.length ? ` · falhou: ${failed.join("; ")}` : ""}`);
  return Response.json({ ok: !failed.length, done, failed });
}
