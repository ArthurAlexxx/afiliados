import { NextResponse } from "next/server";
import { dayOffers, dayPlan } from "@/lib/stories";
import { STORY_MODELS } from "@/lib/storycard";

export const dynamic = "force-dynamic";

/** Prévia dos stories do dia: os modelos e o plano de 20 stories com as ofertas da grade. Não publica nada. */
export async function GET() {
  const d = dayOffers();
  const plan = dayPlan(d.offers.length).map((p) => ({ ...p, titles: p.offers.map((i) => d.offers[i]?.title || "") }));
  return NextResponse.json({ day: d.day, source: d.source, offers: d.offers.length, models: STORY_MODELS, plan });
}
