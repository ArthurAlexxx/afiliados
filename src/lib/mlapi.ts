/**
 * API oficial do Mercado Livre (app de desenvolvedor), para o que a Railway não consegue pelas páginas:
 * a página do produto aberta pelo IP do servidor cai na verificação de conta, a API não.
 *
 * - ML_APP_ID e ML_APP_SECRET: do app no DevCenter (Arthur coloca na Railway).
 * - O Arthur autoriza uma vez em /api/ml/auth; o painel guarda o refresh token no banco e renova sozinho
 *   (access token dura 6h; o refresh token é de uso único e vem um novo a cada renovação).
 */
import { createHash, randomBytes } from "node:crypto";
import { log } from "./db.ts";
import { getState, setState } from "./settings.ts";

const API = "https://api.mercadolibre.com";
const AUTH = "https://auth.mercadolivre.com.br/authorization";

type Tok = { access: string; refresh: string; exp: number; user?: number };

export const mlAppConfigurado = () => !!(process.env.ML_APP_ID && process.env.ML_APP_SECRET);

export function mlRedirectUri(origin: string) {
  return process.env.ML_REDIRECT_URI || `${origin.replace(/\/$/, "")}/api/ml/callback`;
}

/** PKCE (o app exige): verifier aleatório guardado até o retorno; challenge = SHA-256 em base64url. */
export function pkce() {
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function mlAuthUrl(origin: string, state: string, challenge: string) {
  const u = new URL(AUTH);
  u.searchParams.set("code_challenge", challenge);
  u.searchParams.set("code_challenge_method", "S256");
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", process.env.ML_APP_ID || "");
  u.searchParams.set("redirect_uri", mlRedirectUri(origin));
  u.searchParams.set("state", state);
  return u.toString();
}

function lerTok(): Tok | null {
  try {
    const t = JSON.parse(getState("mlApiToken") || "null") as Tok | null;
    return t?.refresh ? t : null;
  } catch {
    return null;
  }
}

async function pedirToken(body: Record<string, string>): Promise<Tok> {
  const r = await fetch(`${API}/oauth/token`, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.ML_APP_ID || "", client_secret: process.env.ML_APP_SECRET || "", ...body }),
    signal: AbortSignal.timeout(15000),
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; user_id?: number; message?: string; error?: string };
  if (!r.ok || !j.access_token) throw new Error(`OAuth do ML ${r.status}: ${j.message || j.error || "sem token"}`);
  const t: Tok = { access: j.access_token, refresh: j.refresh_token || body.refresh_token || "", exp: Date.now() + (j.expires_in || 21600) * 1000, user: j.user_id };
  setState("mlApiToken", JSON.stringify(t));
  return t;
}

/** Troca o code do retorno da autorização pelos tokens. */
export async function mlTrocarCode(code: string, origin: string, verifier: string) {
  const t = await pedirToken({ grant_type: "authorization_code", code, redirect_uri: mlRedirectUri(origin), code_verifier: verifier });
  log("info", `API do ML autorizada (usuário ${t.user ?? "?"})`);
  return t;
}

let renovando: Promise<Tok> | null = null;
async function token(): Promise<string> {
  const t = lerTok();
  if (!t) throw new Error("API do ML não autorizada: abra /api/ml/auth no painel");
  if (t.exp - Date.now() > 5 * 60e3) return t.access;
  renovando ??= pedirToken({ grant_type: "refresh_token", refresh_token: t.refresh }).finally(() => (renovando = null));
  return (await renovando).access;
}

export function mlStatus() {
  const t = lerTok();
  return { configurado: mlAppConfigurado(), autorizado: !!t, usuario: t?.user ?? null, expira: t ? new Date(t.exp).toISOString() : null };
}

/** Chamada crua (diagnóstico): status e começo do corpo. */
export async function mlCru(path: string) {
  const r = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${await token()}`, accept: "application/json" }, signal: AbortSignal.timeout(15000) });
  const t = await r.text();
  const i = t.indexOf('"pictures"');
  return { status: r.status, tamanho: t.length, body: t.slice(0, 3000), pictures: i >= 0 ? t.slice(i, i + 600) : null };
}

async function get<T>(path: string): Promise<T> {
  const r = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${await token()}`, accept: "application/json" }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`API do ML ${r.status} em ${path.split("?")[0]}: ${(await r.text()).slice(0, 150)}`);
  return (await r.json()) as T;
}

type Pic = { id?: string; url?: string; secure_url?: string };
const grande = (p: Pic) => (p.id ? `https://http2.mlstatic.com/D_NQ_NP_2X_${p.id}-F.jpg` : p.secure_url || p.url || "");

/** Todas as fotos de um produto de catálogo (/products/MLB...). */
export async function fotosCatalogo(catalogo: string): Promise<string[]> {
  const j = await get<{ pictures?: Pic[] }>(`/products/${catalogo}`);
  return (j.pictures || []).map(grande).filter(Boolean).slice(0, 12);
}

/** Fotos de até 20 anúncios por chamada (/items/bulk). */
export async function fotosAnuncios(ids: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!ids.length) return out;
  const j = await get<{ id?: string; status_code?: number; code?: number; body?: { id?: string; pictures?: Pic[] } }[]>(
    `/items/bulk?ids=${ids.slice(0, 20).join(",")}&attributes=body.id,body.pictures`,
  );
  for (const x of j) {
    const id = x.body?.id || x.id;
    if (id && x.body?.pictures?.length) out.set(id, x.body.pictures.map(grande).filter(Boolean).slice(0, 12));
  }
  return out;
}
