import { sistemaPausado } from "./pausa";
import { db } from "./db.ts";
import { getSettings, type Settings } from "./settings.ts";

/**
 * O número leitor é o WhatsApp pessoal do Arthur (10/dez), ligado como aparelho vinculado: o painel só pode LER
 * por ele. Nada de enviar, apagar, marcar como lido, sair de grupo ou mexer em nome e foto. Só estas rotas passam.
 * Exceções pedidas pelo Arthur (10/dez): entrar pelo convite nos grupos de fonte e arquivar essas conversas.
 */
const ROTAS_DO_LEITOR =
  /^\/(instance\/(connectionState|connect|fetchInstances|create|logout)|webhook\/(set|find)|settings\/(set|find)|chat\/(findMessages|findChats|findContacts|getBase64FromMediaMessage|fetchProfilePictureUrl)|chat\/archiveChat|group\/(fetchAllGroups|findGroupInfos|inviteInfo|acceptInviteCode))\b/;

/** Ajustes do número leitor na Evolution: não marca nada como lido, não fica "online" e não recusa ligação. */
export const AJUSTES_LEITOR = { rejectCall: false, groupsIgnore: false, alwaysOnline: false, readMessages: false, readStatus: false, syncFullHistory: false };

/** Cliente mínimo da Evolution API v2. */
/** Rotas que enviam ou mudam algo no WhatsApp: ficam bloqueadas com o sistema pausado (leitura e conexão continuam). */
const ESCRITA_PAUSAVEL = /^\/(message\/send|group\/(create|update|leave)|chat\/(update|archive|markMessage|deleteMessage))/;

export class Evolution {
  constructor(
    private s: Pick<Settings, "evolutionUrl" | "evolutionApiKey" | "evolutionInstance">,
    /** só leitura (número leitor): qualquer rota fora de ROTAS_DO_LEITOR é recusada antes de sair daqui */
    private somenteLeitura = false,
  ) {}

  get configured() {
    return Boolean(this.s.evolutionUrl && this.s.evolutionApiKey && this.s.evolutionInstance);
  }

