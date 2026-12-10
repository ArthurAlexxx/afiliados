/**
 * Agente do nicho (Arthur, 06/dez): "precisamos ter um agente que verifica se os produtos são
 * realmente do nicho que queremos".
 *
 * Antes de um produto entrar na grade, o agente confere se ele é mesmo do nicho do grupo.
 * - Regra fixa primeiro (ex.: fórmula infantil, que não pode ser divulgada, sai sempre).
 * - Depois o Claude julga pelo título e pela categoria, em lotes, e a resposta fica guardada
 *   (tabela nicho_check): cada produto é julgado uma vez só por nicho.
 * - Sem chave da Anthropic (ou se a chamada falhar) vale uma regra de palavras, que só tira o
 *   que é claramente de fora; esse julgamento não é guardado, para o Claude rever depois.
 *
 * Para um nicho novo basta acrescentar uma entrada em NICHO_FILTRO e o papel do grupo em PAPEL_NICHO.
 */
import { trackClaude, claudeErro } from "./costs.ts";
import { db, log } from "./db.ts";
import { getSettings } from "./settings.ts";

export type NichoFiltro = {
  id: string;
  nome: string;
  /** o que é do nicho (vai no pedido ao Claude) */
  dentro: string;
  /** o que não é (vai no pedido ao Claude) */
  fora: string;
  /** sai sempre, sem perguntar */
  proibido?: RegExp;
  /** sem IA: palavras que garantem que é do nicho */
  sinais: RegExp;
  /** sem IA: palavras que indicam que é de fora (só valem se não houver nenhum sinal) */
  alertas: RegExp;
  /**
   * Sai sempre (vale mais que o Claude e que o julgamento guardado) quando o título bate aqui e não
   * tem nenhuma palavra de `publico`: ex. shampoo/kit de banho de adulto que o ML põe em "Bebês".
   */
  soComPublico?: RegExp;
  publico?: RegExp;
  /** regras de julgamento próprias do nicho (vão no pedido ao Claude) */
  regras?: string;
  /** julgamento guardado antes desta data (UTC, "AAAA-MM-DD HH:MM:SS") não vale: o nicho mudou e o produto é julgado de novo */
  desde?: string;
};

export const FORMULA_INFANTIL = /f[óo]rmula|leite em p[óo]|aptamil|\bnan\b|milnutri|neston|nestogeno|enfamil/i;

