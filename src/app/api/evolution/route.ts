import { Evolution } from "@/lib/evolution";
import { getSettings, webhookUrl, evolutionManagedByEnv } from "@/lib/settings";
import { ensureEvolution } from "@/lib/bootstrap";
import sharp from "sharp";
import { squareCanvas } from "@/lib/branding";
import { db } from "@/lib/db";
import { parsePromo } from "@/lib/parser";
import { BABY_BRAND, babyLogo } from "@/lib/telegram";

export const dynamic = "force-dynamic";

/** Status da conexão e do webhook. */
export async function GET() {
  const s = getSettings();
  const evo = new Evolution(s);
  const managed = evolutionManagedByEnv();
  if (!evo.configured) return Response.json({ configured: false, managed, webhookUrl: webhookUrl(s) });
  const out: Record<string, unknown> = { configured: true, managed, instance: s.evolutionInstance, webhookUrl: webhookUrl(s) };
  try {
    const st = await evo.connectionState();
    out.state = st?.instance?.state || "desconhecido";
  } catch (e) {
    const msg = (e as Error).message;
    if (/404|not exist/i.test(msg)) out.state = "close"; // instância ainda não criada: o botão de QR cria
    else out.error = msg;
  }
  try {
    const wh = await evo.findWebhook();
    out.webhook = wh;
  } catch {}
  return Response.json(out);
}

/** Ações: setWebhook | testSend */
export async function POST(req: Request) {
  const s = getSettings();
  const evo = new Evolution(s);
  const body = (await req.json()) as { action: string; number?: string; text?: string; imageUrl?: string; discountPct?: number; brand?: boolean };
  const { action, number, imageUrl } = body;
  let text = body.text;
  try {
    if (action === "connect") {
      try {
        const st = await evo.connectionState();
        if (st?.instance?.state === "open") return Response.json({ ok: true, state: "open" });
      } catch (e) {
        // instância ainda não existe: cria
        if (/404|not found|não encontrad|does not exist/i.test((e as Error).message)) {
          const created = await evo.createInstance(number);
          if (created?.qrcode?.base64 || created?.qrcode?.pairingCode) {
            return Response.json({ ok: true, created: true, ...created.qrcode });
          }
        } else throw e;
      }
      void ensureEvolution().catch(() => {});
      const r = await evo.connect(number);
      return Response.json({ ok: true, base64: r.base64, code: r.code, pairingCode: r.pairingCode, state: r.instance?.state });
    }
    if (action === "bootstrap") {
      return Response.json({ ok: true, result: await ensureEvolution() });
    }
    if (action === "logout") {
      await evo.logout();
      return Response.json({ ok: true });
    }
    if (action === "setWebhook") {
      const url = webhookUrl(s);
      if (!url) throw new Error("Defina a URL pública do painel antes.");
      await evo.setWebhook(url);
      return Response.json({ ok: true, url });
    }
    if (action === "testSend") {
      if (!number) throw new Error("Informe o grupo/número");
      // o teste sai igual a um post de verdade (Arthur, 05/dez): "📉 Baixou X%" em cima do nome,
      // card de desconto na foto e a marca d'água do grupo. Desconto: o informado ou o DE/POR do texto.
      const pct = Number(body.discountPct) || Number(parsePromo(text || "").desconto_pct) || null;
      if (pct && text && !/baixou/i.test(text.split("\n")[0])) text = `📉 *Baixou ${pct}%*\n\n${text}`;
      if (imageUrl) {
        // teste com foto: baixa a imagem no servidor e manda como mídia com a legenda
        if (!/^https:\/\/http2\.mlstatic\.com\//.test(imageUrl)) throw new Error("imagem só do mlstatic");
        const big = imageUrl.replace(/D_NQ_NP_(?!2X_)/, "D_NQ_NP_2X_").replace(/-[A-Z]\.(webp|jpg|jpeg|png)$/i, "-F.jpg");
        const img = await fetch(big).then((r) => (r.ok ? r : fetch(imageUrl)));
        if (!img.ok) throw new Error(`imagem: HTTP ${img.status}`);
        // foto do ML vem pequena e comprida (ex.: 250x500) e o WhatsApp corta e amplia: pede a versão grande
        // e coloca num quadrado 1080x1080 com fundo, igual aos posts da fila
        const raw = Buffer.from(await img.arrayBuffer());
        let sq: Buffer;
        if (body.brand !== false) {
          // mesma marca d'água dos posts da fila; no Mamãe & Bebê, a logo própria do grupo
          const g = db().prepare("SELECT role, name FROM groups WHERE jid = ?").get(number) as { role: string; name: string } | undefined;
          const baby = g?.role === "baby" || /beb[êe]/i.test(g?.name || "");
          const { brand } = await import("@/lib/curation");
          sq = await brand(raw, pct, s, "bold", null, baby ? babyLogo() : null, baby ? BABY_BRAND : null);
        } else sq = await sharp(await squareCanvas(raw, 1080)).jpeg({ quality: 88 }).toBuffer();
        await evo.sendImage(number, sq.toString("base64"), "image/jpeg", text || "");
        return Response.json({ ok: true, image: true });
      }
      await evo.sendText(number, text || "✅ Teste do painel de afiliados");
      return Response.json({ ok: true });
    }
    return Response.json({ error: "ação desconhecida" }, { status: 400 });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
