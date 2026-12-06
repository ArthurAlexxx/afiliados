import { planImage } from "@/lib/stories";

export const dynamic = "force-dynamic";

/** Arte (JPG 1080×1920) do story número n do plano de hoje. */
export async function GET(_req: Request, ctx: { params: Promise<{ n: string }> }) {
  const n = Number((await ctx.params).n);
  const buf = await planImage(n);
  if (!buf) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(buf), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=600" } });
}
