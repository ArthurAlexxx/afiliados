import { createHash } from "node:crypto";
import { db, log } from "./db.ts";
import { getSettings } from "./settings.ts";

/**
 * Conversions API da Meta. Arthur (10/dez): "eu quero lead no grupo".
 *
 * O Lead / Concluir inscrição NÃO sai mais no toque do botão: a Meta contava 17
 * inscrições quando só 8 pessoas tinham entrado no grupo, e aprendia a achar quem
 * clica, não quem entra. Agora:
 * 1) o toque no botão (/entrar) só guarda os dados do clique (fbc, fbp, IP, navegador);
 * 2) quando a entrada no grupo é confirmada (webhook da Evolution ou conferência de
 *    5 min, lib/membros.ts), o servidor manda Lead + CompleteRegistration com os dados
 *    do clique mais recente daquele nicho (até 60 min antes) e o telefone do membro
 *    (com hash), para a Meta ligar a entrada ao anúncio.
 * Token: META_CAPI_TOKEN, ou o META_ADS_TOKEN do painel. Sem pixel ou token, não faz nada.
 */
const EVENTOS = ["Lead", "CompleteRegistration"];
const JANELA_MIN = 60;

let tabela = false;
function garantirTabela() {
  if (tabela) return;
  db().exec(`
    CREATE TABLE IF NOT EXISTS capi_cliques (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      nicho    TEXT NOT NULL,
      fbc      TEXT,
      fbp      TEXT,
      ip       TEXT,
      ua       TEXT,
      url      TEXT,
      at       INTEGER NOT NULL,         -- epoch ms
      usado_em INTEGER,                  -- epoch ms da entrada que usou este clique
      membro   TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_capi_cliques ON capi_cliques(nicho, at);
  `);
  tabela = true;
}

function credenciais(): { pixel: string; token: string } | null {
  const { metaPixelId, metaCapiToken, metaAdsToken } = getSettings();
  const token = metaCapiToken || metaAdsToken;
  if (!/^\d{5,20}$/.test(metaPixelId) || !token) return null;
  return { pixel: metaPixelId, token };
}

/** Toque no botão "Entrar no grupo": só guarda o clique, não manda evento. */
export function guardarCliqueCapi(req: Request, nicho: string): void {
  try {
    garantirTabela();
    const url = new URL(req.url);
    const cookies = Object.fromEntries(
      (req.headers.get("cookie") || "").split(";").map((c) => {
        const i = c.indexOf("=");
        return [c.slice(0, i).trim(), decodeURIComponent(c.slice(i + 1).trim())];
      }),
    );
    const fbclid = url.searchParams.get("fbclid");
    const fbc = cookies._fbc || (fbclid ? `fb.1.${Date.now()}.${fbclid}` : null);
    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || null;
    db()
      .prepare("INSERT INTO capi_cliques (nicho, fbc, fbp, ip, ua, url, at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(nicho, fbc, cookies._fbp || null, ip, (req.headers.get("user-agent") || "").slice(0, 400) || null, (req.headers.get("referer") || "").slice(0, 400) || null, Date.now());
  } catch {
    /* rastreio nunca derruba o botão */
  }
}

const sha = (v: string) => createHash("sha256").update(v).digest("hex");

/** Grupo → nicho da landing que manda gente pra ele. */
function nichoDoGrupo(jid: string): string | null {
  const g = db().prepare("SELECT role FROM groups WHERE jid = ?").get(jid) as { role: string } | undefined;
  if (!g) return null;
  return g.role === "baby" ? "bebe" : "perfume";
}

type Clique = { id: number; fbc: string | null; fbp: string | null; ip: string | null; ua: string | null; url: string | null };

/** Monta os eventos de uma entrada confirmada (exportado para o teste). */
export function eventosDaEntrada(membro: string, jid: string, clique: Clique | null, agoraS = Math.floor(Date.now() / 1000)) {
  const tel = membro.endsWith("@s.whatsapp.net") ? membro.split("@")[0].replace(/\D/g, "") : "";
  const user_data: Record<string, unknown> = { external_id: [sha(membro)] };
  if (tel) user_data.ph = [sha(tel)];
  if (clique) {
    if (clique.ip) user_data.client_ip_address = clique.ip;
    if (clique.ua) user_data.client_user_agent = clique.ua;
    if (clique.fbp) user_data.fbp = clique.fbp;
    if (clique.fbc) user_data.fbc = clique.fbc;
  }
  // "website" exige o navegador do clique; sem clique ligado, a entrada vai como "other"
  const site = !!clique?.ua;
  return EVENTOS.map((event_name) => ({
    event_name,
    event_time: agoraS,
    action_source: site ? "website" : "other",
    ...(site && clique?.url ? { event_source_url: clique.url } : {}),
    event_id: `entrada-${sha(`${jid}|${membro}`).slice(0, 32)}`,
    user_data,
    custom_data: { content_name: "entrada-grupo" },
  }));
}

/** Entrada confirmada num grupo nosso: manda Lead + Concluir inscrição pela CAPI. */
export function enviarEntradaCapi(jid: string, membro: string): void {
  try {
    const cred = credenciais();
    const nicho = nichoDoGrupo(jid);
    if (!cred || !nicho || !membro) return;
    garantirTabela();
    const d = db();
    const clique = d
      .prepare("SELECT id, fbc, fbp, ip, ua, url FROM capi_cliques WHERE nicho = ? AND usado_em IS NULL AND at >= ? ORDER BY at DESC LIMIT 1")
      .get(nicho, Date.now() - JANELA_MIN * 60_000) as Clique | undefined;
    if (clique) d.prepare("UPDATE capi_cliques SET usado_em = ?, membro = ? WHERE id = ?").run(Date.now(), membro, clique.id);
    const eventos = eventosDaEntrada(membro, jid, clique ?? null);

    const versao = process.env.META_GRAPH_VERSION || "v27.0";
    const body = new URLSearchParams({ data: JSON.stringify(eventos), access_token: cred.token });
    const testCode = process.env.META_CAPI_TEST_CODE;
    if (testCode) body.set("test_event_code", testCode);
    fetch(`https://graph.facebook.com/${versao}/${cred.pixel}/events`, { method: "POST", body, signal: AbortSignal.timeout(8000) })
      .then(async (r) => {
        const txt = (await r.text()).slice(0, 300);
        if (!r.ok) log("warn", `CAPI entrada recusada (${r.status}): ${txt}`);
        else log("info", `CAPI: entrada no grupo enviada (${clique ? "com clique do anúncio" : "sem clique ligado"}): ${txt}`);
      })
      .catch((e) => log("warn", `CAPI entrada falhou: ${String(e)}`));
  } catch (e) {
    log("warn", `CAPI entrada: ${(e as Error).message}`);
  }
}
