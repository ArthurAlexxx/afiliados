import { randomUUID } from "node:crypto";
import { mlAppConfigurado, mlAuthUrl, mlCru, mlStatus, pkce } from "@/lib/mlapi";
import { setState } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Abre a autorização do app no ML (uma vez). ?status=1 só mostra se está autorizado. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  // diagnóstico: ?cru=/items/MLB123 (só caminhos da API, só leitura)
  const cru = u.searchParams.get("cru");
  if (cru && /^\/[a-z_/]+[A-Za-z0-9_/?=&.,-]*$/.test(cru)) return Response.json(await mlCru(cru).catch((e) => ({ error: (e as Error).message })));
  if (u.searchParams.get("status")) return Response.json(mlStatus());
  if (!mlAppConfigurado()) return Response.json({ error: "Faltam ML_APP_ID e ML_APP_SECRET na Railway" }, { status: 400 });
  const state = randomUUID();
  const { verifier, challenge } = pkce();
  setState("mlApiState", state);
  setState("mlApiVerifier", verifier);
  const origin = process.env.PUBLIC_URL || `https://${req.headers.get("x-forwarded-host") || u.host}`;
  return Response.redirect(mlAuthUrl(origin, state, challenge), 302);
}
