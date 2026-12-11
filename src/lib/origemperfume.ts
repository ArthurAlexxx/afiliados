/**
 * Agente da origem do perfume (Arthur, 11/dez): "adicione um agente pra saber se o perfume é nacional, se for não deve ir pro
 * grupo. Apenas importados e árabes".
 *
 * No grupo masculino só vai perfume importado (inclui os árabes). Perfume nacional (O Boticário, Natura, Eudora, Avon, Jequiti,
 * Mahogany, Quem Disse Berenice, Phebo, Granado, Lacqua di Fiori...) não vai.
 * - Regra fixa primeiro: lista de marcas nacionais e de marcas importadas/árabes conhecidas (nenhum token gasto).
 * - Só a marca desconhecida vai ao Claude, em lotes, e a resposta fica guardada (tabela origem_check): cada produto é julgado uma vez.
 * - Em dúvida real (ou sem chave da Anthropic) o perfume NÃO é barrado nem enviado sozinho: fica na Biblioteca marcado
 *   "Origem em dúvida" para o Arthur decidir.
 * Quem usa: o agente do nicho (lib/nichofiltro, que todos os caminhos do grupo já passam) e, só com a regra fixa e o que já
 * foi julgado, as stories e os vídeos.
 */
import { trackClaude, claudeErro } from "./costs.ts";
import { db, log } from "./db.ts";
import { norm } from "./perfume.ts";

export type Origem = "nacional" | "importado" | "duvida";
export type VereditoOrigem = { origem: Origem; motivo: string; por: "regra" | "claude" | "cache" };

/** Prefixo do erro das linhas da Biblioteca com origem em dúvida (o envio automático não pega essas). */
export const DUVIDA_ORIGEM = "Origem em dúvida";

// marcas e linhas (frases separadas por vírgula, comparadas sem acento)
const NACIONAIS = `boticario, o boticario, natura, eudora, avon, jequiti, mahogany, quem disse berenice, phebo, granado, lacqua di fiori,
lacqua, hinode, vult, make b, ekos, nativa spa, biografia, kaiak, egeo, malbec, quasar, zaad, floratta, thaty, uomini, glamour,
wepink, fiorucci, ana hickmann, giovanna baby, acqua vitta, agua de cheiro, via aroma, contem 1g, racco, davene, seiva, phytoderm,
coragio, cor agio, contratipo, contratipos, inspirado, inspirada, inspiracao, inspired, similar ao, na linha do`;
const IMPORTADAS = `lattafa, rasasi, armaf, al wataniah, wataniah, maison alhambra, alhambra, afnan, french avenue, fragrance world, khadlaj,
zimaya, riiffs, orientica, emper, ard al zaafaran, asdaaf, nusuk, swiss arabian, ajmal, al haramain, ahmed al maghribi, mawwal,
paris corner, arabiyat, khamrah, club de nuit, fakhar, badee al oud, hawas, qaed al fursan, ameerat al arab, sheikh al shuyukh,
bharara, rayhaan, bidaya, maktub, habibi, erian, asad, lataffa, liquid brun, niche avenue, ralph s club, banderas, al noble, noble safeer, arabe, arabes, dior, chanel, yves saint laurent, ysl, paco rabanne, rabanne, giorgio armani, armani,
versace, carolina herrera, jean paul gaultier, jpg, azzaro, calvin klein, hugo boss, boss bottled, prada, montblanc, mont blanc,
givenchy, lancome, kenzo, issey miyake, diesel, dolce gabbana, tommy hilfiger, lacoste, nautica, ferrari, antonio banderas, mancera,
montale, creed, tom ford, valentino, burberry, gucci, bvlgari, mugler, thierry mugler, nina ricci, benetton, jacques bogart,
ralph lauren, ellis, 212, one million, invictus, sauvage, bleu de chanel, le male, acqua di gio, ck one, stronger with you,
xerjoff, parfums de marly, initio, amouage, narciso rodriguez, hermes, jo malone, replica, maison margiela, byredo, nishane,
cacharel, davidoff, guerlain, lanvin, loewe, moschino, rochas, salvatore ferragamo, trussardi, zadig, mercedes benz, jimmy choo,
police, playboy, cuba, bad boy, spice bomb, viktor rolf, dunhill, bentley, bugatti, adidas, rave`;

