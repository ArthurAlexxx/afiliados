import { getSettings } from "@/lib/settings";
import { evoDoGrupo } from "@/lib/evolution";
import { extractText } from "@/lib/pipeline";
import { extractUrls } from "@/lib/links";

export const dynamic = "force-dynamic";

/**
 * Amostra das mensagens de um grupo que o número leitor está, mesmo sem ser fonte (Arthur, 10/dez: "entra no Tênis
 * Ofertas pra gente verificar como que tá lá dentro"). Só leitura: horário, texto e as lojas dos links.
 * GET ?jid=...@g.us&horas=24
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const jid = q.get("jid") || "";
  if (!/@g\.us$/.test(jid)) return Response.json({ erro: "jid de grupo" }, { status: 400 });
  const horas = Math.min(72, Math.max(1, Number(q.get("horas")) || 24));
  const s = getSettings();
  const evo = await evoDoGrupo(jid, s);
  const desde = Math.floor(Date.now() / 1000) - horas * 3600;
  const msgs: { quando: string; texto: string; lojas: string[] }[] = [];
  for (let page = 1; page <= 5; page++) {
    const res = await evo.findMessagesSince(jid, desde, 250, page);
    for (const m of res.list as { message?: never; messageTimestamp?: number | string; messageType?: string }[]) {
      if (/reaction|protocol|senderKeyDistribution|pollUpdate|edited/i.test(m.messageType || "")) continue;
      const texto = extractText(m.message);
      if (!texto) continue;
      const lojas = [...new Set(extractUrls(texto).map((u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } }).filter(Boolean))];
      msgs.push({ quando: new Date(Number(m.messageTimestamp || 0) * 1000).toISOString(), texto: texto.slice(0, 800), lojas });
    }
    if (page >= res.pages || res.list.length < 250) break;
  }
  msgs.sort((a, b) => a.quando.localeCompare(b.quando));
  return Response.json({ jid, horas, total: msgs.length, msgs });
}
