import { db, log } from "@/lib/db";
import { evoDe, viaDoGrupo } from "@/lib/evolution";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const CODE = /chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9]{18,24})/g;

/** Convites de grupos que aparecem nas mensagens dos grupos que já seguimos ("entre no nosso grupo 2"…). */
export function GET() {
  const rows = db().prepare("SELECT text, group_name FROM offers WHERE text LIKE '%chat.whatsapp.com%' ORDER BY id DESC LIMIT 3000").all() as { text: string; group_name: string }[];
  const found = new Map<string, { code: string; from: string; n: number }>();
  for (const r of rows) for (const m of r.text.matchAll(CODE)) {
    const f = found.get(m[1]) || { code: m[1], from: r.group_name, n: 0 };
    f.n++;
    found.set(m[1], f);
  }
  return Response.json({ codes: [...found.values()] });
}

/**
 * Arthur (22/nov): "entre em mais quantos grupos precisar". Para cada convite: lê o nome, entra
 * e marca como origem só de preço (promo=0, fotos não usadas: pode ter marca d'água; o grupo de ofertas boas lê todos). `check` só lê os nomes, sem entrar.
 */
export async function POST(req: Request) {
  const { codes, check } = (await req.json()) as { codes: string[]; check?: boolean };
  const s = getSettings();
  // quem entra é sempre o principal: o leitor é o WhatsApp pessoal do Arthur e nunca entra nem sai de grupo pelo painel
  const evo = evoDe("principal", s);
  const out: { code: string; subject?: string; size?: number; jid?: string; status: string }[] = [];
  for (const raw of (codes || []).slice(0, 40)) {
    const code = raw.replace(/.*chat\.whatsapp\.com\/(invite\/)?/, "").replace(/[^A-Za-z0-9].*$/, "");
    try {
      const info = await evo.inviteInfo(code);
      const jid = String(info.id || "");
      const subject = String(info.subject || "");
      if (check) {
        out.push({ code, subject, size: Number(info.size) || undefined, jid, status: "lido" });
        continue;
      }
      const known = jid ? (db().prepare("SELECT role FROM groups WHERE jid = ?").get(jid) as { role: string } | undefined) : undefined;
      const entra = !known || known.role === "none";
      if (entra) {
        await evo.acceptInvite(code);
        await new Promise((r) => setTimeout(r, 4000)); // devagar, para o WhatsApp não estranhar
      }
      if (jid) {
        db()
          .prepare(
            `INSERT INTO groups (jid, name, role, promo, follow, watermark) VALUES (?, ?, 'source', 0, 0, 1)
             ON CONFLICT(jid) DO UPDATE SET role = CASE WHEN groups.role IN ('destination','deals','general','baby','babysource','men','mensource') THEN groups.role ELSE 'source' END, name = excluded.name`,
          )
          .run(jid, subject);
        const via = viaDoGrupo(jid);
        if (!via.includes(evo.instance)) db().prepare("UPDATE groups SET via = ? WHERE jid = ?").run([...via, evo.instance].sort().join(","), jid);
      }
      out.push({ code, subject, size: Number(info.size) || undefined, jid, status: entra ? "entrou" : "já estava" });
    } catch (e) {
      out.push({ code, status: `erro: ${(e as Error).message.slice(0, 160)}` });
    }
  }
  const joined = out.filter((o) => o.status === "entrou");
  if (joined.length) log("info", `Entrei em ${joined.length} grupo(s) novo(s): ${joined.map((o) => o.subject).join(", ")}`);
  return Response.json({ ok: true, out });
}
