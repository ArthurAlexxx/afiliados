/**
 * Nome curto do produto no post (Arthur, 08/dez: "tem como a gente diminuir o tamanho do nome dos produtos?").
 *
 * O título do ML vem cheio de palavras de busca ("Assento Redutor Sanitário Infantil Menino Almofadado
 * Anatômico Confortável Antiderrapante Higiênico Ajustável Universal..."). Um agente barato (Haiku)
 * reescreve em até ~9 palavras e 50 letras (no máximo 2 linhas no WhatsApp do celular) mantendo o que é, a marca e os detalhes úteis (Arthur, 08/dez: "não precisa deixar
 * tão resumido, alguns detalhes podem entrar"); a resposta fica guardada por
 * produto (tabela nome_curto), então cada produto custa uma vez só. Se a IA falhar, vale uma regra.
 */
import { trackClaude, claudeErro } from "./costs.ts";
import { db, log } from "./db.ts";
import { getSettings } from "./settings.ts";

let pronto = false;
function t() {
  const d = db();
  if (!pronto) {
    d.exec(`CREATE TABLE IF NOT EXISTS nome_curto (
      pkey   TEXT PRIMARY KEY,
      titulo TEXT NOT NULL,
      curto  TEXT NOT NULL,
      por    TEXT NOT NULL,                 -- claude | regra
      at     TEXT NOT NULL DEFAULT (datetime('now'))
    )`);
    pronto = true;
  }
  return d;
}

const ENCHIMENTO = new Set(
  ("confortavel confortaveis macio macia antiderrapante higienico higienica ajustavel universal seguro segura premium luxo " +
    "original novo nova moderno moderna pratico pratica resistente leve lindo linda lindas lindos fofo fofa super top " +
    "qualidade envio imediato pronta entrega promocao oferta barato barata atacado full oficial").split(" "),
);
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Sem IA: tira palavras de enchimento e corta em ~9 palavras / 50 letras (2 linhas no celular). */
export function curtoPorRegra(titulo: string): string {
  const w = titulo
    .replace(/\s*[-|–]\s*/g, " ")
    .split(/\s+/)
    .filter((x) => x && !ENCHIMENTO.has(semAcento(x).replace(/[^a-z]/g, "")));
  const out: string[] = [];
  for (const x of w) {
    if (out.length >= 9 || [...out, x].join(" ").length > 50) break;
    out.push(x);
  }
  return out.join(" ").replace(/[,;:+/]+$/, "") || titulo.slice(0, 50);
}

/** Nome curto guardado (Claude ou regra); null se ainda não foi feito. */
export function nomeCurto(pkey: string): string | null {
  try {
    return (t().prepare("SELECT curto FROM nome_curto WHERE pkey = ?").get(pkey) as { curto: string } | undefined)?.curto || null;
  } catch {
    return null;
  }
}

/** Título para o post: o curto guardado; se não tiver, a regra (o título longo passa de 60 letras). */
export function tituloDoPost(pkey: string, titulo: string): string {
  return nomeCurto(pkey) || (titulo.length > 50 ? curtoPorRegra(titulo) : titulo);
}

