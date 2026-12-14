import { sistemaPausado } from "./pausa";
import { trackClaude, claudeErro } from "./costs.ts";
import { motivoNacional } from "./origemperfume.ts";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { db, log, MEDIA_DIR } from "./db.ts";
import { getSettings, getState, setState } from "./settings.ts";

/**
 * Instagram automático: biblioteca de vídeos, legenda pela IA, agendamento e publicação de Reels
 * pela API oficial (Instagram API com login do Instagram, graph.instagram.com).
 *
 * Sem conta conectada (ou com "modo teste" ligado) o robô faz tudo menos falar com o Instagram:
 * o post é marcado como publicado com simulated = 1.
 */

const IG_GRAPH = "https://graph.instagram.com";
/**
 * Apps novos da Meta (2026) só usam o "login unificado" pelo portfólio empresarial: o acesso é um token de
 * usuário do sistema (não expira) em graph.facebook.com. Com IG_ACCESS_TOKEN + IG_USER_ID no Railway, vale esse modo;
 * sem eles, o login do Instagram (/api/instagram/oauth) continua disponível para apps antigos.
 */
const envToken = () => process.env.IG_ACCESS_TOKEN || "";
const envUserId = () => process.env.IG_USER_ID || "";
export const graph = () => (envToken() && envUserId() ? "https://graph.facebook.com" : IG_GRAPH);
export const IG_DIR = path.join(/*turbopackIgnore: true*/ MEDIA_DIR, "instagram");

/* ---------------- configuração e conta ---------------- */

export type IgConfig = {
  /** approve: cada post espera o ok no painel · auto: publica sozinho no horário */
  mode: "approve" | "auto";
  /** horários fixos do dia (fuso do painel) que o robô preenche com o próximo vídeo */
  slots: string[];
  /** preencher os horários sozinho com os vídeos que ainda não foram postados */
  fillSlots: boolean;
  /** modo teste: não chama o Instagram, só simula */
  dryRun: boolean;
  /** palavra que dispara a DM (fase 3) */
  keyword: string;
  /** link mandado no direct (landing page ou convite do grupo) */
  groupLink: string;
  /** DM automática para quem comentar com interesse (palavra-chave, elogio, emoji) */
  autoDm: boolean;
  /** palavras que sempre disparam a DM, além da `keyword` */
  dmKeywords: string[];
  /** usar a IA para reconhecer elogios e interesse ("amei", "que lindo", "😍") */
  dmUseAi: boolean;
  /** texto da DM; {link} vira o link e {nome} o @ da pessoa */
  dmText: string;
  /** responder o comentário em público avisando do direct */
  publicReply: boolean;
  /** respostas públicas (sorteia uma) */
  publicReplyTexts: string[];
};

const DEFAULT_CONFIG: IgConfig = {
  mode: "approve",
  slots: ["12:00", "20:00"],
  fillSlots: false,
  dryRun: true,
  keyword: "GRUPO",
  groupLink: "",
  autoDm: true,
  dmKeywords: ["GRUPO", "EU QUERO", "QUERO", "SAIBA MAIS", "LINK", "ONDE COMPRA", "QUANTO"],
  dmUseAi: true,
  dmText:
    "Fala, {nome}! 👊 Que bom que curtiu! Aqui o link do 2R Clube de Ofertas · Estilo Masculino, onde a gente manda todo dia perfume, relógio, tênis e acessórios com desconto de verdade:\n\n{link}\n\nQualquer dúvida é só chamar aqui 😉",
  publicReply: true,
  publicReplyTexts: ["Te mandei no direct! 📩", "Corre no direct que te mandei o link 👊", "Te chamei no direct! 😉", "Enviei no seu direct 📩"],
};

