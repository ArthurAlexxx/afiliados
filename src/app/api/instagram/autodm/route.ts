import { autoDmStats, autoDmTick, dmMessage, listAutoDm, retryAutoDm } from "@/lib/igautodm";
import { igConfig } from "@/lib/instagram";

export const dynamic = "force-dynamic";

/** DM automática por comentário: histórico, números da semana e prévia da mensagem. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const cfg = igConfig();
  return Response.json({
    ok: true,
    config: {
      autoDm: cfg.autoDm,
      // nomes que a tela Comentários e DMs usa (e devolve no PUT /api/instagram)
      groupLink: cfg.groupLink,
      keyword: cfg.keyword,
      dmKeywords: cfg.dmKeywords,
      dmUseAi: cfg.dmUseAi,
      link: cfg.groupLink,
      keywords: [cfg.keyword, ...cfg.dmKeywords].filter(Boolean),
      useAi: cfg.dmUseAi,
      dmText: cfg.dmText,
      publicReply: cfg.publicReply,
      publicReplyTexts: cfg.publicReplyTexts,
    },
    preview: dmMessage("maria"),
    stats: autoDmStats(),
    items: listAutoDm(Number(u.searchParams.get("limit")) || 100),
  });
}

/** Ações: run (verifica agora) | retry {id} (avalia o comentário de novo). A configuração é salva no PUT /api/instagram. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { action?: string; id?: string };
  try {
    if (b.action === "run") return Response.json({ ok: true, result: await autoDmTick(true) });
    if (b.action === "retry" && b.id) {
      retryAutoDm(b.id);
      return Response.json({ ok: true });
    }
    return Response.json({ ok: false, error: "ação desconhecida" }, { status: 400 });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
