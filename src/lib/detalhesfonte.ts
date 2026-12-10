/**
 * Detalhes que a mensagem da fonte traz além do DE/POR (Arthur, 10/dez: "vem o preço no Pix, se tem frete grátis, se é
 * parcelado sem juros, o cupom e etc. Isso tem que estar também no nosso post. Além da loja"). Lidos só do texto da
 * mensagem, sem pedido ao ML, e só o que estiver escrito: nada é inventado.
 *
 * Jeitos que as fontes escrevem (10/dez):
 * - RP Promos / Wrist Club: "✅ POR: R$287,91 (no pix, frete grátis)", "💳 PARCELADO SEM JUROS",
 *   "🎟️ CUPOM: *10% OFF* (hoje, preço acima já com o cupom)", "🛒 LOJA: *Loja Oficial O Boticário*",
 *   "🛒 ❗Selecione a loja: *SHOP ELETRONICO*"
 * - Radar do Homem: "Por R$ 134 no Pix", "🎟️ Cupom *MELISUPERCLUB*", "🚨 Loja Oficial Primacial no Mercado Livre"
 * - Clube do Homem: "Loja Oficial Lipx no ML", "Loja Verificada no ML"
 * - Além dos Relógios: "🎟️ Cupom: COMPRAAGORA"
 */
import { formatPrice } from "./parser.ts";

export type DetalhesFonte = {
  /** o POR da mensagem é o preço no Pix */
  pix: boolean;
  /** preço no Pix numa linha à parte (menor que o POR) */
  precoPix: number | null;
  frete: boolean;
  semJuros: boolean;
  /** "10x" quando a mensagem diz quantas parcelas */
  parcelas: string | null;
  cupom: { codigo: string | null; desconto: string | null; preco: number | null; jaNoPreco: boolean } | null;
  /** nome da loja como a fonte escreveu ("Loja Oficial O Boticário", "SHOP ELETRONICO (selecione essa loja)") */
  loja: string | null;
};

const PRECO = /(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}|\d+)/;
const num = (s: string) => Number(s.replace(/\./g, "").replace(",", "."));
const COM_CUPOM = /(c\/|com|aplicando|usando|no|pelo)\s*(o\s+)?cupo[mn]/i;

/** Preço da linha: o que vem depois de "Por" (a linha costuma ter o DE riscado antes); senão o último. */
function precoDaLinha(l: string): number | null {
  const depoisPor = l.match(/\bpor\b[^\d]{0,12}(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}|\d+)/i);
  if (depoisPor) return num(depoisPor[1]);
  const todos = l.match(/R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}|\d+)/gi);
  return todos ? num(todos[todos.length - 1].replace(/R\$\s*/i, "")) : null;
}

const PALAVRAS_DO_CUPOM = /^(CUPOM|CUPONS|OFF|HOJE|PIX|DESCONTO|USE|APLIQUE|ATIVE|LOJA|NO|DE|COM)$/i;

