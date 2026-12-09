/**
 * Estratégia da grade por nota (Arthur, 07/dez: "vamos virar 150 posts por dia").
 *
 * Em vez de "mais vendidos + tudo que couber" (~300 posts), o grupo recebe ~150 por dia,
 * escolhidos por uma nota única e com cotas:
 * - por categoria (relatório do Arthur): fraldas/higiene 35%, brinquedos 25%, alimentação 15%,
 *   mamãe 10%, roupas 5%, passeio/quarto 5%, outros 5%;
 * - por fonte: Ofertas do dia 60%, Mais vendidos 40%; Hub (Ganhos extras e busca) só quando faltar produto.
 * Cada nicho terá o seu perfil; por enquanto só existe o de bebê, salvo no estado "estrategia:bebe"
 * (valores padrão abaixo) e desligável em "estrategiaOff" (volta a grade antiga).
 */
import { db } from "./db.ts";
import { getState, setState } from "./settings.ts";

export type CatId = "higiene" | "brinquedos" | "alimentacao" | "mamae" | "roupas" | "passeio" | "outros";
export type FonteId = "ofertas" | "vendidos" | "extra" | "hub";

export type Estrategia = {
  /** posts por dia no grupo (o que entra durante o dia conta junto) */
  porDia: number;
  cotasCategoria: Record<CatId, number>;
  cotasFonte: Record<FonteId, number>;
  /** desconto mínimo (%) para quem não é top 50 / para os top 50 */
  minPct: number;
  minPctTop: number;
  /** fontes que entram com qualquer desconto (Arthur, 07/dez: Ofertas do dia e Mais vendidos) */
  qualquerDesconto: FonteId[];
  /** Mais vendidos (fora do top 50) voltam depois de tantos dias */
  repeatDiasVendidos: number;
  precoMin: number;
  /** faixa de preço que mais converte (ganha pontos) */
  precoDoce: [number, number];
  /** acima disso é "caro": no máximo caroMax do dia */
  caro: number;
  caroMax: number;
  /** produto comum não volta por tantos dias; top 50 sai no máximo topPorSemana vezes em 7 dias */
  repeatDias: number;
  topPorSemana: number;
  /** volta antes se o preço caiu tanto (%) desde o último post */
  baixouPct: number;
  /** desconto mínimo (%) dos Mais vendidos (Arthur, 08/dez) */
  minPctVendidos: number;
  /** nota mínima de avaliação no ML (quando a coleta traz a nota) */
  avalMin: number;
  /** vagas por dia reservadas para fralda e lenço umedecido (dentro da cota de higiene) */
  reservaFralda: number;
  /** no máximo N posts do mesmo tipo de produto (bicicleta, trocador...) por dia */
  maxPorTipo: number;
  /** horas mínimas entre dois posts do mesmo tipo */
  espacoTipoH: number;
  pesos: { desconto: number; vendas: number; comissao: number; preco: number; cupom: number; novidade: number };
  /** datas especiais (MM-DD, inclusive): trocam cotas de categoria e/ou o volume nesses dias */
  temporadas: Temporada[];
};

export type Temporada = { nome: string; de: string; ate: string; cotasCategoria?: Partial<Record<CatId, number>>; porDia?: number };

export const ESTRATEGIA_PADRAO: Estrategia = {
  porDia: 150, // Arthur, 09/dez: testou 120 e voltou: "vamos de 150 mesmo"
  cotasCategoria: { higiene: 0.35, brinquedos: 0.25, alimentacao: 0.15, mamae: 0.1, roupas: 0.05, passeio: 0.05, outros: 0.05 },
  // Arthur, 07/dez: o grupo é Ofertas do dia + Mais vendidos; o Hub (Ganhos extras e busca) só entra como reserva
  cotasFonte: { ofertas: 0.6, vendidos: 0.4, extra: 0, hub: 0 },
  minPct: 20,
  minPctTop: 15,
  qualquerDesconto: ["ofertas", "vendidos"],
  repeatDiasVendidos: 3,
  precoMin: 15,
  precoDoce: [29, 89],
  caro: 150,
  caroMax: 0.1,
  repeatDias: 7,
  topPorSemana: 3,
  baixouPct: 10,
  minPctVendidos: 10,
  avalMin: 4.3,
  reservaFralda: 12,
  maxPorTipo: 2,
  espacoTipoH: 3,
  pesos: { desconto: 40, vendas: 20, comissao: 15, preco: 10, cupom: 5, novidade: 10 },
  // Arthur, 07/dez: perto do Natal, +5% de brinquedos (sai de "outros")
  temporadas: [{ nome: "Natal", de: "12-15", ate: "12-25", cotasCategoria: { brinquedos: 0.3, outros: 0 } }],
};

