import fs from "node:fs";
import { cookies } from "next/headers";
import { isValidSession, SESSION_COOKIE } from "@/lib/auth";
import { checkMediaSig } from "@/lib/instagram";
import { storyFile } from "@/lib/stories";

export const dynamic = "force-dynamic";

/** Arte de um story já gerado. Pública para a Meta baixar, mas só com assinatura válida ou com o login do painel. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  const u = new URL(req.url);
  const signed = checkMediaSig(id, "story", Number(u.searchParams.get("exp")), u.searchParams.get("sig") || "");
  if (!signed && !(await isValidSession((await cookies()).get(SESSION_COOKIE)?.value))) return new Response("não autorizado", { status: 401 });
  const file = await storyFile(id);
  if (!fs.existsSync(file)) return new Response("not found", { status: 404 });
  const buf = fs.readFileSync(file);
  return new Response(new Uint8Array(buf), { headers: { "content-type": "image/jpeg", "content-length": String(buf.length), "cache-control": "private, max-age=3600" } });
}
