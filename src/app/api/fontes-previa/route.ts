import { previaDasFontes } from "@/lib/fontesprevia";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * GET ?horas=48 → prévia das promoções do Mercado Livre dos grupos de fonte, no nosso formato.
 * Só leitura: não grava post, não põe na fila e não envia nada para os grupos.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  try {
    return Response.json(await previaDasFontes({ horas: Number(q.get("horas") || 48) }));
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