export function igConfig(): IgConfig {
  try {
    return { ...DEFAULT_CONFIG, ...JSON.parse(getState("igConfig") || "{}") };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveIgConfig(p: Partial<IgConfig>) {
  const cur = igConfig();
  const next: IgConfig = { ...cur, ...p };
  next.slots = (next.slots || []).filter((s) => /^\d{2}:\d{2}$/.test(s)).sort();
  if (next.mode !== "auto") next.mode = "approve";
  next.dmKeywords = (next.dmKeywords || []).map((k) => String(k).trim()).filter(Boolean);
  next.publicReplyTexts = (next.publicReplyTexts || []).map((k) => String(k).trim()).filter(Boolean);
  setState("igConfig", JSON.stringify(next));
  return next;
}

type IgAccount = { userId: string; username: string; token: string; expiresAt: string; connectedAt: string };

export function igAccount(): IgAccount | null {
  if (envToken() && envUserId())
    return { userId: envUserId(), username: process.env.IG_USERNAME || getState("igEnvUsername") || "", token: envToken(), expiresAt: "", connectedAt: "" };
  try {
    const a = JSON.parse(getState("igAccount") || "null") as IgAccount | null;
    return a?.token ? a : null;
  } catch {
    return null;
  }
}

/** O que a tela pode ver da conta (sem o token). */
export function igAccountPublic() {
  const a = igAccount();
  return a
    ? { connected: true, mode: envToken() ? "system_user" : "instagram_login", userId: a.userId, username: a.username, expiresAt: a.expiresAt || null, connectedAt: a.connectedAt || null }
    : { connected: false };
}

const appId = () => process.env.IG_APP_ID || "";
const appSecret = () => process.env.IG_APP_SECRET || "";
const redirectUri = () => `${getSettings().publicUrl.replace(/\/$/, "")}/api/instagram/oauth`;

/** Link para o Arthur autorizar a conta (Business Login for Instagram). */
export function oauthUrl(state: string) {
  if (!appId()) throw new Error("IG_APP_ID não configurado");
  const scope = [
    "instagram_business_basic",
    "instagram_business_content_publish",
    "instagram_business_manage_comments",
    "instagram_business_manage_messages",
  ].join(",");
  const q = new URLSearchParams({ client_id: appId(), redirect_uri: redirectUri(), response_type: "code", scope, state });
  return `https://www.instagram.com/oauth/authorize?${q}`;
}

/** Troca o código do login por um token de 60 dias e guarda a conta. */
export async function finishOauth(code: string) {
  const form = new URLSearchParams({ client_id: appId(), client_secret: appSecret(), grant_type: "authorization_code", redirect_uri: redirectUri(), code });
  const short = (await ig("https://api.instagram.com/oauth/access_token", { method: "POST", body: form })) as { access_token: string; user_id: number | string };
  const long = (await ig(`${IG_GRAPH}/access_token?${new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: appSecret(), access_token: short.access_token })}`)) as {
    access_token: string;
    expires_in: number;
  };
  const me = (await ig(`${IG_GRAPH}/me?${new URLSearchParams({ fields: "user_id,username", access_token: long.access_token })}`)) as { user_id: string; username: string };
  const acc: IgAccount = {
    userId: String(me.user_id || short.user_id),
    username: me.username,
    token: long.access_token,
    expiresAt: new Date(Date.now() + long.expires_in * 1000).toISOString(),
    connectedAt: new Date().toISOString(),
  };
  setState("igAccount", JSON.stringify(acc));
  log("info", `Instagram conectado: @${acc.username}`);
  return acc;
}

export function disconnect() {
  setState("igAccount", "null");
  log("info", "Instagram desconectado");
}

/** O token dura 60 dias; renova quando faltam menos de 10. */
async function refreshToken() {
  if (envToken()) return learnUsername(); // token de usuário do sistema não expira
  const a = igAccount();
  if (!a) return;
  if (new Date(a.expiresAt).getTime() - Date.now() > 10 * 86400_000) return;
  const last = Number(getState("igRefreshTry") || 0);
  if (Date.now() - last < 6 * 3600_000) return;
  setState("igRefreshTry", String(Date.now()));
  try {
    const r = (await ig(`${IG_GRAPH}/refresh_access_token?${new URLSearchParams({ grant_type: "ig_refresh_token", access_token: a.token })}`)) as { access_token: string; expires_in: number };
    setState("igAccount", JSON.stringify({ ...a, token: r.access_token, expiresAt: new Date(Date.now() + r.expires_in * 1000).toISOString() }));
    log("info", "Instagram: token renovado por mais 60 dias");
  } catch (e) {
    log("error", `Instagram: não consegui renovar o token (${(e as Error).message})`);
  }
}

/** No modo usuário do sistema, descobre o @ da conta uma vez (só para mostrar na tela). */
async function learnUsername() {
  if (process.env.IG_USERNAME || getState("igEnvUsername") || Number(getState("igEnvUsernameTry") || 0) > Date.now() - 3600_000) return;
  setState("igEnvUsernameTry", String(Date.now()));
  try {
    const r = (await ig(`${graph()}/${envUserId()}?${new URLSearchParams({ fields: "username", access_token: envToken() })}`)) as { username?: string };
    if (r.username) {
      setState("igEnvUsername", r.username);
      log("info", `Instagram: conta @${r.username} conectada pelo usuário do sistema`);
    }
  } catch (e) {
    log("warn", `Instagram: token do usuário do sistema não funcionou (${(e as Error).message})`);
  }
}

export async function ig(url: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30000) });
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown> & { error?: { message?: string } };
  if (!res.ok || j.error) throw new Error(j.error?.message || `HTTP ${res.status}`);
  return j;
}

/**
 * Mensagem normal no direct (quem respondeu story ou mandou DM). No modo usuário do sistema
 * (graph.facebook.com) a Meta só aceita a DM normal pela Página ligada à conta, com o token da Página
 * (POST /{page-id}/messages); pelo id do Instagram ela recusa com "(#10) fora do período permitido".
 * A resposta privada a comentário continua indo pelo id do Instagram, que funciona.
 */
let pageCache: { pageId: string; token: string; at: number } | null = null;

async function igPage(acc: IgAccount): Promise<{ pageId: string; token: string } | null> {
  if (pageCache && Date.now() - pageCache.at < 6 * 3600_000) return pageCache;
  const r = (await ig(
    `https://graph.facebook.com/me/accounts?${new URLSearchParams({ fields: "id,access_token,instagram_business_account", limit: "100", access_token: acc.token })}`,
  )) as { data?: { id: string; access_token?: string; instagram_business_account?: { id: string } }[] };
  const p = (r.data || []).find((x) => x.instagram_business_account?.id === acc.userId && x.access_token);
  if (!p) return null;
  pageCache = { pageId: p.id, token: p.access_token!, at: Date.now() };
  return pageCache;
}

export async function sendIgText(recipientId: string, text: string) {
  const acc = igAccount();
  if (!acc) throw new Error("Instagram não conectado");
  const body = (token: string) => JSON.stringify({ recipient: { id: recipientId }, message: { text: text.slice(0, 1000) }, access_token: token });
  const init = (token: string) => ({ method: "POST", headers: { "content-type": "application/json" }, body: body(token) });
  if (envToken() && envUserId()) {
    let page: { pageId: string; token: string } | null = null;
    try {
      page = await igPage(acc);
    } catch (e) {
      log("warn", `Instagram: não achei a Página ligada à conta para mandar DM (${(e as Error).message}); tentando pelo id do Instagram`);
    }
    if (page) return ig(`https://graph.facebook.com/${page.pageId}/messages`, init(page.token));
  }
  return ig(`${graph()}/${acc.userId}/messages`, init(acc.token));
}

/* ---------------- arquivos ---------------- */

function secret() {
  return (process.env.SESSION_SECRET || "") + (process.env.ADMIN_PASSWORD || "") + "ig-media";
}

export type MediaKind = "reels" | "feed" | "cover" | "story";

export function signMedia(id: number, kind: MediaKind, exp: number) {
  return crypto.createHmac("sha256", secret()).update(`${id}:${kind}:${exp}`).digest("hex").slice(0, 32);
}

