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
 * ficaria de fora do grupo.
 *
 * Uma leitura por nicho (lib/nichosfonte): cada nicho lê só os seus grupos fonte e julga com o seu agente.
 */
import { db, log } from "./db.ts";
import { evoDoGrupo } from "./evolution.ts";
import { getSettings } from "./settings.ts";
import { extractUrls, isMeliUrl } from "./links.ts";
import { convertMeliLink } from "./affiliate.ts";
import { formatPrice, parsePromo } from "./parser.ts";
import { extractText } from "./pipeline.ts";
import { telegramTitle } from "./telegram.ts";
import { buildText } from "./grade.ts";
import { chamadaDaFonte, fraseDoProduto, gerarFrases } from "./frases.ts";
import { escolherFotosDasFontes, fotoEscolhida } from "./fotofonte.ts";
import { encurtar, tituloDoPost } from "./nomescurtos.ts";
import { fotoDaFonte, withBaixou } from "./productpost.ts";
import { PERFUME_ATIVO } from "./ativos.ts";
import { verificarNicho } from "./nichofiltro.ts";
import { normKey } from "./gradephotos.ts";
import { decisaoDaFonte, deFonteLivre, grupoDoNicho, LISTA_NICHOS_FONTE, NICHOS_FONTE, type NichoFonte, type NichoFonteId } from "./nichosfonte.ts";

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
  /** cupom que o grupo mandou: código, preço com o cupom e preço no Pix (o que vier) */
  cupom: Cupom | null;
  /** todos os grupos que mandaram este produto (um copia do outro): sai 1 post só, com a melhor informação */
  fontes: { grupo: string; grupoJid: string; quando: number; de: number | null; por: number | null }[];
  /** de onde veio o DE: o preço riscado do anúncio (página lida pelo robô), o DE que um grupo mandou, ou o maior preço que já vimos */
  deFonte: "grupo" | null;
  /** agente do nicho: null = não deu para julgar (sem link convertido) */
  nicho: { ok: boolean; motivo: string } | null;
  texto: string;
};

export type Cupom = { codigo: string | null; comCupom: number | null; pix: number | null };

export type PreviaGrupo = { jid: string; nome: string; lidas: number; ml: number; outras: number; semLink: number; erro: string | null };
export type Previa = { nicho: NichoFonteId; geradoEm: number; iniciadaEm?: number; horas: number; destino: string | null; grupos: PreviaGrupo[]; itens: PreviaItem[] };

type Base = Omit<PreviaItem, "texto" | "titulo" | "nicho" | "fontes" | "deFonte"> & {
  tituloML: string;
  canonical: string | null;
  /** as duas fotos que a oferta já tem, para o agente de foto (lib/fotofonte) */
  fotoML?: string | null;
  fotoFonte?: string | null;
};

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

/** Grupos nossos (destino) nunca entram como fonte, nem os de teste com a nossa marca. */
const NOSSOS = new Set(["destination", "general", "deals", ...LISTA_NICHOS_FONTE.map((n) => n.papelDestino)]);
/** Papéis de fonte de outro nicho: grupo de um nicho nunca entra na leitura do outro. */
const fonteDeOutro = (n: NichoFonte, role: string | null) => LISTA_NICHOS_FONTE.some((o) => o.id !== n.id && o.papelFonte === role);

/**
 * Fontes do nicho: os grupos com o papel de fonte do nicho e, se o nicho tem nome de fonte, qualquer outro grupo do
 * número com esse nome. O Mamãe & Bebê também lê os marcados como fonte geral; os de perfume só com o perfume ligado.
 */
