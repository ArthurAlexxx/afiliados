"use client";

import * as React from "react";
import { toast } from "sonner";
import { Download, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

/** Nome do arquivo a partir do título: "De bruços acordado?" → "de-brucos-acordado.mp4". */
export function videoFileName(title?: string | null) {
  const slug = (title || "video")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "video"}.mp4`;
}

const withDownload = (url: string, name: string) => `${url}${url.includes("?") ? "&" : "?"}download=${encodeURIComponent(name)}`;
/** Celular/tablet com menu de compartilhar de arquivos (iPhone: "Salvar vídeo" vai para a galeria). */
const canShareFiles = () =>
  typeof navigator !== "undefined" &&
  typeof navigator.canShare === "function" &&
  window.matchMedia("(pointer: coarse)").matches &&
  navigator.canShare({ files: [new File([], "v.mp4", { type: "video/mp4" })] });

/**
 * Baixar o vídeo (Arthur, 09/12). No celular abre o menu de compartilhar com o arquivo (no iPhone, "Salvar vídeo" põe na galeria);
 * no computador o arquivo baixa direto. O iPhone só deixa compartilhar logo depois do toque: se o download demorar,
 * o arquivo fica pronto e o botão pede mais um toque ("Salvar").
 */
export function DownloadButton({ url, title, variant = "link", label: text = "Baixar vídeo", className }: { url: string; title?: string | null; variant?: "icon" | "link"; label?: string; className?: string }) {
  const name = videoFileName(title);
  const [file, setFile] = React.useState<File | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function share(f: File) {
    try {
      await navigator.share({ files: [f], title: title || undefined });
      setFile(null);
    } catch (e) {
      const n = (e as Error).name;
      if (n === "AbortError") return setFile(null); // a pessoa fechou o menu
      if (n === "NotAllowedError") return setFile(f); // perdeu o toque: o próximo toque compartilha na hora
      toast.error("Não deu para abrir o menu de salvar");
    }
  }

  async function onClick(e: React.MouseEvent) {
    e.stopPropagation();
    if (!canShareFiles()) {
      // computador: o próprio navegador baixa o arquivo (a rota manda como anexo)
      const a = document.createElement("a");
      a.href = withDownload(url, name);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    if (file) return share(file);
    setBusy(true);
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const f = new File([await r.blob()], name, { type: "video/mp4" });
      setBusy(false);
      await share(f);
    } catch {
      setBusy(false);
      toast.error("Não consegui baixar o vídeo");
    }
  }

  const icon = busy ? <RefreshCw className="size-3.5 animate-spin" /> : <Download className="size-3.5" strokeWidth={2.4} />;
  if (variant === "icon")
    return (
      <button onClick={onClick} disabled={busy} aria-label={file ? "Salvar o vídeo" : "Baixar o vídeo"} title="Baixar o vídeo" className={cn("flex size-8 items-center justify-center rounded-full bg-white/90 text-foreground shadow-sm hover:bg-white", file && "bg-primary text-white", className)}>
        {icon}
      </button>
    );
  return (
    <button onClick={onClick} disabled={busy} className={cn("inline-flex items-center gap-1 font-semibold text-primary hover:underline", className)}>
      {icon} {busy ? "Preparando…" : file ? "Salvar" : text}
    </button>
  );
}
