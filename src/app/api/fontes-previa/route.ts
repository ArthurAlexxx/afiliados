import { previaDasFontes } from "@/lib/fontesprevia";
import { criarEspelho, fontesNaGradeHoje, fontesNaGradeLigado, setFontesNaGrade } from "@/lib/fontesgrade";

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

/** POST {ligado: boolean} → liga/desliga os posts das fontes (o robô da grade manda a próxima oferta pronta). */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { ligado?: boolean; espelho?: string };
  // {espelho: "<número com DDI>"} → cria o grupo espelho de teste (fontes sem respiro nem teto) com esse número
  if (b.espelho) {
    try {
      return Response.json({ espelho: await criarEspelho(String(b.espelho).replace(/\D/g, "")) });
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: 500 });
    }
  }
  setFontesNaGrade(!!b.ligado);
  return Response.json({ ligado: fontesNaGradeLigado() });
}
