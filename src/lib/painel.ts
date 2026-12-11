/**
 * Números do painel no modelo das fontes (Arthur, 10/dez: "agora a gente está no sistema de pegar dos outros grupos").
 *
 * O número leitor lê os grupos fonte, o painel monta o post no nosso formato e posta no grupo do nicho. Aqui só se lê:
 * por grupo nosso (um por nicho de lib/nichosfonte), o que saiu hoje, o que está na fila, o que a prévia das fontes leu
 * nas últimas 24 h e por que o resto não foi; e, juntando os grupos, os últimos posts, os dias e as fontes que mais rendem.
 */
import { db } from "./db.ts";
import { todayTz } from "./grade.ts";
import { FONTE_PREFIXO, fontesNaGradeLigado, motivosDasFontes } from "./fontesgrade.ts";
import { previaPronta } from "./fontesprevia.ts";
import { grupoDoNicho, LISTA_NICHOS_FONTE, type NichoFonteId } from "./nichosfonte.ts";

const SP = "'-3 hours'";

export type ResumoGrupo = {
  nicho: NichoFonteId;
  nome: string;
  jid: string | null;
  grupo: string | null;
  membros: number | null;
  ligado: boolean;
  hoje: { postados: number; fila: number; falhas: number };
  ultimoPost: string | null;
  fontes: number;
  /** prévia das fontes (últimas 24 h): ofertas do ML lidas, que foram ao grupo e as barradas por motivo */
  leitura: { lidas: number; foram: number; barradas: { motivo: string; n: number }[] } | null;
  dias: { day: string; n: number }[];
};

export type PostRecente = {
  id: number;
  nicho: NichoFonteId;
  grupo: string;
  title: string;
  fonte: string;
  por: number | null;
  de: number | null;
  pct: number | null;
  pkey: string;
  link: string | null;
  image_url: string | null;
  status: string;
  error: string | null;
  quando: string | null;
};

/** "Fontes · #177 PROMOS RADAR DO HOMEM" → "#177 PROMOS RADAR DO HOMEM" */
export const nomeDaFonte = (source: string | null) => String(source || "").replace(FONTE_PREFIXO, "").trim() || "Outros";

/** Dias de 14 para trás até hoje, em São Paulo. */
function ultimosDias(n: number): string[] {
  const hoje = todayTz();
  const base = Date.parse(`${hoje}T12:00:00Z`);
  return Array.from({ length: n }, (_, i) => new Date(base - (n - 1 - i) * 86400e3).toISOString().slice(0, 10));
}

async function resumoDoNicho(id: NichoFonteId): Promise<ResumoGrupo> {
  const n = LISTA_NICHOS_FONTE.find((x) => x.id === id)!;
  const d = db();
  const g = grupoDoNicho(n);
  const day = todayTz();
  const dias = ultimosDias(14);
  const fontes = (d.prepare("SELECT COUNT(*) c FROM groups WHERE role = ?").get(n.papelFonte) as { c: number }).c;
  if (!g) return { nicho: id, nome: n.nome, jid: null, grupo: null, membros: null, ligado: false, hoje: { postados: 0, fila: 0, falhas: 0 }, ultimoPost: null, fontes, leitura: null, dias: dias.map((day) => ({ day, n: 0 })) };
  const hoje = d
    .prepare(
      `SELECT SUM(day = ? AND status = 'sent') postados, SUM(status = 'biblioteca') fila, SUM(day = ? AND status IN ('failed','missed')) falhas
       FROM grade WHERE jid = ? AND (day = ? OR status = 'biblioteca')`,
    )
    .get(day, day, g.jid, day) as { postados: number | null; fila: number | null; falhas: number | null };
  const membros = (d.prepare("SELECT size FROM groups WHERE jid = ?").get(g.jid) as { size: number | null } | undefined)?.size ?? null;
  const ultimo = (d.prepare("SELECT MAX(sent_at) t FROM grade WHERE jid = ? AND status = 'sent'").get(g.jid) as { t: string | null }).t;
  const porDia = new Map(
    (
      d
        .prepare(`SELECT date(sent_at, ${SP}) day, COUNT(*) n FROM grade WHERE jid = ? AND status = 'sent' AND sent_at >= datetime('now', '-15 days') GROUP BY day`)
        .all(g.jid) as { day: string; n: number }[]
    ).map((r) => [r.day, r.n]),
  );
  let leitura: ResumoGrupo["leitura"] = null;
  const previa = previaPronta(id);
  if (previa) {
    const itens = previa.itens.filter((i) => i.ok);
    const motivos = await motivosDasFontes(id, itens).catch(() => ({}) as Record<string, string>);
    const conta = new Map<string, number>();
    for (const m of Object.values(motivos)) conta.set(m, (conta.get(m) || 0) + 1);
    leitura = {
      lidas: itens.length,
      foram: itens.length - Object.keys(motivos).length,
      barradas: [...conta].map(([motivo, n]) => ({ motivo, n })).sort((a, b) => b.n - a.n),
    };
  }
  return {
    nicho: id,
    nome: n.nome,
    jid: g.jid,
    grupo: g.name,
    membros,
    ligado: fontesNaGradeLigado(id),
    hoje: { postados: hoje.postados || 0, fila: hoje.fila || 0, falhas: hoje.falhas || 0 },
    ultimoPost: ultimo ? ultimo.replace(" ", "T") + "Z" : null,
    fontes,
    leitura,
    dias: dias.map((day) => ({ day, n: porDia.get(day) || 0 })),
  };
}

export async function resumoPainel() {
  const grupos = await Promise.all(LISTA_NICHOS_FONTE.map((n) => resumoDoNicho(n.id)));
  const jids = grupos.filter((g) => g.jid);
  const nichoDe = new Map(jids.map((g) => [g.jid!, g]));
  const d = db();
  const marcas = jids.map(() => "?").join(",");
  const recentes: PostRecente[] = jids.length
    ? (
        d
          .prepare(
            `SELECT id, jid, title, source, por, de, pct, pkey, link, image_url, status, error, COALESCE(sent_at, slot_at) quando
             FROM grade WHERE jid IN (${marcas}) AND status IN ('sent','failed')
             ORDER BY datetime(COALESCE(sent_at, slot_at)) DESC LIMIT 12`,
          )
          .all(...jids.map((g) => g.jid)) as (Omit<PostRecente, "nicho" | "grupo" | "fonte"> & { jid: string; source: string | null })[]
      ).map(({ jid, source, quando, ...r }) => ({
        ...r,
        nicho: nichoDe.get(jid)!.nicho,
        grupo: nichoDe.get(jid)!.nome,
        fonte: nomeDaFonte(source),
        quando: quando && !quando.includes("T") ? quando.replace(" ", "T") + "Z" : quando,
      }))
    : [];
  const porFonte = jids.length
    ? (
        d
          .prepare(
            `SELECT jid, source, COUNT(*) n FROM grade WHERE jid IN (${marcas}) AND status = 'sent' AND source LIKE ?
             AND sent_at >= datetime('now', '-7 days') GROUP BY jid, source ORDER BY n DESC LIMIT 8`,
          )
          .all(...jids.map((g) => g.jid), `${FONTE_PREFIXO}%`) as { jid: string; source: string; n: number }[]
      ).map((r) => ({ fonte: nomeDaFonte(r.source), nicho: nichoDe.get(r.jid)!.nicho, n: r.n }))
    : [];
  return { geradoEm: Date.now(), grupos, recentes, porFonte };
}
