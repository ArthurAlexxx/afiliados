import { chatMessages, picOf } from "@/lib/whatsapp";
import { Evolution } from "@/lib/evolution";
import { getSettings } from "@/lib/settings";
import { log } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Mensagens de uma conversa (?jid=), mais antigas primeiro. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const jid = u.searchParams.get("jid") || "";
  if (!jid) return Response.json({ error: "jid obrigatório" }, { status: 400 });
  try {
    const [messages, pic] = await Promise.all([chatMessages(jid, Number(u.searchParams.get("limit") || 60)), jid.endsWith("@g.us") ? picOf(jid) : Promise.resolve(`/api/whatsapp/avatar?jid=${encodeURIComponent(jid)}`)]);
    return Response.json({ messages, pic });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}

/**
 * Responder uma conversa privada pelo painel (atendimento).
 * { jid, text } manda texto · { jid, image, caption } manda foto (base64, JPEG ou PNG)
 * · { jid, action: "read", ids } marca como lidas.
 * Só conversas privadas: grupo não recebe mensagem por aqui.
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { jid?: string; text?: string; image?: string; caption?: string; action?: string; ids?: string[] };
  const jid = String(b.jid || "");
  if (!/@(s\.whatsapp\.net|lid)$/.test(jid)) return Response.json({ ok: false, error: "só conversas privadas" }, { status: 400 });
  const evo = new Evolution(getSettings());
  try {
    if (b.action === "read") {
      if (Array.isArray(b.ids) && b.ids.length) await evo.markRead(jid, b.ids.slice(0, 50));
      return Response.json({ ok: true });
    }
    if (b.image) {
      const base64 = String(b.image).replace(/^data:[^,]+,/, "");
      const mime = base64.startsWith("iVBOR") ? "image/png" : "image/jpeg";
      const r = await evo.sendImage(jid, base64, mime, String(b.caption || "").slice(0, 1000));
      log("info", `Foto enviada pelo painel para ${jid.split("@")[0]}`);
      return Response.json({ ok: true, result: r });
    }
    const text = String(b.text || "").trim();
    if (!text) return Response.json({ ok: false, error: "mensagem vazia" }, { status: 400 });
    const r = await evo.sendText(jid, text.slice(0, 4000));
    log("info", `Resposta pelo painel para ${jid.split("@")[0]}`);
    return Response.json({ ok: true, result: r });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 502 });
  }
}
