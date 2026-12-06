import { db } from "@/lib/db";
import { getSettings, getState } from "@/lib/settings";
import { inActiveWindow } from "@/lib/pipeline";

export const dynamic = "force-dynamic";

export function GET() {
  const d = db();
  const rows = d.prepare("SELECT status, COUNT(*) c FROM posts GROUP BY status").all() as { status: string; c: number }[];
  const counts: Record<string, number> = {};
  for (const r of rows) counts[r.status] = r.c;
  // As ofertas agora vêm direto do Mercado Livre (mineração → grade do dia), não mais dos grupos de origem.
  // "captured" = produtos minerados que entraram na grade; "sent" = posts que saíram (grade + fluxos antigos).
  const SP = "'-3 hours'";
  const today = d
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM posts WHERE status='sent' AND date(created_at,${SP}) = date('now',${SP}))
           + (SELECT COUNT(*) FROM grade WHERE status='sent' AND date(sent_at,${SP}) = date('now',${SP})) sent,
         (SELECT COUNT(*) FROM grade WHERE status IN ('failed','missed') AND day = date('now',${SP})) rejected,
         (SELECT COUNT(*) FROM grade WHERE status <> 'removed' AND day = date('now',${SP})) captured`,
    )
    .get() as { sent: number | null; rejected: number | null; captured: number };
  const sentDays = d
    .prepare(
      `SELECT day, SUM(sent) sent FROM (
         SELECT date(created_at, ${SP}) day, COUNT(*) sent FROM posts WHERE status='sent' AND created_at >= datetime('now', '-14 days') GROUP BY day
         UNION ALL
         SELECT date(sent_at, ${SP}) day, COUNT(*) sent FROM grade WHERE status='sent' AND sent_at >= datetime('now', '-14 days') GROUP BY day
       ) GROUP BY day`,
    )
    .all() as { day: string; sent: number }[];
  const capDays = d
    .prepare(`SELECT day, COUNT(*) captured FROM grade WHERE status <> 'removed' AND day >= date('now', '-14 days') GROUP BY day`)
    .all() as { day: string; captured: number }[];
  const dayMap = new Map<string, { day: string; captured: number; sent: number }>();
  for (const r of capDays) dayMap.set(r.day, { day: r.day, captured: r.captured, sent: 0 });
  for (const r of sentDays) dayMap.set(r.day, { day: r.day, captured: dayMap.get(r.day)?.captured || 0, sent: r.sent || 0 });
  const days = [...dayMap.values()].sort((a, b) => a.day.localeCompare(b.day));
  // fontes do ML nos últimos 7 dias: "Mais vendidos #12" conta como "Mais vendidos"
  const srcRows = d
    .prepare(
      `SELECT COALESCE(NULLIF(source,''),'Outros') source, status, pct, ganhos FROM grade
       WHERE status <> 'removed' AND day >= date('now', '-7 days')`,
    )
    .all() as { source: string; status: string; pct: number | null; ganhos: number | null }[];
  const srcMap = new Map<string, { name: string; captured: number; sent: number }>();
  for (const r of srcRows) {
    const name = r.source.replace(/\s*#\d+$/, "").replace(/\s+ML$/i, "");
    const e = srcMap.get(name) || { name, captured: 0, sent: 0 };
    e.captured++;
    if (r.status === "sent") e.sent++;
    srcMap.set(name, e);
  }
  const bySource = [...srcMap.values()].sort((a, b) => b.captured - a.captured).slice(0, 8);
  const ml = d
    .prepare(
      `SELECT COUNT(*) n, AVG(pct) pct, AVG(CASE WHEN ganhos > 0 THEN ganhos END) ganhos,
              SUM(CASE WHEN ganhos > 0 THEN 1 ELSE 0 END) withGanhos,
              SUM(CASE WHEN status='queued' THEN 1 ELSE 0 END) queued
       FROM grade WHERE status <> 'removed' AND day = date('now', ${SP})`,
    )
    .get() as { n: number; pct: number | null; ganhos: number | null; withGanhos: number | null; queued: number | null };
  const recent = d
    .prepare(
      `SELECT id, title, category, source, por, de, pct, ganhos, pkey, link, image_url, status, error, slot_at, sent_at
       FROM grade WHERE status IN ('sent','failed','missed')
       ORDER BY COALESCE(sent_at, slot_at) DESC LIMIT 8`,
    )
    .all();
  const groups = d.prepare("SELECT role, COUNT(*) c FROM groups GROUP BY role").all() as { role: string; c: number }[];
  const s = getSettings();
  const last = Number(getState("lastSentAt") || 0);
  return Response.json({
    counts,
    today: { sent: today.sent || 0, captured: today.captured || 0, rejected: today.rejected || 0 },
    days,
    bySource,
    ml: { pct: ml.pct ? Math.round(ml.pct) : null, ganhos: ml.ganhos ? Math.round(ml.ganhos) : null, withGanhos: ml.withGanhos || 0, queued: ml.queued || 0 },
    recent,
    groups: Object.fromEntries(groups.map((g) => [g.role, g.c])),
    config: {
      evolution: Boolean(s.evolutionUrl && s.evolutionApiKey && s.evolutionInstance),
      meli: s.meliStrategy === "generator" ? Boolean(s.meliCookie) : Boolean(s.meliTag),
      agent: s.anthropicApiKey || process.env.ANTHROPIC_API_KEY ? "claude" : "regras",
      perHour: s.curationPerHour,
      inWindow: inActiveWindow(s),
      activeFrom: s.activeFrom,
      activeTo: s.activeTo,
      minIntervalSeconds: s.minIntervalSeconds,
    },
    lastSentAt: last || null,
  });
}