export function checkMediaSig(id: number, kind: MediaKind, exp: number, sig: string) {
  if (!exp || exp < Date.now() / 1000) return false;
  const good = signMedia(id, kind, exp);
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
}

/** Link público temporário (6 h) para a Meta baixar o vídeo. */
export function publicMediaUrl(id: number, kind: MediaKind) {
  // Sempre o domínio do próprio painel: o PUBLIC_URL pode ser o domínio de uma landing, que redireciona
  // tudo para a página (a Meta baixava HTML no lugar do vídeo e recusava com o erro 2207085).
  const base = (
    process.env.IG_MEDIA_BASE_URL ||
    (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : "") ||
    getSettings().publicUrl
  ).replace(/\/$/, "");
  if (!base) throw new Error("PUBLIC_URL não configurado: a Meta precisa de um link público para o vídeo");
  const exp = Math.floor(Date.now() / 1000) + 6 * 3600;
  const p = kind === "story" ? `story/${id}` : String(id);
  return `${base}/api/instagram/media/${p}?kind=${kind}&exp=${exp}&sig=${signMedia(id, kind, exp)}`;
}

/* ---------------- biblioteca ---------------- */

export type Offer = { title: string; de?: number | null; por: number };

export type IgVideo = {
  id: number;
  title: string;
  story_no: number | null;
  script: string;
  caption_hint: string;
  offers_json: string;
  reels_path: string | null;
  feed_path: string | null;
  cover_path: string | null;
  created_at: string;
};

export function listVideos() {
  const rows = db()
    .prepare(
      `SELECT v.*, (SELECT COUNT(*) FROM ig_posts p WHERE p.video_id = v.id AND p.status = 'published') AS published,
              (SELECT COUNT(*) FROM ig_posts p WHERE p.video_id = v.id AND p.status NOT IN ('published','canceled','failed')) AS pending
       FROM ig_videos v ORDER BY v.id DESC`,
    )
    .all() as (IgVideo & { published: number; pending: number })[];
  return rows.map(({ reels_path, feed_path, cover_path, offers_json, ...v }) => ({
    ...v,
    offers: safeJson<Offer[]>(offers_json, []),
    hasReels: Boolean(reels_path),
    hasFeed: Boolean(feed_path),
    hasCover: Boolean(cover_path),
  }));
}

export function getVideo(id: number) {
  return db().prepare("SELECT * FROM ig_videos WHERE id = ?").get(id) as IgVideo | undefined;
}

async function saveFile(file: File | null, name: string) {
  if (!file || !file.size) return null;
  fs.mkdirSync(IG_DIR, { recursive: true });
  const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  const p = path.join(IG_DIR, `${name}-${Date.now()}.${ext}`);
  fs.writeFileSync(p, Buffer.from(await file.arrayBuffer()));
  return p;
}

/** Cria (ou atualiza, com id) um vídeo a partir do formulário da tela. */
export async function saveVideo(fd: FormData) {
  const id = Number(fd.get("id") || 0);
  const cur = id ? getVideo(id) : undefined;
  if (id && !cur) throw new Error("vídeo não encontrado");
  const title = String(fd.get("title") ?? cur?.title ?? "").trim();
  if (!title) throw new Error("título obrigatório");
  const offersRaw = fd.get("offers");
  const offers = offersRaw ? safeJson<Offer[]>(String(offersRaw), []) : safeJson<Offer[]>(cur?.offers_json || "[]", []);
  const story = fd.get("storyNo");
  const reels = await saveFile(fd.get("reels") as File | null, "reels");
  if (!reels && !cur?.reels_path) throw new Error("o vídeo Reels (9:16) é obrigatório");
  const feed = await saveFile(fd.get("feed") as File | null, "feed");
  const cover = await saveFile(fd.get("cover") as File | null, "cover");
  const v = {
    title,
    story_no: story !== null && story !== "" ? Number(story) : (cur?.story_no ?? null),
    script: String(fd.get("script") ?? cur?.script ?? ""),
    caption_hint: String(fd.get("captionHint") ?? cur?.caption_hint ?? ""),
    // perfume nacional não entra no vídeo (o grupo é só de importado e árabe)
    offers_json: JSON.stringify(offers.filter((o) => o && o.title && Number(o.por) > 0 && !motivoNacional(null, o.title))),
    reels_path: reels || cur?.reels_path || null,
    feed_path: feed || cur?.feed_path || null,
    cover_path: cover || cur?.cover_path || null,
  };
  if (cur) {
    for (const [k, old] of [[reels, cur.reels_path], [feed, cur.feed_path], [cover, cur.cover_path]] as const) if (k && old) fs.rmSync(old, { force: true });
    db()
      .prepare("UPDATE ig_videos SET title=?, story_no=?, script=?, caption_hint=?, offers_json=?, reels_path=?, feed_path=?, cover_path=? WHERE id=?")
      .run(v.title, v.story_no, v.script, v.caption_hint, v.offers_json, v.reels_path, v.feed_path, v.cover_path, id);
    return id;
  }
  const r = db()
    .prepare("INSERT INTO ig_videos (title, story_no, script, caption_hint, offers_json, reels_path, feed_path, cover_path) VALUES (?,?,?,?,?,?,?,?)")
    .run(v.title, v.story_no, v.script, v.caption_hint, v.offers_json, v.reels_path, v.feed_path, v.cover_path);
  log("info", `Instagram: vídeo "${title}" entrou na biblioteca`);
  return Number(r.lastInsertRowid);
}

export function deleteVideo(id: number) {
  const v = getVideo(id);
  if (!v) return;
  const busy = db().prepare("SELECT COUNT(*) AS n FROM ig_posts WHERE video_id = ? AND status IN ('publishing')").get(id) as { n: number };
  if (busy.n) throw new Error("o vídeo está sendo publicado agora");
  for (const p of [v.reels_path, v.feed_path, v.cover_path]) if (p) fs.rmSync(p, { force: true });
  db().prepare("UPDATE ig_posts SET status = 'canceled' WHERE video_id = ? AND status IN ('draft','scheduled','held','failed')").run(id);
  db().prepare("DELETE FROM ig_videos WHERE id = ?").run(id);
}

