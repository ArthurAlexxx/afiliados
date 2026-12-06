import { igHealth } from "@/lib/instagram";

export const dynamic = "force-dynamic";

/** Saúde da conexão com o Instagram (?force=1 testa de novo agora; senão usa o teste dos últimos 5 min). */
export async function GET(req: Request) {
  return Response.json(await igHealth(new URL(req.url).searchParams.get("force") === "1"));
}
