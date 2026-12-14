import { NextResponse } from "next/server";
import { pausarSistema, sistemaPausado } from "@/lib/pausa";
import { log } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ pausado: sistemaPausado(), viaEnv: process.env.SISTEMA_PAUSADO === "1" });
}

/** Corpo: { "pausado": true | false } */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { pausado?: boolean } | null;
  if (typeof b?.pausado !== "boolean") return NextResponse.json({ error: "envie { pausado: true|false }" }, { status: 400 });
  pausarSistema(b.pausado);
  log("warn", b.pausado ? "SISTEMA PAUSADO: nada novo será capturado nem enviado" : "Sistema retomado");
  return NextResponse.json({ pausado: sistemaPausado(), viaEnv: process.env.SISTEMA_PAUSADO === "1" });
}
