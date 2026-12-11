import { db, log } from "./db.ts";
import { getSettings, getState, setState } from "./settings.ts";
import { BEBE_ATIVO } from "./ativos.ts";

/**
 * Coletas paradas (Arthur, 08/dez): o sininho do painel e um aviso no celular/navegador (Web Push)
 * quando qualquer coleta trava, cai em verificação do ML ou fica sem rodar. Roda no servidor a cada 5 min,
 * então avisa mesmo com o painel fechado. Só manda push quando o problema aparece e quando volta ao normal.
 */
export type Alerta = { chave: string; titulo: string; motivo: string };

function horaLocal(): number {
  const tz = getSettings().timezone || "America/Sao_Paulo";
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: tz }).format(new Date()));
}

const idadeH = (sqliteUtc: string | null | undefined) => (sqliteUtc ? (Date.now() - Date.parse(sqliteUtc.replace(" ", "T") + (sqliteUtc.endsWith("Z") ? "" : "Z"))) / 3600e3 : 99);

/** Estado do robô de detalhes (página do produto), que o app da VPS manda em /api/detalhes. */
export function setRoboDetalhes(estado: string, detalhe: string) {
  setState("detalhesRobo", JSON.stringify({ estado, detalhe, at: new Date().toISOString() }));
}

export async function alertasAtivos(): Promise<Alerta[]> {
  const out: Alerta[] = [];
  const h = horaLocal();
  // 1) Ofertas do dia (robô da VPS); só com o Mamãe & Bebê ligado
  if (BEBE_ATIVO) try {
    const { saudeRobo } = await import("./ofertas.ts");
    const s = saudeRobo();
    if (s.motivo) out.push({ chave: "ofertas", titulo: "Robô de Ofertas parado", motivo: s.motivo });
  } catch {}
  // 2) Detalhes da página do produto (mesma VPS, por requisição)
  try {
    const r = JSON.parse(getState("detalhesRobo") || "null") as { estado: string; detalhe: string; at: string } | null;
    if (r && (r.estado === "captcha" || r.estado === "sem_login") && Date.now() - Date.parse(r.at) < 4 * 3600e3)
      out.push({ chave: "detalhes", titulo: "Leitura da página do produto parada", motivo: r.detalhe || "O ML pediu verificação na página do produto" });
  } catch {}
  // 3) Mais vendidos (Railway, API do ML): lista de Bebês sem coleta ok além do intervalo dela (+1h30), dentro da janela
  try {
    const { MV, mvLigado, mvPausa } = await import("./maisvendidos.ts");
    if (BEBE_ATIVO && mvLigado() && h >= 7 && h <= 22) {
      const p = mvPausa();
      const last = db().prepare("SELECT at FROM mv_runs WHERE cat = 'MLB1384' AND kind = 'lista' AND status = 'ok' ORDER BY id DESC LIMIT 1").get() as { at: string } | undefined;
      if (p) out.push({ chave: "mv", titulo: "Mais vendidos pausados", motivo: p.motivo });
      else if (idadeH(last?.at) > MV.intervaloListaH + 1.5) {
        const erro = db().prepare("SELECT erro FROM mv_runs WHERE cat = 'MLB1384' AND kind = 'lista' ORDER BY id DESC LIMIT 1").get() as { erro: string | null } | undefined;
        out.push({ chave: "mv", titulo: "Mais vendidos sem coletar", motivo: `Sem coleta ok há mais de ${MV.intervaloListaH + 1.5}h${erro?.erro ? `: ${erro.erro.slice(0, 120)}` : ""}` });
      }
    }
  } catch {}
  // 4) Saldo dos serviços pagos (Claude, Meta Ads, ElevenLabs, Apify) abaixo do limite de alerta
  try {
    const { alertasDeSaldo } = await import("./saldos.ts");
    out.push(...(await alertasDeSaldo()));
  } catch {}
  return out;
}

/** Confere e avisa no celular só quando muda (apareceu um problema novo ou voltou ao normal). */
export async function checarAlertas() {
  const agora = await alertasAtivos();
  const antes = JSON.parse(getState("alertasAtivos") || "{}") as Record<string, string>;
  const novo: Record<string, string> = {};
  const { sendPush } = await import("./push.ts");
  for (const a of agora) {
    // saldo: o valor muda a cada gasto; só avisa de novo se mudar o tipo (acabando → sem crédito)
    const marca = a.chave.startsWith("saldo-") ? a.titulo : a.motivo;
    novo[a.chave] = marca;
    if (antes[a.chave] !== marca) {
      log("error", `${a.titulo}: ${a.motivo}`);
      const saldo = a.chave.startsWith("saldo-");
      await sendPush({ title: `${saldo ? "💳" : "⚠️"} ${a.titulo}`, body: a.motivo, url: saldo ? "/custos" : "/", tag: `coleta-${a.chave}` });
    }
  }
  for (const k of Object.keys(antes)) {
    if (!novo[k]) {
      if (k.startsWith("saldo-")) {
        const nome = { "saldo-claude": "Claude", "saldo-meta": "Meta Ads", "saldo-eleven": "ElevenLabs", "saldo-apify": "Apify" }[k] || k;
        log("info", `Saldo do ${nome} normalizado`);
        await sendPush({ title: `✅ Saldo do ${nome} ok`, body: "Saldo acima do limite de alerta de novo.", url: "/custos", tag: `coleta-${k}` });
        continue;
      }
      log("info", `Coleta voltou ao normal (${k})`);
      await sendPush({ title: "✅ Coleta voltou a funcionar", body: { ofertas: "Ofertas do dia", detalhes: "Página do produto", mv: "Mais vendidos" }[k] || k, url: "/", tag: `coleta-${k}` });
    }
  }
  setState("alertasAtivos", JSON.stringify(novo));
  return agora;
}

export function startAlertas() {
  const g = globalThis as { __alertasTimer?: NodeJS.Timeout };
  if (g.__alertasTimer) return;
  const tick = () => checarAlertas().catch((e) => log("warn", `Alertas: ${(e as Error).message}`));
  setTimeout(tick, 2 * 60e3);
  g.__alertasTimer = setInterval(tick, 5 * 60e3);
}
