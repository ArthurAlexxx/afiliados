import { getSettings } from "@/lib/settings";
import { nomeCurto } from "@/lib/nomescurtos";
import { ourGroups } from "@/lib/daily";
import { db } from "@/lib/db";
import { capDoGrupo, estrategia, estrategiaLigada, salvarEstrategia, setEstrategiaLigada, type Estrategia } from "@/lib/estrategia";
import {
  gradeConfig,
  groupWindow,
  importGrade,
  listGrade,
  reshuffle,
  rowText,
  robotOn,
  saveGradeConfig,
  sendRow,
  setRobot,
  todayTz,
  type GradeInput,
  type GradeRow,
} from "@/lib/grade";

import { ehNichoFonte, grupoDoNicho, LISTA_NICHOS_FONTE, NICHOS_FONTE } from "@/lib/nichosfonte";

export const dynamic = "force-dynamic";

/** Grade do dia de um grupo: lista, horários e se o robô está ligado. */
/** Grupos com grade: os nossos (lib/daily) e o grupo de cada nicho das fontes (lib/nichosfonte), sem mensagens do dia. */
function gruposDaGrade() {
  const nossos = ourGroups();
  const dosNichos = LISTA_NICHOS_FONTE.map((n) => grupoDoNicho(n) && { ...grupoDoNicho(n)!, role: n.papelDestino })
    .filter((g): g is { jid: string; name: string; role: string } => !!g && !nossos.some((x) => x.jid === g.jid));
  return [...nossos, ...dosNichos];
}

export async function GET(req: Request) {
  const u = new URL(req.url);
  // prévia do texto exato que vai para o grupo (?texto=<id da linha>)
  const tid = Number(u.searchParams.get("texto") || 0);
  if (tid) {
    const row = db().prepare("SELECT * FROM grade WHERE id = ?").get(tid) as GradeRow | undefined;
    return row ? Response.json({ id: tid, texto: rowText(row) }) : Response.json({ error: "não achei" }, { status: 404 });
  }
  const groups = gruposDaGrade();
  // ?nicho=bebe|masculino → o grupo nosso do nicho (tela Posts)
  const nicho = u.searchParams.get("nicho");
  const doNicho = ehNichoFonte(nicho) ? grupoDoNicho(NICHOS_FONTE[nicho])?.jid : null;
  const jid = u.searchParams.get("jid") || doNicho || groups.find((g) => g.role === "baby")?.jid || groups[0]?.jid || "";
  const day = u.searchParams.get("day") || todayTz();
  const rows = jid ? listGrade(jid, day) : [];
  const count = (st: string) => rows.filter((r) => r.status === st).length;
  const w = jid ? await groupWindow(jid, day) : null;
  const next = rows.find((r) => r.status === "queued" && r.slot_at && r.slot_at > new Date().toISOString()) || null;
  return Response.json({
    nicho,
    day,
    jid,
    groups: groups.map((g) => ({ ...g, on: robotOn(g.jid) })),
    on: jid ? robotOn(jid) : false,
    window: w ? { morning: w.morning, night: w.night, start: w.start.toISOString(), end: w.end.toISOString() } : null,
    config: gradeConfig(),
    estrategia: { ligada: estrategiaLigada(), ...estrategia() },
    stats: { total: rows.length, queued: count("queued"), sent: count("sent"), failed: count("failed"), missed: count("missed"), extra: count("extra") },
    next: next ? { id: next.id, slot_at: next.slot_at, title: next.title } : null,
    // nome que vai no post (curto, do agente de nomes)
    rows: rows.map((r) => ({ ...r, curto: nomeCurto(r.pkey) })),
  });
}

/**
 * Ações:
 * - import {jid, items, day?, replace?}: monta a grade (lista pronta da coleta)
 * - robot {jid, on}: liga/desliga o robô do grupo
 * - reshuffle {jid}: sorteia de novo os horários do que falta
 * - remove {id} | restore {id}: tira/volta um produto da grade
 * - sendNow {id}: manda já esse produto
 * - config {...}: respiro mínimo, margem, dias sem repetir
 */
