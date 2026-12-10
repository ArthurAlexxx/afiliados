import { previaDasFontes } from "@/lib/fontesprevia";
import { fontesNaGrade, fontesNaGradeHoje, fontesNaGradeLigado, setFontesNaGrade } from "@/lib/fontesgrade";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * GET ?horas=48 → prévia das promoções do Mercado Livre dos grupos de fonte, no nosso formato,
 * com a chave dos posts das fontes e a situação de cada produto na grade de hoje.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  try {
    const p = await previaDasFontes({ horas: Number(q.get("horas") || 48) });
    return Response.json({ ...p, postar: { ligado: fontesNaGradeLigado(), naGrade: fontesNaGradeHoje(p.destino) } });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}

/** POST {ligado: boolean} → liga/desliga os posts das fontes; ligando, já põe as ofertas frescas na grade. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { ligado?: boolean };
  setFontesNaGrade(!!b.ligado);
  let trocados = 0;
  if (b.ligado) trocados = (await fontesNaGrade(await previaDasFontes({ horas: 24 }))).trocados;
  return Response.json({ ligado: fontesNaGradeLigado(), trocados });
}