export const NICHO_FILTRO: Record<string, NichoFiltro> = {
  bebe: {
    id: "bebe",
    nome: "Mamãe & Bebê",
    dentro:
      "produtos para bebês e crianças pequenas (até uns 5 anos) e para a mãe na gestação, no pós-parto e na amamentação: " +
      "fraldas, lenços umedecidos, higiene e banho do bebê (shampoo, sabonete, pomada de assadura), mamadeiras, chupetas, mordedores, " +
      "alimentação infantil (papinhas, pratinhos, copos de transição, cadeira de alimentação), carrinhos, bebê conforto, cadeirinhas de carro, " +
      "berços, móveis e enxoval do quarto do bebê, roupas e calçados de bebê e infantis pequenos, brinquedos para bebês e primeira infância, " +
      "segurança do bebê (babá eletrônica, protetores, portões), saúde do bebê (termômetro, aspirador nasal), " +
      "e maternidade (bomba tira-leite, sutiã e almofada de amamentação, cinta pós-parto, bolsa maternidade, roupas de gestante).",
    fora:
      "fórmula infantil e leite em pó (proibido divulgar); produtos de adulto sem relação com maternidade (beleza, perfume, roupa e " +
      "calçado de adulto, eletrônicos, ferramentas, casa e cozinha comuns, suplementos, academia); produtos para pets; " +
      "brinquedos, games e roupas para crianças maiores ou adolescentes; peças e acessórios de carro que não são para o bebê.",
    proibido: FORMULA_INFANTIL,
    regras:
      "O ML põe produto de adulto em \"Bebês\". Higiene, banho, beleza e cosméticos só são do nicho se o título disser que são de bebê, criança, gestante ou pós-parto; um kit de shampoo comum de adulto está fora mesmo na categoria Bebês. Na dúvida real (produto que serve tanto para o bebê quanto para outros usos, mas que mães compram para o bebê), aprove.",
    // Arthur, 08/dez: "Kit Viagem Linha Uva: Shampoo+condicionador+sabonete - Ziel" saiu no grupo
    // (estava nas Ofertas do dia de Bebês e o Claude aprovou pela categoria)
    soComPublico:
      /shampoo|xampu|condicionador|sabonete|hidratante|\bcreme (de|para|corporal|facial|hidrat|anti)|lo[çc][ãa]o|[óo]leo|s[ée]rum|perfume|col[ôo]nia|desodorante|protetor solar|filtro solar|m[áa]scara capilar|skin ?care|kit viagem|esmalte|maquiagem|secador|chapinha|prancha alisadora|barbeador|depilador/i,
    publico:
      /beb[êe]|bebes|infantil|infantis|crian[çc]a|kids|kid\b|baby|rec[ée]m|\brn\b|nenem|nen[ée]m|toddler|menin[oa]|gestante|gr[áa]vida|gesta[çc][ãa]o|mam[ãa]e|matern|amamenta|p[óo]s.?parto|assadura|fralda|absorvente para seios|ber[çc]o|mamadeira|transi[çc][ãa]o|turma da m[ôo]nica|galinha pintadinha|patrulha canina|peppa|mundo bita|johnson.?s baby|granado beb|muriel baby|bepantol baby|\b\d+ ?(meses|m\+)/i,
    sinais:
      /beb[êe]|infantil|crian[çc]a|kids|baby|rec[ée]m|nenem|neném|fralda|len[çc]o umedecido|mamadeira|chupeta|mordedor|ber[çc]o|carrinho de beb|bebe conforto|cadeirinha|enxoval|maternidade|gestante|gr[áa]vida|amamenta|tira.?leite|p[óo]s.?parto|papinha|assadura|babá eletr|macac[ãa]o|chocalho|bab(a|ador)|trocador|banheira|andador|tapete de atividade|naninha|cueiro|manta|sling|canguru|toddler|pel[úu]cia|brinquedo|ursinho|port[ãa]o de seguran[çc]a/i,
    alertas:
      /\bpet\b|para c[ãa]es|para cachorro|para gatos|coleira|ra[çc][ãa]o|perfume|maquiagem|batom|barbeador|whey|creatina|notebook|celular|smartphone|fone|pneu|furadeira|parafusadeira|cerveja|vinho|lingerie|adulto|masculin[oa]|feminin[oa] adult|videogame|playstation|xbox/i,
  },
  // Arthur, 10/dez: "grupo de acessórios masculinos, será semijoias, acessórios e relógios" e "camisetas e perfumes pode aceitar também"
  // Arthur, 10/dez: "tudo voltado a relógio, perfume e moda masculina deve ir pro grupo" (com o print de uma maleta
  // porta-relógios que tinha ficado fora)
  masculino: {
    id: "masculino",
    nome: "Moda e acessórios masculinos",
    dentro:
      "relógios e tudo de relógio (analógicos, digitais, automáticos, smartwatches, smartbands, pulseiras de relógio, caixas, estojos e maletas porta-relógios, " +
      "winders); perfumes masculinos ou unissex (perfume, colônia, body splash, kits); moda masculina inteira: camisetas, polos, regatas, camisas, " +
      "calças, bermudas, shorts, jaquetas, moletons, cuecas, meias, pijamas, roupa de academia, tênis, sapatos, botas, chinelos e sandálias masculinos; " +
      "semijoias e joias masculinas (correntes, cordões, pingentes, pulseiras, anéis, brincos), óculos de sol e armações, carteiras, cintos, bonés, " +
      "chapéus, gravatas, abotoaduras, porta-cartões, chaveiros, mochilas, pochetes e bolsas masculinas.",
    fora:
      "qualquer produto feminino ou infantil, cosméticos e higiene (desodorante, shampoo, hidratante, creme de barba), barbeadores e aparadores, " +
      "eletrônicos (fones, celulares, notebooks), acessório de celular, ferramentas, peças de carro e moto, suplementos, casa e cozinha.",
    regras:
      "Roupa, calçado, relógio, semijoia e acessório unissex ou sem gênero no título são do nicho; só fica fora o que o título disser que é feminino " +
      "ou infantil. Perfume entra se for masculino ou unissex, e deo parfum, deo colônia e colônia contam como perfume (não como desodorante). Item de guardar ou cuidar de relógio (caixa, estojo, maleta, pulseira, película) entra.",
    desde: "2026-12-10 18:00:00",
    sinais:
      /rel[óo]gio|smartwatch|smart ?band|perfume|parfum|col[ôo]nia|eau de (parfum|toilette)|body splash|masculin[oa]|camiseta|camisa|polo|regata|cal[çc]a|bermuda|short|jaqueta|moletom|cueca|meia|pijama|t[êe]nis|sapato|bota|chinelo|sand[áa]lia|corrente|cord[ãa]o|pingente|pulseira|bracelete|anel|an[ée]is|semijoia|joia|[óo]culos|carteira|cinto|bon[ée]|chap[ée]u|gravata|abotoadura|porta.?cart[õo]es|chaveiro|mochila|pochete|casio|g-?shock|orient|technos|seiko|citizen|invicta|mondaine|timex|ray-?ban|oakley/i,
    alertas:
      /feminin[oa]|infantil|crian[çc]a|beb[êe]|desodorante|shampoo|barbeador|aparador|fone|celular|notebook|furadeira|parafusadeira|whey|creatina|capinha|carregador/i,
  },
};

