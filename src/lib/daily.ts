/**
 * Mensagens do dia nos nossos grupos (Arthur, 05/dez):
 * - bom dia: abre o dia e avisa que as promoções vão começar;
 * - chamadas durante o dia: "tá atrás de algum produto? chama no privado" (captura de leads);
 * - boa noite: fecha os posts do dia ("amanhã tem mais").
 * Cada grupo tem as suas, com texto e horário editáveis no painel (/mensagens).
 * O bom dia e o boa noite também marcam o horário do grupo: fora deles a fila não posta naquele grupo.
 */
import { db, log } from "./db.ts";
import { getSettings, getState, setState } from "./settings.ts";
import { Evolution } from "./evolution.ts";
import { renderTemplate } from "./parser.ts";
import { LISTA_NICHOS_FONTE } from "./nichosfonte.ts";

export type DailyKind = "morning" | "lead" | "night";
/** mentionAll: marca todo mundo (notifica no celular). Arthur (05/dez): só as chamadas para o privado notificam;
 * bom dia, boa noite e posts de produto vão sem marcar ninguém, para ninguém sair do grupo por spam. */
export type DailyMessage = { id: string; kind: DailyKind; time: string; text: string; enabled: boolean; mentionAll?: boolean };
export type DailyConfig = { privateNumber: string; groups: Record<string, DailyMessage[]> };

const STATE_KEY = "dailyMessages";
/** Nossos grupos: o grupo de cada nicho das fontes (Mamãe & Bebê e Acessórios Masculinos). */
export const OUR_ROLES = LISTA_NICHOS_FONTE.map((n) => n.papelDestino);

export const KIND_LABEL: Record<DailyKind, string> = { morning: "Bom dia", lead: "Chamada para o privado", night: "Boa noite" };

/** Textos padrão por nicho. {privado} vira o link do nosso WhatsApp (linha some se não tiver número). */
export function defaultMessages(role: string): DailyMessage[] {
  // Arthur, 10/dez: no grupo masculino o tom é neutro e direto, sem fofura
  if (role === "men")
    return [
      {
        id: "morning",
        kind: "morning",
        time: "07:30",
        enabled: true,
        text: `*Bom dia!*\n\nAs ofertas do dia já começaram: relógios, perfumes, roupas, tênis e acessórios, com preço DE e POR de verdade.\n\nAs melhores acabam rápido.`,
      },
      {
        id: "lead1",
        kind: "lead",
        time: "11:00",
        enabled: true,
        text: `*Procurando algum produto específico?*\n\nManda no privado o que você quer e a gente acha o melhor preço.\n{privado}`,
      },
      {
        id: "lead2",
        kind: "lead",
        time: "16:00",
        enabled: true,
        text: `*Procurando algum produto específico?*\n\nManda no privado o que você quer e a gente acha o melhor preço.\n{privado}`,
      },
      {
        id: "night",
        kind: "night",
        time: "23:00",
        enabled: true,
        text: `*Boa noite!*\n\nPor hoje é só. Amanhã tem mais ofertas.`,
      },
    ];
  if (role === "baby")
    return [
      {
        id: "morning",
        kind: "morning",
        time: "07:30",
        enabled: true,
        text: `☀️ *Bom dia, mamães!*\n\nComo vocês e os pequenos acordaram hoje? Espero que a noite tenha sido tranquilinha.\n\nA partir de agora começam as *promoções do dia*: fraldinhas, lencinhos, cuidados com o bebê, brinquedos e muito mais, tudo com preço de mãe pra mãe.\n\nFica de olho, que as melhores acabam rápido! 💕`,
      },
      {
        id: "lead1",
        kind: "lead",
        time: "11:00",
        enabled: true,
        text: `👶 *Mamãe, tá procurando alguma coisinha pro seu bebê?*\n\nFralda de alguma marca, carrinho, cadeirinha, mamadeira, roupinha…\n\nChama a gente no privado e conta o que você precisa. A gente procura a melhor promoção pra você com todo carinho! 💕\n{privado}`,
      },
      {
        id: "lead2",
        kind: "lead",
        time: "16:00",
        enabled: true,
        text: `🌷 *Oi, mamães! Passando pra lembrar*\n\nSe tem algum produtinho que vocês estão esperando baixar, manda pra gente no privado.\n\nA gente fica de olho e te avisa assim que aparecer com preço bom! 🥰\n{privado}`,
      },
      {
        id: "night",
        kind: "night",
        time: "22:00",
        enabled: true,
        text: `🌙 *Boa noite, mamães!*\n\nPor hoje é só. Esperamos que tenham gostado das promoções e garantido umas coisinhas lindas pros pequenos.\n\nAmanhã tem mais, com produtos diferentes e preços ainda melhores.\n\nDescansem bastante, um cheirinho nos bebês e até amanhã! 💕`,
      },
    ];
  return [
    {
      id: "morning",
      kind: "morning",
      time: "07:30",
      enabled: true,
      text: `☀️ *Bom dia, pessoal!* Tudo certo com vocês?\n\nA partir de agora a gente começa a mandar as promoções do dia. Fiquem de olho que as melhores acabam rápido! 🔥`,
    },
    {
      id: "lead1",
      kind: "lead",
      time: "11:00",
      enabled: true,
      text: `🔎 *Tá atrás de algum produto ou promoção específica?*\n\nChama a gente no privado e manda o que você procura. A gente caça o melhor preço pra você! 💬\n{privado}`,
    },
    {
      id: "lead2",
      kind: "lead",
      time: "16:00",
      enabled: true,
      text: `💬 *Quer uma promoção de algo específico?*\n\nManda no nosso privado o produto que você quer e a gente te avisa quando baixar. 📉\n{privado}`,
    },
    {
      id: "night",
      kind: "night",
      time: "22:00",
      enabled: true,
      text: `🌙 *Boa noite, pessoal!*\n\nPor hoje é só. Esperamos que tenham gostado das promoções! Amanhã tem mais, com produtos diferentes. 💤`,
    },
  ];
}

