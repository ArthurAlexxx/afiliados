/**
 * Frase do post (Arthur, 09/dez: "achamos, vai ser assim!"): uma frase curta e engraçada, no tom do nicho,
 * que sai logo abaixo do nome do produto, numa citação em itálico ("> _frase_").
 *
 * - Cada nicho tem o seu tom (TOM abaixo): Mamãe & Bebê fala de mãe pra mãe; Acessórios masculinos fala direto
 *   com o homem, de "você" (Arthur, 10/dez: "não se trata mais de pai e sim do homem... você vai ficar..").
 * - Um agente barato (Haiku) escreve a frase UMA vez por produto e nicho; ela fica guardada (tabela frase_nicho)
 *   e nunca é gerada de novo para o mesmo produto no mesmo nicho.
 * - No máximo 48 letras (2 linhas no WhatsApp do celular).
 * - Teto de custo por dia (US$ FRASE_TETO_USD, padrão 0,20). Passou do teto, ou a IA falhou: o post sai sem frase.
 */
import { trackClaude } from "./costs.ts";
import { db, log } from "./db.ts";
import type { NichoFonteId } from "./nichosfonte.ts";
import { getSettings } from "./settings.ts";

const MODELO = "claude-haiku-5-5";
/** US$ por 1 milhão de tokens do Haiku 5 (entrada, saída), igual à tabela de custos */
const PRECO = { in: 0.1, out: 0.5 };
/** Arthur, 09/dez: a frase cabe em no máximo 2 linhas no WhatsApp do celular (citação em itálico ≈ 25 letras por linha). */
const MAX = 48;
/** Teto do dia por grupo (Arthur, 10/dez: "acabou a legenda com IA?": o masculino entrou e um teto só para os dois
 *  acabava no fim da tarde). */
const tetoUsd = () => Number(process.env.FRASE_TETO_USD || 0.2);

/** Tom da frase de cada nicho: para quem o grupo fala, como fala e exemplos. `desde`: frase guardada antes dessa hora
 *  (UTC) foi escrita com o tom antigo e é refeita uma vez. */
const TOM: Record<NichoFonteId, { desde: string; texto: string; usaTextoDaFonte?: boolean }> = {
  bebe: {
    desde: "",
    texto: `Você escreve uma frase curta e engraçada para cada produto de um grupo de ofertas no WhatsApp para mães (bebê, maternidade, brinquedos).
A frase vai logo abaixo do nome do produto, como um comentário de mãe pra mãe.

Regras:
- NO MÁXIMO 45 letras contando espaços (tem que caber em 2 linhas no celular), uma frase só, português do Brasil, tom leve e informal de mãe (pode usar gíria leve: "salva", "socorro", "pra ontem").
- Fale da situação do dia a dia que o produto resolve ou da reação de quem usa. Ex.: escova de mamadeira → "Acabou a luta pra lavar o fundo da mamadeira"; moisés com balanço → "O cantinho do soninho que vai da sala pro quarto".
- Não prometa nada que o título não garante (nada de "o bebê dorme a noite toda", "cura", "100% seguro").`,
  },
  // Arthur, 10/dez: "os textos da IA tenebrosos... no próprio grupo eles colocam um texto sobre o produto e vamos levar em
  // base mais ou menos o texto deles, mas claro, não deixar igual... cada texto da coleta a gente estuda mais o agente
  // para ele criar outros para os próximos, caso venha algum sem texto"
  masculino: {
    desde: "2026-12-10 18:10:00",
    usaTextoDaFonte: true,
    texto: `Você escreve a chamada de cada oferta de um grupo de ofertas no WhatsApp de moda masculina (roupas, calçados, relógios, perfumes e acessórios).
A chamada vai logo abaixo do nome do produto. É o que faz o homem parar de rolar e querer o produto.

Como os melhores grupos de moda masculina escrevem (aprenda o jeito, não copie):
{EXEMPLOS}

Como escrever:
- Curta e com personalidade, como as de cima: o que o produto resolve, por que é diferente, onde ele usa, ou uma comparação esperta ("na Zara é mais caro").
- Quando o produto vier com "chamada do grupo", use a ideia dela como base e escreva com outras palavras. Nunca repita a chamada igual nem quase igual.
- Sem chamada do grupo, crie uma no mesmo estilo a partir do produto. Se conhecer com certeza um fato do modelo (clássico, mais vendido, lançamento), pode usar; nunca invente fato.
- Pode falar com ele de "você" ou só falar do produto. Nunca fale de pai, filho, bebê ou família, nem de conquistar mulher.

Regras:
- NO MÁXIMO 45 letras contando espaços (cabe em 2 linhas no celular), uma frase só, português do Brasil, letra normal (não tudo em maiúscula).`,
  },
};

