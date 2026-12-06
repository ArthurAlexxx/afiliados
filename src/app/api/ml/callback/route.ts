import { mlStatus, mlTrocarCode } from "@/lib/mlapi";
import { getState, setState } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Retorno da autorização do ML: troca o code pelos tokens e guarda no banco. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const code = u.searchParams.get("code");
  const state = u.searchParams.get("state");
  if (!code) return Response.json({ error: u.searchParams.get("error") || "sem code" }, { status: 400 });
  if (!state || state !== getState("mlApiState")) return Response.json({ error: "state inválido: abra /api/ml/auth de novo" }, { status: 400 });
  const verifier = getState("mlApiVerifier") || "";
  setState("mlApiState", "");
  setState("mlApiVerifier", "");
  const origin = process.env.PUBLIC_URL || `https://${req.headers.get("x-forwarded-host") || u.host}`;
  try {
    await mlTrocarCode(code, origin, verifier);
    return Response.json({ ok: true, ...mlStatus() });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
