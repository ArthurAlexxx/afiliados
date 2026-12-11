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
import { masculinoTenisLigado } from "./nichofiltro.ts";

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
  /**
   * toda oferta do Mercado Livre que o agente do nicho aprova vai, de qualquer fonte e sem exigir desconto: com DE e POR
   * mostra os dois, sem DE sai só com o POR (sem: só com DE e POR e desconto de 10%+)
   */
  semDesconto?: boolean;
  /** fonte de um tema só: da oferta que só ela mandou, vai apenas o que o título disser (além do agente do nicho) */
  /** `soTenis`: fonte que só serve para tênis, sem papel enquanto a chave "Aceitar tênis" está desligada (o cadastro fica) */
  temas?: { grupo: RegExp; titulo: RegExp; tema: string; soTenis?: boolean }[];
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
    nomeNaLista: /homem|masculin|rel[óo]gio|perfume|vitrine|f[óo]rmula ideal|liso no estilo/i,
    logo: "2r-clube-ofertas-masc-640.jpg",
    // Arthur, 10/dez: o grupo virou "2R Clube de Ofertas · Estilo Masculino" (nada de "achadinhos")
    marca: "2R Clube de Ofertas",
    chave: "fontesNaGrade:masculino",
    agenteFoto: true,
    detalhesDaFonte: true,
    fotoCheia: true,
    // Arthur, 11/dez: "aceite relógios, aceite tênis, tudo meli... isso para todos os grupos que a gente já pega"
    semDesconto: true,
    // Arthur, 11/dez: "Fórmula Ideal Fit... lá eles postam bastante tênis. A gente quer tênis masculino, Mercado Livre"
    temas: [
      { grupo: /f[óo]rmula ideal/i, titulo: /\bt[êe]nis\b/i, tema: "tênis", soTenis: true },
      // Arthur, 11/dez: "Liso no Estilo, devemos pegar os tênis meli do grupo"
      { grupo: /liso no estilo/i, titulo: /\bt[êe]nis\b/i, tema: "tênis", soTenis: true },
      // Arthur, 11/dez: troca do Wrist Club pelo Além dos Relógios, "de lá só pegamos relógio" (sem pulseira, caixa/estojo, roupa)
      {
        grupo: /al[ée]m dos rel[óo]gios/i,
        titulo: /^(?!.*\b(pulseira|caixa|estojo|maleta|porta|movimentador|organizador|expositor|suporte|feminino)\b).*\brel[óo]gios?\b/i,
        tema: "relógio",
      },
    ],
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

/** Por que o tema da fonte barra a oferta (null = não barra): só quando todas as fontes que a mandaram são de tema e o título não é dele. */
export function foraDoTema(n: NichoFonte, fontes: { grupo: string }[], titulo: string): string | null {
  if (!n.temas?.length || !fontes.length) return null;
  const temas = fontes.map((f) => n.temas!.find((t) => t.grupo.test(f.grupo)));
  if (temas.some((t) => !t)) return null;
  if (temas.every((t) => t!.soTenis) && !masculinoTenisLigado()) return "Fonte só de tênis, parada por enquanto (o grupo é só perfume e relógio)";
  if (temas.some((t) => t!.titulo.test(titulo))) return null;
  return `Dessa fonte só vai ${temas[0]!.tema}`;
}
