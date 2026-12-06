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
  const b = (await req.json()) as { action: string };
  if (b.action === "disconnect") {
    disconnect();
    return Response.json({ ok: true });
  }
  return Response.json({ ok: false, error: "ação desconhecida" }, { status: 400 });
}
