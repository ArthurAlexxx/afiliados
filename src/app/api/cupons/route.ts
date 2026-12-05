import { deleteCoupon, listCoupons, setCouponStatus, syncMyCoupons } from "@/lib/coupons";
import { getState } from "@/lib/settings";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ rows: listCoupons(), syncedAt: getState("couponsSyncedAt") || null });
}

/** { action: "sync" } lê "Meus cupons" do ML agora; { action: "ignore" | "delete", code } */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { action?: string; code?: string };
  if (b.action === "sync") {
    const r = await syncMyCoupons().catch((e) => ({ ok: false, active: 0, error: (e as Error).message }));
    return Response.json(r, { status: r.ok ? 200 : 502 });
  }
  if (!b.code) return Response.json({ ok: false, error: "Falta o código" }, { status: 400 });
  if (b.action === "ignore") setCouponStatus(b.code, "expirado");
  else if (b.action === "delete") deleteCoupon(b.code);
  else return Response.json({ ok: false, error: "Ação desconhecida" }, { status: 400 });
  return Response.json({ ok: true });
}