let pronto = false;
function t() {
  const d = db();
  if (!pronto) {
    d.exec(`CREATE TABLE IF NOT EXISTS frase_nicho (
      nicho  TEXT NOT NULL,
      pkey   TEXT NOT NULL,
      titulo TEXT NOT NULL,
      frase  TEXT,                          -- NULL = a IA não devolveu frase boa (não tenta de novo)
      at     TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (nicho, pkey)
    )`);
    // frases de antes dos nichos (tabela frase_post) eram todas do Mamãe & Bebê
    const velha = d.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'frase_post'").get();
    if (velha) {
      d.exec(`INSERT OR IGNORE INTO frase_nicho (nicho, pkey, titulo, frase, at) SELECT 'bebe', pkey, titulo, frase, at FROM frase_post;
              DROP TABLE frase_post;`);
    }
    d.exec(`CREATE TABLE IF NOT EXISTS frase_exemplo (
      nicho   TEXT NOT NULL,
      titulo  TEXT NOT NULL,
      chamada TEXT NOT NULL,
      at      TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (nicho, chamada)
    )`);
    pronto = true;
  }
  return d;
}

/** Chamadas reais dos grupos de moda masculina (10/dez), para o agente aprender o estilo antes de juntar as suas. */
const EXEMPLOS_INICIAIS: Partial<Record<NichoFonteId, [string, string][]>> = {
  masculino: [
    ["Camiseta Básica Masculina Slim Fit Algodão Lisa", "Básica que te deixa no estilo · várias cores"],
    ["Kit 5 Camisetas Básicas Masculina Dry Fit", "Kit pra não ficar sem opção na semana"],
    ["Calça Sarja Social Masculina Esporte Fino", "Pra ficar alinhado · várias cores"],
    ["Jaqueta Bomber Suede Camurça Masculina", "A bomber diferenciada · três cores"],
    ["Kit 9 Pares Meias Puma Sapatilha Invisível", "As meias que não aparecem no tênis"],
    ["Mocassim Masculino Camurça Esporte Fino Old Money", "Na Zara é mais caro"],
  ],
};

/**
 * Chamada que o grupo de origem escreveu sobre o produto: as linhas antes do nome do produto, sem preço, link, cupom ou
 * "baixou X%". Ex.: "*BÁSICA QUE TE DEIXA NO ESTILO*\n_várias cores disponíveis_\n\nCamiseta Básica..." → "Básica que te
 * deixa no estilo · várias cores disponíveis".
 */