/* ---------------- legenda pela IA ---------------- */

export type CaptionVariant = { caption: string; firstComment: string; angle: string };

/** Linha "vazia" que o Instagram não apaga (U+2800). */
const LINHA_VAZIA = "\u2800";

/**
 * Arthur, 08/dez: a legenda saía grudada ("tudo sem espaçamento, de uma linha do título com a parte de baixo e #").
 * Separa em blocos com uma linha em branco entre eles: gancho (1ª frase), corpo/chamada, hashtags.
 * A linha em branco leva um caractere invisível para o Instagram não juntar os blocos.
 */
export function formatarLegenda(caption: string): string {
  const linhas = caption
    .replace(/\u2800|\u2063|\u200b/g, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const tags: string[] = [];
  const texto: string[] = [];
  for (const l of linhas) {
    if (/^(#[\p{L}\p{N}_]+\s*)+$/u.test(l)) tags.push(l);
    else {
      // hashtags no fim de uma linha de texto vão para o bloco das hashtags
      const m = l.match(/^(.*?[^#\s].*?)\s+((?:#[\p{L}\p{N}_]+\s*)+)$/u);
      if (m) {
        texto.push(m[1].trim());
        tags.push(m[2].trim());
      } else texto.push(l);
    }
  }
  // tudo numa linha só: a 1ª frase (até ? ! ou ...) vira o gancho
  if (texto.length === 1) {
    const m = texto[0].match(/^(.+?(?:\?|!|\.\.\.|…)(?:\s*\p{Extended_Pictographic}[\u{FE0F}\u{200D}\p{Extended_Pictographic}]*)*)\s+(\S.*)$/u);
    // só separa se o resto tiver texto (não um emoji solto do fim da frase)
    if (m && /\p{L}/u.test(m[2])) texto.splice(0, 1, m[1], m[2]);
  }
  const blocos = [...texto];
  if (tags.length) blocos.push(tags.join(" "));
  return blocos.join(`\n${LINHA_VAZIA}\n`);
}

/** A sugestão de legenda que vem no roteiro.md (seção "Legenda do post"). */
function hintFromScript(script: string) {
  const m = /^#+\s*legenda[^\n]*\n([\s\S]*?)(?=\n#+\s|(?![\s\S]))/im.exec(script);
  return m ? m[1].trim() : "";
}

function fallbackCaption(v: IgVideo, kw: string): CaptionVariant {
  const caption =
    v.caption_hint.trim() ||
    hintFromScript(v.script) ||
    `${v.title}...\n\nMarca aquele amigo que precisa ver isso 👇\n\n#curiosidades #dicasmasculinas #clubedeofertas`;
  return { caption: formatarLegenda(caption), firstComment: `Comenta ${kw} aqui embaixo que eu te mando o link no direct 💌`, angle: "sugestão do roteiro" };
}

/** Pede ao Claude três versões de legenda + comentário fixado. Sem chave, usa a sugestão do roteiro. */
export async function writeCaptions(v: IgVideo): Promise<CaptionVariant[]> {
  const s = getSettings();
  const kw = igConfig().keyword || "GRUPO";
  const base = fallbackCaption(v, kw);
  if (!s.anthropicApiKey) return [base];
  const offers = safeJson<Offer[]>(v.offers_json, []);
  const prompt = `Você escreve as legendas dos Reels do @achadinhos2r. O objetivo é VIRALIZAR para o público masculino do Instagram: os vídeos são animações curtas de curiosidade e modo de uso sobre perfume, relógio, moda, tênis e acessórios (de onde vem, mito ou verdade, como usar do jeito certo), e terminam chamando para o grupo 2R Clube de Ofertas · Estilo Masculino.

Vídeo: ${v.title}
Roteiro / narração:
"""
${v.script.slice(0, 4000)}
"""
${offers.length ? `Ofertas citadas no vídeo (não precisa citar):\n${offers.map((o) => `- ${o.title}: ${o.de ? `de R$ ${fmt(o.de)} ` : ""}por R$ ${fmt(o.por)}`).join("\n")}` : ""}
${v.caption_hint || hintFromScript(v.script) ? `Sugestão do roteiro (pode ignorar se não seguir as regras): ${v.caption_hint || hintFromScript(v.script)}` : ""}

Siga o padrão de legendas de Reels que viralizaram (estudo de 12 vídeos virais, em instagram/estudo-descricoes-hashtags-virais.md):
- A legenda é o GANCHO, não um resumo. 1 frase no começo, sem contexto antes. Não conte o final: deixe o vídeo responder (reticências "..." ajudam).
- Fórmulas que funcionam: pergunta absurda ("Será que... consegue...?", "E se...?", "Você sabia...?"), situação reconhecível ("Quando você...", "Se você..."), ou o próprio pedido de envio ("Manda pro amigo que...", "Marca aquele amigo...").
- Fale com "você". Português do Brasil, tom de quem conta pra um amigo. Nada em inglês.
- Curta: até ~150 caracteres antes das hashtags.
- No máximo 1 chamada (CTA), específica: marcar/mandar para uma pessoa concreta ("marca o amigo que esfrega o pulso"), ou nenhuma. Nunca duas chamadas. Não peça para comentar palavra na legenda (isso vai no comentário fixado).
- 0 a 2 emojis, com função (👇 na chamada, ou um ligado ao tema). Nenhuma @menção.
- 3 a 5 hashtags no fim, minúsculas: a maioria do nicho do assunto do vídeo (ex.: #perfumemasculino #relogiomasculino #modamasculina #tenis), mais 1 genérica (#curiosidades ou #dicasmasculinas) e #clubedeofertas.
- Não invente preços.
- Formato em blocos, separados por uma linha em branco: 1) o gancho (1 frase); 2) o resto do texto/chamada, se houver; 3) as hashtags. Nunca tudo grudado.
Escreva 3 versões com ganchos de fórmulas diferentes.
Para cada versão escreva também o comentário que vamos fixar no post, curto, com a chamada do funil: "Comenta ${kw} que eu te mando o link no direct 💌" (pode adaptar ao tema do vídeo).

Responda APENAS um JSON: [{"angle": "...", "caption": "...", "firstComment": "..."}, ...]`;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": s.anthropicApiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: process.env.IG_AI_MODEL || "claude-sonnet-5-5", max_tokens: 2000, messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok) await claudeErro(res);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = (await res.json()) as { content?: { type: string; text?: string }[] };
    trackClaude("instagram-legenda", j);
    const text = j.content?.find((c) => c.type === "text")?.text || "";
    const arr = safeJson<CaptionVariant[]>(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1), []);
    const ok = arr.filter((x) => x && typeof x.caption === "string" && x.caption.trim()).map((x) => ({
      angle: String(x.angle || ""),
      caption: formatarLegenda(x.caption).slice(0, 2200),
      firstComment: String(x.firstComment || base.firstComment).trim().slice(0, 300),
    }));
    if (!ok.length) throw new Error("resposta sem legendas");
    return ok;
  } catch (e) {
    log("warn", `Instagram: IA não escreveu a legenda (${(e as Error).message}); usei a sugestão do roteiro`);
    return [base];
  }
}

/* ---------------- conferência de preços ---------------- */

const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1);

function similarity(a: string, b: string) {
  const A = new Set(norm(a));
  const B = new Set(norm(b));
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size);
}

export type PriceCheck = { ok: boolean; notes: string[] };

/**
 * Compara as ofertas faladas no vídeo com a grade mais recente (últimos 3 dias).
 * Só informa (não segura mais o post desde 08/12): oferta que ficou mais cara (mais de 3%) ou que não achou.
 */
export function checkPrices(v: IgVideo): PriceCheck {
  const offers = safeJson<Offer[]>(v.offers_json, []);
  if (!offers.length) return { ok: true, notes: [] };
  const rows = db()
    .prepare("SELECT title, por, day FROM grade WHERE por IS NOT NULL AND day >= date('now','-3 day') AND status != 'removed' ORDER BY day DESC")
    .all() as { title: string; por: number; day: string }[];
  const notes: string[] = [];
  let ok = true;
  for (const o of offers) {
    let best: { title: string; por: number; day: string } | null = null;
    let bestSim = 0;
    for (const r of rows) {
      const sim = similarity(o.title, r.title);
      if (sim > bestSim) [best, bestSim] = [r, sim];
    }
    if (!best || bestSim < 0.6) {
      notes.push(`"${o.title}" não está na grade dos últimos dias (não deu para conferir)`);
      continue;
    }
    if (best.por > o.por * 1.03) {
      ok = false;
      notes.push(`"${o.title}" subiu: vídeo diz R$ ${fmt(o.por)}, grade de ${best.day} está R$ ${fmt(best.por)}`);
    }
  }
  return { ok, notes };
}

/* ---------------- posts ---------------- */

export type IgPost = {
  id: number;
  video_id: number;
  caption: string;
  first_comment: string;
  variants_json: string;
  scheduled_at: string | null;
  status: string;
  reject_reason: string | null;
  container_id: string | null;
  media_id: string | null;
  permalink: string | null;
  simulated: number;
  error: string | null;
  attempts: number;
  checked_at: string | null;
  published_at: string | null;
  created_at: string;
};

/**
 * Posts para a tela. status: draft (esperando aprovação) | scheduled (aprovado, sai no horário) | publishing |
 * published | held (segurado: preço mudou) | rejected | failed. Cancelados não aparecem.
 */
export function listPosts(opts: { from?: string; to?: string; status?: string[] } = {}) {
  const st = opts.status?.filter(Boolean) ?? [];
  const rows = db()
    .prepare(
      `SELECT p.*, v.title AS video_title, v.cover_path IS NOT NULL AS has_cover, v.feed_path IS NOT NULL AS has_feed
       FROM ig_posts p JOIN ig_videos v ON v.id = p.video_id
       WHERE p.status != 'canceled' AND (p.scheduled_at IS NULL OR (p.scheduled_at >= ? AND p.scheduled_at < ?))
         ${st.length ? `AND p.status IN (${st.map(() => "?").join(",")})` : ""}
       ORDER BY COALESCE(p.scheduled_at, p.created_at) ASC`,
    )
    .all(opts.from || "0000", opts.to || "9999", ...st) as (IgPost & { video_title: string; has_cover: number; has_feed: number })[];
  return rows.map(({ variants_json, has_cover, has_feed, ...p }) => ({
    ...p,
    video_url: `/api/instagram/media/${p.video_id}?kind=reels`,
    feed_url: has_feed ? `/api/instagram/media/${p.video_id}?kind=feed` : null,
    thumb_url: has_cover ? `/api/instagram/media/${p.video_id}?kind=cover` : null,
    hashtags: p.caption.match(/#[\p{L}\p{N}_]+/gu) ?? [],
    variants: safeJson<CaptionVariant[]>(variants_json, []),
  }));
}

const getPost = (id: number) => db().prepare("SELECT * FROM ig_posts WHERE id = ?").get(id) as IgPost | undefined;

/** Novo post para um vídeo: a IA escreve a legenda; status draft (modo aprovação ou draft) ou scheduled (automático ou approved). */
export async function createPost(videoId: number, scheduledAt?: string | null, opts: { approved?: boolean; draft?: boolean } = {}) {
  const v = getVideo(videoId);
  if (!v) throw new Error("vídeo não encontrado");
  const variants = await writeCaptions(v);
  const status = !opts.draft && (opts.approved || igConfig().mode === "auto") ? "scheduled" : "draft";
  const r = db()
    .prepare("INSERT INTO ig_posts (video_id, caption, first_comment, variants_json, scheduled_at, status) VALUES (?,?,?,?,?,?)")
    .run(videoId, variants[0].caption, variants[0].firstComment, JSON.stringify(variants), scheduledAt || null, status);
  return Number(r.lastInsertRowid);
}

/** Ações da tela sobre um post. */
export async function updatePost(
  id: number,
  b: {
    action?: "approve" | "unapprove" | "reject" | "regenerate" | "publishNow" | "cancel" | "retry";
    caption?: string;
    firstComment?: string;
    scheduledAt?: string | null;
    variant?: number;
    reason?: string;
  },
) {
  const p = getPost(id);
  if (!p) throw new Error("post não encontrado");
  if (["publishing", "published"].includes(p.status) && b.action !== "cancel") throw new Error("post já publicado ou publicando");
  const up = (sql: string, ...args: (string | number | null)[]) => db().prepare(`UPDATE ig_posts SET ${sql} WHERE id = ?`).run(...args, id);
  if (b.caption !== undefined) up("caption = ?", formatarLegenda(b.caption).slice(0, 2200));
  if (b.firstComment !== undefined) up("first_comment = ?", b.firstComment.slice(0, 300));
  if (b.scheduledAt !== undefined) up("scheduled_at = ?", b.scheduledAt ? new Date(b.scheduledAt).toISOString() : null);
  if (b.variant !== undefined) {
    const vs = safeJson<CaptionVariant[]>(p.variants_json, []);
    const v = vs[b.variant];
    if (v) up("caption = ?, first_comment = ?", v.caption, v.firstComment);
  }
  switch (b.action) {
    case "approve":
      if (!getPost(id)?.scheduled_at) throw new Error("escolha o horário antes de aprovar");
      up("status = 'scheduled', error = NULL, reject_reason = NULL");
      break;
    case "reject":
      up("status = 'rejected', reject_reason = ?", (b.reason || "").slice(0, 500) || null);
      break;
    case "unapprove":
      up("status = 'draft'");
      break;
    case "regenerate": {
      const v = getVideo(p.video_id);
      if (!v) throw new Error("vídeo não encontrado");
      const vs = await writeCaptions(v);
      up("variants_json = ?, caption = ?, first_comment = ?", JSON.stringify(vs), vs[0].caption, vs[0].firstComment);
      break;
    }
    case "publishNow":
      up("status = 'scheduled', scheduled_at = ?, error = NULL", new Date().toISOString());
      break;
    case "retry":
      up("status = 'scheduled', error = NULL, container_id = NULL, attempts = 0, scheduled_at = COALESCE(scheduled_at, ?)", new Date().toISOString());
      break;
    case "cancel":
      if (p.status === "publishing") throw new Error("está publicando agora, espere terminar");
      if (p.status !== "published") up("status = 'canceled'");
      break;
  }
  return getPost(id);
}

/* ---------------- robô ---------------- */

let busy = false;

/** Chamado pelo worker a cada 15 s. */
export async function igTick() {
  if (sistemaPausado()) return;
  if (busy) return;
  busy = true;
  try {
    await refreshToken();
    await fillSlots();
    await advance();
    await (await import("./igfila.ts")).filaTick().catch((e) => log("warn", `Vídeos (fila): ${(e as Error).message}`));
    await (await import("./stories.ts")).storiesTick().catch((e) => log("warn", `Stories: ${(e as Error).message}`));
    await (await import("./igautodm.ts")).storyReplyTick().catch((e) => log("warn", `Instagram resposta de story: ${(e as Error).message}`));
    await (await import("./igautodm.ts")).autoDmTick().catch((e) => log("warn", `Instagram DM automática: ${(e as Error).message}`));
    await (await import("./iginsights.ts")).snapshotFollowers().catch(() => {});
  } finally {
    busy = false;
  }
}

/** Preenche os horários fixos de hoje e amanhã com o próximo vídeo ainda não postado. */
async function fillSlots() {
  const cfg = igConfig();
  if (!cfg.fillSlots || !cfg.slots.length) return;
  const { todayTz, localToDate } = await import("./grade.ts");
  const today = todayTz();
  const tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + 86400_000).toISOString().slice(0, 10);
  for (const day of [today, tomorrow]) {
    for (const hhmm of cfg.slots) {
      const at = localToDate(day, hhmm);
      if (at.getTime() < Date.now() + 5 * 60_000) continue;
      const iso = at.toISOString();
      const taken = db()
        .prepare("SELECT 1 FROM ig_posts WHERE status NOT IN ('canceled','failed','rejected') AND scheduled_at BETWEEN ? AND ?")
        .get(new Date(at.getTime() - 30 * 60_000).toISOString(), new Date(at.getTime() + 30 * 60_000).toISOString());
      if (taken) continue;
      const next = db()
        .prepare(
          `SELECT id FROM ig_videos v WHERE reels_path IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM ig_posts p WHERE p.video_id = v.id AND p.status != 'canceled')
           ORDER BY id ASC LIMIT 1`,
        )
        .get() as { id: number } | undefined;
      if (!next) return; // acabou o estoque de vídeos
      const id = await createPost(next.id, iso);
      log("info", `Instagram: post #${id} criado para ${day} ${hhmm}${cfg.mode === "approve" ? " (esperando aprovação)" : ""}`);
      if (cfg.mode === "approve") notify("Post do Instagram esperando aprovação", `Horário ${hhmm} de ${day.split("-").reverse().join("/")}`);
    }
  }
}

function notify(title: string, body: string) {
  import("./push.ts").then((m) => m.sendPush({ title, body, url: "/videos", tag: "instagram" })).catch(() => {});
}

async function advance() {
  const now = new Date().toISOString();
  // 1) posts que já estão publicando: conferir o processamento do vídeo
  const pub = db().prepare("SELECT * FROM ig_posts WHERE status = 'publishing' ORDER BY id").all() as IgPost[];
  for (const p of pub) await continuePublish(p).catch((e) => fail(p, e));
  // 2) agendados que chegaram na hora (um por vez)
  const due = db().prepare("SELECT * FROM ig_posts WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= ? ORDER BY scheduled_at LIMIT 1").get(now) as IgPost | undefined;
  if (due) await startPublish(due).catch((e) => fail(due, e));
}

function fail(p: IgPost, e: unknown) {
  const msg = (e as Error).message || String(e);
  const attempts = p.attempts + 1;
  if (attempts < 3) {
    // tenta de novo em 5 min, do zero
    db()
      .prepare("UPDATE ig_posts SET status = 'scheduled', attempts = ?, container_id = NULL, error = ?, scheduled_at = ? WHERE id = ?")
      .run(attempts, msg, new Date(Date.now() + 5 * 60_000).toISOString(), p.id);
    log("warn", `Instagram: post #${p.id} falhou (${msg}), tento de novo em 5 min`);
  } else {
    db().prepare("UPDATE ig_posts SET status = 'failed', attempts = ?, error = ? WHERE id = ?").run(attempts, msg, p.id);
    log("error", `Instagram: post #${p.id} falhou 3 vezes (${msg})`);
    notify("Post do Instagram falhou", msg.slice(0, 120));
  }
}

async function startPublish(p: IgPost) {
  const v = getVideo(p.video_id);
  if (!v?.reels_path || !fs.existsSync(v.reels_path)) throw new Error("arquivo do vídeo sumiu");
  // Arthur (08/12): o vídeo sempre sai no horário, mesmo com preço diferente da grade (a oferta pode ter vindo do grupo
  // e o preço fica desatualizado com o tempo de qualquer jeito). A conferência só fica registrada como aviso.
  const check = checkPrices(v);
  if (!check.ok) log("info", `Instagram: post #${p.id} sai mesmo com preço diferente da grade (${check.notes.join(" · ")})`);
  const acc = igAccount();
  if (igConfig().dryRun || !acc) {
    db()
      .prepare("UPDATE ig_posts SET status = 'published', simulated = 1, published_at = datetime('now'), error = ? WHERE id = ?")
      .run(check.notes.length ? check.notes.join(" · ") : null, p.id);
    log("info", `Instagram (modo teste): post #${p.id} "${v.title}" seria publicado agora`);
    return;
  }
  const q = new URLSearchParams({
    media_type: "REELS",
    video_url: publicMediaUrl(v.id, "reels"),
    caption: formatarLegenda(p.caption),
    share_to_feed: "true",
    access_token: acc.token,
  });
  if (v.cover_path) q.set("cover_url", publicMediaUrl(v.id, "cover"));
  const r = (await ig(`${graph()}/${acc.userId}/media`, { method: "POST", body: q })) as { id: string };
  db().prepare("UPDATE ig_posts SET status = 'publishing', container_id = ?, checked_at = datetime('now'), error = NULL WHERE id = ?").run(r.id, p.id);
  log("info", `Instagram: post #${p.id} enviado, a Meta está processando o vídeo`);
}

async function continuePublish(p: IgPost) {
  const acc = igAccount();
  if (!acc) throw new Error("conta do Instagram desconectada");
  if (!p.container_id) throw new Error("sem contêiner");
  // a Meta recomenda checar no máximo 1x por minuto
  if (p.checked_at && Date.now() - Date.parse(p.checked_at + "Z") < 55_000) return;
  db().prepare("UPDATE ig_posts SET checked_at = datetime('now') WHERE id = ?").run(p.id);
  const st = (await ig(`${graph()}/${p.container_id}?${new URLSearchParams({ fields: "status_code,status", access_token: acc.token })}`)) as { status_code: string; status?: string };
  if (st.status_code === "IN_PROGRESS") {
    if (Date.now() - Date.parse(p.scheduled_at || p.created_at) > 30 * 60_000) throw new Error("a Meta não terminou de processar em 30 min");
    return;
  }
  if (st.status_code !== "FINISHED") throw new Error(`processamento: ${st.status_code} ${st.status || ""}`.trim());
  const pub = (await ig(`${graph()}/${acc.userId}/media_publish`, { method: "POST", body: new URLSearchParams({ creation_id: p.container_id, access_token: acc.token }) })) as { id: string };
  let permalink: string | null = null;
  try {
    permalink = ((await ig(`${graph()}/${pub.id}?${new URLSearchParams({ fields: "permalink", access_token: acc.token })}`)) as { permalink?: string }).permalink || null;
  } catch {
    /* sem link, tudo bem */
  }
  db().prepare("UPDATE ig_posts SET status = 'published', media_id = ?, permalink = ?, published_at = datetime('now') WHERE id = ?").run(pub.id, permalink, p.id);
  log("info", `Instagram: post #${p.id} publicado ${permalink || pub.id}`);
  if (p.first_comment.trim()) {
    await ig(`${graph()}/${pub.id}/comments`, { method: "POST", body: new URLSearchParams({ message: p.first_comment, access_token: acc.token }) }).catch((e) =>
      log("warn", `Instagram: não consegui comentar no post #${p.id} (${(e as Error).message})`),
    );
  }
}

/** Quantos posts pela API nas últimas 24 h (o limite da Meta é 100). */
export async function publishingLimit() {
  const acc = igAccount();
  if (!acc || igConfig().dryRun) return null;
  try {
    const r = (await ig(`${graph()}/${acc.userId}/content_publishing_limit?${new URLSearchParams({ fields: "quota_usage,config", access_token: acc.token })}`)) as {
      data?: { quota_usage: number; config?: { quota_total: number } }[];
    };
    const d = r.data?.[0];
    return d ? { used: d.quota_usage, total: d.config?.quota_total ?? 100 } : null;
  } catch {
    return null;
  }
}

/* ---------------- utilidades ---------------- */

function safeJson<T>(s: string, fb: T): T {
  try {
    return JSON.parse(s) as T;
  } catch {
    return fb;
  }
}

const fmt = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* ---------------- saúde da conexão ---------------- */

/**
 * Para a "saúde das conexões" do painel: testa o token de verdade (1 chamada leve à Graph API)
 * e devolve o perfil, a cota de publicação e o estado do robô. Guarda o resultado por 5 min.
 */
export async function igHealth(force = false) {
  const cached = getState("igHealth");
  if (!force && cached) {
    try {
      const c = JSON.parse(cached) as { at: number };
      if (Date.now() - c.at < 5 * 60_000) return c;
    } catch {
      /* refaz */
    }
  }
  const acc = igAccount();
  const cfg = igConfig();
  const counts = db()
    .prepare("SELECT status, COUNT(*) AS n FROM ig_posts WHERE status != 'canceled' GROUP BY status")
    .all() as { status: string; n: number }[];
  const lastPub = db().prepare("SELECT published_at, permalink, simulated FROM ig_posts WHERE status = 'published' ORDER BY published_at DESC LIMIT 1").get() as
    | { published_at: string; permalink: string | null; simulated: number }
    | undefined;
  const lastErr = db().prepare("SELECT id, error, created_at FROM ig_posts WHERE status IN ('failed','held') ORDER BY id DESC LIMIT 1").get() as
    | { id: number; error: string | null; created_at: string }
    | undefined;
  const base = {
    at: Date.now(),
    checkedAt: new Date().toISOString(),
    mode: envToken() ? "system_user" : acc ? "instagram_login" : null,
    dryRun: cfg.dryRun,
    approval: cfg.mode,
    posts: Object.fromEntries(counts.map((c) => [c.status, c.n])),
    videos: (db().prepare("SELECT COUNT(*) AS n FROM ig_videos").get() as { n: number }).n,
    lastPublished: lastPub ? { at: lastPub.published_at, permalink: lastPub.permalink, simulated: Boolean(lastPub.simulated) } : null,
    lastError: lastErr ? { postId: lastErr.id, error: lastErr.error, at: lastErr.created_at } : null,
    autoDm: { on: cfg.autoDm, hasLink: Boolean(cfg.groupLink.trim()), ...(await import("./igautodm.ts")).autoDmStats() },
  };
  if (!acc) {
    const r = { ...base, ok: false, status: "desconectado", error: "Instagram não conectado" };
    setState("igHealth", JSON.stringify(r));
    return r;
  }
  try {
    const p = (await ig(
      `${graph()}/${acc.userId}?${new URLSearchParams({ fields: "username,name,profile_picture_url,followers_count,follows_count,media_count", access_token: acc.token })}`,
    )) as { username: string; name?: string; profile_picture_url?: string; followers_count?: number; follows_count?: number; media_count?: number };
    const q = (await ig(`${graph()}/${acc.userId}/content_publishing_limit?${new URLSearchParams({ fields: "quota_usage,config", access_token: acc.token })}`).catch(() => null)) as {
      data?: { quota_usage: number; config?: { quota_total: number } }[];
    } | null;
    const d = q?.data?.[0];
    const r = {
      ...base,
      ok: true,
      status: "conectado",
      error: null,
      account: {
        id: acc.userId,
        username: p.username,
        name: p.name ?? null,
        picture: p.profile_picture_url ?? null,
        followers: p.followers_count ?? null,
        following: p.follows_count ?? null,
        posts: p.media_count ?? null,
      },
      quota: d ? { used: d.quota_usage, total: d.config?.quota_total ?? 100 } : null,
      tokenExpiresAt: acc.expiresAt || null,
    };
    setState("igHealth", JSON.stringify(r));
    return r;
  } catch (e) {
    const r = { ...base, ok: false, status: "erro", error: (e as Error).message, account: { id: acc.userId, username: acc.username } };
    setState("igHealth", JSON.stringify(r));
    log("warn", `Instagram: conexão com problema (${(e as Error).message})`);
    return r;
  }
}

/* ---------------- diagnóstico (não publica nada) ---------------- */

/**
 * Cria um contêiner de Reels SEM publicar, para descobrir por que a Meta recusa um vídeo.
 * mode "url": a Meta baixa `url` (ou o link assinado do vídeo `videoId`); mode "resumable": mandamos os bytes do vídeo.
 * O contêiner que não é publicado expira sozinho em 24 h.
 */
export async function probeContainer(o: { videoId?: number; url?: string; mode?: "url" | "resumable" }) {
  const acc = igAccount();
  if (!acc) throw new Error("Instagram não conectado");
  const mode = o.mode || "url";
  const q = new URLSearchParams({ media_type: "REELS", share_to_feed: "false", caption: "teste", access_token: acc.token });
  let bytes: Buffer | null = null;
  if (mode === "url") {
    q.set("video_url", o.url || publicMediaUrl(Number(o.videoId), "reels"));
  } else {
    const v = getVideo(Number(o.videoId));
    if (!v?.reels_path) throw new Error("vídeo não encontrado");
    bytes = fs.readFileSync(v.reels_path);
    q.set("upload_type", "resumable");
  }
  const r = (await ig(`${graph()}/${acc.userId}/media`, { method: "POST", body: q })) as Record<string, unknown> & { id: string; uri?: string };
  let upload: unknown = null;
  if (bytes) {
    const url = r.uri || `https://rupload.facebook.com/ig-api-upload/${process.env.IG_GRAPH_VERSION || "v22.0"}/${r.id}`;
    const up = await fetch(url, { method: "POST", headers: { Authorization: `OAuth ${acc.token}`, offset: "0", file_size: String(bytes.length) }, body: new Uint8Array(bytes) });
    upload = { url: url.replace(/access_token=[^&]+/, "access_token=…"), status: up.status, body: await up.text() };
  }
  return { mode, container: { ...r, uri: r.uri ? "(veio)" : null }, upload, videoUrl: q.get("video_url")?.replace(/sig=[^&]+/, "sig=…") ?? null };
}

export async function probeStatus(id: string) {
  const acc = igAccount();
  if (!acc) throw new Error("Instagram não conectado");
  return ig(`${graph()}/${encodeURIComponent(id)}?${new URLSearchParams({ fields: "status_code,status,id", access_token: acc.token })}`);
}
