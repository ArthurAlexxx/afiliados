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
 * Regras por fonte (Arthur, 10/dez). Quem decide se o produto é do nicho é sempre o agente do nicho (lib/nichofiltro:
 * no masculino, só relógios, perfumes e tênis); a fonte só:
 * - tema: estreita ainda mais (o Vitrine posta de tudo; dele só vão tênis e relógios/smartwatches);
 * - livre: aceita qualquer desconto com DE e POR (RP Promos, Clube do Homem e Radar do Homem: "tudo que vier pode postar").
 */
const FONTES_COM_REGRA: { grupo: RegExp; modo: "tema" | "livre"; titulo?: RegExp; tema?: string }[] = [
  // Arthur, 10/dez: "vamos pegar do grupo vitrine... tênis masculino... pode pegar smart watch" (óculos saiu do grupo em 11/dez)
  { grupo: /\bvitrine\b/i, modo: "tema", titulo: /t[êe]nis|smart ?watch|rel[óo]gio|smart ?band/i, tema: "tênis e relógios" },
  { grupo: /\brp promos\b/i, modo: "livre" },
  { grupo: /clube do homem/i, modo: "livre" },
  { grupo: /radar do homem/i, modo: "livre" },
];

/** A oferta veio de uma fonte livre (vale qualquer desconto com DE e POR). */
export const deFonteLivre = (fontes: { grupo: string }[]) => fontes.some((f) => FONTES_COM_REGRA.some((r) => r.modo === "livre" && r.grupo.test(f.grupo)));

/**
 * Por que a fonte barra a oferta (null = a fonte não barra; o agente do nicho decide). Só barra quando todas as fontes
 * que mandaram a oferta são de tema e o produto não é do tema.
 */
export function barradoPelaFonte(
  fontes: { grupo: string }[],
  titulo: string,
  /** o que o agente disse do produto: título curto sem a palavra ("Versace Eau Fraîche 200ml") */
  agente?: { ok: boolean; motivo: string } | null,
): string | null {
  if (!fontes.length) return null;
  const regras = fontes.map((f) => FONTES_COM_REGRA.find((r) => r.grupo.test(f.grupo)));
  if (!regras.every((r) => r?.modo === "tema")) return null;
  const tema = regras[0]!;
  if (tema.titulo!.test(titulo) || (agente?.ok && tema.titulo!.test(agente.motivo))) return null;
  return `Dessa fonte só vão ${tema.tema}`;
}
