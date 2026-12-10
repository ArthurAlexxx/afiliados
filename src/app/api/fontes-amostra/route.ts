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
  // a Evolution ignora o filtro de data: lê a partir da ponta mais nova da paginação e corta pela janela
  type Msg = { message?: never; messageTimestamp?: number | string; messageType?: string };
  const POR = 250;
  const ler = async (page: number) => (await evo.findMessagesSince(jid, desde, POR, page)) as { list: Msg[]; pages: number };
  const primeira = await ler(1);
  const ts = (m: Msg) => Number(m.messageTimestamp || 0);
  const l = primeira.list;
  const novaPrimeiro = l.length < 2 || ts(l[0]) >= ts(l[l.length - 1]);
  const ordem = novaPrimeiro ? [1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5].map((k) => primeira.pages - k);
  for (const page of ordem.filter((p) => p >= 1 && p <= primeira.pages)) {
    const res = page === 1 ? primeira : await ler(page);
    let antigas = 0;
    for (const m of res.list) {
      if (ts(m) < desde) { antigas++; continue; }
      if (/reaction|protocol|senderKeyDistribution|pollUpdate|edited/i.test(m.messageType || "")) continue;
      const texto = extractText(m.message);
      if (!texto) continue;
      const lojas = [...new Set(extractUrls(texto).map((u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } }).filter(Boolean))];
      msgs.push({ quando: new Date(ts(m) * 1000).toISOString(), texto: texto.slice(0, 800), lojas });
    }
    if (antigas || res.list.length < POR) break;
  }
  msgs.sort((a, b) => a.quando.localeCompare(b.quando));
  return Response.json({ jid, horas, total: msgs.length, msgs });
}