/** Temporada do dia (MM-DD no fuso de São Paulo), se houver. */
export function temporadaDe(e: Estrategia, day?: string): Temporada | null {
  const d = (day || new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date())).slice(5);
  return e.temporadas.find((t) => (t.de <= t.ate ? d >= t.de && d <= t.ate : d >= t.de || d <= t.ate)) || null;
}

export const NOME_CAT: Record<CatId, string> = {
  higiene: "Fraldas e higiene",
  brinquedos: "Brinquedos",
  alimentacao: "Alimentação e amamentação",
  mamae: "Mamãe",
  roupas: "Roupinhas",
  passeio: "Passeio e quarto",
  outros: "Outros",
};

/** Ordem de intercalar ao longo do dia (relatório: fralda → brinquedo → alimentação → fralda → mamãe...). */
export const ORDEM_CAT: CatId[] = ["higiene", "brinquedos", "alimentacao", "mamae", "roupas", "passeio", "outros"];

export const estrategiaLigada = () => getState("estrategiaOff") !== "1";
export const setEstrategiaLigada = (on: boolean) => setState("estrategiaOff", on ? "0" : "1");

/** Teto de posts do dia do grupo (só grupos com estratégia: hoje, os de bebê). undefined = sem teto. */
export function capDoGrupo(jid: string): number | undefined {
  if (!estrategiaLigada()) return undefined;
  const g = db().prepare("SELECT role FROM groups WHERE jid = ?").get(jid) as { role: string } | undefined;
  return g?.role === "baby" ? estrategia().porDia : undefined;
}

/** Perfil do nicho com a temporada do dia aplicada (cotas e volume). */
export function estrategia(nicho = "bebe", day?: string): Estrategia {
  const e = estrategiaBase(nicho);
  const t = temporadaDe(e, day);
  if (!t) return e;
  return { ...e, porDia: t.porDia ?? e.porDia, cotasCategoria: { ...e.cotasCategoria, ...(t.cotasCategoria || {}) } as Record<CatId, number> };
}

export function estrategiaBase(nicho = "bebe"): Estrategia {
  try {
    const salvo = JSON.parse(getState(`estrategia:${nicho}`) || "{}") as Partial<Estrategia>;
    return {
      ...ESTRATEGIA_PADRAO,
      ...salvo,
      cotasCategoria: { ...ESTRATEGIA_PADRAO.cotasCategoria, ...(salvo.cotasCategoria || {}) },
      cotasFonte: { ...ESTRATEGIA_PADRAO.cotasFonte, ...(salvo.cotasFonte || {}) },
      pesos: { ...ESTRATEGIA_PADRAO.pesos, ...(salvo.pesos || {}) },
    };
  } catch {
    return ESTRATEGIA_PADRAO;
  }
}

export function salvarEstrategia(p: Partial<Estrategia>, nicho = "bebe") {
  const atual = estrategiaBase(nicho);
  const next = { ...atual, ...p, cotasCategoria: { ...atual.cotasCategoria, ...(p.cotasCategoria || {}) }, cotasFonte: { ...atual.cotasFonte, ...(p.cotasFonte || {}) }, pesos: { ...atual.pesos, ...(p.pesos || {}) } };
  setState(`estrategia:${nicho}`, JSON.stringify(next));
  return next;
}

// ───────────── categoria pelo título (com a subcategoria do ML de reserva) ─────────────