const re = (lista: string) => new RegExp(`\\b(${lista.split(",").map((w) => norm(w)).filter(Boolean).join("|")})\\b`);
const NACIONAL_RE = re(NACIONAIS);
const IMPORTADA_RE = re(IMPORTADAS);

/** É perfume (e não relógio, kit com relógio etc.)? O agente só olha a origem de perfume. */
const PERFUME_RE = /\b(perfume|perfumes|parfum|parfums|eau de|col[oô]nia|colonia|deo col[oô]nia|body splash|edp|edt|extrait|cologne)\b/i;
export const ehPerfume = (titulo: string) => PERFUME_RE.test(norm(titulo)) && !/\b(rel[oó]gio|smart ?watch)\b/i.test(norm(titulo));

/**
 * Pela marca no título, sem IA. Contratipo/"inspirado em" é cópia nacional mesmo com o nome de um importado ("Contratipo 212 Vip"),
 * por isso a lista nacional vale primeiro; depois a importada/árabe. null = marca desconhecida.
 */
export function origemPorMarca(titulo: string): { origem: "nacional" | "importado"; marca: string } | null {
  const n = norm(titulo);
  const nac = n.match(NACIONAL_RE);
  if (nac) return { origem: "nacional", marca: nac[1] };
  const imp = n.match(IMPORTADA_RE);
  if (imp) return { origem: "importado", marca: imp[1] };
  return null;
}

const lerCache = (pkey: string) =>
  db().prepare("SELECT origem, motivo FROM origem_check WHERE pkey = ?").get(pkey) as { origem: Origem; motivo: string | null } | undefined;

/**
 * Barrado por ser perfume nacional? Só com a regra fixa e o que o Claude já julgou (sem chamada nova): serve para stories, vídeos e
 * para o que já esperava na Biblioteca. Devolve o motivo, ou null.
 */
export function motivoNacional(pkey: string | null, titulo: string): string | null {
  if (!ehPerfume(titulo)) return null;
  const m = origemPorMarca(titulo);
  if (m) return m.origem === "nacional" ? `Perfume nacional (${m.marca})` : null;
  const c = pkey ? lerCache(pkey) : undefined;
  return c?.origem === "nacional" ? `Perfume nacional${c.motivo ? ` (${c.motivo})` : ""}` : null;
}

export type ItemOrigem = { key: string; titulo: string };

