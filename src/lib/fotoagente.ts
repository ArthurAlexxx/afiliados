/**
 * Agente de fotos (Arthur, 08/dez: "algumas fotos estão indo bem feias, só com um fundo branco, tendo opções
 * melhores dentro do próprio anúncio").
 *
 * Para cada produto da fila que tem galeria (fotos do catálogo pela API do ML ou da página do produto lida pelo
 * robô da VPS), um modelo com visão barato (Claude Haiku) olha as fotos pequenas lado a lado e escolhe a melhor
 * capa para o post: em uso / ambientada, nítida, produto bem visível, sem collage, tabela de medidas ou texto demais.
 * Bebê/criança usando o produto vale mais (Arthur, 08/dez). Se nenhuma for melhor por 1 ponto, fica a principal do anúncio.
 *
 * - A escolha vai para grade_cover com by = 'agente' (a mesma tabela da escolha manual na tela Fotos);
 *   a escolha do Arthur e a foto de cena (lib/cenas) nunca são trocadas pelo agente.
 * - Cada produto é avaliado uma vez (tabela foto_agente); só volta se a galeria crescer.
 * - Só baixa fotos do mlstatic (CDN de imagens), nunca páginas do ML: não mexe no risco de captcha.
 */
import sharp from "sharp";
import { trackClaude, claudeErro } from "./costs.ts";
import { db, log } from "./db.ts";
import { chooseCover } from "./gradephotos.ts";
import { fetchPostPhoto } from "./productpost.ts";
import { createHash } from "node:crypto";
import { getSettings, getState, setState } from "./settings.ts";

const MODELO = "claude-haiku-5-5";
const MAX_FOTOS = 8;
/** menor lado (px) para uma alternativa entrar: abaixo disso a foto fica pixelada no post de 1080 */
const LADO_MINIMO = 900;
/** medidas das fotos da última avaliação (para conferir pela API) */
export let ultimasMedidas: { url: string; lado: number; nitidez: number; quadrada: boolean; entrou: boolean }[] = [];
/** quanto a melhor precisa passar a principal (nota 0–10) para trocar */
const MARGEM = 1; // Arthur, 08/dez: trocar também quando a foto com o bebê usando é só um pouco melhor

let pronto = false;
function t() {
  const d = db();
  if (!pronto) {
    d.exec(`CREATE TABLE IF NOT EXISTS foto_agente (
      pkey    TEXT PRIMARY KEY,
      n       INTEGER NOT NULL,          -- quantas fotos foram avaliadas
      escolha INTEGER NOT NULL,          -- índice escolhido (0 = a principal do anúncio)
      url     TEXT NOT NULL,             -- foto escolhida
      antes   TEXT,                      -- capa antes do agente
      notas   TEXT,                      -- JSON com a nota de cada foto
      motivo  TEXT,
      at      TEXT NOT NULL DEFAULT (datetime('now'))
    )`);
    try {
      d.exec("ALTER TABLE foto_agente ADD COLUMN sig TEXT"); // assinatura das fotos avaliadas (cache)
    } catch {
      /* já existe */
    }
    pronto = true;
  }
  return d;
}

/**
 * Teto diário de avaliações (Arthur, 09/dez: "consumindo tokens absurdamente descontrolado").
 * ~US$ 0,0004 por produto: 250 por dia ≈ US$ 0,10/dia. Passou disso, para até o dia seguinte e avisa no celular.
 */
const TETO_DIA = 250;
function chamadasHoje(): number {
  try {
    return (
      db()
        .prepare("SELECT COUNT(*) n FROM ai_usage WHERE feature = 'agente-fotos' AND date(created_at, '-3 hours') = date('now', '-3 hours')")
        .get() as { n: number }
    ).n;
  } catch {
    return 0;
  }
}
function avisarTeto() {
  const k = `fotoAgenteTeto:${new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10)}`;
  if (getState(k)) return;
  setState(k, "1");
  log("warn", `Agente de fotos: teto de ${TETO_DIA} avaliações no dia; parado até amanhã`);
  void import("./push.ts")
    .then((m) => m.sendPush({ title: "⚠️ Agente de fotos parado hoje", body: `Chegou no teto de ${TETO_DIA} avaliações do dia (≈ US$ 0,10). Volta amanhã.`, url: "/fotos", tag: "agente-fotos-teto" }))
    .catch(() => {});
}

