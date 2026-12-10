/**
 * Prévia das fontes (Arthur, 09/dez: "pega as promoções dos grupos, apenas meli, e joga no nosso com todo
 * nosso formato; não é pra jogar no nosso grupo, apenas na tela pra eu ver como ficaria").
 *
 * Só LÊ: as mensagens guardadas pela Evolution nos grupos marcados como fonte. Não grava post,
 * não põe nada na fila e não chama nenhum envio. O texto sai no formato da grade (buildText: nome curto, frase
 * guardada, DE/POR e cupom do grupo, nosso link) com o "📉 Baixou X%" do envio; a página do anúncio não é lida
 * (Arthur, 10/dez: "como vem da fonte a gente posta, sem frete, loja e etc."). A foto é a
 * oficial do anúncio no Mercado Livre (nunca a do grupo de origem, que costuma ter marca d'água): a melhor da
 * galeria, escolhida pelo agente de fotos, ou a capa/foto de cena já guardada. O agente do nicho marca o que
 * ficaria de fora do Mamãe & Bebê.
 */
import { db, log } from "./db.ts";
import { evoDoGrupo } from "./evolution.ts";
import { getSettings } from "./settings.ts";
import { extractUrls, isMeliUrl } from "./links.ts";
import { convertMeliLink } from "./affiliate.ts";
import { formatPrice, parsePromo } from "./parser.ts";
import { extractText } from "./pipeline.ts";
import { telegramTitle, feedGroup } from "./telegram.ts";
import { buildText } from "./grade.ts";
import { fraseDoProduto, gerarFrases } from "./frases.ts";
import { encurtar, tituloDoPost } from "./nomescurtos.ts";
import { withBaixou } from "./productpost.ts";
import { PERFUME_ATIVO } from "./ativos.ts";
import { verificarNicho } from "./nichofiltro.ts";
import { escolherFotoDoProduto } from "./fotoagente.ts";
import { covers, galleries, normKey, saveGallery } from "./gradephotos.ts";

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
  /** foto oficial escolhida (mlstatic ou foto de cena nossa) e de onde ela veio */
  foto: string | null;
  fotoPor: "arthur" | "cena" | "agente" | "anuncio" | null;
  /** galeria pedida ao robô da VPS e ainda não lida: o post espera um pouco por ela (lib/fontesgrade) */
  fotoPendente?: boolean;
  /** cupom que o grupo mandou: código, preço com o cupom e preço no Pix (o que vier) */
  cupom: Cupom | null;
  /** todos os grupos que mandaram este produto (um copia do outro): sai 1 post só, com a melhor informação */
  fontes: { grupo: string; grupoJid: string; quando: number; de: number | null; por: number | null }[];
  /** de onde veio o DE: o preço riscado do anúncio (página lida pelo robô), o DE que um grupo mandou, ou o maior preço que já vimos */
  deFonte: "grupo" | null;
  /** agente do nicho (Mamãe & Bebê): null = não deu para julgar (sem link convertido) */
  nicho: { ok: boolean; motivo: string } | null;
  texto: string;
};

export type Cupom = { codigo: string | null; comCupom: number | null; pix: number | null };

export type PreviaGrupo = { jid: string; nome: string; lidas: number; ml: number; outras: number; semLink: number; erro: string | null };
export type Previa = { geradoEm: number; horas: number; destino: string | null; grupos: PreviaGrupo[]; itens: PreviaItem[] };

type Base = Omit<PreviaItem, "texto" | "titulo" | "fotoPor" | "fotoPendente" | "nicho" | "fontes" | "deFonte"> & { tituloML: string; canonical: string | null };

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

/** Nome de grupo de mamãe e bebê (para achar os grupos em que o número está, mesmo sem papel marcado). */
const NOME_BEBE = /mam[ãa]e|mamy|m[ãa]ezinha|beb[êe]|baby|fralda|matern|gestante|gr[áa]vida|infantil|kids|crian[çc]a|enxoval/i;
/** Grupos nossos (destino) nunca entram como fonte, nem os de teste com a nossa marca. */
const NOSSOS = new Set(["destination", "general", "baby", "deals"]);

