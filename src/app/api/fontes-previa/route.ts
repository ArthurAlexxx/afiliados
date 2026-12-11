import { previaDasFontes } from "@/lib/fontesprevia";
import { fontesNaGradeHoje, fontesNaGradeLigado, motivosDasFontes, setFontesNaGrade } from "@/lib/fontesgrade";
import { nichoFonte } from "@/lib/nichosfonte";
import { resumoFotoFonte } from "@/lib/fotofonte";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * GET ?nicho=bebe|masculino&horas=48 → prévia das promoções do Mercado Livre dos grupos de fonte do nicho, no nosso formato,
 * com a chave dos posts das fontes, a situação de cada produto na grade de hoje e o motivo de cada oferta que não vai ao grupo.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const nicho = nichoFonte(q.get("nicho")).id;
  try {
    const p = await previaDasFontes({ nicho, horas: Number(q.get("horas") || 48) });
    const fotoAgente = nichoFonte(nicho).agenteFoto ? resumoFotoFonte() : null;
    return Response.json({ ...p, fotoAgente, postar: { ligado: fontesNaGradeLigado(nicho), tenis: (await import("@/lib/nichofiltro")).masculinoTenisLigado(), naGrade: fontesNaGradeHoje(p.destino), motivos: await motivosDasFontes(nicho, p.itens) } });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}

/**
 * POST {nicho, ligado: boolean} → liga/desliga os posts das fontes do nicho (o robô da grade manda a próxima oferta pronta).
 * POST {tenis: boolean} → chave "Aceitar tênis" do grupo masculino (desligada: só perfume e relógio).
 * POST {testar: url} → troca um link de oferta pelo nosso, do mesmo jeito que as fontes (para conferir um encurtador novo).
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { nicho?: string; ligado?: boolean; testar?: string; tenis?: boolean };
  if (typeof b.tenis === "boolean") {
    const { setMasculinoTenis, masculinoTenisLigado } = await import("@/lib/nichofiltro");
    setMasculinoTenis(b.tenis);
    return Response.json({ tenis: masculinoTenisLigado() });
  }
  if (b.testar) {
    const { isMeliUrl } = await import("@/lib/links");
    if (!isMeliUrl(b.testar)) return Response.json({ ok: false, error: "Não é link do Mercado Livre" });
    const { convertMeliLink } = await import("@/lib/affiliate");
    const { getSettings } = await import("@/lib/settings");
    const c = await convertMeliLink(b.testar, getSettings(), { semPagina: true });
    return Response.json({ ok: c.ok, resolvido: c.resolved, nosso: c.affiliateUrl, titulo: c.title, erro: c.error });
  }
  const nicho = nichoFonte(b.nicho).id;
  setFontesNaGrade(nicho, !!b.ligado);
  return Response.json({ ligado: fontesNaGradeLigado(nicho) });
}
