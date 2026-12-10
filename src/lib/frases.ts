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
const tetoUsd = () => Number(process.env.FRASE_TETO_USD || 0.2);

/** Tom da frase de cada nicho: para quem o grupo fala, como fala e exemplos. `desde`: frase guardada antes dessa hora
 *  (UTC) foi escrita com o tom antigo e é refeita uma vez. */
const TOM: Record<NichoFonteId, { desde: string; texto: string }> = {
  bebe: {
    desde: "",
    texto: `Você escreve uma frase curta e engraçada para cada produto de um grupo de ofertas no WhatsApp para mães (bebê, maternidade, brinquedos).
A frase vai logo abaixo do nome do produto, como um comentário de mãe pra mãe.

Regras:
- NO MÁXIMO 45 letras contando espaços (tem que caber em 2 linhas no celular), uma frase só, português do Brasil, tom leve e informal de mãe (pode usar gíria leve: "salva", "socorro", "pra ontem").
- Fale da situação do dia a dia que o produto resolve ou da reação de quem usa. Ex.: escova de mamadeira → "Acabou a luta pra lavar o fundo da mamadeira"; moisés com balanço → "O cantinho do soninho que vai da sala pro quarto".
- Não prometa nada que o título não garante (nada de "o bebê dorme a noite toda", "cura", "100% seguro").`,
  },
  // Arthur, 10/dez: "cada produto a ia deve reconhecer ele e falar algo sobre pro cliente ter vontade, tipo, relógio,
  // alguma curiosidade de ele ser relíquia, lançamento, mais usados"
  masculino: {
    desde: "2026-12-10 17:00:00",
    texto: `Você escreve uma frase curta para cada produto de um grupo de ofertas no WhatsApp para homens (relógios, semijoias, acessórios, camisetas e perfumes masculinos).
A frase vai logo abaixo do nome do produto e fala direto com o homem que está lendo, chamando de "você". O objetivo é dar vontade de ter o produto.

Como escrever:
1. Reconheça o produto pelo título: marca, linha e modelo (ex.: Casio calculadora, G-Shock GA-2100, Orient Bambino, Seiko 5, Technos, Invicta Pro Diver, Lattafa Asad, Club de Nuit, Bleu de Chanel).
2. Se você conhece com certeza um fato desse modelo ou linha que desperta desejo, use: clássico ou ícone de uma época, relíquia que volta, lançamento, um dos mais vendidos ou mais procurados, apelido famoso, o perfume que lembra outro famoso. Ex.: Casio calculadora → "O clássico dos anos 80 que voltou com tudo"; G-Shock GA-2100 → "O CasiOak que virou febre no pulso da galera"; Orient Bambino → "O automático clássico que todo colecionador tem"; Lattafa Asad → "O árabe que lembra perfume de grife".
3. Se não tiver certeza de nenhum fato do modelo, fale de como ele vai ficar ou da reação de quem vê, sem inventar nada. Ex.: "Você vai ficar com o pulso mais brabo da firma"; "Você passa e todo mundo pergunta qual é".

Regras:
- NO MÁXIMO 45 letras contando espaços (tem que caber em 2 linhas no celular), uma frase só, português do Brasil, tom confiante e leve de amigo (gíria leve: "brabo", "na régua", "febre").
- Nunca invente fato, número, ano, ranking ou avaliação. Na dúvida, use o item 3.
- Nunca fale de pai, filho, bebê ou família, nem de conquistar mulher. Não prometa nada que o título não garante (nada de "à prova d'água" se o título não disser).`,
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
    pronto = true;
  }
  return d;
}

/** Frase guardada do produto no nicho, ou null (ainda não feita, falhou ou foi descartada). */
export function fraseDoProduto(pkey: string, nicho: NichoFonteId = "bebe"): string | null {
  try {
    return (t().prepare("SELECT frase FROM frase_nicho WHERE nicho = ? AND pkey = ? AND at >= ?").get(nicho, pkey, TOM[nicho].desde) as { frase: string | null } | undefined)?.frase || null;
  } catch {
    return null;
  }
}

/** Quanto o agente da frase já gastou hoje (US$, dia de São Paulo). */
function gastoHoje(): number {
  try {
    const r = db()
      .prepare(
        `SELECT COALESCE(SUM(input_tokens),0) i, COALESCE(SUM(output_tokens),0) o FROM ai_usage
         WHERE feature = 'frase-post' AND date(datetime(created_at,'-3 hours')) = date(datetime('now','-3 hours'))`,
      )
      .get() as { i: number; o: number };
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

async function lote(itens: { pkey: string; titulo: string }[], key: string, nicho: NichoFonteId) {
  const linhas = itens.map((i, k) => `${k + 1}. ${i.titulo.replace(/\s+/g, " ").slice(0, 160)}`).join("\n");
  const prompt = `${TOM[nicho].texto}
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
  trackClaude("frase-post", j);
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
export async function gerarFrases(itens: { pkey: string; titulo: string }[], nicho: NichoFonteId = "bebe") {
  const d = t();
  const tem = d.prepare("SELECT 1 FROM frase_nicho WHERE nicho = ? AND pkey = ? AND at >= ?");
  const vistos = new Set<string>();
  const novos = itens.filter((i) => i.pkey && i.titulo && !vistos.has(i.pkey) && vistos.add(i.pkey) && !tem.get(nicho, i.pkey, TOM[nicho].desde));
  if (!novos.length) return { novos: 0, feitas: 0 };
  const key = getSettings().anthropicApiKey || process.env.ANTHROPIC_API_KEY || "";
  if (!key) return { novos: novos.length, feitas: 0 };
  const salvar = d.prepare("INSERT INTO frase_nicho (nicho, pkey, titulo, frase) VALUES (?, ?, ?, ?) ON CONFLICT(nicho, pkey) DO UPDATE SET titulo = excluded.titulo, frase = excluded.frase, at = datetime('now')");
  let feitas = 0;
  for (let k = 0; k < novos.length; k += 25) {
    if (gastoHoje() >= tetoUsd()) {
      log("info", `Frases dos posts: teto do dia atingido (US$ ${tetoUsd().toFixed(2)}); o resto sai sem frase até amanhã`);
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
