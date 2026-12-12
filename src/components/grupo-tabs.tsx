"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** Os grupos nossos, um por nicho (lib/nichosfonte), na ordem em que aparecem nas abas. */
export const GRUPOS = [
  { id: "masculino", label: "Estilo Masculino" },
] as const;
export type GrupoId = (typeof GRUPOS)[number]["id"];

/** Abas em pílula; ficam no canto direito do cabeçalho da página (regra do painel). */
export function Abas<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly { id: T; label: string; count?: number | null }[];
  className?: string;
}) {
  if (options.length < 2) return null; // um grupo só: sem abas
  return (
    <div role="tablist" className={cn("flex max-w-full shrink-0 overflow-x-auto rounded-full bg-card p-1", className)}>
      {options.map((o) => (
        <button
          key={o.id}
          role="tab"
          type="button"
          aria-selected={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold whitespace-nowrap transition-colors",
            value === o.id ? "bg-primary text-white" : "text-gray-600 hover:text-foreground",
          )}
        >
          {o.label}
          {o.count != null ? (
            <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", value === o.id ? "bg-white/20" : "bg-muted")}>{o.count}</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

/** Aba do grupo guardada na URL (?grupo=), para o link abrir no mesmo grupo. */
export function useGrupo(): [GrupoId, (g: GrupoId) => void] {
  const [g, setG] = React.useState<GrupoId>("masculino");
  React.useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("grupo");
    if (q === "masculino") setG(q);
  }, []);
  const set = React.useCallback((v: GrupoId) => {
    setG(v);
    const u = new URL(window.location.href);
    u.searchParams.set("grupo", v);
    window.history.replaceState(null, "", u);
  }, []);
  return [g, set];
}