async function loteClaude(lote: ItemOrigem[], key: string, model: string): Promise<Map<string, { origem: Origem; motivo: string }> | null> {
  const linhas = lote.map((i, k) => `${k + 1}. ${i.titulo.replace(/\s+/g, " ").slice(0, 160)}`).join("\n");
  const prompt = `Você descobre a origem de perfumes anunciados no Mercado Livre Brasil para um grupo que só divulga perfume IMPORTADO (inclui os árabes: Lattafa, Al Haramain, Afnan, Armaf, Rasasi, Khadlaj, Maison Alhambra etc.).

"nacional" = marca brasileira ou fabricada/vendida como marca nacional (O Boticário, Natura, Eudora, Avon, Jequiti, Mahogany, Quem Disse Berenice, Phebo, Granado, Lacqua di Fiori, Hinode e outras marcas do Brasil), e também contratipo/"inspirado em" de outro perfume.
"importado" = marca estrangeira (grife europeia, americana, árabe etc.).
"duvida" = não dá para saber pela marca e pelo título. Prefira "duvida" a chutar.

Perfumes:
${linhas}

Responda APENAS um JSON, uma entrada por perfume, na mesma ordem:
[{"n":1,"origem":"importado","motivo":"marca e país em até 6 palavras"}, ...]`;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model, max_tokens: 6000, output_config: { effort: "low" }, messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok) {
      await claudeErro(res);
      log("error", `Agente de origem: Claude respondeu HTTP ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
      return null;
    }
    const j = (await res.json()) as { content?: { type: string; text?: string }[] };
    trackClaude("agente-origem", j);
    const m = (j.content?.find((c) => c.type === "text")?.text || "").match(/\[[\s\S]*\]/);
    if (!m) return null;
    const out = new Map<string, { origem: Origem; motivo: string }>();
    for (const x of JSON.parse(m[0]) as { n?: number; origem?: string; motivo?: string }[]) {
      const item = lote[(x.n || 0) - 1];
      if (item && (x.origem === "nacional" || x.origem === "importado" || x.origem === "duvida")) out.set(item.key, { origem: x.origem, motivo: String(x.motivo || "").slice(0, 100) });
    }
    return out;
  } catch (e) {
    log("error", `Agente de origem: ${(e as Error).message.slice(0, 200)}`);
    return null;
  }
}

/**
 * Julga a origem de cada perfume: regra de marca primeiro, depois o que já foi julgado, e só o resto vai ao Claude (lotes de 40).
 * Sem chave ou com falha do Claude, o resto fica "duvida" (não guardado: o Claude revê na próxima).
 * Item que não é perfume não entra no resultado.
 */
export async function verificarOrigem(itens: ItemOrigem[], ia: { key: string; model: string }): Promise<Map<string, VereditoOrigem>> {
  const out = new Map<string, VereditoOrigem>();
  const salvar = db().prepare(
    `INSERT INTO origem_check (pkey, titulo, origem, motivo, por) VALUES (?, ?, ?, ?, 'claude')
     ON CONFLICT(pkey) DO UPDATE SET titulo = excluded.titulo, origem = excluded.origem, motivo = excluded.motivo, por = 'claude', at = datetime('now')`,
  );
  const novos: ItemOrigem[] = [];
  for (const i of itens) {
    if (out.has(i.key) || !ehPerfume(i.titulo)) continue;
    const m = origemPorMarca(i.titulo);
    if (m) {
      out.set(i.key, { origem: m.origem, motivo: m.origem === "nacional" ? `Perfume nacional (${m.marca})` : `importado (${m.marca})`, por: "regra" });
      continue;
    }
    const c = lerCache(i.key);
    if (c) out.set(i.key, { origem: c.origem, motivo: c.origem === "nacional" ? `Perfume nacional${c.motivo ? ` (${c.motivo})` : ""}` : c.motivo || "", por: "cache" });
    else novos.push(i);
  }
  if (!novos.length) return out;
  const unicos = [...new Map(novos.map((i) => [i.key, i])).values()];
  let porClaude = 0;
  for (let k = 0; k < unicos.length; k += 40) {
    const lote = unicos.slice(k, k + 40);
    const resp = ia.key ? await loteClaude(lote, ia.key, ia.model) : null;
    for (const i of lote) {
      const v = resp?.get(i.key);
      if (v) {
        salvar.run(i.key, i.titulo, v.origem, v.motivo);
        out.set(i.key, { origem: v.origem, motivo: v.origem === "nacional" ? `Perfume nacional (${v.motivo})` : v.motivo, por: "claude" });
        porClaude++;
      } else out.set(i.key, { origem: "duvida", motivo: ia.key ? "o Claude não respondeu" : "sem chave da Anthropic", por: "regra" });
    }
  }
  log("info", `Agente de origem: ${unicos.length} perfume(s) de marca desconhecida (${porClaude} julgados pelo Claude, ${unicos.length - porClaude} em dúvida)`);
  return out;
}
