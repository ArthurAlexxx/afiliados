/**
 * Movimento dos nossos grupos (Arthur, 09/dez: "entrada de pessoas, saída, custo por entrada...").
 *
 * Duas fontes, que escrevem na mesma tabela:
 * 1) webhook GROUP_PARTICIPANTS_UPDATE da Evolution: a entrada/saída na hora em que acontece;
 * 2) conferência de 5 em 5 min: lista os participantes de cada grupo nosso e compara com o banco.
 *    Pega o que o webhook perdeu (painel reiniciando, Evolution fora) com a hora aproximada.
 * Na primeira conferência de um grupo só guarda quem já está lá (não vira "entrada").
 */
import { db, log } from "./db.ts";
import { Evolution } from "./evolution.ts";
import { getSettings } from "./settings.ts";
import { OUR_ROLES } from "./daily.ts";
import { enviarEntradaCapi } from "./capi.ts";

export type Acao = "entrou" | "saiu" | "removido";

type Part = string | { id?: string; jid?: string; phoneNumber?: string; lid?: string };

/** Mesmo membro tem que dar a mesma chave no webhook e na conferência: o número quando aparece, senão o @lid. */
export function chaveMembro(p: Part): string {
  if (typeof p === "string") return p;
  const ids = [p.phoneNumber, p.jid, p.id, p.lid].filter((x): x is string => typeof x === "string" && !!x);
  return ids.find((x) => x.endsWith("@s.whatsapp.net")) || ids[0] || "";
}

export function nossosGrupos(): { jid: string; name: string; role: string; size: number }[] {
  return db()
    .prepare(`SELECT jid, name, role, size FROM groups WHERE role IN (${OUR_ROLES.map(() => "?").join(",")}) ORDER BY size DESC`)
    .all(...OUR_ROLES) as { jid: string; name: string; role: string; size: number }[];
}

function registrar(jid: string, member: string, acao: Acao, source: "webhook" | "conferencia", author?: string | null) {
  const d = db();
  d.prepare("INSERT INTO group_events (jid, member, action, author, source) VALUES (?, ?, ?, ?, ?)").run(jid, member, acao, author || null, source);
  d.prepare(
    `INSERT INTO group_members (jid, member, in_group) VALUES (?, ?, ?)
     ON CONFLICT(jid, member) DO UPDATE SET in_group = excluded.in_group, changed_at = strftime('%Y-%m-%d %H:%M:%S', 'now')`,
  ).run(jid, member, acao === "entrou" ? 1 : 0);
  // entrada confirmada = o Lead / Concluir inscrição dos anúncios (Arthur: "eu quero lead no grupo")
  if (acao === "entrou") enviarEntradaCapi(jid, member);
}

function guardarTamanho(jid: string) {
  const d = db();
  const n = (d.prepare("SELECT COUNT(*) n FROM group_members WHERE jid = ? AND in_group = 1").get(jid) as { n: number }).n;
  const last = d.prepare("SELECT size FROM group_size WHERE jid = ? ORDER BY at DESC LIMIT 1").get(jid) as { size: number } | undefined;
  if (last?.size !== n) d.prepare("INSERT INTO group_size (jid, size) VALUES (?, ?)").run(jid, n);
  d.prepare("UPDATE groups SET size = ? WHERE jid = ?").run(n, jid);
}

/** Evento group-participants.update da Evolution. */
export function webhookParticipantes(data: unknown): string {
  const d = (data || {}) as { id?: string; groupJid?: string; action?: string; author?: string; participants?: Part[] };
  const jid = d.id || d.groupJid || "";
  if (!jid.endsWith("@g.us") || !nossosGrupos().some((g) => g.jid === jid)) return "participantes: grupo fora da análise";
  const act = String(d.action || "").toLowerCase();
  if (act !== "add" && act !== "remove") return `participantes: ${act || "sem ação"} ignorado`;
  const author = d.author ? chaveMembro(d.author) : null;
  const membros = (d.participants || []).map(chaveMembro).filter(Boolean);
  // sem o ponto de partida (primeira conferência), só guarda o evento: a lista de membros vem da conferência
  const temBase = !!db().prepare("SELECT 1 FROM group_members WHERE jid = ? LIMIT 1").get(jid);
  for (const m of membros) {
    // remove pelo próprio membro (ou sem autor) = saiu; por um admin = removido
    const acao: Acao = act === "add" ? "entrou" : author && author !== m ? "removido" : "saiu";
    if (temBase) registrar(jid, m, acao, "webhook", author);
    else db().prepare("INSERT INTO group_events (jid, member, action, author, source) VALUES (?, ?, ?, ?, 'webhook')").run(jid, m, acao, author);
  }
  if (temBase) guardarTamanho(jid);
  return `participantes: ${membros.length} ${act === "add" ? "entrada(s)" : "saída(s)"}`;
}

/** Conferência: participantes de verdade x banco. */
export async function conferirMembros(): Promise<string> {
  const s = getSettings();
  const evo = new Evolution(s);
  if (!evo.configured) return "evolution não configurada";
  const out: string[] = [];
  for (const g of nossosGrupos()) {
    let info;
    try {
      info = await evo.groupInfo(g.jid);
    } catch (e) {
      out.push(`${g.name}: ${(e as Error).message.slice(0, 80)}`);
      continue;
    }
    const agora = new Set((info.participants || []).map(chaveMembro).filter(Boolean));
    if (!agora.size) continue;
    const d = db();
    const rows = d.prepare("SELECT member, in_group FROM group_members WHERE jid = ?").all(g.jid) as { member: string; in_group: number }[];
    if (!rows.length) {
      const ins = d.prepare("INSERT OR IGNORE INTO group_members (jid, member, in_group) VALUES (?, ?, 1)");
      for (const m of agora) ins.run(g.jid, m);
      guardarTamanho(g.jid);
      out.push(`${g.name}: ${agora.size} membros guardados (ponto de partida)`);
      continue;
    }
    const dentro = new Set(rows.filter((r) => r.in_group).map((r) => r.member));
    let ent = 0;
    let sai = 0;
    for (const m of agora)
      if (!dentro.has(m)) {
        registrar(g.jid, m, "entrou", "conferencia");
        ent++;
      }
    for (const m of dentro)
      if (!agora.has(m)) {
        registrar(g.jid, m, "saiu", "conferencia");
        sai++;
      }
    guardarTamanho(g.jid);
    if (ent || sai) out.push(`${g.name}: +${ent} −${sai} achados na conferência`);
  }
  return out.join("; ") || "sem mudanças";
}

type G = typeof globalThis & { __afiliadosMembros?: NodeJS.Timeout };
export function startMembros() {
  const g = globalThis as G;
  if (g.__afiliadosMembros) return;
  const run = () =>
    conferirMembros()
      .then((r) => r !== "sem mudanças" && log("info", `Membros: ${r}`))
      .catch((e) => log("warn", `Membros: ${(e as Error).message}`));
  setTimeout(run, 20_000);
  g.__afiliadosMembros = setInterval(run, 5 * 60_000);
}
