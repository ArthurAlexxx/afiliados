import { NextResponse } from "next/server";
import { dayItems, setStoriesOn, storiesOn, MIN_GAP_MIN } from "@/lib/stories";

export const dynamic = "force-dynamic";

/** Stories do dia: os 20 horários (sorteados), a oferta e o estado de cada um. */
export async function GET() {
  const d = dayItems();
  const plan = d.items.map(({ offers, ...p }) => ({ ...p, titles: offers.map((o) => o.title) }));
  return NextResponse.json({ day: d.day, grupo: d.grupo, offers: d.offers, on: storiesOn(), minGap: MIN_GAP_MIN, plan });
}

/** Liga ou desliga o robô dos stories. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { on?: boolean };
  if (typeof b.on !== "boolean") return NextResponse.json({ error: "on obrigatório" }, { status: 400 });
  setStoriesOn(b.on);
  return NextResponse.json({ ok: true, on: storiesOn() });
}