/** Assinatura do conjunto de fotos (sem ordem): o mesmo produto com as mesmas fotos nunca é avaliado duas vezes. */
function assinatura(fotos: string[]): string {
  return createHash("sha1").update([...new Set(fotos)].sort().join("\n")).digest("hex").slice(0, 16);
}

export type Avaliacao = { escolha: number; notas: number[]; motivo: string; fotos: string[] };

/**
 * Foto pequena (lado maior 400 px) em base64 para o modelo: barato (~200 tokens por foto).
 * `quadrada`: a foto já vem no formato do ML (1:1). As outras são recortadas ou ganham borda borrada
 * no post e ficam ruins no grupo (Arthur, 08/dez), então não entram como alternativa.
 */
/**
 * Nitidez medida de verdade (desvio do Laplaciano na foto a 800 px): foto "esticada" pelo vendedor (close recortado e
 * ampliado) tem resolução alta no arquivo mas pouco detalhe, e fica com cara de zoom no post (pelúcia, 08/dez).
 */
async function nitidezDe(raw: Buffer): Promise<number> {
  const st = await sharp(raw, { failOn: "none" })
    .rotate()
    .flatten({ background: "#ffffff" })
    .resize(800, 800, { fit: "inside" })
    .greyscale()
    .convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0], offset: 128 })
    .stats();
  return st.channels[0]?.stdev || 0;
}

async function miniatura(url: string): Promise<{ b64: string; quadrada: boolean; lado: number; nitidez: number }> {
  const raw = await fetchPostPhoto(url);
  const img = sharp(raw, { failOn: "none" }).rotate();
  const m = await img.metadata();
  const w = (m.autoOrient?.width ?? m.width) || 1;
  const h = (m.autoOrient?.height ?? m.height) || 1;
  const buf = await img.flatten({ background: "#ffffff" }).resize(400, 400, { fit: "inside" }).jpeg({ quality: 70 }).toBuffer();
  return { b64: buf.toString("base64"), quadrada: w / h >= 0.96 && w / h <= 1.04, lado: Math.min(w, h), nitidez: await nitidezDe(raw) };
}

const PROMPT = (n: number, titulo: string) => `Você escolhe a foto de capa de um post de oferta num grupo de WhatsApp de mães ("Achadinhos 2R · Mamãe & Bebê").
Produto: "${titulo}".
Acima estão ${n} fotos do próprio anúncio do Mercado Livre (Foto 1 é a principal atual).
A foto escolhida vai ser cortada em quadrado, com uma etiqueta pequena no rodapé e um selo de desconto no canto superior direito, e é vista pequena no celular.

Dê uma nota de 0 a 10 para cada foto como capa do post. Critérios:
- MELHOR DE TODAS: bebê ou criança usando o produto (sentado na cadeira, brincando no tapete, bebendo na garrafinha). A mãe já imagina o filho ali: dê +2 nessa foto em relação a uma foto parecida sem o bebê (desde que não seja poluída, ver abaixo).
- MUITO BOA: produto em uso ou ambientado (mãe, quarto, banho, carro), foto bonita, colorida e convidativa, que faz a mãe parar no feed.
- O produto tem que aparecer claro e inteiro, reconhecível de longe; nítida, bem iluminada.
- Produto sozinho em fundo branco é aceitável, mas fica abaixo de uma boa foto ambientada do mesmo produto.
- Foto poluída perde muitos pontos, MESMO com bebê usando: muito texto, vários selos/ícones, setas, listas de benefícios, banner grande, collage. Um título curto ou uma frase pequena tudo bem.
- Produto pequeno demais na cena, cortado ou escondido pelo cenário perde pontos (no quadrado pequeno do celular ele some).
- RUIM (nota baixa): tabela de medidas, collage/mosaico de várias fotos pequenas, muito texto ou banner por cima, infográfico, foto de detalhe ou close que mostra só um pedaço do produto (ex.: só a barriga de uma pelúcia; o produto tem que aparecer INTEIRO), foto que parece ampliada ou com pouca nitidez, embalagem só por trás, foto escura ou borrada, outro produto em destaque.
- Foto com bebê ou pessoa só vale se o produto for o destaque.

Responda APENAS um JSON: {"notas":[n1,n2,...],"melhor":<número da foto 1..${n}>,"motivo":"<até 12 palavras>"}`;

