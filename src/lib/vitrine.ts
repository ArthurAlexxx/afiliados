import { db } from "./db.ts";
import { isBabyNiche } from "./telegram.ts";
import { nomeCurto } from "./nomescurtos.ts";

/* =====================================================================
   VITRINE INDEXÁVEL (SEO programático) — Mamãe & Bebê (08/dez)

   O Supercopa cresceu respondendo buscas reais com uma página por "coisa"
   que as pessoas procuram. Aqui a coisa é o produto e a categoria:
   "fralda pompom xxg promoção", "brinquedo de bebê barato", "kit
   maternidade mercado livre". Cada página mostra dado que só a gente tem:
   quantas vezes o produto saiu no grupo, por quanto, e o menor preço que
   já vimos. É isso que tira a página de "cópia do Mercado Livre".

   Fonte: a grade (o robô que mais posta no grupo), só o que saiu (status
   'sent') nos grupos de bebê. Uma linha por envio; o produto é o pkey (MLB...).
   Cache de 5 min: a vitrine não precisa ser mais fresca que isso e o
   SQLite agradece.
   ===================================================================== */

export type Ponto = { dia: string; por: number; de: number | null };

export type Produto = {
  id: string; // mlb123 (minúsculo, sem traço)
  slug: string; // nome-do-produto-mlb123
  nome: string; // título completo do anúncio
  curto: string; // nome curto do post
  categoria: string; // slug da categoria
  foto: string | null;
  link: string | null; // link de afiliado (meli.la)
  loja: string | null;
  por: number; // último preço que saiu
  de: number | null;
  pct: number | null;
  quando: string; // ISO do último envio
  primeiro: string; // ISO do primeiro envio
  menor: number;
  maior: number;
  vezes: number;
  historico: Ponto[]; // um ponto por dia (o menor do dia), em ordem
};

export type Categoria = {
  slug: string;
  nome: string; // "Fraldas"
  h1: string; // "Fraldas em promoção"
  emoji: string;
  intro: string; // texto próprio da página (não é variável trocada)
  dicas: [string, string][]; // perguntas visíveis da categoria (FAQ)
  /** casa pelo título primeiro (a categoria do ML vem bagunçada) */
  titulo: RegExp;
  /** depois pela categoria que veio da fonte */
  cat?: RegExp;
};

/* A ORDEM IMPORTA: o primeiro que casar leva o produto. Fralda antes de higiene
   ("Kit Fraldas Pompom" veio como "Higiene e Cuidados"), lenço antes de banho. */