let ultimaSync = 0;
async function gruposFonte(n: NichoFonte) {
  // grupo novo em que o número entrou aparece sem esperar outra tela sincronizar (no máximo a cada 10 min)
  if (Date.now() - ultimaSync > 10 * 60_000) {
    ultimaSync = Date.now();
    const { syncGroups } = await import("./bootstrap.ts");
    await syncGroups(getSettings()).catch((e) => log("warn", `Prévia das fontes: lista de grupos: ${(e as Error).message}`));
  }
  const rows = db().prepare("SELECT jid, name, role FROM groups ORDER BY name COLLATE NOCASE").all() as { jid: string; name: string; role: string | null }[];
  const geral = n.id === "bebe";
  return rows.filter((r) => {
    if (NOSSOS.has(r.role || "") || fonteDeOutro(n, r.role) || /achadinhos 2r|2r promos|radar ofertas/i.test(r.name)) return false;
    // fonte marcada do nicho vale sempre; só no Mamãe & Bebê um grupo de perfume fica de fora com o perfume desligado
    // (no masculino, perfume é do nicho: RP Promos, Arthur 10/dez)
    if (r.role === n.papelFonte) return !geral || !/perfum/i.test(r.name) || PERFUME_ATIVO;
    if (/perfum/i.test(r.name)) return PERFUME_ATIVO && geral && r.role === "source";
    return (geral && r.role === "source") || !!n.nomeFonte?.test(r.name);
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

/** Link que falhou não é tentado de novo por 10 min (o ML bloqueia o IP quando o painel insiste em centenas de links). */
const FALHA_TTL = 10 * 60_000;
/** Só a mensagem recente vai ao ML; as antigas ficam com o que já foi lido (depois de um deploy, nada de reconverter 24 h). */
const NOVA_MS = 15 * 60_000;

async function converter(id: string, grupo: { jid: string; name: string }, quando: number, text: string, link: string, temFoto: boolean): Promise<Base> {
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < (hit.v.ok ? TTL : FALHA_TTL)) return hit.v;
  if (Date.now() - quando > NOVA_MS) throw new Error("Chegou antes do painel subir: não lida (só as dos últimos 15 min vão ao ML)");
  const s = getSettings();
  // uma ida ao ML por oferta: seguir o link curto até o anúncio e gerar o nosso link; o resto vem da mensagem da fonte
  const c = await convertMeliLink(link, s, { semPagina: true });
  const parsed = parsePromo(text);
  const por = n(parsed.preco);
  let de = n(parsed.preco_antigo);
  if (de && por && de <= por) de = null;
  const pct = de && por ? Math.round((1 - por / de) * 100) : null;
  // foto do produto em destaque na página do link (Arthur, 10/dez: "usamos a foto do produto no mercado livre", a primeira);
  // sem ela, a da própria mensagem da fonte (baixada do WhatsApp no envio)
  const fotoML = c.image && /^https:\/\/http2\.mlstatic\.com\//.test(c.image) ? c.image : null;
  const foto = fotoML || (temFoto ? fotoDaFonte(grupo.jid, id) : null);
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
    // nome do produto em destaque na página do link (a 1ª linha da mensagem às vezes é "Essa promoção pode encerrar...")
    tituloML: (c.title || "").replace(/\s*[|-]\s*Mercado Liv?re.*$/i, "").trim() || parsed.titulo || telegramTitle(text) || "",
    de,
    por,
    pct: pct && pct >= 1 ? pct : null,
    linkOriginal: link,
    linkNosso: c.affiliateUrl || null,
    foto,
    fotoML,
    fotoFonte: temFoto ? fotoDaFonte(grupo.jid, id) : null,
  };
  cache.set(id, { at: Date.now(), v });
  return v;
}

/** Chave do produto para juntar cópias: o anúncio/catálogo do ML; sem ele, o título (anúncio e catálogo do mesmo item). */
const chaveDe = (b: Base) => (b.ok && b.pkey ? normKey(b.pkey) : `msg:${b.id}`);
/** Palavras que mudam de um anúncio para outro do mesmo produto (Arthur, 10/dez: "veio dois perfumes iguais",
 *  "Perfume Árabe Afnan Turathi Electric 90ml" e "Perfume Afnan Turathi Electric 90ml Unissex", anúncios diferentes). */
const GENERICAS = new Set(
  "perfume perfumes arabe masculino masculina masculinos masculinas feminino unissex original originais importado lacrado novo nova eau de da do das dos parfum toilette edp edt para com e o a em ao p m g gg xg xgg tamanho tamanhos cor cores varias".split(" "),
);

/** Identidade do produto pelo título: sem acento, sem as palavras genéricas, palavras em ordem alfabética. */
export function chaveProduto(titulo: string): string | null {
  const p = titulo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w && !GENERICAS.has(w))
    // plural e singular são o mesmo produto ("Kit 5 Camisetas Básicas" = "Kit 5 Camiseta Básica")
    .map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w));
  return p.length >= 2 ? [...new Set(p)].sort().join(" ") : null;
}

