/**
 * Número leitor (WhatsApp pessoal do Arthur): entrar nos grupos de fonte e deixar essas conversas arquivadas
 * (Arthur, 10/dez: "entre nos grupos que fomos removidos, mas já deixe tudo no arquivados").
 * Um grupo por vez, com intervalo, para o WhatsApp não estranhar. Nunca envia nada.
 */
import { db, log } from "./db.ts";
import { evoDe, viaDoGrupo, type Evolution } from "./evolution.ts";
import { getSettings, getState, setState } from "./settings.ts";

export type ResultadoLeitor = { grupo: string; jid: string | null; status: string };

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const codigoDe = (raw: string) => raw.replace(/.*chat\.whatsapp\.com\/(invite\/)?/, "").replace(/[^A-Za-z0-9].*$/, "");

function marcarVia(jid: string, instance: string) {
  const via = viaDoGrupo(jid);
  if (!via.includes(instance)) db().prepare("UPDATE groups SET via = ? WHERE jid = ?").run([...via, instance].sort().join(","), jid);
}

/** O leitor está no grupo? (os dados do grupo só vêm para quem é membro) */
async function estaNoGrupo(evo: Evolution, jid: string) {
  return evo.groupInfo(jid).then(
    (g) => Boolean(g && (g.subject || g.participants)),
    () => false,
  );
}

type Ultima = { key: { id: string; remoteJid: string; fromMe: boolean; participant?: string }; messageTimestamp?: number };

/** Já arquivado pelo painel (não repete a cada mensagem). */
const jaArquivado = (jid: string) => getState(`leitorArquivado:${jid}`) === "1";

/** Arquiva a conversa do grupo; a última mensagem vem do que a Evolution guardou ou da mensagem que acabou de chegar. */
export async function arquivar(evo: Evolution, jid: string, ultima?: Ultima): Promise<string> {
  if (!ultima) {
    const r = (await evo.findMessages(jid, 1).catch(() => []))[0] as { key?: { id?: string; fromMe?: boolean; participant?: string }; messageTimestamp?: number | string } | undefined;
    if (r?.key?.id) ultima = { key: { id: r.key.id, remoteJid: jid, fromMe: Boolean(r.key.fromMe), participant: r.key.participant }, messageTimestamp: Number(r.messageTimestamp) || undefined };
  }
  if (!ultima) return "arquiva quando chegar a próxima mensagem";
  return evo.archiveChat(jid, true, ultima).then(
    () => {
      setState(`leitorArquivado:${jid}`, "1");
      return "arquivado";
    },
    (e) => `não arquivou (${(e as Error).message.slice(0, 300)})`,
  );
}

/** Mensagem nova num grupo de fonte que chegou pelo leitor: arquiva a conversa uma vez (pedido do Arthur). */
export async function arquivarAoReceber(jid: string, ultima: Ultima) {
  if (jaArquivado(jid)) return;
  const r = await arquivar(evoDe("leitor"), jid, ultima);
  log(r === "arquivado" ? "info" : "warn", `Número leitor: conversa do grupo ${jid} ${r}`);
}

/**
 * 1) Para cada convite: lê o grupo, entra se o leitor ainda não está nele e arquiva.
 * 2) Confere todos os grupos de fonte já conhecidos: onde o leitor está, marca em `via` e arquiva.
 */
/** `papel`: papel de fonte do nicho dos convites (lib/nichosfonte), Mamãe & Bebê por padrão. */
export async function entrarEArquivar(convites: string[], intervaloMs = 45_000, papel = "babysource"): Promise<ResultadoLeitor[]> {
  const s = getSettings();
  const evo = evoDe("leitor", s);
  const out: ResultadoLeitor[] = [];
  const feitos = new Set<string>();
  let entrou = false;
  for (const raw of convites) {
    const code = codigoDe(raw);
    let jid: string | null = null;
    let nome = code;
    try {
      const info = await evo.inviteInfo(code);
      jid = String(info.id || "") || null;
      nome = String(info.subject || code);
      if (jid && (await estaNoGrupo(evo, jid))) {
        out.push({ grupo: nome, jid, status: "já estava" });
      } else {
        if (entrou) await espera(intervaloMs);
        await evo.acceptInvite(code);
        entrou = true;
        out.push({ grupo: nome, jid, status: "entrou" });
        await espera(5000); // a conversa aparece no aparelho antes de arquivar
      }
      if (jid) {
        db()
          .prepare(
            `INSERT INTO groups (jid, name, role) VALUES (?, ?, ?)
             ON CONFLICT(jid) DO UPDATE SET name = excluded.name, role = CASE WHEN COALESCE(groups.role, 'none') = 'none' THEN excluded.role ELSE groups.role END`,
          )
          .run(jid, nome, papel);
        marcarVia(jid, evo.instance);
        out[out.length - 1].status += ` · ${await arquivar(evo, jid)}`;
        feitos.add(jid);
      }
    } catch (e) {
      out.push({ grupo: nome, jid, status: `erro: ${(e as Error).message.slice(0, 160)}` });
    }
  }
  const fontes = db().prepare("SELECT jid, name FROM groups WHERE role IN ('source','babysource','mensource')").all() as { jid: string; name: string }[];
  for (const g of fontes) {
    if (feitos.has(g.jid) || !(await estaNoGrupo(evo, g.jid))) continue;
    marcarVia(g.jid, evo.instance);
    out.push({ grupo: g.name, jid: g.jid, status: `já estava · ${await arquivar(evo, g.jid)}` });
  }
  setState("leitorEntrada", JSON.stringify({ at: Date.now(), out }));
  log("info", `Número leitor: ${out.map((o) => `${o.grupo} (${o.status})`).join("; ") || "nenhum grupo de fonte"}`);
  return out;
}
