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
import { getSettings, getState, setState } from "./settings.ts";
import { DUVIDA_ORIGEM, verificarOrigem } from "./origemperfume.ts";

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
  /** sem IA: palavras que indicam que é de fora (só valem se não houver nenhum sinal; no nicho estrito, valem sempre) */
  alertas: RegExp;
  /** nicho fechado em poucos tipos de produto: sem IA, só entra o que tem sinal do nicho e nenhum alerta */
  estrito?: boolean;
  /**
   * Sai sempre (vale mais que o Claude e que o julgamento guardado) quando o título bate aqui e não
   * tem nenhuma palavra de `publico`: ex. shampoo/kit de banho de adulto que o ML põe em "Bebês".
   */
  soComPublico?: RegExp;
  /** palavras do público do nicho: liberam o `soComPublico` e, no nicho estrito, desfazem o alerta ("Tênis Feminino e Masculino") */
  publico?: RegExp;
  /** só perfume importado/árabe (agente de origem, lib/origemperfume): nacional sai, origem em dúvida fica para o Arthur decidir */
  soImportado?: boolean;
  /** regras de julgamento próprias do nicho (vão no pedido ao Claude) */
  regras?: string;
  /** julgamento guardado antes desta data (UTC, "AAAA-MM-DD HH:MM:SS") não vale: o nicho mudou e o produto é julgado de novo */
  desde?: string;
};

export const FORMULA_INFANTIL = /f[óo]rmula|leite em p[óo]|aptamil|\bnan\b|milnutri|neston|nestogeno|enfamil/i;


/**
 * Tênis no grupo masculino. Arthur, 11/dez: "vamos deixar o grupo apenas relógios, perfumes e tênis"; depois "vamos fazer só de
 * perfume e relógio. Pode tirar tênis e essas coisas por enquanto". Por isso é uma chave do painel (Fontes > Estilo Masculino >
 * "Aceitar tênis"), desligada por padrão: ligar devolve a regra de relógio + perfume + tênis (sapatênis sempre fora).
 */
export const TENIS = /\bt[êe]nis\b/i;
export const masculinoTenisLigado = () => getState("masculinoTenis") === "1";
export function setMasculinoTenis(on: boolean) {
  setState("masculinoTenis", on ? "1" : "0");
  log("info", `Grupo masculino: tênis ${on ? "liberado de novo" : "fora por enquanto (só perfume e relógio)"}`);
}

