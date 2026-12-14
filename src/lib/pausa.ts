import { getState, setState } from "./settings";

/**
 * Interruptor global "Sistema pausado". Ligado: nada novo é capturado, postado, enviado ou agendado
 * (fila, relógios, stories, cupons, Instagram, Telegram, mineração). Nada é apagado e a conexão do WhatsApp segue de pé.
 * Liga por variável de ambiente (SISTEMA_PAUSADO=1) ou pelo banco (POST /api/pausa).
 */
export function sistemaPausado(): boolean {
  if (process.env.SISTEMA_PAUSADO === "1") return true;
  try {
    return getState("sistemaPausado") === "1";
  } catch {
    return false;
  }
}

export function pausarSistema(on: boolean) {
  setState("sistemaPausado", on ? "1" : "0");
}