/** Pede ao Haiku as notas das fotos. Devolve null se não der para avaliar. */
export async function avaliarFotos(titulo: string, fotos: string[]): Promise<Avaliacao | null> {
  const s = getSettings();
  const key = s.anthropicApiKey || process.env.ANTHROPIC_API_KEY || "";
  if (!key) throw new Error("sem chave da Anthropic");
  const lista: { url: string; b64: string }[] = [];
  let principalQuadrada = true;
  const medidas: { url: string; lado: number; nitidez: number; quadrada: boolean; entrou: boolean }[] = [];
  for (const [i, url] of fotos.slice(0, MAX_FOTOS).entries()) {
    try {
      const m = await miniatura(url);
      // a principal (i = 0) entra sempre, como referência; alternativa só se já for quadrada
      if (i === 0) principalQuadrada = m.quadrada;
      // e em alta resolução: foto pequena fica com cara de zoom no post (Arthur, 08/dez)
      // a nitidez fica só medida (para conferir): no teste da pelúcia o close esticado mediu igual às boas (artefatos do JPEG),
      // então quem barra o close é o critério do modelo ("produto inteiro"), não esse número
      const entrou = i === 0 || (m.quadrada && m.lado >= LADO_MINIMO);
      medidas.push({ url, lado: m.lado, nitidez: Math.round(m.nitidez * 10) / 10, quadrada: m.quadrada, entrou });
      if (entrou) lista.push({ url, b64: m.b64 });
    } catch {
      /* foto que não baixa fica de fora */
    }
  }
  ultimasMedidas = medidas;
  if (lista.length < 2) return null;
  const content: unknown[] = [];
  lista.forEach((f, i) => {
    content.push({ type: "text", text: `Foto ${i + 1}:` });
    content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: f.b64 } });
  });
  content.push({ type: "text", text: PROMPT(lista.length, titulo.slice(0, 120)) });
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODELO, max_tokens: 4000, output_config: { effort: "low" }, messages: [{ role: "user", content }] }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) await claudeErro(res);
  if (!res.ok) throw new Error(`Claude HTTP ${res.status} ${(await res.text().catch(() => "")).slice(0, 160)}`);
  const j = (await res.json()) as { content?: { type: string; text?: string }[]; stop_reason?: string };
  trackClaude("agente-fotos", j);
  const m = (j.content?.find((c) => c.type === "text")?.text || "").match(/\{[\s\S]*\}/);
  if (!m) throw new Error(`resposta sem JSON (stop_reason ${j.stop_reason || "?"})`);
  const r = JSON.parse(m[0]) as { notas?: unknown[]; melhor?: number; motivo?: string };
  const notas = lista.map((_, i) => {
    const v = Number(r.notas?.[i]);
    return Number.isFinite(v) ? Math.max(0, Math.min(10, v)) : 0;
  });
  // a melhor é a de maior nota (o "melhor" do modelo desempata); a principal só perde por margem clara
  let melhor = notas.indexOf(Math.max(...notas));
  const pedida = Number(r.melhor) - 1;
  if (pedida >= 0 && pedida < notas.length && notas[pedida] === notas[melhor]) melhor = pedida;
  let escolha = melhor > 0 && notas[melhor] - notas[0] >= MARGEM ? melhor : 0;
  // principal comprida/alta: uma quadrada da galeria ganha mesmo empatada ou um ponto abaixo (formato do grupo)
  if (escolha === 0 && !principalQuadrada && notas.length > 1) {
    const alt = notas.slice(1).reduce((b, v, i) => (v > notas[b] ? i + 1 : b), 1);
    if (notas[alt] >= notas[0] - 1 && notas[alt] >= 4) escolha = alt;
  }
  return { escolha, notas, motivo: String(r.motivo || "").slice(0, 120), fotos: lista.map((f) => f.url) };
}

