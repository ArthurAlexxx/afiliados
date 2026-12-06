import { probeContainer, probeStatus } from "@/lib/instagram";
import { igAccountPublic, igConfig, listPosts, listVideos, publishingLimit, saveIgConfig, disconnect, type IgConfig } from "@/lib/instagram";

export const dynamic = "force-dynamic";

/** Tudo que a tela Instagram precisa: conta, configuração, biblioteca e posts (?from=&to= em ISO para o calendário). */
export async function GET(req: Request) {
  const u = new URL(req.url);
  return Response.json({
    account: igAccountPublic(),
    config: igConfig(),
    limit: await publishingLimit(),
    videos: listVideos(),
    posts: listPosts({ from: u.searchParams.get("from") || undefined, to: u.searchParams.get("to") || undefined }),
  });
}

/** Salva a configuração (modo, horários, preencher sozinho, modo teste, palavra, link do grupo). */
export async function PUT(req: Request) {
  const b = (await req.json()) as Partial<IgConfig>;
  return Response.json({ ok: true, config: saveIgConfig(b) });
}

/** Ações: disconnect */
export async function POST(req: Request) {
  const b = (await req.json()) as { action: string; videoId?: number; url?: string; mode?: "url" | "resumable"; id?: string };
  try {
    if (b.action === "probe") return Response.json({ ok: true, result: await probeContainer(b) });
    if (b.action === "probe_status" && b.id) return Response.json({ ok: true, result: await probeStatus(b.id) });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
  if (b.action === "disconnect") {
    disconnect();
    return Response.json({ ok: true });
  }
  return Response.json({ ok: false, error: "ação desconhecida" }, { status: 400 });
}