const chaveTitulo = (b: Base) => (b.ok && b.tituloML ? chaveProduto(b.tituloML) && `t:${chaveProduto(b.tituloML)}` : null);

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
function deDoGrupo(b: Base & { fontes?: { grupo: string }[] }): { de: number | null; por: number | null; pct: number | null; deFonte: PreviaItem["deFonte"] } {
  const pct = b.de && b.por && b.de > b.por ? Math.round((1 - b.por / b.de) * 100) : 0;
  // fonte livre (Clube do Homem, Radar do Homem): "tudo que vier pode postar", então vale qualquer desconto com DE e POR
  const minimo = b.fontes && deFonteLivre(b.fontes) ? 1 : DESCONTO_MIN;
  return pct >= minimo ? { de: b.de, por: b.por, pct, deFonte: "grupo" } : { de: null, por: b.por, pct: null, deFonte: null };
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
type Opts = { nicho?: NichoFonteId; horas?: number; porGrupo?: number };
const chave = (o: Opts) => `${o.nicho || "bebe"}:${o.horas || 48}:${o.porGrupo || POR_GRUPO}`;

function atualizar(opts: Opts, junto = false): Promise<Previa> {
  const k = chave(opts);
  let p = rodando.get(k);
  if (!p || junto) {
    const inicio = Date.now();
    p = montar(opts)
      .then((v) => {
        // duas leituras ao mesmo tempo: fica a que começou depois (a mais nova)
        const atual = prontas.get(k);
        if (!atual || (atual.iniciadaEm || 0) <= inicio) prontas.set(k, { ...v, iniciadaEm: inicio });
        return v;
      })
      .finally(() => rodando.get(k) === p && rodando.delete(k));
    rodando.set(k, p);
  }
  return p;
}

export function previaDasFontes(opts: Opts = {}): Promise<Previa> {
  const pronta = prontas.get(chave(opts));
  if (!pronta) return atualizar(opts);
  if (Date.now() - pronta.geradoEm > FRESCA) atualizar(opts).catch((e: unknown) => log("warn", `Prévia das fontes: ${(e as Error).message}`));
  return Promise.resolve(pronta);
}

const deNovo = new Set<NichoFonteId>();
const extras = new Map<NichoFonteId, Promise<Previa>>();
/**
 * Chegou mensagem com link do ML num grupo fonte do nicho (webhook): relê a janela de 24 h na hora, para o post das
 * fontes sair em segundos (Arthur, 10/dez). Não espera a leitura que já está correndo: começa outra junto (no máximo
 * duas); se já há uma extra correndo, roda mais uma logo depois dela.
 */
export function ofertaChegou(nicho: NichoFonteId) {
  const erro = (e: unknown) => log("warn", `Prévia das fontes (${NICHOS_FONTE[nicho].nome}): ${(e as Error).message}`);
  const o: Opts = { nicho, horas: 24 };
  if (!rodando.get(chave(o))) return void atualizar(o).catch(erro);
  const extra = extras.get(nicho);
  if (!extra) {
    const p = atualizar(o, true).finally(() => extras.delete(nicho));
    extras.set(nicho, p);
    return void p.catch(erro);
  }
  if (!deNovo.has(nicho)) {
    deNovo.add(nicho);
    void extra.finally(() => (deNovo.delete(nicho), ofertaChegou(nicho)));
  }
}

/** Última prévia de 24 h do nicho já pronta (sem esperar leitura nova): o robô da grade pega dela os posts das fontes. */
export const previaPronta = (nicho: NichoFonteId): Previa | null => prontas.get(chave({ nicho, horas: 24 })) || null;

/** Mantém a janela padrão da tela (24 h) sempre pronta, para a tela abrir na hora. */
export function startFontesPrevia() {
  const gp = globalThis as GP;
  if (gp.__previaAquecendo) return;
  gp.__previaAquecendo = true;
  const aquecer = () => {
    for (const n of LISTA_NICHOS_FONTE)
      previaDasFontes({ nicho: n.id, horas: 24 }).catch((e: unknown) => log("warn", `Prévia das fontes (${n.nome}): ${(e as Error).message}`));
  };
  setTimeout(aquecer, 90_000);
  setInterval(aquecer, 2 * 60_000); // os posts das fontes (lib/fontesgrade) saem desta leitura
}

async function montar(opts: Opts): Promise<Previa> {
  const nicho = NICHOS_FONTE[opts.nicho || "bebe"];
  const horas = Math.min(Math.max(opts.horas || 48, 1), 24 * 7);
  const porGrupo = Math.min(Math.max(opts.porGrupo || POR_GRUPO, 10), 600);
  const desde = Date.now() - horas * 3600_000;
  const s = getSettings();
  const grupos: PreviaGrupo[] = [];
  const fila: { id: string; g: { jid: string; name: string }; quando: number; text: string; link: string; foto: boolean }[] = [];

  const t0 = Date.now();
  // os grupos são lidos 5 por vez (em série, 25 grupos levavam boa parte do tempo da leitura)
  const lidos = await emLotes(await gruposFonte(nicho), 5, async (gr) => {
    try {
      return { gr, msgs: (await (await evoDoGrupo(gr.jid, s)).findMessages(gr.jid, porGrupo)) as Record<string, unknown>[], erro: null };
    } catch (e) {
      return { gr, msgs: [] as Record<string, unknown>[], erro: (e as Error).message.slice(0, 160) };
    }
  });
  for (const { gr, msgs, erro } of lidos) {
    const row: PreviaGrupo = { jid: gr.jid, nome: gr.name, lidas: 0, ml: 0, outras: 0, semLink: 0, erro };
    grupos.push(row);
    if (erro) continue;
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
      fila.push({ id: m.key?.id || `${gr.jid}-${ts}`, g: gr, quando: ts, text, link: ml[0], foto: !!(m.message as { imageMessage?: unknown } | undefined)?.imageMessage });
    }
  }

  const convertidas = await emLotes(fila, 2, (x) =>
    converter(x.id, x.g, x.quando, x.text, x.link, x.foto).catch(
      (e): Base => ({ id: x.id, grupo: x.g.name, grupoJid: x.g.jid, quando: x.quando, original: x.text, ok: false, erro: (e as Error).message, cupom: null, pkey: null, canonical: null, tituloML: telegramTitle(x.text) || "", de: null, por: null, pct: null, linkOriginal: x.link, linkNosso: null, foto: null }),
    ),
  );
  const bases = juntar(convertidas);

  const t1 = Date.now();

  // agente do nicho primeiro (o mesmo da grade: julga cada produto uma vez e guarda); nome curto e frase só para o que
  // pode ir ao grupo (no nicho e com DE), os dois ao mesmo tempo (Arthur, 10/dez: montar a oferta em segundos)
  const vereditos = await verificarNicho(
    nicho.id,
    bases.filter((b) => b.ok && b.pkey).map((b) => ({ key: b.pkey!, titulo: b.tituloML })),
  ).catch((e) => {
    log("warn", `Prévia das fontes: agente do nicho: ${(e as Error).message}`);
    return new Map<string, { ok: boolean; motivo: string }>();
  });
  const t2 = Date.now();
  // vai ao grupo: o agente aprovou ou a regra da fonte aprovou (RP Promos e Radar do Homem postam tudo de moda)
  const podeIr = (b: (typeof bases)[number]) => {
    const f = decisaoDaFonte(b.fontes, b.tituloML, vereditos.get(b.pkey!));
    return f.por === "fonte" ? f.ok : vereditos.get(b.pkey!)?.ok === true;
  };
  const comChave = bases
    .filter((b) => b.ok && b.pkey && b.tituloML && podeIr(b) && deDoGrupo(b).de)
    .map((b) => ({ pkey: b.pkey!, titulo: b.tituloML, base: chamadaDaFonte(b.original, b.tituloML) }));
  // nome curto, frase e (no nicho que liga) o agente de foto, os três ao mesmo tempo; o de foto tem prazo de segundos
  const vaoAoGrupo = new Set(comChave.map((c) => c.pkey));
  await Promise.all([
    encurtar(comChave).catch((e) => log("warn", `Prévia das fontes: nomes curtos: ${(e as Error).message}`)),
    gerarFrases(comChave, nicho.id).catch((e) => log("warn", `Prévia das fontes: frases: ${(e as Error).message}`)),
    nicho.agenteFoto
      ? escolherFotosDasFontes(
          bases.filter((b) => b.pkey && vaoAoGrupo.has(b.pkey)).map((b) => ({ pkey: b.pkey!, titulo: b.tituloML, fotoML: b.fotoML || null, fotoFonte: b.fotoFonte || null })),
        ).catch((e) => log("warn", `Prévia das fontes: agente de foto: ${(e as Error).message}`))
      : null,
  ]);
  const t3 = Date.now();
  if (t3 - t0 > 20_000) log("info", `Prévia das fontes: lida em ${Math.round((t3 - t0) / 1000)} s (grupos e links ${Math.round((t1 - t0) / 1000)} s, nicho ${Math.round((t2 - t1) / 1000)} s, nome e frase ${Math.round((t3 - t2) / 1000)} s)`);

  const destino = grupoDoNicho(nicho);
  // mais recente primeiro (pela última vez que algum grupo mandou)
  const ultima = (b: (typeof bases)[number]) => Math.max(...b.fontes.map((f) => f.quando));
  const itens: PreviaItem[] = bases
    .sort((a, b) => ultima(b) - ultima(a))
    .map(({ tituloML, canonical: _c, fotoML: _fm, fotoFonte: _ff, ...base }) => {
      const r = deDoGrupo({ ...base, tituloML, canonical: _c });
      const foto = (nicho.agenteFoto && base.pkey && fotoEscolhida(base.pkey)) || base.foto;
      const b = { ...base, foto, de: r.de, por: r.por, pct: r.pct };
      const v = b.pkey ? vereditos.get(b.pkey) : undefined;
      const titulo = b.pkey ? tituloDoPost(b.pkey, tituloML) : tituloML;
      let texto = "";
      if (b.ok && b.pkey && b.linkNosso) {
        texto = buildText(
          { key: b.pkey, title: titulo, de: b.de, por: b.por, pct: b.pct, link: b.linkNosso },
          "",
          { frase: fraseDoProduto(b.pkey, nicho.id) },
        );
        texto = comLinha(texto, b.cupom ? linhaCupomFonte(b.cupom, b.por) : null);
        texto = withBaixou(texto, b.pct);
      }
      return { ...b, titulo, texto, nicho: v ? { ok: v.ok, motivo: v.motivo } : null, deFonte: r.deFonte };
    });
  return { nicho: nicho.id, geradoEm: Date.now(), horas, destino: destino?.jid || null, grupos, itens };
}
