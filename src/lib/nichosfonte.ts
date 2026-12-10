/**
 * Nichos que postam ofertas vindas de grupos fonte (Arthur, 10/dez: Mamãe & Bebê e, depois, Acessórios Masculinos).
 *
 * Cada nicho tem o seu grupo nosso (papel de destino), os seus grupos fonte (papel de fonte), o agente de nicho
 * (lib/nichofiltro, mesmo id), a logo da marca d'água e a sua chave de ligar/desligar os posts. A leitura das fontes
 * (lib/fontesprevia) e a fila do grupo (lib/fontesgrade) rodam uma vez por nicho, sem nada misturado entre eles.
 */
import fs from "node:fs";
import path from "node:path";
import { db } from "./db.ts";

export type NichoFonteId = "bebe" | "masculino";

export type NichoFonte = {
  id: NichoFonteId;
  nome: string;
  /** groups.role do nosso grupo do nicho */
  papelDestino: string;
  /** groups.role dos grupos fonte do nicho */
  papelFonte: string;
  /** grupo do número com este nome também vale como fonte, mesmo sem papel marcado */
  nomeFonte?: RegExp;
  /** grupo do WhatsApp pessoal do Arthur (leitor) com este nome entra na lista do painel, para poder virar fonte */
  nomeNaLista: RegExp;
  /** logo da marca d'água, em public/brand */
  logo: string;
  /** nome no selo da marca d'água da foto do post */
  marca: string;
  /** chave (state) dos posts das fontes ligados */
  chave: string;
  /** agente de foto das fontes (lib/fotofonte): escolhe entre a foto do anúncio e a do grupo */
  agenteFoto?: boolean;
  /** o post traz o que a mensagem da fonte diz além do DE/POR: Pix, frete, parcelas sem juros, cupom e loja (lib/detalhesfonte) */
  detalhesDaFonte?: boolean;
  /** foto do post ocupando o quadrado todo (lib/productpost quadradoCheio) */
  fotoCheia?: boolean;
  /** produto que nunca vai ao grupo, venha de qualquer fonte (vale antes da regra da fonte e do agente) */
  nunca?: { titulo: RegExp; motivo: string };
};

export const NICHOS_FONTE: Record<NichoFonteId, NichoFonte> = {
  bebe: {
    id: "bebe",
    nome: "Mamãe & Bebê",
    papelDestino: "baby",
    papelFonte: "babysource",
    // Arthur, 10/dez: "utilize todos os grupos de mamãe e bebê que estamos"
    nomeFonte: /mam[ãa]e|mamy|m[ãa]ezinha|beb[êe]|baby|fralda|matern|gestante|gr[áa]vida|infantil|kids|crian[çc]a|enxoval/i,
    nomeNaLista: /mam[ãa]e|mamy|m[ãa]ezinha|beb[êe]|baby|fralda|matern|gestante|gr[áa]vida|infantil|kids|crian[çc]a|enxoval/i,
    logo: "2r-mamae-bebe-640.jpg",
    marca: "Achadinhos 2R",
    chave: "fontesNaGrade",
  },
  masculino: {
    id: "masculino",
    nome: "Estilo Masculino",
    papelDestino: "men",
    papelFonte: "mensource",
    // só entra na lista; vira fonte quando o Arthur escolhe (Arthur, 10/dez: as fontes são as que ele listou)
    nomeNaLista: /homem|masculin|rel[óo]gio|perfume|wrist|vitrine/i,
    logo: "2r-clube-ofertas-masc-640.jpg",
    // Arthur, 10/dez: o grupo virou "2R Clube de Ofertas · Estilo Masculino" (nada de "achadinhos")
    marca: "2R Clube de Ofertas",
    chave: "fontesNaGrade:masculino",
    agenteFoto: true,
    detalhesDaFonte: true,
    fotoCheia: true,
    // Arthur, 10/dez: "nada a ver postar sapato social" (tênis continua)
    nunca: { titulo: /sapato social|\boxford\b|mocassim|loafer|\bderby\b|sapat[êe]nis social|\bscarpin\b|sapato (masculino )?(em |de )?couro/i, motivo: "Sapato social não vai ao grupo" },
  },
};

