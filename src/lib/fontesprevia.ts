/**
 * Prévia das fontes (Arthur, 09/dez: "pega as promoções dos grupos, apenas meli, e joga no nosso com todo
 * nosso formato; não é pra jogar no nosso grupo, apenas na tela pra eu ver como ficaria").
 *
 * Só LÊ: as mensagens guardadas pela Evolution nos grupos marcados como fonte. Não grava post,
 * não põe nada na fila e não chama nenhum envio. O texto sai no mesmo formato da grade (buildText:
 * nome curto, frase guardada, DE/POR, loja, nosso link) com o "📉 Baixou X%" do envio, e a foto é a
 * oficial do anúncio no Mercado Livre (nunca a do grupo de origem, que costuma ter marca d'água).
 */
import { db, log } from "./db.ts";
import { Evolution } from "./evolution.ts";
import { getSettings } from "./settings.ts";
import { extractUrls, isMeliUrl } from "./links.ts";
import { convertMeliLink } from "./affiliate.ts";
import { parsePromo } from "./parser.ts";
import { extractText } from "./pipeline.ts";
import { meliPrices, telegramTitle, feedGroup } from "./telegram.ts";
import { buildText } from "./grade.ts";
import { comCupom, comSelo } from "./cuponsrobo.ts";
import { fraseDoProduto, gerarFrases } from "./frases.ts";
import { encurtar, tituloDoPost } from "./nomescurtos.ts";
import { withBaixou } from "./productpost.ts";
import { PERFUME_ATIVO } from "./ativos.ts";

export type PreviaItem = {
  id: string;
  grupo: string;
  grupoJid: string;
  quando: number;
  original: string;
  ok: boolean;
  erro: string | null;
  pkey: string | null;
  titulo: string;
  de: number | null;
  por: number | null;
  pct: number | null;
  linkOriginal: string;
  linkNosso: string | null;
  foto: string | null;
  texto: string;
};

export type PreviaGrupo = { jid: string; nome: string; lidas: number; ml: number; outras: number; semLink: number; erro: string | null };
export type Previa = { geradoEm: number; horas: number; destino: string | null; grupos: PreviaGrupo[]; itens: PreviaItem[] };

type Base = Omit<PreviaItem, "texto" | "titulo"> & { tituloML: string };

type G = typeof globalThis & { __previaCache?: Map<string, { at: number; v: Base }>; __previaRodando?: Map<string, Promise<Previa>> };
const g = globalThis as G;
const cache = (g.__previaCache ??= new Map());
/** A tela pergunta a cada poucos segundos: duas perguntas iguais ao mesmo tempo esperam a mesma leitura. */
const rodando = (g.__previaRodando ??= new Map());
const TTL = 6 * 3600_000;

const n = (x?: string) => {
  const v = Number(String(x || "").replace(/\./g, "").replace(",", "."));
  return Number.isFinite(v) && v > 0 ? v : null;
};

/** Grupos de fonte em que o número está (os de perfume só com o perfume ligado). */
function gruposFonte() {
  const rows = db().prepare("SELECT jid, name FROM groups WHERE role IN ('source','babysource') ORDER BY name COLLATE NOCASE").all() as { jid: string; name: string }[];
  return PERFUME_ATIVO ? rows : rows.filter((r) => !/perfum/i.test(r.name));
}

async function converter(id: string, grupo: { jid: string; name: string }, quando: number, text: string, link: string): Promise<Base> {
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < TTL) return hit.v;
  const s = getSettings();
  const c = await convertMeliLink(link, s, { wantImage: true });
  const parsed = parsePromo(text);
  let por = n(parsed.preco);
  let de = n(parsed.preco_antigo);
  // preço do próprio anúncio vale mais que o texto do grupo (desconto real, nunca inventado)
  if (c.canonical) {
    const mp = await meliPrices(c.canonical).catch(() => null);
    if (mp) {
      por = mp.price;
      de = mp.original && mp.original > mp.price ? mp.original : de && de > mp.price ? de : null;
    }
  }
  if (de && por && de <= por) de = null;
  const pct = de && por ? Math.round((1 - por / de) * 100) : null;
  let foto = c.image && /^https:\/\/http2\.mlstatic\.com\//.test(c.image) ? c.image : null;
  if (!foto && c.productKey) foto = await fotoPelaApi(c.productKey, c.canonical || "");
  const v: Base = {
    id,
    grupo: grupo.name,
    grupoJid: grupo.jid,
    quando,
    original: text,
    ok: Boolean(c.ok && c.affiliateUrl),
    erro: c.ok ? null : c.error || "falha ao converter",
    pkey: c.productKey || null,
    tituloML: (c.title || "").replace(/\s*[|-]\s*Mercado Liv?re.*$/i, "").trim() || parsed.titulo || telegramTitle(text) || "",
    de,
    por,
    pct: pct && pct >= 1 ? pct : null,
    linkOriginal: link,
    linkNosso: c.affiliateUrl || null,
    foto,
  };
  if (v.ok) cache.set(id, { at: Date.now(), v });
  return v;
}

