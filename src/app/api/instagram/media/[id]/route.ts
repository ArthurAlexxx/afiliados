import fs from "node:fs";
import { cookies } from "next/headers";
import { isValidSession, SESSION_COOKIE } from "@/lib/auth";
import { checkMediaSig, getVideo, type MediaKind } from "@/lib/instagram";

export const dynamic = "force-dynamic";

const MIME: Record<MediaKind, string> = { reels: "video/mp4", feed: "video/mp4", cover: "image/jpeg", story: "image/jpeg" };

/**
 * Arquivo de um vídeo da biblioteca (?kind=reels|feed|cover).
 * Rota pública (a Meta baixa daqui), mas só abre com assinatura válida (?exp=&sig=) ou com o login do painel.
 * Aceita Range, para o <video> da tela poder avançar.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  const u = new URL(req.url);
  const kind = (u.searchParams.get("kind") || "reels") as MediaKind;
  if (!(kind in MIME)) return new Response("kind inválido", { status: 400 });
  const signed = checkMediaSig(id, kind, Number(u.searchParams.get("exp")), u.searchParams.get("sig") || "");
  if (!signed && !(await isValidSession((await cookies()).get(SESSION_COOKIE)?.value))) return new Response("não autorizado", { status: 401 });
  const v = getVideo(id);
  const file = v && kind !== "story" ? { reels: v.reels_path, feed: v.feed_path, cover: v.cover_path }[kind] : null;
  if (!file || !fs.existsSync(file)) return new Response("not found", { status: 404 });
  const size = fs.statSync(file).size;
  // ?download=nome.mp4: baixa como arquivo (botão Baixar no computador)
  const dl = u.searchParams.get("download");
  const disp: Record<string, string> = dl ? { "content-disposition": `attachment; filename="${dl.replace(/[^\w.-]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(dl)}` } : {};
  const type = kind === "cover" && file.endsWith(".png") ? "image/png" : MIME[kind];
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") || "");
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    const buf = Buffer.alloc(end - start + 1);
    const fd = fs.openSync(file, "r");
    fs.readSync(fd, buf, 0, buf.length, start);
    fs.closeSync(fd);
    return new Response(buf, {
      status: 206,
      headers: { "content-type": type, "content-length": String(buf.length), "content-range": `bytes ${start}-${end}/${size}`, "accept-ranges": "bytes", ...disp },
    });
  }
  return new Response(fs.readFileSync(file), { headers: { "content-type": type, "content-length": String(size), "accept-ranges": "bytes", "cache-control": "private, max-age=3600", ...disp } });
}