export const LISTA_NICHOS_FONTE = Object.values(NICHOS_FONTE);
export const ehNichoFonte = (x: unknown): x is NichoFonteId => typeof x === "string" && x in NICHOS_FONTE;
export const nichoFonte = (x: unknown): NichoFonte => NICHOS_FONTE[ehNichoFonte(x) ? x : "bebe"];

/** Nosso grupo do nicho (o primeiro com o papel de destino). */
export function grupoDoNicho(n: NichoFonte): { jid: string; name: string } | null {
  return (db().prepare("SELECT jid, name FROM groups WHERE role = ? ORDER BY name LIMIT 1").get(n.papelDestino) as { jid: string; name: string } | undefined) || null;
}

/** Nicho de um grupo nosso (destino) ou de um grupo fonte, pelo papel. */
export function nichoDoPapel(role: string | null | undefined): NichoFonte | null {
  return LISTA_NICHOS_FONTE.find((n) => n.papelDestino === role || n.papelFonte === role) || null;
}

const logos = new Map<string, Buffer | null>();
/** Logo do nicho para a marca d'água da foto (lida uma vez). */
/** Nicho do grupo (pelo papel dele em groups); grupo de fora dos nichos conta como Mamãe & Bebê. */
export function nichoDoGrupo(jid: string): NichoFonteId {
  const r = db().prepare("SELECT role FROM groups WHERE jid = ?").get(jid) as { role: string | null } | undefined;
  return nichoDoPapel(r?.role)?.id || "bebe";
}

export function logoDoNicho(n: NichoFonte): Buffer | null {
  if (!logos.has(n.logo)) {
    try {
      logos.set(n.logo, fs.readFileSync(path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "brand", n.logo)));
    } catch {
      logos.set(n.logo, null);
    }
  }
  return logos.get(n.logo) ?? null;
}

/**
 * Regras por fonte, acima do agente do nicho (Arthur, 10/dez):
 * - tema: só o tema da fonte passa (Vitrine: tênis, smartwatch e óculos masculinos); o resto do julgamento continua
 *   com o agente;
 * - livre: Clube do Homem e Radar do Homem postam tudo, menos suplemento (e o que claramente não é moda), item feminino
 *   e repetido.
 */
const FONTES_COM_REGRA: { grupo: RegExp; modo: "tema" | "livre"; titulo?: RegExp; tema?: string }[] = [
  // Arthur, 10/dez: "vamos pegar do grupo vitrine... tênis masculino... pode pegar smart watch e óculos masculino também"
  // (o Vitrine posta de tudo; só esses três temas passam, e só masculino ou unissex)
  {
    grupo: /\bvitrine\b/i,
    modo: "tema",
    titulo: /t[êe]nis|smart ?watch|rel[óo]gio inteligente|smart ?band|[óo]culos/i,
    tema: "tênis, smartwatch e óculos masculinos",
  },
  // Arthur, 10/dez: "considerar tudo que vem da RP Promos, menos alguma coisa escrito feminino ou que seja perfume feminino"
  { grupo: /\brp promos\b/i, modo: "livre" },
  // Arthur, 10/dez: "tudo que vier nesses dois grupos, o clube do homem e o radar do homem, pode postar, desde que não
  // seja suplementação e repetido" (feminino continua fora)
  { grupo: /clube do homem/i, modo: "livre" },
  { grupo: /radar do homem/i, modo: "livre" },
];

/** A oferta veio de uma fonte livre (posta tudo de moda masculina, com qualquer desconto). */
export const deFonteLivre = (fontes: { grupo: string }[]) => fontes.some((f) => FONTES_COM_REGRA.some((r) => r.modo === "livre" && r.grupo.test(f.grupo)));