const RE: [CatId, RegExp][] = [
  // vem antes: palavras que enganam as outras regras (protetor de quina "em silicone", naninha "com lenço")
  ["passeio", /quina|cantoneira|protetor de tomada|trava de seguran/i],
  ["brinquedos", /naninha|dou[dt]ou/i],
  // Arthur, 08/dez: "tapa-fralda" é roupa (short), não fralda
  ["roupas", /tapa.?fraldas?|short/i],
  ["mamae", /gestante|gr[áa]vida|p[óo]s.?parto|cinta|suti[ãa]|almofada (de |para )?amamenta|bolsa (de )?maternidade|(mochila|bolsa)[^,]{0,30}maternidade|frasqueira|mala (de )?maternidade|absorvente (de )?seio|concha (de )?seio|protetor de mamilo|lanolina|camisola|travesseiro de gestante/i],
  ["alimentacao", /leite materno|mamadeira|bico|chupeta|mordedor|prat(o|inho)|colher|copo|talher|papinha|babador|cadeira (de )?alimenta|aquecedor|esterilizador|tira.?leite|amamenta|silicone|garrafinha|squeeze|pote|lancheira|alimenta[çc][ãa]o|porta.?leite|mixer|processador|marmita|cumbuca|tigela/i],
  ["higiene", /fralda|len[çc]os? umedecid|toalhinhas? umedecida|pomada|assadura|shampoo|xampu|sabonete|hidratante|cotonete|condicionador|col[ôo]nia|talco|[óo]leo|creme|higiene|banho|banheira|escova|pente|cortador de unha|tesourinha|aspirador nasal|soro|term[ôo]metro|repelente|protetor solar|algod[ãa]o (em disco|hidr[óo]filo|em bola)|hastes flex|trocador|penico|troninho|desfralde|mict[óo]rio|redutor de assento|kit (de )?higiene/i],
  ["brinquedos", /brinquedo|tapete|tatame|bicicleta|mesa (did[áa]tica|educativa|de atividade)|mesinha|centros? de atividade|tablet|pel[úu]cia|chocalho|tapete (de )?atividade|andador|m[óo]bile|boneca|reborn|blocos|educativo|musical|piano|cubo|patinete|triciclo|velotrol|bola|livro|quebra.?cabe|montar|carrinho de (empurrar|brinquedo)|ginásio|gin[áa]sio|pula.?pula|balan[çc]o|piscina|bichinho|fantoche|massinha|cozinha infantil|teclado|xil[óo]fone|primeiros passos|jumper|cavalinho|motoca|mini ve[íi]culo|ursinho/i],
  ["roupas", /sa[íi]da (de )?maternidade|\bbody\b|bodies|macac[ãa]o|roupa|conjunto|meia|sapat|t[êe]nis|pijama|vestido|cal[çc]a|touca|luva|mij[ãa]o|camiseta|short|jardineira|saia|sand[áa]lia|chinelo|bon[ée]|culote|cueiro|saida de maternidade|sa[íi]da maternidade/i],
  ["passeio", /travel system|booster|grade de (seguran|cama|prote)|tela de prote|protetor|coberdrom|cobertor|carrinho|ber[çc]o|beb[êe] conforto|cadeirinha|assento|c[ôo]moda|guarda.?roupa|ninho|colch[ãa]o|bab[áa] eletr[ôo]nica|c[âa]mera|cercadinho|chiqueirinho|port[ãa]o|canguru|sling|moises|mois[ée]s|cadeira de descanso|bouncer|travesseiro|len[çc]ol|manta|edredom|kit ber[çc]o|protetor de (ber[çc]o|tomada|quina)|trava|organizador|mosquiteiro|lumin[áa]ria|abajur|umidificador|cadeira (para )?(auto|carro)|base isofix/i],
];