type Linha = { pkey: string; title: string; image_url: string | null };

/** Fotos candidatas de um produto: a capa atual primeiro, depois a galeria na ordem do ML. */
function candidatas(row: Linha): string[] {
  // a principal é a do anúncio (antes do agente), não a capa que ele já escolheu
  const antes = (db().prepare("SELECT antes FROM foto_agente WHERE pkey = ?").get(row.pkey) as { antes: string | null } | undefined)?.antes;
  if (antes) row = { ...row, image_url: antes };
  const gal = (db().prepare("SELECT url FROM grade_photos WHERE pkey = ? ORDER BY pos, id").all(row.pkey) as { url: string }[]).map((x) => x.url);
  return [...new Set([row.image_url, ...gal].filter((u): u is string => !!u && /^https:\/\/http2\.mlstatic\.com\//.test(u)))].slice(0, MAX_FOTOS);
}

export type Escolha = { pkey: string; titulo: string; antes: string; depois: string; trocou: boolean; notas: number[]; motivo: string };

/**
 * Avalia as fotos de um produto (a principal do anúncio + a galeria guardada em grade_photos) e grava a capa
 * escolhida (grade_cover, by = 'agente'). Usado pela fila da grade e pela tela ao vivo das fontes.
 * - "pulado": capa do Arthur/cena, menos de 2 fotos ou já avaliado com as mesmas fotos (cache);
 * - "teto": chegou no teto do dia; - "feito": avaliou agora. Erro do modelo sobe como exceção.
 */
export async function escolherFotoDoProduto(
  row: Linha,
  opts: { aplicar?: boolean; refazer?: boolean } = {},
): Promise<{ tipo: "pulado" | "teto" } | { tipo: "feito"; r: Escolha | null }> {
  const d = t();
  const aplicar = opts.aplicar !== false;
  const capa = (d.prepare("SELECT by FROM grade_cover WHERE pkey = ?").get(row.pkey) as { by: string } | undefined)?.by;
  if (capa === "arthur" || capa === "cena") return { tipo: "pulado" }; // escolha do Arthur e foto de cena não são trocadas
  // refazer com as regras novas: volta para a foto principal do anúncio antes de avaliar de novo
  if (opts.refazer && capa === "agente" && aplicar) {
    const antes = (d.prepare("SELECT antes FROM foto_agente WHERE pkey = ?").get(row.pkey) as { antes: string | null } | undefined)?.antes;
    d.prepare("DELETE FROM grade_cover WHERE pkey = ?").run(row.pkey);
    d.prepare("DELETE FROM foto_agente WHERE pkey = ?").run(row.pkey);
    if (antes) {
      d.prepare("UPDATE grade SET image_url = ? WHERE pkey = ? AND status IN ('queued','extra','failed','missed')").run(antes, row.pkey);
      row = { ...row, image_url: antes };
    }
  }
  const fotos = candidatas(row);
  if (fotos.length < 2) return { tipo: "pulado" };
  // cache: mesmo produto com as mesmas fotos não volta ao modelo (o bug de 08/dez reavaliava a cada rodada)
  const sig = assinatura(fotos);
  const ja = d.prepare("SELECT sig FROM foto_agente WHERE pkey = ?").get(row.pkey) as { sig: string | null } | undefined;
  if (aplicar && ja && (ja.sig === sig || ja.sig == null)) {
    // avaliado antes da assinatura existir: vale como cache (não paga de novo)
    if (ja.sig == null) d.prepare("UPDATE foto_agente SET sig = ? WHERE pkey = ?").run(sig, row.pkey);
    return { tipo: "pulado" };
  }
  if (chamadasHoje() >= TETO_DIA) {
    avisarTeto();
    return { tipo: "teto" };
  }
  const salvar = d.prepare(
    `INSERT INTO foto_agente (pkey, n, escolha, url, antes, notas, motivo, sig) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(pkey) DO UPDATE SET n = excluded.n, escolha = excluded.escolha, url = excluded.url, antes = excluded.antes, notas = excluded.notas, motivo = excluded.motivo, sig = excluded.sig, at = datetime('now')`,
  );
  const a = await avaliarFotos(row.title, fotos);
  if (!a) {
    // nenhuma alternativa boa (pequenas/não quadradas): guarda para não baixar de novo a cada rodada
    if (aplicar) salvar.run(row.pkey, fotos.length, 0, fotos[0], fotos[0], "[]", "sem alternativa quadrada em alta resolução", sig);
    return { tipo: "feito", r: null };
  }
  const depois = a.fotos[a.escolha];
  const antes = a.fotos[0];
  if (aplicar) {
    salvar.run(row.pkey, fotos.length, a.escolha, depois, antes, JSON.stringify(a.notas), a.motivo, sig);
    if (a.escolha > 0) chooseCover(row.pkey, depois, "agente");
  }
  return { tipo: "feito", r: { pkey: row.pkey, titulo: row.title, antes, depois, trocou: a.escolha > 0, notas: a.notas, motivo: a.motivo } };
}

/**
 * Passa o agente nos posts da fila de um dia que ainda não têm capa escolhida (nem pelo Arthur nem pelo agente).
 * `horas`: só os que saem nas próximas N horas (null = o dia todo). `aplicar = false` só avalia (prévia).
 */
export async function escolherFotosDaFila(jid: string, day: string, opts: { horas?: number | null; limite?: number; aplicar?: boolean; pkeys?: string[]; refazer?: boolean } = {}) {
  const d = t();
  const limite = opts.limite ?? 8;
  const aplicar = opts.aplicar !== false;
  const ate = opts.horas != null ? new Date(Date.now() + opts.horas * 3600e3).toISOString() : "9999";
  const rows = d
    .prepare(
      `SELECT pkey, title, image_url, MIN(COALESCE(slot_at, '9999')) prox FROM grade
       WHERE day = ? AND jid = ? AND status IN ('queued','extra') AND COALESCE(slot_at, '9999') <= ?
       GROUP BY pkey ORDER BY prox`,
    )
    .all(day, jid, ate) as (Linha & { prox: string })[];
  const out: Escolha[] = [];
  let erros = 0;
  for (const row of rows) {
    if (out.length >= limite) break;
    if (opts.pkeys && !opts.pkeys.includes(row.pkey)) continue;
    try {
      const x = await escolherFotoDoProduto(row, { aplicar, refazer: opts.refazer });
      if (x.tipo === "teto") break;
      if (x.tipo === "feito" && x.r) out.push(x.r);
    } catch (e) {
      erros++;
      log("warn", `Agente de fotos: ${row.title.slice(0, 50)}: ${(e as Error).message}`);
      if (erros >= 3) break;
    }
  }
  if (aplicar && out.length) log("info", `Agente de fotos: ${out.length} produto(s) avaliados, ${out.filter((x) => x.trocou).length} com foto trocada`);
  return out;
}

/** Resumo para a tela/API: quantos avaliados e trocados hoje. */
export function resumoAgenteFotos() {
  return t().prepare("SELECT COUNT(*) avaliados, SUM(escolha > 0) trocados, MAX(at) ultimo FROM foto_agente WHERE at >= datetime('now','-1 day')").get();
}
