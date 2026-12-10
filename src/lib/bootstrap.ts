import { db, log } from "./db.ts";
import { AJUSTES_LEITOR, Evolution, PAPEIS, evoDe, leitorConectado, esquecerEstadoLeitor } from "./evolution.ts";
import { getSettings, getState, setState, webhookUrl, type Settings } from "./settings.ts";
import { LISTA_NICHOS_FONTE } from "./nichosfonte.ts";

/**
 * MELI_SAMPLE_LINK: um link de afiliado seu (meli.la). O painel descobre a etiqueta e configura
 * a troca de links sozinho (parâmetros + encurtador).
 */
async function learnAffiliate(s: Settings) {
  const link = process.env.MELI_SAMPLE_LINK;
  if (!link || getState("meliSample") === link) return;
  const { learnFromSampleLink } = await import("./affiliate.ts");
  const r = await learnFromSampleLink(link);
  log("info", `Link de exemplo ${link}: etiqueta "${r.tag || "?"}", matt_tool "${r.tool || "?"}" (${r.trail.map((u) => u.split("?")[0]).join(" → ")})`);
  if (!r.tag) return;
  const { saveSettings } = await import("./settings.ts");
  saveSettings({
    meliStrategy: s.meliCookie ? s.meliStrategy : "params",
    meliTag: r.tag,
    meliMattTool: r.tool || s.meliMattTool,
    shortener: s.shortener === "none" ? "tinyurl" : s.shortener,
  });
  setState("meliSample", link);
  log("info", `Afiliado configurado: etiqueta ${r.tag}, links encurtados`);
}

/** Mesmo critério da prévia das fontes (fontesprevia.ts) para grupo de mamãe e bebê. */

/**
 * Atualiza a lista de grupos e guarda em `via` quais números estão em cada grupo (o leitor só nos grupos já conhecidos).
 * Um número que não respondeu (desconectado, fora do ar) mantém o que já estava guardado.
 */
export async function syncGroups(s: Settings = getSettings()) {
  const lidos = new Map<string, { id: string; subject: string; size?: number }[]>();
  let erroPrincipal: Error | null = null;
  for (const papel of PAPEIS) {
    if (papel === "leitor" && !(await leitorConectado(s))) continue;
    const evo = evoDe(papel, s);
    try {
      const list = await evo.fetchAllGroups();
      if (Array.isArray(list)) lidos.set(evo.instance, list);
    } catch (e) {
      if (papel === "principal") erroPrincipal = e as Error;
      else log("warn", `Grupos do número leitor: ${(e as Error).message}`);
    }
  }
  const upsert = db().prepare(
    `INSERT INTO groups (jid, name, size, updated_at) VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(jid) DO UPDATE SET name = excluded.name, size = excluded.size, updated_at = excluded.updated_at`,
  );
  const vistos = new Map<string, Set<string>>();
  const principal = s.evolutionInstance;
  const conhecido = db().prepare("SELECT 1 FROM groups WHERE jid = ?");
  for (const [inst, list] of lidos)
    for (const g of list) {
      // o leitor é o WhatsApp pessoal do Arthur: dos grupos dele, só entram na lista os que o painel já conhece e os com
      // nome de algum nicho das fontes (fontes possíveis); família e amigos ficam de fora
      if (inst !== principal && !conhecido.get(g.id) && !LISTA_NICHOS_FONTE.some((n) => n.nomeNaLista.test(g.subject || ""))) continue;
      upsert.run(g.id, g.subject || g.id, g.size || 0);
      (vistos.get(g.id) || vistos.set(g.id, new Set()).get(g.id)!).add(inst);
    }
  const setVia = db().prepare("UPDATE groups SET via = ? WHERE jid = ?");
  for (const g of db().prepare("SELECT jid, via FROM groups").all() as { jid: string; via: string }[]) {
    // instâncias lidas agora valem pelo que veio; as que não foram lidas ficam como estavam
    const via = new Set(g.via.split(",").filter((i) => i && !lidos.has(i)));
    for (const i of vistos.get(g.jid) || []) via.add(i);
    const v = [...via].sort().join(",");
    if (v !== g.via) setVia.run(v, g.jid);
  }
  // o principal fora do ar (ou limitado pelo WhatsApp) não segura os grupos do leitor, mas a falha aparece
  if (erroPrincipal) throw erroPrincipal;
  return vistos.size;
}

function re(v?: string) {
  if (!v) return null;
  try {
    return new RegExp(v, "i");
  } catch {
    return null;
  }
}

/**
 * Configuração inicial dos grupos pelo nome (variáveis AUTO_SOURCE_GROUPS, AUTO_DEST_GROUP, AUTO_WATERMARK_GROUPS,
 * todas regex). Aplicada uma vez e só em grupos sem papel definido, para não desfazer o que for mudado no painel.
 * Depois importa o histórico dos grupos de origem para o banco de ofertas e fotos.
 */