const POR_SUB: Record<string, CatId> = {
  "Quarto do Bebê": "passeio",
  "Banho do Bebê": "higiene",
  "Brinquedos para Bebês": "brinquedos",
  "Andadores e Mini Veículos": "brinquedos",
  "Segurança para Bebê": "passeio",
  "Alimentação e Amamentação": "alimentacao",
  "Chupetas e Mordedores": "alimentacao",
  "Saúde do Bebê": "higiene",
  "Passeio do Bebê": "passeio",
  "Higiene e Cuidados": "higiene",
  "Roupas de Bebê": "roupas",
  Maternidade: "mamae",
};

export function categoriaDo(titulo: string, sub?: string | null): CatId {
  for (const [c, re] of RE) if (re.test(titulo || "")) return c;
  return (sub && POR_SUB[sub]) || "outros";
}

// ───────────── nota ─────────────

export type Candidato = {
  id: string;
  titulo: string;
  de: number;
  por: number;
  /** posição na lista geral dos Mais vendidos (9999 = fora) */
  pos: number;
  ganhos: number | null;
  fonte: FonteId;
  cat: CatId;
  cupom: boolean;
  novo: boolean;
};

const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const pctDe = (c: { de: number; por: number }) => Math.round((1 - c.por / c.de) * 100);

/** Nota de 0 a 100 (sem penalidades: repetição e cotas ficam na escolha). */
export function nota(c: Candidato, e: Estrategia = estrategia()): number {
  const p = e.pesos;
  const D = clamp((pctDe(c) - 15) / 45);
  const V = c.pos <= 50 ? 1 - ((c.pos - 1) / 49) * 0.7 : c.pos < 9999 ? 0.15 : 0;
  const C = clamp((c.ganhos || 0) / 20);
  const [lo, hi] = e.precoDoce;
  const P = c.por >= lo && c.por <= hi ? 1 : c.por < lo ? 0.5 : c.por <= e.caro ? 0.5 : 0.2;
  return Math.round((p.desconto * D + p.vendas * V + p.comissao * C + p.preco * P + p.cupom * (c.cupom ? 1 : 0) + p.novidade * (c.novo ? 1 : 0)) * 10) / 10;
}

/**
 * Escolhe n candidatos respeitando as cotas de categoria e de fonte (com folga de 25%)
 * e o teto de produtos caros; dentro disso, ganha a maior nota. Se faltar produto numa cota,
 * a vaga vai para a melhor nota que sobrou.
 */
const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const CORES = new Set(
  ("rosa rose pink azul verde amarelo amarela vermelho vermelha branco branca preto preta cinza bege lilas roxo roxa laranja marinho celeste " +
    "claro clara escuro escura nude offwhite off white chumbo creme coral prata dourado dourada vinho marrom florido florida arco iris colorido " +
    "colorida mesclado mesclada grafite caramelo salmao turquesa menta lavanda chiclete aco cor cores tamanho tam").split(" "),
);
const TAM = /^(p|m|g|gg|xg|xxg|xxxg|eg|egg|rn|u|un|unico|[pmg]\d|\d+[a-z]{0,2}|\d+-\d+|meses|mes|anos|ano)$/;

/** Mesmo produto em outra cor/tamanho/pack dá a mesma chave (Arthur, 08/dez: bicicleta amarela/azul/branca = repetição). */
export function chaveProduto(titulo: string) {
  return semAcento(titulo)
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((x) => x && !CORES.has(x) && !TAM.test(x))
    .join(" ");
}

const PULA = new Set(
  ("kit kits c com de da do das dos em para pra p e o a conjunto jogo par pares pecas peca pcs pct pcts pacote pacotes unidades un novo nova " +
    "super mini bebe bebes infantil infantis baby premium luxo original combo brinquedo brinquedos").split(" "),
);
const GENERICO = new Set(["cadeira", "protetor", "assento", "tapete"]);
const SINONIMO: Record<string, string> = { triciclo: "bicicleta", motoca: "bicicleta", motoquinha: "bicicleta", bike: "bicicleta", mochila: "bolsa", bombinha: "bomba", mantinha: "manta", mesinha: "mesa" };