/** Padrão: chamada para o privado marca todo mundo; bom dia e boa noite, não. */
export const mentionAll = (m: DailyMessage) => (typeof m.mentionAll === "boolean" ? m.mentionAll : m.kind === "lead");

export function ourGroups() {
  return db()
    .prepare(`SELECT jid, name, role FROM groups WHERE role IN (${OUR_ROLES.map(() => "?").join(",")}) ORDER BY name`)
    .all(...OUR_ROLES) as { jid: string; name: string; role: string }[];
}

export function getDaily(): DailyConfig {
  let saved: Partial<DailyConfig> = {};
  try {
    saved = JSON.parse(getState(STATE_KEY) || "{}");
  } catch {
    /* padrão */
  }
  const groups: Record<string, DailyMessage[]> = {};
  for (const g of ourGroups()) groups[g.jid] = (saved.groups?.[g.jid] || defaultMessages(g.role)).map((m) => ({ ...m, mentionAll: mentionAll(m) }));
  // sem número salvo: usa o do WhatsApp conectado no painel
  return { privateNumber: saved.privateNumber || getState("ownerNumber") || "", groups };
}

/** Guarda o número do WhatsApp conectado (Evolution) para o link {privado}. */
export async function refreshOwnerNumber() {
  if (Date.now() - Number(getState("ownerNumberAt") || 0) < 6 * 3600e3 && getState("ownerNumber")) return;
  try {
    const jid = await new Evolution(getSettings()).ownerJid();
    const num = jid.split("@")[0].replace(/\D/g, "");
    if (num) setState("ownerNumber", num);
    setState("ownerNumberAt", String(Date.now()));
  } catch {
    /* sem conexão agora */
  }
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function saveDaily(cfg: DailyConfig) {
  const clean: DailyConfig = { privateNumber: String(cfg.privateNumber || "").replace(/\D/g, ""), groups: {} };
  for (const [jid, list] of Object.entries(cfg.groups || {})) {
    clean.groups[jid] = (list || [])
      .filter((m) => m && HHMM.test(m.time) && ["morning", "lead", "night"].includes(m.kind))
      .map((m) => ({
        id: String(m.id || crypto.randomUUID().slice(0, 8)),
        kind: m.kind,
        time: m.time,
        text: String(m.text || ""),
        enabled: Boolean(m.enabled),
        mentionAll: mentionAll(m),
      }));
  }
  setState(STATE_KEY, JSON.stringify(clean));
  return getDaily();
}

/** Texto final: troca {privado} pelo link wa.me (linha some se não houver número). */
export function renderDaily(text: string, cfg: DailyConfig = getDaily()) {
  const privado = cfg.privateNumber ? `👉 wa.me/${cfg.privateNumber}` : "";
  return renderTemplate(text, { privado } as never);
}

const nowTz = (tz: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
const todayTz = (tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());

/**
 * O grupo está aberto para posts? Entre o bom dia e o boa noite ligados.
 * Sem bom dia/boa noite configurados, vale só a janela geral do painel.
 */
export function groupOpen(jid: string, cfg: DailyConfig = getDaily()): boolean {
  const list = (cfg.groups[jid] || []).filter((m) => m.enabled);
  const tz = getSettings().timezone || "America/Sao_Paulo";
  const now = nowTz(tz);
  const morning = list.find((m) => m.kind === "morning")?.time;
  const night = list.find((m) => m.kind === "night")?.time;
  if (morning && now < morning) return false;
  if (night && now >= night) return false;
  return true;
}

export async function sendDaily(jid: string, m: DailyMessage, cfg: DailyConfig = getDaily()) {
  const text = renderDaily(m.text, cfg);
  if (!text.trim()) throw new Error("mensagem vazia");
  await new Evolution(getSettings()).sendText(jid, text, { mentionAll: mentionAll(m) });
}

/** Roda a cada 15s com o worker: manda as mensagens que chegaram na hora (até 30 min de atraso), uma vez por dia. */
export async function dailyTick(): Promise<string> {
  const g = globalThis as typeof globalThis & { __dailyBusy?: boolean };
  if (g.__dailyBusy) return "ocupado";
  g.__dailyBusy = true;
  try {
    await refreshOwnerNumber();
    const cfg = getDaily();
    const tz = getSettings().timezone || "America/Sao_Paulo";
    const now = nowTz(tz);
    const today = todayTz(tz);
    const [h, mi] = now.split(":").map(Number);
    const late = (t: string) => {
      const [th, tm] = t.split(":").map(Number);
      return h * 60 + mi - (th * 60 + tm);
    };
    for (const grp of ourGroups()) {
      for (const m of cfg.groups[grp.jid] || []) {
        if (!m.enabled) continue;
        const d = late(m.time);
        if (d < 0 || d > 30) continue;
        const key = `daily:${grp.jid}:${m.id}:${today}`;
        if (getState(key)) continue;
        setState(key, "1");
        try {
          await sendDaily(grp.jid, m, cfg);
          log("info", `Mensagem do dia (${KIND_LABEL[m.kind]} ${m.time}) enviada em ${grp.name}`);
        } catch (e) {
          log("warn", `Mensagem do dia em ${grp.name} falhou: ${(e as Error).message}`);
        }
      }
    }
    return "ok";
  } finally {
    g.__dailyBusy = false;
  }
}
