import { registrarLp } from "@/lib/lpeventos";

export const dynamic = "force-dynamic";

/** Beacon de visita das landing pages (componente Rastreio). Sem login: a landing é pública. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { nicho?: string; page?: string; src?: string; campaign?: string; visitor?: string } | null;
  if (b && (b.nicho === "bebe" || b.nicho === "perfume")) registrarLp("visita", { ...b, nicho: b.nicho, ua: req.headers.get("user-agent") });
  return new Response(null, { status: 204 });
}