function masculinoFiltro(tenis: boolean): NichoFiltro {
  const tipos = tenis ? "três" : "dois";
  return {
    id: "masculino",
    nome: "Estilo Masculino",
    dentro:
      `SOMENTE ${tipos} tipos de produto: 1) relógios masculinos ou unissex de qualquer tipo (analógico, digital, automático, smartwatch, smartband) ` +
      "e o que é do relógio (pulseira de relógio, caixa, estojo ou maleta porta-relógios); 2) perfumes masculinos ou unissex (perfume, eau de parfum, " +
      "eau de toilette, colônia, deo colônia, body splash, kits de perfume)" +
      (tenis ? "; 3) tênis masculinos ou unissex (casual, corrida, academia, skate, basquete)." : "."),
    fora:
      "todo o resto, mesmo que seja masculino: roupas de qualquer tipo (camisetas, polos, camisas, calças, bermudas, jaquetas, moletons, cuecas, pijamas), " +
      "meias, bonés, chapéus, óculos, semijoias e joias, carteiras, cintos, mochilas, bolsas, gravatas; " +
      (tenis ? "sapatos, sapatênis, botas, chinelos, sandálias e chuteiras" : "tênis e qualquer outro calçado (sapatos, sapatênis, botas, chinelos, sandálias, chuteiras)") +
      "; qualquer produto feminino ou infantil (inclusive perfume feminino); cosméticos e higiene (desodorante, shampoo, hidratante, creme e " +
      "óleo de barba), barbeadores, eletrônicos, suplementos, casa e cozinha.",
    // Arthur, 11/dez: "devemos aceitar tênis, não sapatênis" (o título "Tênis Sapatenis Masculino..." tem a palavra tênis, mas é sapato)
    proibido: tenis ? /sapat[êe]nis|sapato|mocassim|loafer|slip.?on|oxford/i : /sapat[êe]nis|sapato|mocassim|loafer|slip.?on|oxford|\bt[êe]nis\b/i,
    regras:
      "Julgue pelo que o produto é, não pela categoria. " +
      (tenis
        ? 'Tênis de verdade entra; sapatênis, sapato casual, mocassim e slip-on são sapato e ficam fora, mesmo quando o título começa com "Tênis". Perfume, relógio e tênis sem gênero'
        : "Calçado de qualquer tipo fica fora. Perfume e relógio sem gênero") +
      " no título entram, a não ser que o produto seja conhecido como feminino (ex.: Lattafa Yara). Kit que mistura " +
      `um dos ${tipos} tipos com outra coisa (ex.: relógio + carteira) entra se o item principal for um dos ${tipos}. ` +
      "Desodorante antitranspirante não é perfume; deo colônia e body splash são.",
    // a chave mudou (ou o nicho): o que foi julgado antes de ligar/desligar os tênis é julgado de novo
    desde: "2026-12-11 14:00:00",
    sinais: tenis
      ? /rel[óo]gio|smart ?watch|smart ?band|perfume|parfum|col[ôo]nia|eau de (parfum|toilette)|body splash|\bt[êe]nis\b|casio|g-?shock|orient|technos|seiko|citizen|invicta|mondaine|timex/i
      : /rel[óo]gio|smart ?watch|smart ?band|perfume|parfum|col[ôo]nia|eau de (parfum|toilette)|body splash|casio|g-?shock|orient|technos|seiko|citizen|invicta|mondaine|timex/i,
    alertas: /feminin[oa]|\bmulher(es)?\b|\bwom[ae]n\b|\bfemme\b|infantil|crian[çc]a|beb[êe]|menina|\bkids?\b/i,
    publico: /masculin|unissex|unisex/i,
    estrito: true,
    soImportado: true,
  };
}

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
  // o filtro do masculino depende da chave dos tênis, lida na hora (ver masculinoFiltro)
  get masculino() {
    return masculinoFiltro(masculinoTenisLigado());
  },
};

/** Papel do grupo (groups.role) → nicho que o agente usa. */
export const PAPEL_NICHO: Record<string, string> = { baby: "bebe", men: "masculino" };

export type ItemNicho = { key: string; titulo: string; categoria?: string | null };
/** duvida: do nicho, mas a origem do perfume não ficou clara (vai para a Biblioteca marcada, sem envio automático) */
export type Veredito = { ok: boolean; motivo: string; por: "claude" | "regra" | "cache"; duvida?: boolean };

function porRegra(n: NichoFiltro, i: ItemNicho): Veredito {
  const t = `${i.titulo} ${i.categoria || ""}`;
  if (n.estrito) {
    if (!n.sinais.test(i.titulo)) return { ok: false, motivo: "título sem termo do nicho (regra de palavras)", por: "regra" };
    if (n.alertas.test(i.titulo) && !n.publico?.test(i.titulo)) return { ok: false, motivo: `título com termo de fora (${i.titulo.match(n.alertas)?.[0]})`, por: "regra" };
    return { ok: true, motivo: "título com termo do nicho", por: "regra" };
  }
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
async function julgarNicho(nichoId: string, itens: ItemNicho[], opts: { lote?: number; paralelo?: number } = {}): Promise<Map<string, Veredito>> {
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

/**
 * Agente do nicho + agente de origem (nicho com `soImportado`): o que é do nicho e é perfume nacional vira fora
 * ("Perfume nacional (marca)"); origem em dúvida continua do nicho, mas com `duvida`.
 */
export async function verificarNicho(nichoId: string, itens: ItemNicho[], opts: { lote?: number; paralelo?: number } = {}): Promise<Map<string, Veredito>> {
  const out = await julgarNicho(nichoId, itens, opts);
  if (!NICHO_FILTRO[nichoId]?.soImportado) return out;
  const orig = await verificarOrigem(
    itens.filter((i) => out.get(i.key)?.ok),
    chaveIa(),
  );
  for (const [k, o] of orig) {
    const v = out.get(k)!;
    if (o.origem === "nacional") out.set(k, { ok: false, motivo: o.motivo, por: o.por });
    else if (o.origem === "duvida") out.set(k, { ...v, duvida: true, motivo: `${DUVIDA_ORIGEM}: ${o.motivo}` });
  }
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
