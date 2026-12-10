"use client";
import * as React from "react";
import { toast } from "sonner";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Falhas passageiras: o servidor da Railway reiniciando numa publicação nova. */
const TRANSIENT = new Set([500, 502, 503, 504]);

export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  // só leituras são repetidas sozinhas; envio (POST/PUT…) nunca, para não mandar duas vezes
  const safe = !init?.method || init.method.toUpperCase() === "GET";
  const tries = safe ? 4 : 1;
  for (let i = 0; ; i++) {
    let res: Response;
    try {
      res = await fetch(url, {
        ...init,
        headers: { "content-type": "application/json", ...(init?.headers || {}) },
        body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
      });
    } catch {
      if (i + 1 < tries) {
        await sleep(1500 * (i + 1));
        continue;
      }
      throw new Error("Sem conexão com o servidor. Tentando de novo em instantes.");
    }
    if (TRANSIENT.has(res.status) && i + 1 < tries) {
      await sleep(1500 * (i + 1));
      continue;
    }
    const j = await res.json().catch(() => ({}));
    if (res.status === 401 && typeof window !== "undefined") window.location.href = "/login";
    if (!res.ok || (j && j.ok === false)) throw new Error(j?.error || (TRANSIENT.has(res.status) ? "O servidor está reiniciando. Tente de novo em alguns segundos." : `Erro ${res.status}`));
    return j as T;
  }
}

export function useApi<T>(url: string | null, refreshMs?: number) {
  const [data, setData] = React.useState<T | null>(null);
  const [loading, setLoading] = React.useState(true);
  // a URL mudou (aba, filtro) enquanto uma resposta antiga ainda vinha: a antiga não sobrescreve a nova
  const atual = React.useRef(url);
  atual.current = url;
  const load = React.useCallback(async () => {
    if (!url) return;
    try {
      const r = await api<T>(url);
      if (atual.current === url) setData(r);
    } catch (e) {
      // um aviso só, mesmo com a tela atualizando sozinha
      toast.error((e as Error).message, { id: "api-erro" });
    } finally {
      setLoading(false);
    }
  }, [url]);
  React.useEffect(() => {
    load();
    if (!refreshMs) return;
    const t = setInterval(load, refreshMs);
    return () => clearInterval(t);
  }, [load, refreshMs]);
  return { data, loading, reload: load, setData };
}

export function timeAgo(sqlDate: string | null) {
  if (!sqlDate) return "";
  const d = new Date(sqlDate.replace(" ", "T") + "Z");
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function clockOf(sqlDate: string | null) {
  if (!sqlDate) return "";
  return new Date(sqlDate.replace(" ", "T") + "Z").toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