/** O que claramente não é moda: suplemento (inclusive em cápsula, "Testo Essencial com feno grego"), eletrônico, casa. */
const NAO_MODA =
  /suplement|c[áa]psula|whey|creatina|prote[íi]na|vitamina|col[áa]geno|pr[ée].?treino|termog[êe]nic|emagrec|bcaa|glutamina|multivitam|polivitam|[ôo]mega ?3|testo|testosteron|feno.?grego|tribulus|maca peruana|\bzma\b|arginina|hipercal[óo]ric|cafe[íi]na|melatonina|\bgummy|\bfone\b|headset|celular|smartphone|notebook|tablet|carregador|capinha|furadeira|parafusadeira|ferramenta|pneu|caiaque|panela|air ?fryer|cafeteira|liquidificador|fralda|cupons? (v[áa]lidos|mercado livre)/i;

/** Feminino ou infantil (barrado nas fontes livres, a não ser que o título diga unissex). */
const NAO_MASCULINO = /feminin[oa]|\bmulher(es)?\b|\bpara ela\b|\bwoman\b|\bwomen\b|\bfemme\b|\bpour femme\b|\bher\b|infantil|crian[çc]a|beb[êe]|menina|\bkids?\b/i;

export type DecisaoFonte = { por: "agente" } | { por: "fonte"; ok: boolean; motivo: string };

/** Quem decide se a oferta é do nicho: a regra da fonte ou o agente. */
export function decisaoDaFonte(
  fontes: { grupo: string }[],
  titulo: string,
  /** o que o agente do nicho disse (pega o perfume feminino que não diz "feminino" no título, ex.: Lattafa Yara) */
  agente?: { ok: boolean; motivo: string } | null,
): DecisaoFonte {
  if (!fontes.length) return { por: "agente" };
  const regra = (g: string) => FONTES_COM_REGRA.find((r) => r.grupo.test(g));
  const regras = fontes.map((f) => regra(f.grupo));
  if (regras.some((r) => r?.modo === "livre")) {
    if (NAO_MODA.test(titulo)) return { por: "fonte", ok: false, motivo: "Suplemento ou fora da moda" };
    // Arthur, 10/dez: "se vier perfume feminino no RP Promos, aí não posta... tem que ser coisa masculina" (unissex entra)
    // "Feminino e Masculino" no título é unissex (Arthur, 10/dez: tênis casual do Radar do Homem)
    if (NAO_MASCULINO.test(titulo) && !/unissex|unisex|masculin/i.test(titulo)) return { por: "fonte", ok: false, motivo: "Não é masculino" };
    // o agente do nicho também pega o que o título não entrega (perfume feminino sem "feminino", suplemento sem "suplemento")
    if (agente && !agente.ok && /feminin|mulher|infantil|crian/i.test(agente.motivo)) return { por: "fonte", ok: false, motivo: "Não é masculino" };
    if (agente && !agente.ok && /suplement|c[áa]psula|vitamin|prote[íi]n/i.test(agente.motivo)) return { por: "fonte", ok: false, motivo: "Suplemento ou fora da moda" };
    return { por: "fonte", ok: true, motivo: "Fonte que posta tudo de moda masculina" };
  }
  const tema = regras.every((r) => r?.modo === "tema") ? regras[0]! : null;
  if (tema) {
    // título curto sem a palavra ("Versace Eau Fraîche 200ml"): vale também o que o agente do nicho disse do produto
    if (!tema.titulo!.test(titulo) && !(agente?.ok && tema.titulo!.test(agente.motivo))) return { por: "fonte", ok: false, motivo: `Dessa fonte só vai ${tema.tema}` };
    if (NAO_MASCULINO.test(titulo) && !/unissex|unisex|masculin/i.test(titulo)) return { por: "fonte", ok: false, motivo: "Não é masculino" };
  }
  return { por: "agente" };
}
