import { analisar } from "@/lib/analisegrupo";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const hojeSP = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const dia = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

/** Análise grupo x anúncios x resultados. ?jid=&de=AAAA-MM-DD&ate=AAAA-MM-DD (dias em São Paulo, até 31 dias). */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const ate = dia(u.searchParams.get("ate")) || hojeSP();
  let de = dia(u.searchParams.get("de")) || ate;
  const min = new Date(Date.parse(`${ate}T00:00:00Z`) - 30 * 86400_000).toISOString().slice(0, 10);
  if (de < min) de = min;
  try {
    return Response.json(await analisar({ jid: u.searchParams.get("jid"), de, ate }));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
