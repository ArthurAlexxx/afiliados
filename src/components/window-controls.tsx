"use client";

import * as React from "react";
import { Minus, Square, Copy, X } from "lucide-react";
import { cn } from "@/lib/utils";

type App2r = {
  minimize: () => void;
  toggleMaximize: () => void;
  close: () => void;
  onMaximized?: (cb: (v: boolean) => void) => () => void;
};

/** Só existe dentro do app do Windows (desktop/preload.js). */
export function useApp2r() {
  const [app, setApp] = React.useState<App2r | null>(null);
  React.useEffect(() => {
    const a = (window as unknown as { app2r?: App2r }).app2r || null;
    if (a) document.documentElement.classList.add("app-desktop"); // garante os cantos mesmo se a classe do <head> se perder
    setApp(a);
  }, []);
  return app;
}

/**
 * Minimizar, maximizar e fechar do app do Windows, dentro do próprio painel (a janela não tem a barra do Windows).
 * No navegador não aparece nada.
 */
export function WindowControls({ className }: { className?: string }) {
  const app = useApp2r();
  const [max, setMax] = React.useState(false);
  React.useEffect(() => app?.onMaximized?.(setMax), [app]);
  if (!app) return null;
  const btn = "no-drag flex size-9 items-center justify-center rounded-full text-foreground/70 transition-colors hover:bg-muted hover:text-foreground";
  return (
    <div className={cn("no-drag flex items-center gap-0.5", className)}>
      <button onClick={() => app.minimize()} className={btn} aria-label="Minimizar" title="Minimizar">
        <Minus className="size-4" strokeWidth={2} />
      </button>
      <button onClick={() => app.toggleMaximize()} className={btn} aria-label={max ? "Restaurar" : "Maximizar"} title={max ? "Restaurar" : "Maximizar"}>
        {max ? <Copy className="size-3.5" strokeWidth={2} /> : <Square className="size-3.5" strokeWidth={2} />}
      </button>
      <button onClick={() => app.close()} className={cn(btn, "hover:bg-danger hover:text-white")} aria-label="Fechar" title="Fechar">
        <X className="size-4" strokeWidth={2} />
      </button>
    </div>
  );
}