export const CATEGORIAS: Categoria[] = [
  {
    slug: "fraldas",
    nome: "Fraldas",
    h1: "Fraldas em promoção",
    emoji: "🍼",
    intro:
      "Fralda é o gasto que nunca acaba, então é onde mais vale esperar o preço certo. Aqui estão os pacotes e kits de fralda descartável que saíram no nosso grupo, com o preço de quando saiu e o menor que a gente já viu para cada um. Compare pelo preço por pacote e prefira os kits quando o desconto passar de 20%.",
    dicas: [
      ["Qual o melhor momento pra comprar fralda?", "Quando um kit de vários pacotes aparece com 20% ou mais de desconto. Vale comprar o tamanho atual e um acima, porque o bebê cresce rápido."],
      ["Fralda de marca mais barata vale a pena?", "Muitas mães usam marcas como Pompom e Personal no dia e deixam as premium pra noite. O importante é não vazar e não dar assadura no seu bebê."],
    ],
    // "trocador de fralda", "bolsa de fralda" e "fraldário" não são fralda (vão pro quarto/passeio)
    titulo: /^(?!.*(trocador|fralda?ri|bolsa|mochila|porta[- ]fralda|lixeira|organizador|pano|fralda de pano|cueiro)).*\bfraldas?\b/i,
    cat: /^fraldas?$/i,
  },
  {
    slug: "lencos-umedecidos",
    nome: "Lenços umedecidos",
    h1: "Lenços umedecidos em promoção",
    emoji: "🧻",
    intro:
      "Lenço umedecido some rápido, principalmente nos primeiros meses. Juntamos os kits que saíram no grupo com preço bom, do mais recente pro mais antigo, com o menor preço que já apareceu. Kit com muitas unidades quase sempre sai mais barato por pacote.",
    dicas: [["Quantos lenços umedecidos um bebê usa por mês?", "Nos primeiros meses, muitas famílias usam de 6 a 10 pacotes por mês. Por isso compensa comprar em kit quando aparece desconto."]],
    titulo: /len[çc]os?\s+umedecid|toalhas?\s+umedecid|toalhinhas?/i,
    cat: /len[çc]o|toalhas umedecidas/i,
  },
  {
    slug: "brinquedos",
    nome: "Brinquedos de bebê",
    h1: "Brinquedos de bebê em promoção",
    emoji: "🧸",
    intro:
      "Brinquedos para bebês e crianças pequenas que saíram com desconto no nosso grupo: mordedores, chocalhos, tapetes de atividades, blocos e brinquedos educativos. Cada um mostra o preço de quando saiu e quantas vezes já apareceu em promoção, pra você saber se o preço de hoje é bom.",
    dicas: [["Qual brinquedo dar pra cada idade?", "Até 6 meses: chocalhos, mordedores e tapete de atividades. De 6 a 12 meses: blocos, brinquedos de encaixe e de empurrar. Sempre confira a idade indicada na embalagem."]],
    titulo: /brinquedo|chocalho|mordedor|pel[úu]cia|naninha|tapete de atividade|m[óo]bile|blocos? de montar|educativo|montessori|boneca|carrinho de controle|quebra[- ]cabe/i,
    cat: /brinquedo|tapetes? de atividade|m[óo]bile/i,
  },
  {
    slug: "andadores-e-mini-veiculos",
    nome: "Andadores e mini veículos",
    h1: "Andadores e mini veículos em promoção",
    emoji: "🚲",
    intro:
      "Andadores, quadriciclos, motocas, bicicletas sem pedal e carrinhos de passeio infantil que saíram com preço bom no grupo. São itens que variam muito de preço de um dia pro outro, então o histórico de cada um ajuda a saber se vale comprar agora.",
    dicas: [["Bicicleta sem pedal ou com rodinha?", "A sem pedal (balance bike) ensina o equilíbrio primeiro, e muitas crianças passam direto pra bicicleta comum sem precisar de rodinha."]],
    titulo: /andador|motoca|quadriciclo|triciclo|bicicleta|velotrol|mini ve[íi]culo|carrinho de passeio infantil|patinete/i,
    cat: /andador|mini ve[íi]culo|bicicleta/i,
  },
  {
    slug: "roupinhas",
    nome: "Roupinhas e calçados",
    h1: "Roupinhas de bebê em promoção",
    emoji: "👶",
    intro:
      "Bodies, macacões, conjuntinhos, pijamas, meias e sapatinhos que saíram no grupo com desconto. Roupa de bebê perde o tamanho rápido, então a gente prioriza kits e marcas conhecidas com preço que vale a pena.",
    dicas: [["Que tamanho de roupa comprar em promoção?", "Compre um ou dois tamanhos acima do atual. Bebê cresce rápido, e roupa em promoção costuma ser de coleção que logo sai de linha."]],
    titulo: /\bbody\b|bodies|macac[ãa]o|conjunt|pijama|roupa|vestido|meia|sapat|t[êe]nis|sand[áa]lia|touca|luva|cueiro|culote|mij[ãa]o|jardineira|saída maternidade|sa[ií]da de maternidade/i,
    cat: /roup|conjunto|vestido|cal[çc]ado|t[êe]nis|sand[áa]lia/i,
  },
  {
    slug: "alimentacao-e-amamentacao",
    nome: "Alimentação e amamentação",
    h1: "Alimentação e amamentação em promoção",
    emoji: "🥣",
    intro:
      "Mamadeiras, bicos, chupetas, bombas tira-leite, pratinhos, copos de transição, cadeiras de alimentação e tudo da introdução alimentar. Itens que saíram no grupo com preço bom, com o menor preço que a gente já viu pra cada um.",
    dicas: [["Quando começar a introdução alimentar?", "A recomendação mais comum é a partir dos 6 meses. Converse com o pediatra do seu bebê antes de começar."]],
    titulo: /mamadeira|chupeta|bico|bomba tira|extrator de leite|amamenta|copo de transi|copo antivaz|prato|pratinho|talher|colher|babador|cadeira de alimenta|cadeirão|introdu[çc][ãa]o alimentar|esterilizador|aquecedor de mamadeira|leite em p[óo]|f[óo]rmula infantil|papinha|lancheira/i,
    cat: /aliment|amament|mamadeira|chupeta|esterilizador|kit refei/i,
  },
  {
    slug: "banho-e-higiene",
    nome: "Banho e higiene",
    h1: "Banho e higiene do bebê em promoção",
    emoji: "🛁",
    intro:
      "Banheiras, shampoos, sabonetes, pomadas de assadura, cremes, kits de higiene, cortador de unha e aspirador nasal. Tudo que saiu com desconto no grupo, com o preço do dia e o histórico de cada produto.",
    dicas: [["Qual pomada usar pra assadura?", "As mais usadas têm óxido de zinco ou dexpantenol. Se a assadura não melhorar em poucos dias, procure o pediatra."]],
    titulo: /banheira|banho|shampoo|xampu|sabonete|condicionador|pomada|creme|[óo]leo|hidratante|assadura|talco|col[ôo]nia|cortador de unha|kit higiene|aspirador nasal|escova|pente|term[ôo]metro|protetor solar|repelente|toalha/i,
    cat: /banho|higiene|cremes|pomadas|sa[úu]de/i,
  },
  {
    slug: "quarto-do-bebe",
    nome: "Quarto do bebê",
    h1: "Quarto do bebê em promoção",
    emoji: "🛏️",
    intro:
      "Berços, mosquiteiros, mantas, kits de berço, luminárias, babás eletrônicas, máquinas de ruído branco e organização do quarto. O que saiu com preço bom no grupo, pra montar o quartinho gastando menos.",
    dicas: [["O que é essencial no quarto do bebê?", "Berço ou berço portátil com colchão firme, lençol de elástico, um lugar pra trocar fralda e uma luz fraca pra mamada da noite. O resto pode vir depois."]],
    titulo: /trocador|ber[çc]o|mosquiteiro|manta|cobertor|edredom|len[çc]ol|travesseiro|kit ber[çc]o|protetor de ber[çc]o|lumin[áa]ria|abajur|bab[áa] eletr[ôo]nica|ru[íi]do branco|organizador|c[ôo]moda|guarda[- ]roupa|cercadinho|ninho|colch[ãa]o|cortina|tapete/i,
    cat: /quarto|ber[çc]o|bab[áa] eletr|ru[íi]do|m[óo]veis/i,
  },
  {
    slug: "passeio",
    nome: "Passeio",
    h1: "Carrinho, cadeirinha e passeio em promoção",
    emoji: "🚼",
    intro:
      "Carrinhos de bebê, bebê conforto, cadeirinhas para carro, slings, cangurus e bolsas maternidade. São as compras mais caras do enxoval, então o histórico de preço de cada uma ajuda a não pagar a mais.",
    dicas: [["Cadeirinha de carro precisa de selo?", "Sim. Compre só cadeirinha e bebê conforto com selo do Inmetro e respeite o peso e a idade indicados."]],
    titulo: /bolsa de fralda|mochila de fralda|carrinho|bebê conforto|beb[êe] conforto|cadeirinha|assento de elevação|sling|canguru|bolsa maternidade|mochila maternidade|travel system/i,
    cat: /passeio|cadeirinha|carrinho/i,
  },
  {
    slug: "seguranca",
    nome: "Segurança",
    h1: "Segurança do bebê em promoção",
    emoji: "🛡️",
    intro:
      "Protetores de tomada, travas de gaveta, portões, grades de cama, protetores de quina e câmeras. Itens baratos que fazem diferença quando o bebê começa a engatinhar, todos que saíram no grupo com desconto.",
    dicas: [["Quando colocar os itens de segurança na casa?", "Antes do bebê engatinhar, por volta dos 6 meses. Comece por tomadas, quinas de mesa, escadas e gavetas baixas."]],
    titulo: /protetor de tomada|trava|port[ãa]o|grade de|grade para|protetor de quina|quina|seguran[çc]a|c[âa]mera/i,
    cat: /seguran[çc]a|grades/i,
  },
  {
    slug: "maternidade",
    nome: "Mamãe e maternidade",
    h1: "Produtos para mamãe e maternidade em promoção",
    emoji: "🤰",
    intro:
      "Para a mamãe: sutiãs de amamentação, cintas pós-parto, travesseiros de gestante, kits maternidade e tudo da gravidez e do pós-parto que saiu com preço bom no grupo.",
    dicas: [["O que levar na mala da maternidade?", "Roupinhas em dois tamanhos, fraldas RN e P, manta, kit de higiene, documentos e roupas confortáveis e sutiã de amamentação pra mãe. Confira a lista da sua maternidade."]],
    titulo: /gestante|gr[áa]vida|gravidez|maternidade|p[óo]s[- ]parto|cinta|suti[ãa]|amamenta[çc][ãa]o|mam[ãa]e/i,
    cat: /mam[ãa]e|maternidade/i,
  },
];

