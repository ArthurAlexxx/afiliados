import { db, log } from "@/lib/db";
import { Evolution, PAPEIS, evoDe, esquecerEstadoLeitor, type Papel } from "@/lib/evolution";
import { getSettings, webhookUrl, evolutionManagedByEnv } from "@/lib/settings";
import { ensureEvolution, syncGroups } from "@/lib/bootstrap";
import { sendProductPost } from "@/lib/productpost";
import { nichoFonte } from "@/lib/nichosfonte";

export const dynamic = "force-dynamic";

export type NumeroStatus = {
  papel: Papel;
  instance: string;
  /** instância ainda não existe na Evolution (o leitor só é criado quando o Arthur pede o QR) */
  criado: boolean;
  state: string;
  error?: string;
  profile?: { name: string | null; pic: string | null; numero: string | null };
  webhook: boolean;
  /** grupos em que o número está, e quantos deles são fonte */
  grupos: number;
  fontes: number;
};

const ehPapel = (v: unknown): v is Papel => PAPEIS.includes(v as Papel);

async function statusDo(papel: Papel, url: string): Promise<NumeroStatus> {
  const evo = evoDe(papel);
  const conta = db()
    .prepare("SELECT COUNT(*) n, SUM(role IN ('source','babysource','mensource')) f FROM groups WHERE ',' || via || ',' LIKE ?")
    .get(`%,${evo.instance},%`) as { n: number; f: number | null };
  const out: NumeroStatus = { papel, instance: evo.instance, criado: true, state: "close", webhook: false, grupos: conta.n, fontes: conta.f || 0 };
  try {
    out.state = (await evo.connectionState())?.instance?.state || "desconhecido";
  } catch (e) {
    const msg = (e as Error).message;
    if (/404|not exist|not found/i.test(msg)) out.criado = false;
    else out.error = msg;
    return out;
  }
  const [p, wh] = await Promise.all([evo.profile().catch(() => null), evo.findWebhook().catch(() => null)]);
  if (p) out.profile = { name: p.name, pic: p.pic, numero: p.jid ? p.jid.split("@")[0].split(":")[0] : null };
  out.webhook = Boolean(wh?.url && wh.enabled !== false && wh.url === url);
  return out;
}

/** Status dos dois números (principal e leitor) e do webhook. */
export async function GET() {
  const s = getSettings();
  const managed = evolutionManagedByEnv();
  const url = webhookUrl(s);
  if (!new Evolution(s).configured) return Response.json({ configured: false, managed, webhookUrl: url, numeros: [] });
  const numeros = await Promise.all(PAPEIS.map((p) => statusDo(p, url)));
  return Response.json({ configured: true, managed, webhookUrl: url, numeros });
}

/**
 * Ações de um número (papel: principal | leitor; sem papel = principal):
 * connect (QR ou código; cria a instância se não existir) | logout | setWebhook | syncGroups | bootstrap | testSend
 * | createGroup (subject + participants; cria o grupo e já sincroniza a lista de grupos do painel).
 */
export async function POST(req: Request) {
  const s = getSettings();
  const body = (await req.json()) as { action: string; papel?: Papel; codes?: string[]; number?: string; text?: string; imageUrl?: string; discountPct?: number; brand?: boolean; subject?: string; participants?: string[]; description?: string; nicho?: string };
  const { action, number, imageUrl } = body;
  const papel: Papel = ehPapel(body.papel) ? body.papel : "principal";
  const evo = evoDe(papel, s);
  try {
    if (action === "connect") {
      try {
        const st = await evo.connectionState();
        if (st?.instance?.state === "open") return Response.json({ ok: true, state: "open" });
      } catch (e) {
        // instância ainda não existe: cria (o webhook é ligado logo depois, pelo bootstrap)
        if (/404|not found|não encontrad|does not exist|not exist/i.test((e as Error).message)) {
          const created = await evo.createInstance(number);
          void ensureEvolution().catch(() => {});
          if (created?.qrcode?.base64 || created?.qrcode?.pairingCode) return Response.json({ ok: true, created: true, ...created.qrcode });
        } else throw e;
      }
      void ensureEvolution().catch(() => {});
      esquecerEstadoLeitor();
      const r = await evo.connect(number);
      return Response.json({ ok: true, base64: r.base64, code: r.code, pairingCode: r.pairingCode, state: r.instance?.state });
    }
    if (action === "logout") {
      await evo.logout();
      esquecerEstadoLeitor();
      return Response.json({ ok: true });
    }
    if (action === "syncGroups") {
      esquecerEstadoLeitor();
      return Response.json({ ok: true, count: await syncGroups(s) });
    }
    if (action === "entrarFontes") {
      // número leitor: entra nos convites (um por vez) e arquiva as conversas dos grupos de fonte; roda em segundo plano
      if (papel !== "leitor") throw new Error("Só para o número leitor.");
      const { entrarEArquivar } = await import("@/lib/leitor");
      void entrarEArquivar(body.codes || [], undefined, nichoFonte(body.nicho).papelFonte).catch((e) => log("error", `Número leitor: ${(e as Error).message}`));
      return Response.json({ ok: true, started: true });
    }
    if (action === "bootstrap") {
      return Response.json({ ok: true, result: await ensureEvolution() });
    }
    if (action === "setWebhook") {
      const url = webhookUrl(s);
      if (!url) throw new Error("Defina a URL pública do painel antes.");
      await evo.setWebhook(url);
      return Response.json({ ok: true, url });
    }
    if (action === "testSend") {
      if (!number) throw new Error("Informe o grupo/número");
      // o teste sai igual a um post de verdade (Arthur, 05/dez): "📉 Baixou X%" em cima do nome,
      // card de desconto na foto e a marca d'água do grupo. Desconto: o informado ou o DE/POR do texto.
      const r = await sendProductPost(number, body.text || "", { imageUrl, discountPct: body.discountPct, brand: body.brand }, s);
      return Response.json({ ok: true, ...r });
    }
    if (action === "createGroup") {
      const subject = (body.subject || "").trim();
      const participants = (body.participants || []).map((n) => n.replace(/\D/g, "")).filter(Boolean);
      if (!subject || !participants.length) throw new Error("Informe o nome do grupo e ao menos um número.");
      const g = await evo.createGroup(subject, participants, body.description);
      const jid = String(g.id || g.groupJid || "");
      if (!jid) throw new Error("A Evolution não devolveu o id do grupo.");
      log("info", `Grupo criado: ${subject} (${jid})`);
      await syncGroups(s).catch(() => 0);
      return Response.json({ ok: true, jid, subject });
    }
    return Response.json({ error: "ação desconhecida" }, { status: 400 });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