export function chamadaDaFonte(original: string, titulo: string): string | null {
  const norm = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const doTitulo = new Set(norm(titulo).split(/[^a-z0-9]+/).filter((w) => w.length >= 4));
  const out: string[] = [];
  for (const bruta of original.split(/\n/)) {
    const l = bruta.replace(/[*_~`>]/g, "").replace(/[^\p{L}\p{N}\s.,!?'"()&/-]/gu, "").replace(/\s+/g, " ").trim();
    if (!l) continue;
    if (/R\$|\d+ ?%|https?:|cupom|baixou|\bloja\b|\bde\s*\d|\bpor\s*\d/i.test(bruta)) break;
    const p = norm(l).split(/[^a-z0-9]+/);
    if (p.filter((w) => doTitulo.has(w)).length >= 2) break; // chegou no nome do produto
    out.push(l.charAt(0).toUpperCase() + l.slice(1).toLowerCase());
  }
  const c = out.join(" · ");
  return c.length >= 6 && c.length <= 90 && !/^(oferta|promo|achado|aproveite)/i.test(c) ? c : null;
}

/** Exemplos para o prompt: os iniciais e as chamadas mais recentes que os grupos mandaram. */
function exemplos(nicho: NichoFonteId): string {
  const guardados = t()
    .prepare("SELECT titulo, chamada FROM frase_exemplo WHERE nicho = ? ORDER BY at DESC LIMIT 20")
    .all(nicho) as { titulo: string; chamada: string }[];
  const todos = [...guardados.map((g) => [g.titulo, g.chamada] as [string, string]), ...(EXEMPLOS_INICIAIS[nicho] || [])];
  const vistos = new Set<string>();
  return todos
    .filter(([, c]) => !vistos.has(c.toLowerCase()) && vistos.add(c.toLowerCase()))
    .slice(0, 24)
    .map(([tt, c]) => `- ${tt.slice(0, 70)} → "${c}"`)
    .join("\n");
}

/** Frase guardada do produto no nicho, ou null (ainda não feita, falhou ou foi descartada). */
export function fraseDoProduto(pkey: string, nicho: NichoFonteId = "bebe"): string | null {
  try {
    return (t().prepare("SELECT frase FROM frase_nicho WHERE nicho = ? AND pkey = ? AND at >= ?").get(nicho, pkey, TOM[nicho].desde) as { frase: string | null } | undefined)?.frase || null;
  } catch {
    return null;
  }
}

/** Quanto o agente da frase já gastou hoje com esse grupo (US$, dia de São Paulo). */
function gastoHoje(nicho: NichoFonteId): number {
  try {
    const r = db()
      .prepare(
        `SELECT COALESCE(SUM(input_tokens),0) i, COALESCE(SUM(output_tokens),0) o FROM ai_usage
         WHERE feature = ? AND date(datetime(created_at,'-3 hours')) = date(datetime('now','-3 hours'))`,
      )
      .get(`frase-post-${nicho}`) as { i: number; o: number };
    return (r.i * PRECO.in + r.o * PRECO.out) / 1e6;
  } catch {
    return 0;
  }
}

/** Limpa e confere a frase: curta, uma linha, sem preço/percentual/link (isso já está no post). */
function limpa(f: unknown): string | null {
  let s = String(f || "")
    .replace(/[\r\n]+/g, " ")
    .replace(/^[\s>_*"“”'`-]+|[\s_*"“”'`]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!s || s.length > MAX) return null;
  if (/R\$|\d+\s*%|https?:|www\.|\bfrete\b|\bcupom\b/i.test(s)) return null;
  // primeira letra maiúscula, resto como veio
  s = s.charAt(0).toUpperCase() + s.slice(1);
  return s;
}

async function lote(itens: ItemFrase[], key: string, nicho: NichoFonteId) {
  const tom = TOM[nicho];
  const linhas = itens
    .map((i, k) => `${k + 1}. ${i.titulo.replace(/\s+/g, " ").slice(0, 160)}${tom.usaTextoDaFonte && i.base ? ` | chamada do grupo: "${i.base}"` : ""}`)
    .join("\n");
  const prompt = `${tom.texto.replace("{EXEMPLOS}", tom.usaTextoDaFonte ? exemplos(nicho) : "")}
- Não fale de preço, desconto, frete, cupom ou loja. Sem emoji, sem hashtag, sem aspas.

Produtos:
${linhas}

Responda APENAS um JSON, na mesma ordem: [{"n":1,"frase":"..."}, ...]`;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODELO, max_tokens: 8000, output_config: { effort: "low" }, messages: [{ role: "user", content: prompt }] }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`Claude HTTP ${res.status} ${(await res.text().catch(() => "")).slice(0, 160)}`);
  const j = (await res.json()) as { content?: { type: string; text?: string }[]; stop_reason?: string };
  trackClaude(`frase-post-${nicho}`, j);
  const m = (j.content?.find((c) => c.type === "text")?.text || "").match(/\[[\s\S]*\]/);
  if (!m) throw new Error(`resposta sem JSON (stop_reason ${j.stop_reason || "?"})`);
  const out = new Map<string, string | null>();
  for (const x of JSON.parse(m[0]) as { n?: number; frase?: string }[]) {
    const i = itens[(x.n || 0) - 1];
    if (i) out.set(i.pkey, limpa(x.frase));
  }
  return out;
}

/** Escreve (e guarda) a frase dos produtos que ainda não têm. Cada produto vai ao Claude uma vez só. */
export type ItemFrase = { pkey: string; titulo: string; /** chamada do grupo de origem (chamadaDaFonte) */ base?: string | null };

export async function gerarFrases(itens: ItemFrase[], nicho: NichoFonteId = "bebe") {
  const d = t();
  // cada chamada nova dos grupos vira exemplo para o agente (Arthur: "cada texto da coleta a gente estuda mais o agente")
  if (TOM[nicho].usaTextoDaFonte) {
    const guarda = d.prepare("INSERT OR IGNORE INTO frase_exemplo (nicho, titulo, chamada) VALUES (?, ?, ?)");
    for (const i of itens) if (i.base) guarda.run(nicho, i.titulo, i.base);
  }
  const tem = d.prepare("SELECT 1 FROM frase_nicho WHERE nicho = ? AND pkey = ? AND at >= ?");
  const vistos = new Set<string>();
  const novos = itens.filter((i) => i.pkey && i.titulo && !vistos.has(i.pkey) && vistos.add(i.pkey) && !tem.get(nicho, i.pkey, TOM[nicho].desde));
  if (!novos.length) return { novos: 0, feitas: 0 };
  const key = getSettings().anthropicApiKey || process.env.ANTHROPIC_API_KEY || "";
  if (!key) return { novos: novos.length, feitas: 0 };
  const salvar = d.prepare("INSERT INTO frase_nicho (nicho, pkey, titulo, frase) VALUES (?, ?, ?, ?) ON CONFLICT(nicho, pkey) DO UPDATE SET titulo = excluded.titulo, frase = excluded.frase, at = datetime('now')");
  let feitas = 0;
  for (let k = 0; k < novos.length; k += 25) {
    if (gastoHoje(nicho) >= tetoUsd()) {
      log("info", `Frases dos posts (${nicho}): teto do dia atingido (US$ ${tetoUsd().toFixed(2)}); o resto sai sem frase até amanhã`);
      break;
    }
    const parte = novos.slice(k, k + 25);
    try {
      const r = await lote(parte, key, nicho);
      for (const i of parte) {
        if (!r.has(i.pkey)) continue; // não veio na resposta: tenta numa próxima passada
        const f = r.get(i.pkey) ?? null;
        if (f) feitas++;
        salvar.run(nicho, i.pkey, i.titulo, f);
      }
    } catch (e) {
      log("warn", `Frases dos posts: ${(e as Error).message}; esses saem sem frase por enquanto`);
      break;
    }
  }
  if (feitas) log("info", `Frases dos posts: ${feitas} novas (de ${novos.length} produtos)`);
  return { novos: novos.length, feitas };
}