const OUTROS: Categoria = {
  slug: "outros",
  nome: "Outros achadinhos",
  h1: "Outros achadinhos de bebê",
  emoji: "✨",
  intro: "Achadinhos de bebê e da casa que saíram no grupo e não se encaixam nas outras categorias.",
  dicas: [],
  titulo: /$^/,
};

export const categoriaPorSlug = (slug: string) => CATEGORIAS.find((c) => c.slug === slug) ?? (slug === OUTROS.slug ? OUTROS : null);

export function categoriaDe(titulo: string, cat: string | null): string {
  for (const c of CATEGORIAS) if (c.titulo.test(titulo)) return c.slug;
  for (const c of CATEGORIAS) if (cat && c.cat?.test(cat)) return c.slug;
  return OUTROS.slug;
}

const TIRAR_ACENTO = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
export function slugify(s: string, max = 70) {
  const base = TIRAR_ACENTO(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (base.length <= max) return base;
  return base.slice(0, max).replace(/-[^-]*$/, "");
}

/** "mlb123" no fim do slug é o que identifica o produto; o nome na frente é só pra busca. */
export const idDoSlug = (slug: string) => slug.match(/(mlb\d{6,})$/)?.[1] ?? null;

type Linha = {
  pkey: string;
  title: string;
  category: string | null;
  store: string | null;
  de: number | null;
  por: number | null;
  link: string | null;
  foto: string | null;
  sent_at: string;
};

let cache: { em: number; produtos: Produto[] } | null = null;
const VALIDADE = 5 * 60_000;

/** Todos os produtos que saíram nos grupos de bebê nos últimos 180 dias, mais recente primeiro. */
export function produtosBebe(): Produto[] {
  if (cache && Date.now() - cache.em < VALIDADE) return cache.produtos;
  let linhas: Linha[] = [];
  try {
    linhas = db()
      .prepare(
        `SELECT g.pkey, g.title, g.category, g.store, g.de, g.por, g.link, COALESCE(c.url, g.image_url) foto, g.sent_at
         FROM grade g LEFT JOIN grade_cover c ON c.pkey = g.pkey
         WHERE g.status = 'sent' AND g.sent_at >= datetime('now', '-180 days')
           AND g.jid IN (SELECT jid FROM groups WHERE role = 'baby')
         ORDER BY g.sent_at ASC`,
      )
      .all() as Linha[];
  } catch {
    try {
      // banco sem grade_cover (instalação nova)
      linhas = db()
        .prepare(
          `SELECT pkey, title, category, store, de, por, link, image_url foto, sent_at FROM grade
           WHERE status = 'sent' AND sent_at >= datetime('now', '-180 days')
             AND jid IN (SELECT jid FROM groups WHERE role = 'baby') ORDER BY sent_at ASC`,
        )
        .all() as Linha[];
    } catch {
      linhas = [];
    }
  }

  const mapa = new Map<string, Produto>();
  for (const l of linhas) {
    const id = l.pkey.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!/^mlb\d{6,}$/.test(id)) continue; // só anúncio/catálogo do ML tem página própria
    const nome = (l.title || "").replace(/\s+/g, " ").trim();
    const por = l.por && l.por >= 3 ? l.por : null;
    if (!nome || !por) continue;
    // tatame de jiu-jitsu no grupo de bebê: sem palavra de bebê no nome e sem casar categoria pelo título, fica fora
    if (!isBabyNiche(nome, nome) && !CATEGORIAS.some((c) => c.titulo.test(nome))) continue;
    const de = l.de && l.de > por ? l.de : null;
    const quando = l.sent_at.replace(" ", "T") + "Z";
    const dia = l.sent_at.slice(0, 10);
    let p = mapa.get(id);
    if (!p) {
      p = {
        id,
        slug: `${slugify(nome)}-${id}`,
        nome,
        curto: nomeCurto(l.pkey) || nome,
        categoria: categoriaDe(nome, l.category),
        foto: null,
        link: null,
        loja: null,
        por,
        de,
        pct: null,
        quando,
        primeiro: quando,
        menor: por,
        maior: por,
        vezes: 0,
        historico: [],
      };
      mapa.set(id, p);
    }
    p.vezes++;
    p.por = por;
    p.de = de;
    p.pct = de ? Math.round((1 - por / de) * 100) : null;
    if (p.pct != null && (p.pct < 5 || p.pct >= 90)) p.pct = null;
    p.quando = quando;
    p.menor = Math.min(p.menor, por);
    p.maior = Math.max(p.maior, por);
    if (l.foto && /^https:\/\//.test(l.foto)) p.foto = l.foto;
    if (l.link && /^https:\/\//.test(l.link)) p.link = l.link;
    if (l.store) p.loja = l.store;
    const ult = p.historico[p.historico.length - 1];
    if (ult?.dia === dia) {
      if (por < ult.por) Object.assign(ult, { por, de });
    } else p.historico.push({ dia, por, de });
  }
  const produtos = [...mapa.values()].filter((p) => p.foto).sort((a, b) => b.quando.localeCompare(a.quando));
  cache = { em: Date.now(), produtos };
  return produtos;
}

export const produtoPorSlug = (slug: string) => {
  const id = idDoSlug(slug);
  return id ? produtosBebe().find((p) => p.id === id) ?? null : null;
};

/** Página de produto que tem o que mostrar além do anúncio: histórico (2+ dias) ou desconto real. */
export const produtoIndexavel = (p: Produto) => p.historico.length >= 2 || (p.pct != null && p.pct >= 15);

export function contagemPorCategoria(produtos = produtosBebe()) {
  const n: Record<string, number> = {};
  for (const p of produtos) n[p.categoria] = (n[p.categoria] ?? 0) + 1;
  return n;
}

/** Outros produtos da mesma categoria (links internos entre "irmãos"). */
export function parecidos(p: Produto, n = 6) {
  return produtosBebe()
    .filter((x) => x.categoria === p.categoria && x.id !== p.id)
    .slice(0, n);
}

export const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const dataBR = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" }).replace(".", "");
