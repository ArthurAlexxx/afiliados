import { refreshOwnerNumber, getDaily, ourGroups, saveDaily, sendDaily, defaultMessages, type DailyConfig, type DailyMessage } from "@/lib/daily";

export const dynamic = "force-dynamic";

export async function GET() {
  await refreshOwnerNumber();
  return Response.json({ ...getDaily(), list: ourGroups() });
}

export async function PUT(req: Request) {
  const cfg = (await req.json()) as DailyConfig;
  return Response.json({ ...saveDaily(cfg), list: ourGroups() });
}

/** Ações: test (manda uma mensagem agora no grupo) | defaults (textos padrão do nicho) */
export async function POST(req: Request) {
  const b = (await req.json()) as { action: string; jid?: string; message?: DailyMessage; privateNumber?: string };
  try {
    if (b.action === "test") {
      if (!b.jid || !b.message) throw new Error("grupo e mensagem obrigatórios");
      const cfg = getDaily();
      await sendDaily(b.jid, b.message, { ...cfg, privateNumber: (b.privateNumber ?? cfg.privateNumber).replace(/\D/g, "") });
      return Response.json({ ok: true });
    }
    if (b.action === "defaults") {
      const g = ourGroups().find((x) => x.jid === b.jid);
      if (!g) throw new Error("grupo não encontrado");
      return Response.json({ ok: true, messages: defaultMessages(g.role) });
    }
    return Response.json({ ok: false, error: "ação desconhecida" }, { status: 400 });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
