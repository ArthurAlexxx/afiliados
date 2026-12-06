import { mvItens, mvTodos } from "@/lib/maisvendidos";
import { getState, setState } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * Ponte de dados da mineração (Arthur, 06/dez): leva para o painel uma lista guardada no Chrome
 * (ex.: a coleta de ontem no localStorage do ML) e devolve a lista de hoje para comparar.
 * Rota pública, mas só funciona com um token de uso curto (15 min) que o painel logado cria:
 *   POST /api/mais-vendidos {acao:"ponte"} → { token }
 *   POST /api/mv-ponte?t=TOKEN&nome=ontem  (corpo texto: "id,por,de;id,por,de;...")
 *   GET  /api/mv-ponte?t=TOKEN&cat=MLB1384 → lista de hoje + comparação com a guardada
 */
function ok(req: Request) {
  const t = new URL(req.url).searchParams.get("t") || "";
  try {
    const p = JSON.parse(getState("mvPonte") || "null") as { t: string; ate: number } | null;
    return !!p && t.length > 10 && p.t === t && p.ate > Date.now();
  } catch {
    return false;
  }
}

const cors = { "access-control-allow-origin": "*" };

export async function POST(req: Request) {
  if (!ok(req)) return new Response("token inválido", { status: 401, headers: cors });
  const nome = (new URL(req.url).searchParams.get("nome") || "ontem").replace(/[^a-z0-9_-]/gi, "").slice(0, 30);
  const body = (await req.text()).slice(0, 500_000);
  const linhas = body.split(";").map((l) => l.split(",")).filter((x) => /^\d{6,}$/.test(x[0] || ""));
  setState(`mvSnap_${nome}`, JSON.stringify({ at: new Date().toISOString(), it: linhas.map(([id, por, de]) => [`MLB${id}`, Number(por) || null, Number(de) || null]) }));
  return new Response(`ok ${linhas.length}`, { headers: cors });
}

type It = { id: string; titulo: string | null; por: number | null; de: number | null; ganhos: number | null; pos: number; catalogo: string | null; off: string | null };

export function GET(req: Request) {
  if (!ok(req)) return Response.json({ error: "token inválido" }, { status: 401, headers: cors });
  const u = new URL(req.url);
  if (u.searchParams.get("todos")) return Response.json({ todos: mvTodos() }, { headers: cors });
  const cat = (u.searchParams.get("cat") || "MLB1384").toUpperCase();
  const nome = u.searchParams.get("nome") || "ontem";
  const hoje = (mvItens(cat) as unknown as (It & { galeria: string[] })[]).map((i) => ({ ...i, fotos: i.galeria.length, galeria: undefined }));
  const snap = JSON.parse(getState(`mvSnap_${nome}`) || "null") as { at: string; it: [string, number | null, number | null][] } | null;
  return Response.json({ cat, hoje, ontem: snap }, { headers: cors });
}