/**
 * Fontes da prévia (Arthur, 10/dez: "utilize todos os grupos de mamãe e bebê que estamos"): os marcados como fonte
 * e qualquer outro grupo do número com nome de mamãe e bebê. Os de perfume só com o perfume ligado.
 */
let ultimaSync = 0;
async function gruposFonte() {
  // grupo novo em que o número entrou aparece sem esperar outra tela sincronizar (no máximo a cada 10 min)
  if (Date.now() - ultimaSync > 10 * 60_000) {
    ultimaSync = Date.now();
    const { syncGroups } = await import("./bootstrap.ts");
    await syncGroups(getSettings()).catch((e) => log("warn", `Prévia das fontes: lista de grupos: ${(e as Error).message}`));
  }
  const rows = db().prepare("SELECT jid, name, role FROM groups ORDER BY name COLLATE NOCASE").all() as { jid: string; name: string; role: string | null }[];
  return rows.filter((r) => {
    if (NOSSOS.has(r.role || "") || /achadinhos 2r|2r promos|radar ofertas/i.test(r.name)) return false;
    if (/perfum/i.test(r.name)) return PERFUME_ATIVO && (r.role === "source" || r.role === "babysource");
    return r.role === "source" || r.role === "babysource" || NOME_BEBE.test(r.name);
  });
}