export const FRALDA_LENCO = /\bfraldas?\b|len[çc]os? umedecid|toalhinhas? umedecid/i;
// não é fralda/lenço de verdade: tapa-fralda, fralda de boca, organizador/trocador/porta-fraldas, pomada "zona da fralda"
const TAPA = /tapa.?fralda|de boca|paninho|organizador|trocador|frald[áa]rio|porta.?fralda|bolsa|mochila|lixeira|zona da fralda|assadura|cesto|varal|balde/i;
export const ehFraldaLenco = (t: string) => FRALDA_LENCO.test(t) && !TAPA.test(t);
const MARCAS = /pampers|huggies|pompom|babysec|mamypoko|personal|cremer|turma da m[ôo]nica|baby ?star|pluma|johnson|granado|bigfral|sapeka|confort|love ?& ?care|cottonbaby|cotton baby|feel clean|wet ?wipes|natura|bambo|eurofral|mili|kiddies|kardy|bebe ?(fofinho|fofura)|chicco/i;

/** Tipo do produto (1ª palavra que diz o que é): bicicleta, trocador, vestido... Máx. 2 por dia, 3h entre eles. */
export function tipoProduto(titulo: string) {
  // fralda e lenço contam por marca (Arthur, 08/dez): Pampers, Huggies, Pompom... no mesmo dia
  if (ehFraldaLenco(titulo)) {
    const m = semAcento(titulo).match(MARCAS)?.[0]?.replace(/\s+/g, "") || chaveProduto(titulo).split(" ").slice(0, 3).join(" ");
    return `${/len[cç]o|toalhinha/i.test(semAcento(titulo)) ? "lenco" : "fralda"}:${m}`;
  }
  const w = chaveProduto(titulo)
    .split(" ")
    .filter((x) => x.length > 1 && !PULA.has(x) && !/\d/.test(x));
  let t = w[0] || "";
  if (t.length > 4 && t.endsWith("s") && !t.endsWith("ss")) t = t.slice(0, -1);
  t = SINONIMO[t] || t;
  // palavra genérica demais: o tipo leva a próxima (cadeira de carro ≠ cadeira de alimentação)
  return GENERICO.has(t) && w[1] ? `${t} ${w[1]}` : t;
}

/** Distribui `total` posts pelas cotas em números inteiros (método dos maiores restos). */
export function cotaInteira(cotas: Record<string, number>, total: number) {
  const soma = Object.values(cotas).reduce((a, b) => a + b, 0) || 1;
  const bruto = Object.entries(cotas).map(([k, v]) => [k, (v / soma) * total] as const);
  const out = Object.fromEntries(bruto.map(([k, v]) => [k, Math.floor(v)])) as Record<string, number>;
  let falta = total - Object.values(out).reduce((a, b) => a + b, 0);
  for (const [k] of [...bruto].sort((a, b) => (b[1] % 1) - (a[1] % 1))) {
    if (falta-- <= 0) break;
    out[k]++;
  }
  return out;
}