export function lerDetalhes(text: string, por: number | null): DetalhesFonte {
  const limpo = text.replace(/[*_~`❗]/g, "").replace(/ㅤ/g, " ");
  const linhas = limpo.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const linhaPor = linhas.find((l) => /\bpor\b/i.test(l) && /R\$|\d,\d{2}/.test(l)) || "";
  const linhaPix = linhas.find((l) => l !== linhaPor && /\bpix\b/i.test(l) && /R\$\s*\d/.test(l));
  const precoPix = linhaPix ? precoDaLinha(linhaPix) : null;

  const lCupom = linhas.find((l) => /cupo[mn]/i.test(l) && !/^https?:/i.test(l));
  let cupom: DetalhesFonte["cupom"] = null;
  if (lCupom) {
    const desconto = lCupom.match(/(\d{1,2}\s*%|R\$\s*\d+(?:,\d{2})?)\s*(OFF|de desconto)/i)?.[1]?.replace(/\s+/g, "") || null;
    const depois = lCupom.replace(/^.*?cupo[mn]\s*:?\s*/i, "");
    const codigo = depois.match(/\b([A-Z][A-Z0-9]{3,24})\b/)?.[1] || null;
    const linhaPreco = linhas.find((l) => COM_CUPOM.test(l) && /R\$\s*\d/.test(l));
    cupom = {
      codigo: codigo && !PALAVRAS_DO_CUPOM.test(codigo) ? codigo : null,
      desconto: desconto ? `${desconto.replace("R$", "R$ ")} OFF` : null,
      preco: linhaPreco ? precoDaLinha(linhaPreco) : null,
      jaNoPreco: /(pre[çc]o|valor)[^.\n]{0,20}j[áa] com (o )?cupom|j[áa] com (o )?cupom aplicado/i.test(limpo),
    };
    if (!cupom.codigo && !cupom.desconto && !cupom.preco) cupom = null;
  }

  let loja: string | null = null;
  for (const l of linhas) {
    const sel = l.match(/selecione a loja\s*:?\s*(.+)$/i);
    const rot = l.match(/\bloja\s*:\s*(.+)$/i);
    const tipo = l.match(/(loja (?:oficial|verificada)\b.*)$/i);
    if (sel) loja = `${sel[1].trim()} (selecione essa loja)`;
    else if (rot) loja = rot[1].trim();
    else if (tipo) loja = tipo[1].trim();
    if (loja) break;
  }
  // "Loja Oficial Primacial no Mercado Livre" → "Loja Oficial Primacial"
  if (loja) loja = loja.replace(/^[^\p{L}\d]+/u, "").replace(/\s+no\s+(mercado ?livre|ml)\s*$/i, "").replace(/\s+/g, " ").trim().slice(0, 60) || null;

  const juros = linhas.find((l) => /sem juros/i.test(l));
  return {
    pix: /\bpix\b/i.test(linhaPor),
    precoPix: precoPix && (!por || precoPix < por - 0.009) ? precoPix : null,
    frete: /frete gr[áa]tis/i.test(limpo) && !/sem frete gr[áa]tis/i.test(limpo),
    semJuros: !!juros,
    parcelas: juros?.match(/(\d{1,2})\s*x/i)?.[1] ? `${juros.match(/(\d{1,2})\s*x/i)![1]}x` : null,
    cupom,
    loja,
  };
}

/** O mesmo produto veio de mais de uma fonte: soma o que cada uma disse; o Pix vale o da fonte cujo POR ficou no post. */
export function juntarDetalhes(a: DetalhesFonte, b: DetalhesFonte, bTemOPor: boolean): DetalhesFonte {
  const min = (x: number | null, y: number | null) => (x && y ? Math.min(x, y) : x || y);
  return {
    pix: bTemOPor ? b.pix : a.pix,
    precoPix: min(a.precoPix, b.precoPix),
    frete: a.frete || b.frete,
    semJuros: a.semJuros || b.semJuros,
    parcelas: a.parcelas || b.parcelas,
    cupom: a.cupom || b.cupom,
    loja: a.loja || b.loja,
  };
}

/**
 * Linha do cupom (e do Pix à parte), antes da loja. `completo` = nicho com os detalhes da fonte (masculino); sem ele,
 * só o código e o preço com cupom/Pix, como sempre foi no Mamãe & Bebê.
 */
export function linhaDoCupom(d: DetalhesFonte, por: number | null, completo: boolean): string | null {
  const c = d.cupom;
  const menor = (x: number | null) => (x && (!por || x < por - 0.009) ? x : null);
  const igual = (x: number | null) => !!(x && por && Math.abs(x - por) < 0.01);
  const pix = d.precoPix;
  const noPix = pix ? ` (no Pix R$ ${formatPrice(pix)})` : "";
  if (c?.codigo) {
    if (igual(c.preco) || (completo && c.jaNoPreco)) return `🎟️ Esse preço é com o cupom *${c.codigo}*${noPix}`;
    const extras = [completo && c.desconto ? c.desconto : "", menor(c.preco) ? `fica R$ ${formatPrice(menor(c.preco)!)}` : "", pix ? `no Pix R$ ${formatPrice(pix)}` : ""]
      .filter(Boolean)
      .join(" · ");
    return `🎟️ Cupom: *${c.codigo}*${extras ? ` (${extras})` : ""}`;
  }
  if (completo && c?.desconto) return c.jaNoPreco ? `🎟️ Esse preço já é com o cupom de *${c.desconto}* do anúncio${noPix}` : `🎟️ Cupom de *${c.desconto}* no anúncio${noPix}`;
  if (pix) return `💸 No Pix: *R$ ${formatPrice(pix)}*`;
  return null;
}