/** Papel do grupo (groups.role) → nicho que o agente usa. */
export const PAPEL_NICHO: Record<string, string> = { baby: "bebe", men: "masculino" };

export type ItemNicho = { key: string; titulo: string; categoria?: string | null };
export type Veredito = { ok: boolean; motivo: string; por: "claude" | "regra" | "cache" };

function porRegra(n: NichoFiltro, i: ItemNicho): Veredito {
  const t = `${i.titulo} ${i.categoria || ""}`;
  if (n.sinais.test(i.titulo)) return { ok: true, motivo: "título com termo do nicho", por: "regra" };
  if (n.alertas.test(t)) return { ok: false, motivo: `título com termo de fora (${t.match(n.alertas)?.[0]})`, por: "regra" };
  return { ok: true, motivo: "sem sinal contra (regra de palavras)", por: "regra" };
}

function chaveIa() {
  const s = getSettings();
  return { key: s.anthropicApiKey || process.env.ANTHROPIC_API_KEY || "", model: s.aiModel || "claude-haiku-5-5" };
}

/** Pergunta ao Claude sobre um lote. Devolve null se falhar. */
async function lotePeloClaude(n: NichoFiltro, lote: ItemNicho[], key: string, model: string): Promise<Map<string, { ok: boolean; motivo: string }> | null> {
  const linhas = lote.map((i, k) => `${k + 1}. ${i.titulo.replace(/\s+/g, " ").slice(0, 160)}${i.categoria ? ` [categoria: ${i.categoria}]` : ""}`).join("\n");
  const prompt = `Você confere produtos para um grupo de ofertas de WhatsApp do nicho "${n.nome}".

É do nicho: ${n.dentro}

NÃO é do nicho: ${n.fora}

A categoria é a do Mercado Livre e às vezes está errada: julgue pelo produto em si. ${n.regras || ""}

Produtos:
${linhas}

Responda APENAS um JSON, uma entrada por produto, na mesma ordem:
[{"n":1,"ok":true,"motivo":"até 8 palavras"}, ...]`;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      // sem temperature (os modelos novos recusam) e com esforço baixo: o pensamento também gasta max_tokens
      body: JSON.stringify({ model, max_tokens: 8000, output_config: { effort: "low" }, messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok) await claudeErro(res);
    if (!res.ok) {
      log("error", `Agente do nicho: Claude respondeu HTTP ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
      return null;
    }
    const j = (await res.json()) as { content?: { type: string; text?: string }[] };
    trackClaude("agente-nicho", j);
    const txt = j.content?.find((c) => c.type === "text")?.text || "";
    const m = txt.match(/\[[\s\S]*\]/);
    if (!m) return null;
    const arr = JSON.parse(m[0]) as { n?: number; ok?: boolean; motivo?: string }[];
    const out = new Map<string, { ok: boolean; motivo: string }>();
    for (const x of arr) {
      const item = lote[(x.n || 0) - 1];
      if (item && typeof x.ok === "boolean") out.set(item.key, { ok: x.ok, motivo: String(x.motivo || "").slice(0, 120) });
    }
    return out;
  } catch (e) {
    log("error", `Agente do nicho: ${(e as Error).message.slice(0, 200)}`);
    return null;
  }
}

/**
 * Julga cada item: true = do nicho. Usa o que já foi julgado antes (por produto) e só manda
 * ao Claude o que é novo.
 */
export async function verificarNicho(nichoId: string, itens: ItemNicho[], opts: { lote?: number; paralelo?: number } = {}): Promise<Map<string, Veredito>> {
  const n = NICHO_FILTRO[nichoId];
  const out = new Map<string, Veredito>();
  if (!n) {
    for (const i of itens) out.set(i.key, { ok: true, motivo: "nicho sem filtro", por: "regra" });
    return out;
  }
  const d = db();
  const salvar = d.prepare(
    `INSERT INTO nicho_check (nicho, pkey, titulo, ok, motivo, por) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(nicho, pkey) DO UPDATE SET titulo = excluded.titulo, ok = excluded.ok, motivo = excluded.motivo, por = excluded.por, at = datetime('now')`,
  );
  const ler = d.prepare("SELECT ok, motivo FROM nicho_check WHERE nicho = ? AND pkey = ? AND at >= ?");
  const novos: ItemNicho[] = [];
  const vistos = new Set<string>();
  for (const i of itens) {
    if (vistos.has(i.key)) continue;
    vistos.add(i.key);
    if (n.proibido?.test(i.titulo)) {
      out.set(i.key, { ok: false, motivo: "proibido no nicho (regra fixa)", por: "regra" });
      continue;
    }
    if (n.soComPublico?.test(i.titulo) && n.publico && !n.publico.test(i.titulo)) {
      out.set(i.key, { ok: false, motivo: `${i.titulo.match(n.soComPublico)?.[0]} sem dizer que é de bebê/criança/gestante (regra fixa)`, por: "regra" });
      continue;
    }
    const c = ler.get(n.id, i.key, n.desde || "") as { ok: number; motivo: string | null } | undefined;
    if (c) out.set(i.key, { ok: !!c.ok, motivo: c.motivo || "", por: "cache" });
    else novos.push(i);
  }
  if (!novos.length) return out;

  const { key, model } = chaveIa();
  const tam = opts.lote || 40;
  const lotes: ItemNicho[][] = [];
  for (let k = 0; k < novos.length; k += tam) lotes.push(novos.slice(k, k + tam));
  let peloClaude = 0;
  let foraClaude = 0;
  const paralelo = opts.paralelo || 4;
  for (let k = 0; k < lotes.length; k += paralelo) {
    const rodada = lotes.slice(k, k + paralelo);
    const respostas = key ? await Promise.all(rodada.map((l) => lotePeloClaude(n, l, key, model))) : rodada.map(() => null);
    rodada.forEach((lote, r) => {
      const resp = respostas[r];
      for (const i of lote) {
        const v = resp?.get(i.key);
        if (v) {
          salvar.run(n.id, i.key, i.titulo, v.ok ? 1 : 0, v.motivo, "claude");
          out.set(i.key, { ...v, por: "claude" });
          peloClaude++;
          if (!v.ok) foraClaude++;
        } else out.set(i.key, porRegra(n, i)); // não guarda: o Claude revê na próxima
      }
    });
  }
  const regra = novos.length - peloClaude;
  log("info", `Agente do nicho ${n.nome}: ${novos.length} produtos novos julgados (${peloClaude} pelo Claude, ${foraClaude} fora; ${regra} pela regra de palavras${key ? "" : ", sem chave da Anthropic"})`);
  return out;
}

/** Nicho do grupo pelo papel dele (groups.role). */
export function nichoDoGrupo(jid: string): string | null {
  const g = db().prepare("SELECT role FROM groups WHERE jid = ?").get(jid) as { role: string | null } | undefined;
  return (g?.role && PAPEL_NICHO[g.role]) || null;
}

/**
 * Passa o agente na fila que ainda não saiu (queued/extra) de um dia: o que for de fora vira
 * "removed" com o motivo, e os horários do resto são sorteados de novo. aplicar=false só mostra.
 */
export async function limparFilaForaDoNicho(jid: string, day: string, opts: { aplicar?: boolean } = {}) {
  const nicho = nichoDoGrupo(jid);
  if (!nicho) return { nicho: null, analisados: 0, fora: [] as { id: number; titulo: string; motivo: string }[], voltam: [] as { id: number; titulo: string }[] };
  const todas = db()
    .prepare("SELECT id, pkey, title, category, status, error FROM grade WHERE day = ? AND jid = ? AND (status IN ('queued','extra') OR (status = 'removed' AND error LIKE 'Fora do nicho:%'))")
    .all(day, jid) as { id: number; pkey: string; title: string; category: string | null; status: string; error: string | null }[];
  const rows = todas.filter((r) => r.status !== "removed");
  const tirados = todas.filter((r) => r.status === "removed");
  const v = await verificarNicho(
    nicho,
    todas.map((r) => ({ key: r.pkey, titulo: r.title, categoria: r.category })),
  );
  // o que o agente tirou antes e agora julga do nicho (regra melhorou ou o Claude reviu) volta para a fila
  const voltam = tirados.filter((r) => v.get(r.pkey)?.ok === true).map((r) => ({ id: r.id, titulo: r.title }));
  const fora = rows.filter((r) => v.get(r.pkey)?.ok === false).map((r) => ({ id: r.id, titulo: r.title, motivo: v.get(r.pkey)!.motivo }));
  if (opts.aplicar && (fora.length || voltam.length)) {
    const up = db().prepare("UPDATE grade SET status = 'removed', error = ? WHERE id = ? AND status IN ('queued','extra')");
    for (const f of fora) up.run(`Fora do nicho: ${f.motivo}`.slice(0, 300), f.id);
    const volta = db().prepare("UPDATE grade SET status = 'queued', error = NULL WHERE id = ? AND status = 'removed'");
    for (const r of voltam) volta.run(r.id);
    const { reshuffle } = await import("./grade.ts");
    await reshuffle(jid, day);
    log("info", `Agente do nicho na fila de ${day}: tirou ${fora.length} de ${rows.length}${voltam.length ? ` e devolveu ${voltam.length}` : ""}. Fora: ${fora.slice(0, 5).map((f) => f.titulo.slice(0, 40)).join("; ")}`);
  }
  return { nicho, analisados: rows.length, fora, voltam };
}

/** Últimos julgamentos (para conferir o agente). */
export function ultimosVereditos(nichoId: string, opts: { soFora?: boolean; limite?: number } = {}) {
  return db()
    .prepare(`SELECT pkey, titulo, ok, motivo, por, at FROM nicho_check WHERE nicho = ? ${opts.soFora ? "AND ok = 0" : ""} ORDER BY at DESC LIMIT ?`)
    .all(nichoId, opts.limite || 100);
}