async function lote(itens: { pkey: string; titulo: string }[], key: string, model: string) {
  const linhas = itens.map((i, k) => `${k + 1}. ${i.titulo.replace(/\s+/g, " ").slice(0, 200)}`).join("\n");
  const prompt = `Você escreve o nome do produto para posts de ofertas num grupo de WhatsApp de mães (produtos de bebê).
Reescreva cada título do Mercado Livre num nome de 4 a 9 palavras, com NO MÁXIMO 50 letras contando espaços (tem que caber em 2 linhas no celular), em português, com:
- o que é o produto (sempre primeiro);
- a marca, se o título tiver uma;
- os detalhes que ajudam a mãe a decidir, quando o título tiver: tamanho/numeração, quantidade do kit ou de unidades,
  material, modelo (manga curta, 3 em 1, elétrica...), idade, e a cor quando o título fala de uma cor só.
Ex.: "Blusa Amamentação Premium Camiseta T-shirt Gestante Manga Curta Viscose Azul Marinho G" → "Blusa de Amamentação Manga Curta Azul-Marinho" (45 letras).
Se não couber tudo em 50 letras, fique com os detalhes que mais pesam na compra (tamanho/quantidade antes de cor).
Tire só as palavras de busca repetidas e o enchimento (confortável, antiderrapante, universal, premium, menino menina, lista de cores...).
Se o título já for curto e claro, pode manter quase igual.
Não invente nada que não esteja no título. Primeira letra maiúscula e o resto como num nome normal (sem TUDO MAIÚSCULO).

Títulos:
${linhas}

Responda APENAS um JSON, na mesma ordem: [{"n":1,"nome":"..."}, ...]`;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: 16000, output_config: { effort: "low" }, messages: [{ role: "user", content: prompt }] }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) await claudeErro(res);
  if (!res.ok) throw new Error(`Claude HTTP ${res.status} ${(await res.text().catch(() => "")).slice(0, 160)}`);
  const j = (await res.json()) as { content?: { type: string; text?: string }[]; stop_reason?: string };
  trackClaude("nome-curto", j);
  const m = (j.content?.find((c) => c.type === "text")?.text || "").match(/\[[\s\S]*\]/);
  if (!m) throw new Error(`resposta sem JSON (stop_reason ${j.stop_reason || "?"})`);
  const out = new Map<string, string>();
  for (const x of JSON.parse(m[0]) as { n?: number; nome?: string }[]) {
    const i = itens[(x.n || 0) - 1];
    const nome = String(x.nome || "").replace(/\s+/g, " ").trim();
    if (i && nome && nome.length <= 55) out.set(i.pkey, nome);
  }
  return out;
}

/** Faz (e guarda) o nome curto dos que ainda não têm. Barato: só o que é novo vai ao Claude, em lotes de 25. */
export async function encurtar(itens: { pkey: string; titulo: string }[]) {
  const d = t();
  // o que ficou pela regra tenta o Claude de novo depois de 30 min
  // 'claude3' = mais detalhe mas até 50 letras / 2 linhas (08/dez); os nomes de antes são refeitos
  const ler = d.prepare("SELECT 1 FROM nome_curto WHERE pkey = ? AND (por = 'claude3' OR (por = 'regra' AND at > datetime('now','-30 minutes')))");
  const vistos = new Set<string>();
  const novos = itens.filter((i) => i.pkey && i.titulo && !vistos.has(i.pkey) && vistos.add(i.pkey) && !ler.get(i.pkey));
  if (!novos.length) return { novos: 0, claude: 0 };
  const salvar = d.prepare(
    "INSERT INTO nome_curto (pkey, titulo, curto, por) VALUES (?, ?, ?, ?) ON CONFLICT(pkey) DO UPDATE SET titulo = excluded.titulo, curto = excluded.curto, por = excluded.por, at = datetime('now')",
  );
  const s = getSettings();
  const key = s.anthropicApiKey || process.env.ANTHROPIC_API_KEY || "";
  const model = "claude-haiku-5-5";
  let claude = 0;
  for (let k = 0; k < novos.length; k += 25) {
    const parte = novos.slice(k, k + 25);
    let r: Map<string, string> | null = null;
    if (key)
      try {
        r = await lote(parte, key, model);
      } catch (e) {
        log("warn", `Nomes curtos: ${(e as Error).message}; usei a regra`);
      }
    for (const i of parte) {
      const nome = r?.get(i.pkey);
      if (nome) claude++;
      salvar.run(i.pkey, i.titulo, nome || curtoPorRegra(i.titulo), nome ? "claude3" : "regra");
    }
  }
  log("info", `Nomes curtos: ${novos.length} produtos (${claude} pelo Claude, ${novos.length - claude} pela regra)`);
  return { novos: novos.length, claude };
}

/** Nome curto de toda a fila do dia que ainda não saiu. */
export async function encurtarFila(jid: string, day: string) {
  const rows = db().prepare("SELECT pkey, title FROM grade WHERE day = ? AND jid = ? AND status IN ('queued','extra')").all(day, jid) as { pkey: string; title: string }[];
  const r = await encurtar(rows.map((r) => ({ pkey: r.pkey, titulo: r.title })));
  // frase do post (lib/frases.ts), uma vez por produto, na mesma passada
  const { gerarFrases } = await import("./frases.ts");
  const { nichoDoGrupo } = await import("./nichosfonte.ts");
  await gerarFrases(rows.map((x) => ({ pkey: x.pkey, titulo: x.title })), nichoDoGrupo(jid)).catch((e) => log("warn", `Frases dos posts: ${(e as Error).message}`));
  return r;
}
