import { previaDasFontes } from "@/lib/fontesprevia";
import { fontesNaGradeHoje, fontesNaGradeLigado, motivosDasFontes, setFontesNaGrade } from "@/lib/fontesgrade";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * GET ?horas=48 → prévia das promoções do Mercado Livre dos grupos de fonte, no nosso formato,
 * com a chave dos posts das fontes, a situação de cada produto na grade de hoje e o motivo de cada oferta que não vai ao grupo.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  try {
    const p = await previaDasFontes({ horas: Number(q.get("horas") || 48) });
    return Response.json({ ...p, postar: { ligado: fontesNaGradeLigado(), naGrade: fontesNaGradeHoje(p.destino), motivos: await motivosDasFontes(p.itens) } });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}

/** POST {ligado: boolean} → liga/desliga os posts das fontes (o robô da grade manda a próxima oferta pronta). */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { ligado?: boolean };
  setFontesNaGrade(!!b.ligado);
  return Response.json({ ligado: fontesNaGradeLigado() });
}
