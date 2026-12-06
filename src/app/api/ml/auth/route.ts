import { randomUUID } from "node:crypto";
import { mlAppConfigurado, mlAuthUrl, mlStatus } from "@/lib/mlapi";
import { setState } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Abre a autorização do app no ML (uma vez). ?status=1 só mostra se está autorizado. */
export function GET(req: Request) {
  const u = new URL(req.url);
  if (u.searchParams.get("status")) return Response.json(mlStatus());
  if (!mlAppConfigurado()) return Response.json({ error: "Faltam ML_APP_ID e ML_APP_SECRET na Railway" }, { status: 400 });
  const state = randomUUID();
  setState("mlApiState", state);
  const origin = process.env.PUBLIC_URL || `https://${req.headers.get("x-forwarded-host") || u.host}`;
  return Response.redirect(mlAuthUrl(origin, state), 302);
}