const PRECO = /(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/;

const COM_CUPOM = /(c\/|com|aplicando|usando|no|pelo)\s*(o\s+)?cupo[mn]/i;

/** Preço da linha: o que vem depois de "Por" (a linha costuma ter o DE riscado antes); senão o último. */
function precoDaLinha(l: string): number | null {
  const depoisPor = l.match(/\bpor\b[^\d]{0,12}(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/i);
  if (depoisPor) return n(depoisPor[1]);
  const todos = l.match(new RegExp(PRECO.source, "g"));
  return todos ? n(todos[todos.length - 1]) : null;
}

/** Cupom da mensagem do grupo: só o código e os preços; o passo a passo de "como usar" fica de fora. */
function cupomDoTexto(text: string, codigo: string): Cupom | null {
  const linhas = text.replace(/[*_~`]/g, "").split(/\r?\n/);
  const linhaCupom = linhas.find((l) => COM_CUPOM.test(l) && PRECO.test(l));
  const linhaPix = linhas.find((l) => /\bpix\b/i.test(l) && PRECO.test(l));
  const v: Cupom = {
    codigo: codigo || null,
    comCupom: linhaCupom ? precoDaLinha(linhaCupom) : null,
    pix: linhaPix ? precoDaLinha(linhaPix) : null,
  };
  return v.codigo || v.comCupom || v.pix ? v : null;
}

/**
 * Linha curta do cupom, no visual da linha "🎟️ Cupom" do pipeline (Arthur, 10/dez: "bem mais clean").
 * Quando o POR do post já é o preço com o cupom (o anúncio não abriu e valeu o preço do grupo), a linha diz isso.
 */
function linhaCupomFonte(c: Cupom, por: number | null): string | null {
  const menor = (x: number | null) => (x && (!por || x < por - 0.009) ? x : null);
  const igual = (x: number | null) => !!(x && por && Math.abs(x - por) < 0.01);
  const com = menor(c.comCupom);
  const pix = menor(c.pix);
  if (c.codigo) {
    if (igual(c.comCupom)) return `🎟️ Esse preço é com o cupom *${c.codigo}*${pix ? ` (no Pix R$ ${formatPrice(pix)})` : ""}`;
    const extras = [com ? `fica R$ ${formatPrice(com)}` : "", pix ? `no Pix R$ ${formatPrice(pix)}` : ""].filter(Boolean).join(" · ");
    return `🎟️ Cupom: *${c.codigo}*${extras ? ` (${extras})` : ""}`;
  }
  if (pix) return `💸 No Pix: *R$ ${formatPrice(pix)}*`;
  return null;
}

/** Entra antes do link, como o cupom do pipeline (comCupom). */
function comLinha(texto: string, linha: string | null): string {
  if (!linha) return texto;
  const lines = texto.split("\n");
  const i = lines.findIndex((l) => /LOJA:|LINK DO PRODUTO|https?:\/\/|meli\.la/i.test(l));
  if (i < 0) return `${texto}\n\n${linha}`;
  lines.splice(i, 0, linha, "");
  return lines.join("\n").replace(/\n{3,}/g, "\n\n");
}

async function converter(id: string, grupo: { jid: string; name: string }, quando: number, text: string, link: string): Promise<Base> {
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < TTL) return hit.v;
  const s = getSettings();
  const c = await convertMeliLink(link, s, { wantImage: true });
  const parsed = parsePromo(text);
  const por = n(parsed.preco);
  let de = n(parsed.preco_antigo);
  if (de && por && de <= por) de = null;
  const pct = de && por ? Math.round((1 - por / de) * 100) : null;
  // foto principal do anúncio (og:image); a melhor da galeria sai depois, pelo agente de fotos
  const foto = c.image && /^https:\/\/http2\.mlstatic\.com\//.test(c.image) ? c.image : null;
  const v: Base = {
    id,
    grupo: grupo.name,
    grupoJid: grupo.jid,
    quando,
    original: text,
    ok: Boolean(c.ok && c.affiliateUrl),
    erro: c.ok ? null : c.error || "falha ao converter",
    cupom: cupomDoTexto(text, parsed.cupom),
    pkey: c.productKey || null,
    canonical: c.canonical || null,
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

type FotoEscolhida = { url: string; por: PreviaItem["fotoPor"]; pendente?: boolean };
type GF = typeof globalThis & { __previaFotos?: Map<string, { at: number; v: FotoEscolhida | null }> };
const fotosCache = ((globalThis as GF).__previaFotos ??= new Map());

/**
 * Melhor foto do produto, pelo mesmo caminho da grade: capa já escolhida (Arthur, foto de cena ou agente);
 * senão a galeria oficial do anúncio passa pelo agente de fotos. A galeria vem de grade_photos, da API do ML (catálogo)
 * ou do robô da VPS, que abre a página do anúncio (a Railway não abre; Arthur, 10/dez: "sim" para o agente ter opções).
 * Enquanto o robô não lê, devolve a principal marcada como pendente e não guarda no cache. Nunca usa a foto do grupo de origem.
 */
async function melhorFoto(b: Base, pedirAoRobo: boolean): Promise<FotoEscolhida | null> {
  const pkey = normKey(b.pkey || "");
  const hit = fotosCache.get(pkey);
  if (hit && Date.now() - hit.at < TTL) return hit.v;
  const capa = () => {
    const c = covers([pkey]).get(pkey);
    return c ? { url: c.url, por: (c.by === "arthur" || c.by === "cena" ? c.by : "agente") as FotoEscolhida["por"] } : null;
  };
  let v: FotoEscolhida | null = capa();
  if (!v) {
    let gal = galleries([pkey]).get(pkey) || [];
    let pendente = false;
    if (!gal.length) {
      if (/\/p\//.test(b.canonical || "")) {
        try {
          const { fotosCatalogo, mlStatus } = await import("./mlapi.ts");
          if (mlStatus().autorizado) gal = await fotosCatalogo(pkey);
          if (gal.length) saveGallery(pkey, gal);
        } catch (e) {
          log("warn", `Prévia das fontes: galeria de ${pkey}: ${(e as Error).message.slice(0, 120)}`);
        }
      }
      if (!gal.length && pedirAoRobo) {
        const { pedirDetalhes, detalhesDe } = await import("./detalhes.ts");
        pedirDetalhes([{ id: pkey, url: `https://produto.mercadolivre.com.br/${pkey.replace(/^MLB/, "MLB-")}` }]);
        pendente = detalhesDe([pkey]).get(pkey)?.status === "pendente";
      }
    }
    const principal = b.foto || gal[0] || null;
    if (pendente) return principal ? { url: principal, por: "anuncio", pendente: true } : null;
    // sem galeria e sem pedir ao robô (oferta antiga): principal, sem cache, para a oferta que voltar a chegar pedir a galeria
    if (!gal.length && !pedirAoRobo) return principal ? { url: principal, por: "anuncio" } : null;
    if (principal) {
      try {
        await escolherFotoDoProduto({ pkey, title: b.tituloML, image_url: principal });
      } catch (e) {
        log("warn", `Prévia das fontes: agente de fotos em ${pkey}: ${(e as Error).message.slice(0, 120)}`);
      }
      v = capa() || { url: principal, por: "anuncio" };
      log("info", `Prévia das fontes: foto de ${pkey} (${gal.length} na galeria) → ${v.por === "agente" ? "escolhida pelo agente" : "principal do anúncio"}`);
    }
  }
  fotosCache.set(pkey, { at: Date.now(), v });
  return v;
}

/** Chave do produto para juntar cópias: o anúncio/catálogo do ML; sem ele, o título (anúncio e catálogo do mesmo item). */
const chaveDe = (b: Base) => (b.ok && b.pkey ? normKey(b.pkey) : `msg:${b.id}`);
const chaveTitulo = (b: Base) => (b.ok && b.tituloML ? `t:${b.tituloML.toLowerCase().replace(/[^a-z0-9à-ú]+/g, " ").trim()}` : null);

/**
 * Grupos copiam a oferta um do outro (Arthur, 10/dez): o mesmo produto vira 1 post só. As informações se somam:
 * vale o menor POR e o maior DE acima dele (o desconto que um grupo deu e o outro não); a foto, o link e o texto
 * base são da primeira vez que a oferta apareceu.
 */
function juntar(bases: Base[]): (Base & { fontes: PreviaItem["fontes"] })[] {
  const porChave = new Map<string, Base & { fontes: PreviaItem["fontes"] }>();
  const porTitulo = new Map<string, string>();
  for (const b of [...bases].sort((x, y) => x.quando - y.quando)) {
    const fonte = { grupo: b.grupo, grupoJid: b.grupoJid, quando: b.quando, de: b.de, por: b.por };
    const t = chaveTitulo(b);
    const k = porChave.has(chaveDe(b)) ? chaveDe(b) : (t && porTitulo.get(t)) || chaveDe(b);
    const ja = porChave.get(k);
    if (!ja) {
      porChave.set(k, { ...b, fontes: [fonte] });
      if (t) porTitulo.set(t, k);
      continue;
    }
    ja.fontes.push(fonte);
    if (!ja.foto && b.foto) ja.foto = b.foto;
    // cupom de qualquer grupo vale para o post único: o código que vier e o menor preço com cupom/Pix
    if (b.cupom) {
      const a = ja.cupom;
      const min = (x: number | null, y: number | null) => (x && y ? Math.min(x, y) : x || y);
      ja.cupom = a ? { codigo: a.codigo || b.cupom.codigo, comCupom: min(a.comCupom, b.cupom.comCupom), pix: min(a.pix, b.cupom.pix) } : b.cupom;
    }
    const pors = ja.fontes.map((f) => f.por).filter((x): x is number => !!x);
    const por = pors.length ? Math.min(...pors) : null;
    const des = ja.fontes.map((f) => f.de).filter((x): x is number => !!x && (!por || x > por));
    ja.por = por;
    ja.de = des.length ? Math.max(...des) : null;
    const pct = ja.de && ja.por ? Math.round((1 - ja.por / ja.de) * 100) : null;
    ja.pct = pct && pct >= 1 ? pct : null;
  }
  return [...porChave.values()];
}

/** Desconto mínimo para o post mostrar o DE e o "Baixou X%" (Arthur, 10/dez: "2%?"). */
const DESCONTO_MIN = 10;

/**
 * DE do post (Arthur, 10/dez: "como vem da fonte a gente posta"): só o DE que um grupo mandou (já juntado entre os grupos),
 * e só com desconto de pelo menos DESCONTO_MIN; abaixo disso, ou sem DE no grupo, o post sai só com o POR. Nunca inventado.
 */
function deDoGrupo(b: Base): { de: number | null; por: number | null; pct: number | null; deFonte: PreviaItem["deFonte"] } {
  const pct = b.de && b.por && b.de > b.por ? Math.round((1 - b.por / b.de) * 100) : 0;
  return pct >= DESCONTO_MIN ? { de: b.de, por: b.por, pct, deFonte: "grupo" } : { de: null, por: b.por, pct: null, deFonte: null };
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

type GP = typeof globalThis & { __previaProntas?: Map<string, Previa>; __previaAquecendo?: boolean };
/** Última prévia pronta de cada janela: a tela recebe na hora e a leitura nova corre por trás. */
const prontas = ((globalThis as GP).__previaProntas ??= new Map<string, Previa>());
const FRESCA = 20_000;
/** Mensagens lidas por grupo: os grupos mais ativos mandam mais de 100 por dia, e as antigas não podem ficar de fora da janela. */
const POR_GRUPO = 400;

/**
 * Lê as fontes e monta a prévia. Não envia nem grava post.
 * Com uma prévia pronta, devolve ela na hora e atualiza por trás (a leitura completa leva até 2 min
 * quando chegam muitos produtos novos). Sem nenhuma pronta, espera a primeira leitura.
 */
function atualizar(opts: { horas?: number; porGrupo?: number }): Promise<Previa> {
  const k = `${opts.horas || 48}:${opts.porGrupo || POR_GRUPO}`;
  let p = rodando.get(k);
  if (!p) {
    p = montar(opts)
      .then((v) => (prontas.set(k, v), v))
      .finally(() => rodando.delete(k));
    rodando.set(k, p);
  }
  return p;
}

export function previaDasFontes(opts: { horas?: number; porGrupo?: number } = {}): Promise<Previa> {
  const pronta = prontas.get(`${opts.horas || 48}:${opts.porGrupo || POR_GRUPO}`);
  if (!pronta) return atualizar(opts);
  if (Date.now() - pronta.geradoEm > FRESCA) atualizar(opts).catch((e: unknown) => log("warn", `Prévia das fontes: ${(e as Error).message}`));
  return Promise.resolve(pronta);
}

let deNovo = false;
/**
 * Chegou mensagem com link do ML num grupo (webhook): relê a janela de 24 h na hora, para o post das fontes sair em
 * segundos (Arthur, 10/dez: "tá demorando 5 a 7 minutos"). Se uma leitura já está correndo, roda outra logo depois dela.
 */
export function ofertaChegou() {
  const corrente = rodando.get(`24:${POR_GRUPO}`);
  if (corrente) {
    if (!deNovo) {
      deNovo = true;
      void corrente.finally(() => ((deNovo = false), ofertaChegou()));
    }
    return;
  }
  atualizar({ horas: 24 }).catch((e: unknown) => log("warn", `Prévia das fontes: ${(e as Error).message}`));
}

/** Última prévia de 24 h já pronta (sem esperar leitura nova): o robô da grade pega dela os posts das fontes. */
export const previaPronta = (): Previa | null => prontas.get(`24:${POR_GRUPO}`) || null;

/** Mantém a janela padrão da tela (24 h) sempre pronta, para a tela abrir na hora. */
export function startFontesPrevia() {
  const gp = globalThis as GP;
  if (gp.__previaAquecendo) return;
  gp.__previaAquecendo = true;
  const aquecer = () => previaDasFontes({ horas: 24 }).catch((e: unknown) => log("warn", `Prévia das fontes: ${(e as Error).message}`));
  setTimeout(aquecer, 90_000);
  setInterval(aquecer, 2 * 60_000); // os posts das fontes (lib/fontesgrade) saem desta leitura
}

async function montar(opts: { horas?: number; porGrupo?: number }): Promise<Previa> {
  const horas = Math.min(Math.max(opts.horas || 48, 1), 24 * 7);
  const porGrupo = Math.min(Math.max(opts.porGrupo || POR_GRUPO, 10), 600);
  const desde = Date.now() - horas * 3600_000;
  const s = getSettings();
  const grupos: PreviaGrupo[] = [];
  const fila: { id: string; g: { jid: string; name: string }; quando: number; text: string; link: string }[] = [];

  for (const gr of await gruposFonte()) {
    const row: PreviaGrupo = { jid: gr.jid, nome: gr.name, lidas: 0, ml: 0, outras: 0, semLink: 0, erro: null };
    grupos.push(row);
    let msgs: Record<string, unknown>[] = [];
    try {
      msgs = await (await evoDoGrupo(gr.jid, s)).findMessages(gr.jid, porGrupo);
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

  const convertidas = await emLotes(fila, 4, (x) =>
    converter(x.id, x.g, x.quando, x.text, x.link).catch(
      (e): Base => ({ id: x.id, grupo: x.g.name, grupoJid: x.g.jid, quando: x.quando, original: x.text, ok: false, erro: (e as Error).message, cupom: null, pkey: null, canonical: null, tituloML: telegramTitle(x.text) || "", de: null, por: null, pct: null, linkOriginal: x.link, linkNosso: null, foto: null }),
    ),
  );
  const bases = juntar(convertidas);

  // nome curto e frase: os mesmos agentes da grade (guardam por produto; cada um vai ao Claude uma vez só)
  const comChave = bases.filter((b) => b.ok && b.pkey && b.tituloML).map((b) => ({ pkey: b.pkey!, titulo: b.tituloML }));
  await encurtar(comChave).catch((e) => log("warn", `Prévia das fontes: nomes curtos: ${(e as Error).message}`));
  await gerarFrases(comChave).catch((e) => log("warn", `Prévia das fontes: frases: ${(e as Error).message}`));

  // agente do nicho: o mesmo da grade (julga cada produto uma vez e guarda)
  const vereditos = await verificarNicho(
    "bebe",
    bases.filter((b) => b.ok && b.pkey).map((b) => ({ key: b.pkey!, titulo: b.tituloML })),
  ).catch((e) => {
    log("warn", `Prévia das fontes: agente do nicho: ${(e as Error).message}`);
    return new Map<string, { ok: boolean; motivo: string }>();
  });
  // agente de fotos só nos que entrariam no grupo (os de fora não gastam)
  const fotos = new Map<string, FotoEscolhida | null>();
  await emLotes(
    bases.filter((b) => b.ok && b.pkey && vereditos.get(b.pkey)?.ok !== false),
    1, // uma página do ML por vez (como a galeria dos Mais vendidos), para não cair na verificação
    // robô da VPS só para a oferta que ainda pode ir ao grupo: chegou há pouco e tem DE (as antigas ficam com a principal)
    async (b) => void fotos.set(b.id, await melhorFoto(b, Date.now() - Math.max(...b.fontes.map((f) => f.quando)) <= 15 * 60e3 && !!deDoGrupo(b).de)),
  );

  const destino = feedGroup("baby");
  // mais recente primeiro (pela última vez que algum grupo mandou)
  const ultima = (b: (typeof bases)[number]) => Math.max(...b.fontes.map((f) => f.quando));
  const itens: PreviaItem[] = bases
    .sort((a, b) => ultima(b) - ultima(a))
    .map(({ tituloML, canonical: _c, ...base }) => {
      const r = deDoGrupo({ ...base, tituloML, canonical: _c });
      const b = { ...base, de: r.de, por: r.por, pct: r.pct };
      const f = fotos.get(b.id);
      const v = b.pkey ? vereditos.get(b.pkey) : undefined;
      const titulo = b.pkey ? tituloDoPost(b.pkey, tituloML) : tituloML;
      let texto = "";
      if (b.ok && b.pkey && b.linkNosso) {
        texto = buildText(
          { key: b.pkey, title: titulo, de: b.de, por: b.por, pct: b.pct, link: b.linkNosso },
          "",
          { frase: fraseDoProduto(b.pkey) },
        );
        texto = comLinha(texto, b.cupom ? linhaCupomFonte(b.cupom, b.por) : null);
        texto = withBaixou(texto, b.pct);
      }
      return { ...b, titulo, texto, foto: f?.url || b.foto, fotoPor: f?.por || (b.foto ? "anuncio" : null), fotoPendente: !!f?.pendente, nicho: v ? { ok: v.ok, motivo: v.motivo } : null, deFonte: r.deFonte };
    });
  return { geradoEm: Date.now(), horas, destino: destino?.jid || null, grupos, itens };
}