async function autoSetupGroups(s: Settings) {
  const src = re(process.env.AUTO_SOURCE_GROUPS);
  const dest = re(process.env.AUTO_DEST_GROUP);
  const wm = re(process.env.AUTO_WATERMARK_GROUPS);
  if (!src && !dest && !wm) return;
  const sig = [src, dest, wm].map(String).join("|");
  if (getState("autoGroups") === sig) return;

  const state = await evoDe("principal", s).connectionState().catch(() => null);
  if (state?.instance?.state !== "open") return;
  const n = await syncGroups(s);
  if (!n) return;
  const rows = db().prepare("SELECT jid, name, role FROM groups").all() as { jid: string; name: string; role: string }[];
  const setRole = db().prepare("UPDATE groups SET role = ? WHERE jid = ?");
  const setWm = db().prepare("UPDATE groups SET watermark = 1 WHERE jid = ?");
  const done: string[] = [];
  for (const g of rows) {
    if (g.role === "none" && dest?.test(g.name)) {
      setRole.run("destination", g.jid);
      done.push(`${g.name} → destino`);
    } else if (g.role === "none" && src?.test(g.name)) {
      setRole.run("source", g.jid);
      done.push(`${g.name} → origem`);
    }
    if (wm?.test(g.name)) setWm.run(g.jid);
  }
  setState("autoGroups", sig);
  if (done.length) log("info", `Grupos configurados automaticamente: ${done.join(", ")}`);

  if (!getState("historyImported")) {
    const { importHistory } = await import("./curation.ts");
    const r = await importHistory();
    setState("historyImported", new Date().toISOString());
    return r;
  }
}

/** Aponta o webhook de uma instância para este painel (só se estiver diferente). */
async function ensureWebhook(evo: Evolution, url: string, quem: string) {
  const current = await evo.findWebhook().catch(() => null);
  const faltaEvento = evo.webhookEvents.some((e) => !(current?.events || []).includes(e));
  if (!current || current.url !== url || current.enabled === false || faltaEvento) {
    await evo.setWebhook(url);
    log("info", `Webhook do ${quem} configurado para ${url.replace(/token=.*/, "token=•••")}`);
  }
}

/**
 * Deixa a Evolution pronta sem nenhuma configuração manual:
 * 1) cria a instância do número principal se ela não existir;
 * 2) aponta o webhook dos dois números para este painel (o leitor só se já foi criado na tela de Configurações).
 * Roda na inicialização e é repetido a cada 10 minutos (idempotente).
 */
export async function ensureEvolution(): Promise<string> {
  const s = getSettings();
  const evo = evoDe("principal", s);
  if (!evo.configured) return "evolution não configurada";

  try {
    await evo.connectionState();
  } catch (e) {
    if (/404|not exist|not found/i.test((e as Error).message)) {
      await evo.createInstance();
      log("info", `Instância "${s.evolutionInstance}" criada na Evolution API`);
    } else {
      log("warn", `Evolution indisponível: ${(e as Error).message}`);
      return "evolution indisponível";
    }
  }

  const url = webhookUrl(s);
  if (!url) return "sem URL pública para o webhook";
  try {
    await ensureWebhook(evo, url, "número principal");
  } catch (e) {
    log("warn", `Não consegui configurar o webhook: ${(e as Error).message}`);
    return "falha no webhook";
  }
  esquecerEstadoLeitor();
  const leitor = evoDe("leitor", s);
  const existe = await leitor.connectionState().then(() => true, () => false);
  if (existe) {
    await ensureWebhook(leitor, url, "número leitor").catch((e) => log("warn", `Webhook do número leitor: ${(e as Error).message}`));
    // WhatsApp pessoal: nunca marca como lido nem fica online pelo painel
    const atual = await leitor.findSettings().catch(() => null);
    if (!atual || (Object.keys(AJUSTES_LEITOR) as (keyof typeof AJUSTES_LEITOR)[]).some((k) => atual[k] !== AJUSTES_LEITOR[k]))
      await leitor.setSettings(AJUSTES_LEITOR).then(
        () => log("info", "Número leitor: sem marcar como lido, sem ficar online"),
        (e) => log("warn", `Ajustes do número leitor: ${(e as Error).message}`),
      );
  }

  await learnAffiliate(s).catch((e) => log("warn", `Link de afiliado de exemplo: ${(e as Error).message}`));
  await autoSetupGroups(s).catch((e) => log("warn", `Configuração automática dos grupos: ${(e as Error).message}`));
  return "ok";
}

type G = typeof globalThis & { __afiliadosBoot?: NodeJS.Timeout };
export function startBootstrap() {
  const g = globalThis as G;
  if (g.__afiliadosBoot) return;
  const run = () => ensureEvolution().catch((e) => log("warn", `Bootstrap: ${(e as Error).message}`));
  setTimeout(run, 5000);
  g.__afiliadosBoot = setInterval(run, 10 * 60 * 1000);
}
