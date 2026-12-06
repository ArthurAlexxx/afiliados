import { costsReport } from "@/lib/costs";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const force = new URL(req.url).searchParams.get("force") === "1";
  return Response.json(await costsReport(force));
}
