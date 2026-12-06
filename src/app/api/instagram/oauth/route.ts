import crypto from "node:crypto";
import { finishOauth, oauthUrl } from "@/lib/instagram";
import { getSettings, getState, setState } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * Conectar a conta: abrir /api/instagram/oauth leva ao login do Instagram;
 * o Instagram volta para cá com ?code= e o painel guarda o token de 60 dias.
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const back = (msg: string) => Response.redirect(`${getSettings().publicUrl.replace(/\/$/, "")}/instagram?${new URLSearchParams({ conexao: msg })}`, 302);
  const code = u.searchParams.get("code");
  if (u.searchParams.get("error")) return back(`erro: ${u.searchParams.get("error_description") || u.searchParams.get("error")}`);
  if (!code) {
    try {
      const state = crypto.randomBytes(16).toString("hex");
      setState("igOauthState", state);
      return Response.redirect(oauthUrl(state), 302);
    } catch (e) {
      return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
    }
  }
  if (!u.searchParams.get("state") || u.searchParams.get("state") !== getState("igOauthState")) return back("erro: state inválido, tente de novo");
  setState("igOauthState", "");
  try {
    const acc = await finishOauth(code.replace(/#_$/, ""));
    return back(`ok: @${acc.username}`);
  } catch (e) {
    return back(`erro: ${(e as Error).message}`);
  }
}