export async function POST(req: Request) {
  const b = (await req.json()) as {
    action: string;
    jid?: string;
    day?: string;
    items?: GradeInput[];
    replace?: boolean;
    on?: boolean;
    id?: number;
    config?: Record<string, unknown>;
  };
  try {
    const needJid = () => {
      if (!b.jid || !gruposDaGrade().some((g) => g.jid === b.jid)) throw new Error("grupo não encontrado entre os nossos");
      return b.jid;
    };
    if (b.action === "import") {
      const jid = needJid();
      if (!Array.isArray(b.items) || !b.items.length) throw new Error("lista vazia");
      // grupo com estratégia: lista de fora não apaga a fila montada pela nota e respeita o teto do dia
      const cap = capDoGrupo(jid);
      return Response.json({ ok: true, result: await importGrade(jid, b.items, { day: b.day, replace: cap != null ? false : b.replace, cap }) });
    }
    if (b.action === "estrategia") {
      const x = b as { on?: boolean; estrategia?: Partial<Estrategia> };
      if (typeof x.on === "boolean") setEstrategiaLigada(x.on);
      const e = x.estrategia ? salvarEstrategia(x.estrategia) : estrategia();
      return Response.json({ ok: true, estrategia: { ligada: estrategiaLigada(), ...e } });
    }
    if (b.action === "robot") {
      setRobot(needJid(), Boolean(b.on));
      return Response.json({ ok: true });
    }
    if (b.action === "reshuffle") {
      return Response.json({ ok: true, result: await reshuffle(needJid(), b.day || todayTz()) });
    }
    if (b.action === "remove" || b.action === "restore") {
      const r = db().prepare("SELECT * FROM grade WHERE id = ?").get(Number(b.id)) as GradeRow | undefined;
      if (!r) throw new Error("produto não encontrado na grade");
      if (b.action === "remove" && r.status === "queued") db().prepare("UPDATE grade SET status = 'removed' WHERE id = ?").run(r.id);
      if (b.action === "restore" && r.status === "removed") db().prepare("UPDATE grade SET status = 'queued' WHERE id = ?").run(r.id);
      return Response.json({ ok: true });
    }
    if (b.action === "sendNow") {
      const r = db().prepare("SELECT * FROM grade WHERE id = ?").get(Number(b.id)) as GradeRow | undefined;
      if (!r) throw new Error("produto não encontrado na grade");
      if (r.status === "sent") throw new Error("esse já foi enviado");
      await sendRow(r);
      const after = db().prepare("SELECT status, error FROM grade WHERE id = ?").get(r.id) as { status: string; error: string | null };
      if (after.status !== "sent") throw new Error(after.error || "não foi enviado");
      return Response.json({ ok: true });
    }
    if (b.action === "previa") {
      // manda o post de um produto da grade (texto e foto iguais aos do grupo) para um número, sem mexer na grade
      const r = db().prepare("SELECT * FROM grade WHERE id = ?").get(Number(b.id)) as GradeRow | undefined;
      if (!r || !r.image_url) throw new Error("produto não encontrado na grade");
      const numero = String((b as { number?: string }).number || "").replace(/\D/g, "");
      if (numero.length < 10) throw new Error("informe o número");
      const { brandedPostPhoto, fetchPostPhoto, withBaixou } = await import("@/lib/productpost");
      const { Evolution } = await import("@/lib/evolution");
      const foto = await brandedPostPhoto(r.jid, await fetchPostPhoto(r.image_url), r.pct);
      await new Evolution(getSettings()).sendImage(numero.startsWith("55") ? numero : `55${numero}`, foto.toString("base64"), "image/jpeg", withBaixou(rowText(r), r.pct));
      return Response.json({ ok: true });
    }
    if (b.action === "antesDepois") {
      // antes (foto do ML) e depois (foto de apresentação criada fora, ex.: Canva) lado a lado; manda para um número
      // se vier "number" e devolve a montagem em base64
      const x = b as { id?: number; number?: string; depois?: string; legenda?: string };
      const r = db().prepare("SELECT * FROM grade WHERE id = ?").get(Number(x.id)) as GradeRow | undefined;
      if (!r || !r.image_url) throw new Error("produto não encontrado na grade");
      if (!/^https:\/\/(export-download\.canva\.com|media\.canva\.com)\//.test(x.depois || "")) throw new Error("foto nova só do Canva");
      const { fetchPostPhoto, quadradoDoGrupo } = await import("@/lib/productpost");
      const sharp = (await import("sharp")).default;
      const antes = await sharp(await quadradoDoGrupo(await fetchPostPhoto(r.image_url))).resize(1080, 1080).png().toBuffer();
      const res = await fetch(x.depois!, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`foto nova: HTTP ${res.status}`);
      const depois = await sharp(Buffer.from(await res.arrayBuffer())).resize(1080, 1080, { fit: "cover" }).png().toBuffer();
      const etiqueta = (t: string) =>
        Buffer.from(`<svg width="300" height="84"><rect rx="42" width="300" height="84" fill="#000" fill-opacity=".62"/><text x="150" y="56" font-family="Arial, sans-serif" font-size="40" font-weight="700" fill="#fff" text-anchor="middle">${t}</text></svg>`);
      const montagem = await sharp({ create: { width: 2180, height: 1080, channels: 3, background: "#ffffff" } })
        .composite([
          { input: antes, left: 0, top: 0 },
          { input: depois, left: 1100, top: 0 },
          { input: etiqueta("ANTES"), left: 36, top: 960 },
          { input: etiqueta("DEPOIS"), left: 1136, top: 960 },
        ])
        .jpeg({ quality: 88 })
        .toBuffer();
      const numero = String(x.number || "").replace(/\D/g, "");
      if (numero.length >= 10) {
        const { Evolution } = await import("@/lib/evolution");
        await new Evolution(getSettings()).sendImage(numero.startsWith("55") ? numero : `55${numero}`, montagem.toString("base64"), "image/jpeg", String(x.legenda || ""));
      }
      return Response.json({ ok: true, enviado: numero.length >= 10, base64: montagem.toString("base64") });
    }
    if (b.action === "config") {
      return Response.json({ ok: true, config: saveGradeConfig(b.config || {}) });
    }
    return Response.json({ ok: false, error: "ação desconhecida" }, { status: 400 });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