export function escolher<T extends Candidato & { nota: number }>(cands: T[], n: number, e: Estrategia = estrategia(), jaNoDia: { cat: CatId; fonte: FonteId; caro: boolean; tipo?: string; fralda?: boolean }[] = []) {
  const total = n + jaNoDia.length;
  // Arthur, 08/dez: a cota por categoria é para bater. Vira número inteiro de posts
  // (maiores restos, para somar o total exato) e é teto fixo; só passa se faltar produto.
  const alvoCat = cotaInteira(e.cotasCategoria, total) as Record<CatId, number>;
  const alvoFonte = Object.fromEntries(Object.entries(e.cotasFonte).map(([k, v]) => [k, v * total])) as Record<FonteId, number>;
  const nCat = {} as Record<string, number>;
  const nFonte = {} as Record<string, number>;
  const nTipo = {} as Record<string, number>;
  const maxTipo = e.maxPorTipo ?? 2;
  const tipoOk = (c: { titulo: string }) => {
    const t = tipoProduto(c.titulo);
    return !t || (nTipo[t] || 0) < maxTipo;
  };
  let caros = 0;
  for (const j of jaNoDia) {
    if (j.tipo) nTipo[j.tipo] = (nTipo[j.tipo] || 0) + 1;
    nCat[j.cat] = (nCat[j.cat] || 0) + 1;
    nFonte[j.fonte] = (nFonte[j.fonte] || 0) + 1;
    if (j.caro) caros++;
  }
  const resto = [...cands].sort((a, b) => b.nota - a.nota);
  const out: T[] = [];
  const pega = (k: number) => {
    const [c] = resto.splice(k, 1);
    out.push(c);
    nCat[c.cat] = (nCat[c.cat] || 0) + 1;
    nFonte[c.fonte] = (nFonte[c.fonte] || 0) + 1;
    if (c.por > e.caro) caros++;
    const tp = tipoProduto(c.titulo);
    if (tp) nTipo[tp] = (nTipo[tp] || 0) + 1;
  };
  // 1º as vagas de fralda e lenço (Arthur, 08/dez): contam na cota de higiene
  const reserva = Math.round(((e.reservaFralda ?? 0) * total) / Math.max(e.porDia, 1)) - jaNoDia.filter((j) => j.fralda).length;
  for (let r = 0; r < reserva && out.length < n; r++) {
    const k = resto.findIndex((c) => ehFraldaLenco(c.titulo) && c.cat === "higiene" && tipoOk(c) && (nCat.higiene || 0) < (alvoCat.higiene || 0) && !(c.por > e.caro && caros >= Math.ceil(e.caroMax * total)));
    if (k < 0) break;
    pega(k);
  }
  while (out.length < n && resto.length) {
    // 1º respeita categoria e fonte; se não achar, solta a fonte; por fim, a melhor nota que sobrou
    let melhor = -1;
    for (let nivel = 0; nivel < 2 && melhor < 0; nivel++) {
      let melhorV = -Infinity;
      for (let k = 0; k < resto.length; k++) {
        const c = resto[k];
        const ac = alvoCat[c.cat] || 0;
        const af = alvoFonte[c.fonte] || 0;
        const cc = nCat[c.cat] || 0;
        const cf = nFonte[c.fonte] || 0;
        if (cc >= ac) continue;
        if (!tipoOk(c)) continue;
        if (nivel === 0 && cf >= Math.ceil(af)) continue; // fonte não passa da cota enquanto houver opção
        if (c.por > e.caro && caros >= Math.ceil(e.caroMax * total)) continue;
        const v = c.nota + 30 * Math.max(0, 1 - cc / Math.max(ac, 0.5)) + 20 * Math.max(0, 1 - cf / Math.max(af, 0.5));
        if (v > melhorV) {
          melhorV = v;
          melhor = k;
        }
      }
    }
    if (melhor < 0) melhor = resto.findIndex(tipoOk);
    if (melhor < 0) break;
    pega(melhor);
  }
  return out;
}

/**
 * Ordem do dia: intercala as categorias na proporção das cotas (round-robin ponderado),
 * sem duas seguidas da mesma quando dá; dentro da categoria, a maior nota primeiro.
 */
export function intercalar<T extends { cat: CatId; nota: number }>(itens: T[]): T[] {
  const filas = new Map<CatId, T[]>();
  for (const i of [...itens].sort((a, b) => b.nota - a.nota)) filas.set(i.cat, [...(filas.get(i.cat) || []), i]);
  const peso = (c: CatId) => (filas.get(c)?.length || 0);
  const credito = new Map<CatId, number>();
  const out: T[] = [];
  let ultima: CatId | null = null;
  while (out.length < itens.length) {
    const vivas = ORDEM_CAT.filter((c) => filas.get(c)?.length);
    const soma = vivas.reduce((s, c) => s + peso(c), 0);
    for (const c of vivas) credito.set(c, (credito.get(c) || 0) + peso(c) / soma);
    const ordem = vivas.sort((a, b) => (credito.get(b) || 0) - (credito.get(a) || 0));
    const c = ordem.find((x) => x !== ultima) || ordem[0];
    credito.set(c, (credito.get(c) || 0) - 1);
    out.push(filas.get(c)!.shift()!);
    ultima = c;
  }
  return out;
}
