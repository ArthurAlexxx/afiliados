/**
 * Fotos dos produtos da grade (Arthur, 05/dez): a mineração do ML devolve a galeria inteira
 * de cada anúncio; na tela /fotos o Arthur escolhe a capa de cada post do dia, à mão.
 * Depois um agente vai escolher sozinho (by = 'agente').
 */
import { db, log } from "./db.ts";
import { chaveProduto } from "./estrategia.ts";

const clean = (u: string) => String(u || "").trim();
const okUrl = (u: string) => /^https?:\/\//i.test(u);

/** Normaliza a chave como a grade faz (MLB-123 → MLB123). */
export function normKey(k: string) {
  return String(k || "").trim().toUpperCase().replace(/^MLB-/, "MLB");
}

/** Guarda a galeria de um produto (mantém a ordem do ML; não duplica). */
export function saveGallery(pkey: string, urls: string[]) {
  const st = db().prepare("INSERT INTO grade_photos (pkey, url, pos) VALUES (?, ?, ?) ON CONFLICT(pkey, url) DO UPDATE SET pos = excluded.pos");
  let n = 0;
  urls.map(clean).filter(okUrl).forEach((u, i) => {
    st.run(pkey, u, i);
    n++;
  });
  return n;
}

export function galleries(pkeys: string[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (!pkeys.length) return out;
  const rows = db()
    .prepare(`SELECT pkey, url FROM grade_photos WHERE pkey IN (${pkeys.map(() => "?").join(",")}) ORDER BY pkey, pos, id`)
    .all(...pkeys) as { pkey: string; url: string }[];
  for (const r of rows) {
    const l = out.get(r.pkey) || [];
    l.push(r.url);
    out.set(r.pkey, l);
  }
  return out;
}

export function coverFor(pkey: string): string | null {
  return (db().prepare("SELECT url FROM grade_cover WHERE pkey = ?").get(pkey) as { url: string } | undefined)?.url || null;
}

/**
 * Foto que o Arthur deixou para o produto na Biblioteca de produtos (escolhida na galeria ou enviada por ele), ou null.
 * Vale antes de qualquer agente: o post das fontes sai com ela e não pede a galeria ao ML (lib/fontesgrade, lib/fotofonte).
 */
export function capaManual(pkey: string): string | null {
  return (db().prepare("SELECT url FROM grade_cover WHERE pkey = ? AND by IN ('arthur', 'cena')").get(pkey) as { url: string } | undefined)?.url || null;
}

/** Mesmo produto em dois anúncios do ML (códigos diferentes) tem o mesmo nome: a chave é o nome sem cor/tamanho + os ml. */
export const nomeKey = (titulo: string) => `${chaveProduto((titulo || "").replace(/\d+\s*ml/gi, " "))}|${(titulo || "").match(/(\d+)\s*ml/i)?.[1] || ""}`;

/**
 * Foto que o Arthur arrumou para ESTE produto: pelo código do anúncio e, se não houver, pelo nome (outro anúncio do mesmo
 * relógio ou perfume que ele já ajustou). Com mais de uma, vale a mais recente.
 */
export function manualInfo(pkey: string, titulo: string): { url: string; em: string } | null {
  const direta = db().prepare("SELECT url, chosen_at em FROM grade_cover WHERE pkey = ? AND by IN ('arthur', 'cena')").get(pkey) as { url: string; em: string } | undefined;
  if (direta) return direta;
  const nk = nomeKey(titulo);
  if (nk.length <= 1) return null;
  const rows = db()
    .prepare("SELECT c.url, c.chosen_at em, g.title FROM grade_cover c JOIN grade g ON g.pkey = c.pkey WHERE c.by IN ('arthur', 'cena') GROUP BY c.pkey, g.title ORDER BY c.chosen_at DESC")
    .all() as { url: string; em: string; title: string }[];
  return rows.find((r) => nomeKey(r.title) === nk) || null;
}
export const manualDoProduto = (pkey: string, titulo: string): string | null => manualInfo(pkey, titulo)?.url || null;

export function covers(pkeys: string[]): Map<string, { url: string; by: string; chosen_at: string }> {
  const out = new Map<string, { url: string; by: string; chosen_at: string }>();
  if (!pkeys.length) return out;
  const rows = db()
    .prepare(`SELECT pkey, url, by, chosen_at FROM grade_cover WHERE pkey IN (${pkeys.map(() => "?").join(",")})`)
    .all(...pkeys) as { pkey: string; url: string; by: string; chosen_at: string }[];
  for (const r of rows) out.set(r.pkey, r);
  return out;
}

/**
 * Escolhe a capa de um produto: grava a escolha e troca a foto dos posts dele que ainda não saíram.
 * Devolve quantos posts da grade mudaram.
 */
export function chooseCover(pkey: string, url: string, by = "arthur") {
  if (!okUrl(url)) throw new Error("foto inválida");
  db()
    .prepare("INSERT INTO grade_cover (pkey, url, by) VALUES (?, ?, ?) ON CONFLICT(pkey) DO UPDATE SET url = excluded.url, by = excluded.by, chosen_at = datetime('now')")
    .run(pkey, url, by);
  // a foto escolhida entra na galeria, se não estiver
  db().prepare("INSERT OR IGNORE INTO grade_photos (pkey, url, pos) VALUES (?, ?, 999)").run(pkey, url);
  const r = db().prepare("UPDATE grade SET image_url = ? WHERE pkey = ? AND status IN ('queued','extra','failed','missed')").run(url, pkey);
  return Number(r.changes || 0);
}

/** Desfaz a escolha: volta a valer a capa original do anúncio (a primeira da galeria). */
export function clearCover(pkey: string) {
  db().prepare("DELETE FROM grade_cover WHERE pkey = ?").run(pkey);
  const first = (db().prepare("SELECT url FROM grade_photos WHERE pkey = ? ORDER BY pos, id LIMIT 1").get(pkey) as { url: string } | undefined)?.url;
  if (first) db().prepare("UPDATE grade SET image_url = ? WHERE pkey = ? AND status IN ('queued','extra','failed','missed')").run(first, pkey);
}

/** Importa galerias em lote: [{key, images:[...]}]. Aceita também {id|mlb|catalog, pictures|fotos}. */
export function importGalleries(items: unknown[]) {
  let products = 0,
    photos = 0,
    skipped = 0;
  for (const raw of items) {
    const it = (raw || {}) as Record<string, unknown>;
    const key = normKey(String(it.key ?? it.id ?? it.mlb ?? it.item_id ?? it.catalog ?? ""));
    const list = (it.images ?? it.pictures ?? it.fotos ?? it.gallery ?? []) as unknown[];
    const urls = (Array.isArray(list) ? list : [])
      .map((x) => (typeof x === "string" ? x : String((x as Record<string, unknown>)?.url ?? (x as Record<string, unknown>)?.secure_url ?? "")))
      .filter(okUrl);
    if (!key || !urls.length) {
      skipped++;
      continue;
    }
    photos += saveGallery(key, urls);
    products++;
  }
  log("info", `Galerias de fotos importadas: ${products} produtos, ${photos} fotos${skipped ? `, ${skipped} sem chave/fotos` : ""}`);
  return { products, photos, skipped };
}