  private async call<T = unknown>(method: string, path: string, body?: unknown, timeoutMs = 60000): Promise<T> {
    if (!this.configured) throw new Error("Evolution API não configurada (URL, API key e instância).");
    if (ESCRITA_PAUSAVEL.test(path) && sistemaPausado()) throw new Error(`Sistema pausado: ${method} ${path.split("?")[0]} não enviado.`);
    if (this.somenteLeitura && !ROTAS_DO_LEITOR.test(path)) throw new Error(`O número leitor só lê: ${method} ${path.split("?")[0]} bloqueado.`);
    const base = this.s.evolutionUrl.replace(/\/+$/, "");
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { apikey: this.s.evolutionApiKey, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    let json: unknown = text;
    try {
      json = JSON.parse(text);
    } catch {
      /* resposta não-JSON */
    }
    if (!res.ok) {
      throw new Error(`Evolution ${method} ${path} → ${res.status}: ${text.slice(0, 300)}`);
    }
    return json as T;
  }

  /** Sai do grupo no WhatsApp (Arthur pediu, 17/nov). */
  leaveGroup(jid: string) {
    return this.call("DELETE", `/group/leaveGroup/${this.inst}?groupJid=${encodeURIComponent(jid)}`);
  }

  /** Dados do grupo (nome, descrição, participantes, só admins falam). */
  groupInfo(jid: string) {
    return this.call<Record<string, unknown> & { subject?: string; desc?: string; announce?: boolean; participants?: { id: string; phoneNumber?: string; jid?: string; admin?: string | null }[] }>(
      "GET",
      `/group/findGroupInfos/${this.inst}?groupJid=${encodeURIComponent(jid)}`,
    );
  }

  /** Perfil do próprio WhatsApp (nome e foto de perfil). */
  async profile(): Promise<{ jid: string; name: string | null; pic: string | null }> {
    const r = await this.call<unknown>("GET", `/instance/fetchInstances?instanceName=${this.inst}`);
    const row = (Array.isArray(r) ? r[0] : r) as { ownerJid?: string; profileName?: string; profilePicUrl?: string; instance?: { owner?: string; profileName?: string; profilePictureUrl?: string } } | undefined;
    return {
      jid: row?.ownerJid || row?.instance?.owner || "",
      name: row?.profileName || row?.instance?.profileName || null,
      pic: row?.profilePicUrl || row?.instance?.profilePictureUrl || null,
    };
  }

  /** Número do próprio bot (dono da instância). */
  async ownerJid(): Promise<string> {
    const r = await this.call<unknown>("GET", `/instance/fetchInstances?instanceName=${this.inst}`);
    const row = (Array.isArray(r) ? r[0] : r) as { ownerJid?: string; instance?: { owner?: string } } | undefined;
    return row?.ownerJid || row?.instance?.owner || "";
  }

  createGroup(subject: string, participants: string[], description?: string) {
    return this.call<{ id?: string; groupJid?: string } & Record<string, unknown>>("POST", `/group/create/${this.inst}`, { subject, description, participants });
  }

  updateParticipants(jid: string, action: "add" | "promote" | "remove" | "demote", participants: string[]) {
    return this.call("POST", `/group/updateParticipant/${this.inst}?groupJid=${encodeURIComponent(jid)}`, { action, participants });
  }

  /** announcement = só admins mandam mensagem; locked = só admins mudam os dados do grupo. */
  updateGroupSetting(jid: string, action: "announcement" | "not_announcement" | "locked" | "unlocked") {
    return this.call("POST", `/group/updateSetting/${this.inst}?groupJid=${encodeURIComponent(jid)}`, { action });
  }

  updateGroupPicture(jid: string, image: string) {
    return this.call("POST", `/group/updateGroupPicture/${this.inst}?groupJid=${encodeURIComponent(jid)}`, { image });
  }

  /** Foto do perfil do nosso número (URL ou base64). */
  updateProfilePicture(picture: string) {
    return this.call("POST", `/chat/updateProfilePicture/${this.inst}`, { picture });
  }

  /** Nome do grupo. */
  updateGroupSubject(jid: string, subject: string) {
    return this.call("POST", `/group/updateGroupSubject/${this.inst}?groupJid=${encodeURIComponent(jid)}`, { subject });
  }

  /** Descrição do grupo. */
  updateGroupDescription(jid: string, description: string) {
    return this.call("POST", `/group/updateGroupDescription/${this.inst}?groupJid=${encodeURIComponent(jid)}`, { description });
  }

  /** Nome do perfil do nosso número. */
  updateProfileName(name: string) {
    return this.call("POST", `/chat/updateProfileName/${this.inst}`, { name });
  }

  /** Link de convite de um grupo nosso (o número precisa ser admin dele). */
  inviteCode(jid: string) {
    return this.call<{ inviteUrl?: string; inviteCode?: string } & Record<string, unknown>>("GET", `/group/inviteCode/${this.inst}?groupJid=${encodeURIComponent(jid)}`);
  }

  /** Nome e tamanho de um grupo pelo código do convite (sem entrar). */
  inviteInfo(code: string) {
    return this.call<{ id?: string; subject?: string; size?: number; desc?: string } & Record<string, unknown>>("GET", `/group/inviteInfo/${this.inst}?inviteCode=${encodeURIComponent(code)}`);
  }

  /**
   * Arquiva (ou desarquiva) a conversa no WhatsApp. O WhatsApp pede a última mensagem da conversa junto:
   * sem ela, a Evolution procura no que guardou (e falha se ainda não guardou nada daquele grupo).
   */
  archiveChat(jid: string, archive = true, lastMessage?: { key: { id: string; remoteJid: string; fromMe: boolean; participant?: string }; messageTimestamp?: number }) {
    return this.call("POST", `/chat/archiveChat/${this.inst}`, lastMessage ? { lastMessage, archive } : { chat: jid, archive });
  }

  /** Entra no grupo pelo convite. */
  acceptInvite(code: string) {
    return this.call<{ accepted?: boolean; groupJid?: string } & Record<string, unknown>>("GET", `/group/acceptInviteCode/${this.inst}?inviteCode=${encodeURIComponent(code)}`);
  }

  /** Nome da instância deste cliente na Evolution. */
  get instance() {
    return this.s.evolutionInstance;
  }

  private get inst() {
    return encodeURIComponent(this.s.evolutionInstance);
  }

  connectionState() {
    return this.call<{ instance?: { state?: string } }>("GET", `/instance/connectionState/${this.inst}`);
  }

  /** Gera QR code (base64) e, se informar o número, código de pareamento. */
  connect(number?: string) {
    const q = number ? `?number=${encodeURIComponent(number.replace(/\D/g, ""))}` : "";
    return this.call<{ base64?: string; code?: string; pairingCode?: string; count?: number; instance?: { state?: string } }>(
      "GET",
      `/instance/connect/${this.inst}${q}`,
    );
  }

  createInstance(number?: string) {
    return this.call<{ qrcode?: { base64?: string; code?: string; pairingCode?: string } }>("POST", "/instance/create", {
      instanceName: this.s.evolutionInstance,
      integration: "WHATSAPP-BAILEYS",
      qrcode: true,
      ...(number ? { number: number.replace(/\D/g, "") } : {}),
      groupsIgnore: false,
      ...(this.somenteLeitura ? AJUSTES_LEITOR : {}),
    });
  }

  findSettings() {
    return this.call<Partial<typeof AJUSTES_LEITOR>>("GET", `/settings/find/${this.inst}`);
  }

  setSettings(v: typeof AJUSTES_LEITOR) {
    return this.call("POST", `/settings/set/${this.inst}`, v);
  }

  logout() {
    return this.call("DELETE", `/instance/logout/${this.inst}`);
  }

  fetchAllGroups() {
    return this.call<{ id: string; subject: string; size?: number }[]>(
      "GET",
      `/group/fetchAllGroups/${this.inst}?getParticipants=false`,
      undefined,
      // número pessoal com muitos grupos: a primeira leitura depois de conectar demora
      180000,
    );
  }

  /** Mensagens guardadas pela Evolution para um chat (mais recentes primeiro). */
  async findMessages(remoteJid: string, limit = 50, page = 1) {
    const r = await this.call<unknown>("POST", `/chat/findMessages/${this.inst}`, {
      where: { key: { remoteJid } },
      limit,
      offset: limit,
      page,
    });
    const any = r as { messages?: { records?: unknown[] } | unknown[] };
    const list = Array.isArray(r) ? r : Array.isArray(any.messages) ? any.messages : any.messages?.records || [];
    return list as Record<string, unknown>[];
  }

  /** Mensagens de um grupo a partir de um horário (segundos), página a página. */
  async findMessagesSince(remoteJid: string, sinceSec: number, limit = 250, page = 1) {
    const r = await this.call<unknown>("POST", `/chat/findMessages/${this.inst}`, {
      where: { key: { remoteJid }, messageTimestamp: { gte: new Date(sinceSec * 1000).toISOString() } },
      limit,
      offset: limit,
      page,
    });
    const any = r as { messages?: { records?: unknown[]; pages?: number } | unknown[] };
    const list = Array.isArray(r) ? r : Array.isArray(any.messages) ? any.messages : any.messages?.records || [];
    const pages = !Array.isArray(any.messages) && any.messages?.pages ? any.messages.pages : 1;
    return { list: list as Record<string, unknown>[], pages };
  }

  /** Conversas do número (contatos e grupos), com a última mensagem quando a Evolution manda. */
  async findChats() {
    const r = await this.call<unknown>("POST", `/chat/findChats/${this.inst}`, {});
    return (Array.isArray(r) ? r : []) as Record<string, unknown>[];
  }

  /** Contatos que a Evolution conhece (pushName, foto e, para @lid, às vezes o número real). */
  async findContacts() {
    const r = await this.call<unknown>("POST", `/chat/findContacts/${this.inst}`, {});
    return (Array.isArray(r) ? r : []) as Record<string, unknown>[];
  }

  /** mentionAll: marca todo mundo do grupo (gera notificação até para quem silenciou). */
  /** Marca como lidas as mensagens recebidas (some o contador de não lidas no celular também). */
  markRead(jid: string, ids: string[]) {
    return this.call("POST", `/chat/markMessageAsRead/${this.inst}`, { readMessages: ids.map((id) => ({ remoteJid: jid, fromMe: false, id })) });
  }

  sendText(number: string, text: string, opts: { mentionAll?: boolean } = {}) {
    return this.call("POST", `/message/sendText/${this.inst}`, { number, text, linkPreview: true, ...(opts.mentionAll ? { mentionsEveryOne: true } : {}) });
  }

  sendImage(number: string, base64: string, mimetype: string, caption: string, opts: { mentionAll?: boolean } = {}) {
    return this.call("POST", `/message/sendMedia/${this.inst}`, {
      ...(opts.mentionAll ? { mentionsEveryOne: true } : {}),
      number,
      mediatype: "image",
      mimetype,
      caption,
      media: base64,
      fileName: `promo.${mimetype.split("/")[1] || "jpg"}`,
    });
  }

  /** Apaga para todos uma mensagem que nós mandamos. */
  deleteForEveryone(remoteJid: string, id: string) {
    return this.call("DELETE", `/chat/deleteMessageForEveryone/${this.inst}`, { id, remoteJid, fromMe: true });
  }

  getBase64FromMediaMessage(messageId: string) {
    return this.call<{ base64?: string; mimetype?: string }>("POST", `/chat/getBase64FromMediaMessage/${this.inst}`, {
      message: { key: { id: messageId } },
      convertToMp4: false,
    });
  }

  /** URL da foto de perfil de um contato ou grupo (jid). */
  async profilePictureUrl(jid: string): Promise<string | null> {
    const r = await this.call<{ profilePictureUrl?: string | null }>("POST", `/chat/fetchProfilePictureUrl/${this.inst}`, { number: jid });
    return r.profilePictureUrl || null;
  }

  /** Eventos que o painel recebe: mensagens (fila de posts) e entradas/saídas dos grupos (análise grupo x anúncios). */
  static readonly WEBHOOK_EVENTS = ["MESSAGES_UPSERT", "GROUP_PARTICIPANTS_UPDATE"];

  /** O leitor só manda mensagens (nada de entradas e saídas dos grupos pessoais do Arthur). */
  get webhookEvents() {
    return this.somenteLeitura ? ["MESSAGES_UPSERT"] : Evolution.WEBHOOK_EVENTS;
  }

  setWebhook(url: string) {
    return this.call("POST", `/webhook/set/${this.inst}`, {
      webhook: {
        enabled: true,
        url,
        webhookByEvents: false,
        webhookBase64: true,
        events: this.webhookEvents,
      },
    });
  }

  findWebhook() {
    return this.call<{ url?: string; enabled?: boolean; events?: string[] }>("GET", `/webhook/find/${this.inst}`);
  }
}

/**
 * Dois números (Arthur, 10/dez):
 * - principal: o número do Achadinhos 2R. Posta nos nossos grupos, atende o privado e é o dono dos grupos.
 * - leitor: número com perfil neutro que só entra nos grupos de fonte e lê as ofertas, para o principal
 *   não ser removido dos grupos dos concorrentes. Opcional: sem ele conectado, o principal lê tudo como antes.
 */
export type Papel = "principal" | "leitor";
export const PAPEIS: Papel[] = ["principal", "leitor"];

export function instanciaDe(papel: Papel, s: Settings = getSettings()) {
  return papel === "leitor" ? s.evolutionReaderInstance : s.evolutionInstance;
}

export function evoDe(papel: Papel, s: Settings = getSettings()) {
  return new Evolution({ ...s, evolutionInstance: instanciaDe(papel, s) }, papel === "leitor");
}

/** Papel de uma instância que mandou um evento (o webhook traz o nome dela). */
export function papelDaInstancia(instance: string | undefined, s: Settings = getSettings()): Papel {
  return instance && instance === s.evolutionReaderInstance && instance !== s.evolutionInstance ? "leitor" : "principal";
}

type GE = typeof globalThis & { __leitorEstado?: { at: number; open: boolean } };
const ge = globalThis as GE;

/** O leitor só conta quando está conectado (estado guardado por 1 min). */
export async function leitorConectado(s: Settings = getSettings()): Promise<boolean> {
  const c = ge.__leitorEstado;
  if (c && Date.now() - c.at < 60_000) return c.open;
  const st = await evoDe("leitor", s).connectionState().catch(() => null);
  const open = st?.instance?.state === "open";
  ge.__leitorEstado = { at: Date.now(), open };
  return open;
}

/** Esquece o estado guardado (depois de conectar ou desconectar o leitor). */
export function esquecerEstadoLeitor() {
  ge.__leitorEstado = undefined;
}

/** Instâncias que estão no grupo (preenchido ao sincronizar os grupos e ao entrar por convite). */
export function viaDoGrupo(jid: string): string[] {
  const r = db().prepare("SELECT via FROM groups WHERE jid = ?").get(jid) as { via: string } | undefined;
  return (r?.via || "").split(",").filter(Boolean);
}

/** O leitor está no grupo e conectado: ele é quem lê esse grupo. */
export async function leitorLeOGrupo(jid: string, s: Settings = getSettings()): Promise<boolean> {
  return viaDoGrupo(jid).includes(s.evolutionReaderInstance) && (await leitorConectado(s));
}

/** Cliente para ler um grupo (mensagens, fotos, dados): o leitor quando ele lê esse grupo, senão o principal. */
export async function evoDoGrupo(jid: string, s: Settings = getSettings()): Promise<Evolution> {
  return evoDe((await leitorLeOGrupo(jid, s)) ? "leitor" : "principal", s);
}

/**
 * Mídia de uma mensagem guardada pela Evolution. Só a instância que recebeu a mensagem consegue baixar:
 * tenta primeiro a indicada (ou a que lê o grupo) e depois a outra.
 */
export async function midiaDaMensagem(messageId: string, opts: { instance?: string; jid?: string } = {}, s: Settings = getSettings()) {
  const primeira = opts.instance ? papelDaInstancia(opts.instance, s) : opts.jid && (await leitorLeOGrupo(opts.jid, s)) ? "leitor" : "principal";
  const ordem: Papel[] = primeira === "leitor" ? ["leitor", "principal"] : ["principal", "leitor"];
  let erro: unknown = null;
  for (const p of ordem) {
    if (p === "leitor" && primeira !== "leitor" && !(await leitorConectado(s))) continue;
    try {
      const r = await evoDe(p, s).getBase64FromMediaMessage(messageId);
      if (r?.base64) return r;
    } catch (e) {
      erro = e;
    }
  }
  if (erro) throw erro;
  return { base64: undefined, mimetype: undefined } as { base64?: string; mimetype?: string };
}