/** Sem og:image na página (verificação do ML): fotos oficiais pela API do ML, se o app estiver ligado. */
async function fotoPelaApi(pkey: string, canonical: string): Promise<string | null> {
  try {
    const { fotosAnuncios, fotosCatalogo, mlAppConfigurado } = await import("./mlapi.ts");
    if (!mlAppConfigurado()) return null;
    if (/\/p\//.test(canonical)) return (await fotosCatalogo(pkey))[0] || null;
    return (await fotosAnuncios([pkey])).get(pkey)?.[0] || null;
  } catch {
    return null;
  }
}

async function emLotes<T, R>(xs: T[], k: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(xs.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(k, xs.length) }, async () => {
      while (i < xs.length) {
        const j = i++;
        out[j] = await f(xs[j]);
      }
    }),
  );
  return out;
}

/** Lê as fontes e monta a prévia. Não envia nem grava post. */
export function previaDasFontes(opts: { horas?: number; porGrupo?: number } = {}): Promise<Previa> {
  const k = `${opts.horas || 48}:${opts.porGrupo || 120}`;
  const atual = rodando.get(k);
  if (atual) return atual;
  const p = montar(opts).finally(() => rodando.delete(k));
  rodando.set(k, p);
  return p;
}

async function montar(opts: { horas?: number; porGrupo?: number }): Promise<Previa> {
  const horas = Math.min(Math.max(opts.horas || 48, 1), 24 * 7);
  const porGrupo = Math.min(Math.max(opts.porGrupo || 120, 10), 300);
  const desde = Date.now() - horas * 3600_000;
  const evo = new Evolution(getSettings());
  const grupos: PreviaGrupo[] = [];
  const fila: { id: string; g: { jid: string; name: string }; quando: number; text: string; link: string }[] = [];

  for (const gr of gruposFonte()) {
    const row: PreviaGrupo = { jid: gr.jid, nome: gr.name, lidas: 0, ml: 0, outras: 0, semLink: 0, erro: null };
    grupos.push(row);
    let msgs: Record<string, unknown>[] = [];
    try {
      msgs = await evo.findMessages(gr.jid, porGrupo);
    } catch (e) {
      row.erro = (e as Error).message.slice(0, 160);
      continue;
    }
    for (const m of msgs as { key?: { id?: string; fromMe?: boolean }; message?: Parameters<typeof extractText>[0]; messageTimestamp?: number | string }[]) {
      const ts = Number(m.messageTimestamp || 0) * 1000;
      if (!ts || ts < desde || m.key?.fromMe) continue;
      const text = extractText(m.message);
      if (!text) continue;
      row.lidas++;
      const urls = extractUrls(text);
      if (!urls.length) {
        row.semLink++;
        continue;
      }
      const ml = urls.filter(isMeliUrl);
      if (!ml.length) {
        row.outras++; // Shopee, Amazon e outras lojas ficam de fora
        continue;
      }
      row.ml++;
      fila.push({ id: m.key?.id || `${gr.jid}-${ts}`, g: gr, quando: ts, text, link: ml[0] });
    }
  }

  const bases = await emLotes(fila, 4, (x) =>
    converter(x.id, x.g, x.quando, x.text, x.link).catch(
      (e): Base => ({ id: x.id, grupo: x.g.name, grupoJid: x.g.jid, quando: x.quando, original: x.text, ok: false, erro: (e as Error).message, pkey: null, tituloML: telegramTitle(x.text) || "", de: null, por: null, pct: null, linkOriginal: x.link, linkNosso: null, foto: null }),
    ),
  );

  // nome curto e frase: os mesmos agentes da grade (guardam por produto; cada um vai ao Claude uma vez só)
  const comChave = bases.filter((b) => b.ok && b.pkey && b.tituloML).map((b) => ({ pkey: b.pkey!, titulo: b.tituloML }));
  await encurtar(comChave).catch((e) => log("warn", `Prévia das fontes: nomes curtos: ${(e as Error).message}`));
  await gerarFrases(comChave).catch((e) => log("warn", `Prévia das fontes: frases: ${(e as Error).message}`));

  const destino = feedGroup("baby");
  const itens: PreviaItem[] = bases
    .sort((a, b) => b.quando - a.quando)
    .map(({ tituloML, ...b }) => {
      const titulo = b.pkey ? tituloDoPost(b.pkey, tituloML) : tituloML;
      let texto = "";
      if (b.ok && b.pkey && b.linkNosso) {
        texto = buildText({ key: b.pkey, title: titulo, de: b.de, por: b.por, pct: b.pct, link: b.linkNosso }, "", { frase: fraseDoProduto(b.pkey) });
        texto = withBaixou(comSelo(comCupom(texto, b.pkey, b.por), b.pkey), b.pct);
      }
      return { ...b, titulo, texto };
    });
  return { geradoEm: Date.now(), horas, destino: destino?.jid || null, grupos, itens };
}
