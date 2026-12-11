/**
 * Legenda do post (Arthur, 10/dez: "pode deixar sem [a frase da IA], a gente vai pegar as legendas que outros grupos
 * colocarem"): a chamada que o grupo de origem escreveu sobre o produto sai logo abaixo do nome, numa citação em
 * itálico ("> _chamada_"). Sem chamada na fonte, o post sai sem legenda. Vale para todos os nichos.
 *
 * A chamada fica guardada por produto e nicho (tabela chamada_fonte), porque o envio da grade acontece depois da
 * leitura da fonte.
 */
import { db } from "./db.ts";
import type { NichoFonteId } from "./nichosfonte.ts";

let pronto = false;
function t() {
  const d = db();
  if (!pronto) {
    d.exec(`CREATE TABLE IF NOT EXISTS chamada_fonte (nicho TEXT NOT NULL, pkey TEXT NOT NULL, chamada TEXT NOT NULL, at TEXT DEFAULT (datetime('now')), PRIMARY KEY (nicho, pkey));
            DROP TABLE IF EXISTS frase_nicho; DROP TABLE IF EXISTS frase_exemplo;`);
    pronto = true;
  }
  return d;
}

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

/** Guarda a chamada da fonte de cada produto (a mais nova vale). */
export function guardarChamadas(itens: { pkey: string; original: string; titulo: string }[], nicho: NichoFonteId) {
  const salvar = t().prepare(
    "INSERT INTO chamada_fonte (nicho, pkey, chamada) VALUES (?, ?, ?) ON CONFLICT(nicho, pkey) DO UPDATE SET chamada = excluded.chamada, at = datetime('now')",
  );
  for (const i of itens) {
    const c = chamadaDaFonte(i.original, i.titulo);
    if (c) salvar.run(nicho, i.pkey, c);
  }
}

/** Legenda do produto no nicho: a chamada que a fonte escreveu, ou null. */
export function fraseDoProduto(pkey: string, nicho: NichoFonteId = "masculino"): string | null {
  try {
    return (t().prepare("SELECT chamada FROM chamada_fonte WHERE nicho = ? AND pkey = ?").get(nicho, pkey) as { chamada: string } | undefined)?.chamada || null;
  } catch {
    return null;
  }
}
