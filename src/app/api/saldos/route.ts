import { configurarSaldo, saldos, type Servico } from "@/lib/saldos";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const force = new URL(req.url).searchParams.get("force") === "1";
  return Response.json(await saldos(force));
}

/** { servico, limite?, recarga?, em? }: muda o limite de alerta ou registra uma recarga (Claude). */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { servico?: string; limite?: number; recarga?: number; em?: string };
  if (!["claude", "meta", "eleven", "apify"].includes(b.servico || "")) return Response.json({ error: "serviço inválido" }, { status: 400 });
  configurarSaldo(b.servico as Servico, {
    limite: b.limite != null ? Number(b.limite) : null,
    recarga: b.recarga != null ? Number(b.recarga) : null,
    em: b.em || null,
  });
  return Response.json(await saldos(true));
}
