import { cn } from "@/lib/utils";

/** Bloco de carregamento com o mesmo tamanho do conteúdo que vai entrar no lugar. */
export function Skel({ w, h, className, round = "full", onGreen }: { w?: number | string; h: number | string; className?: string; round?: "full" | "lg" | "xl"; onGreen?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn("skel inline-block align-middle", onGreen && "skel-on-green", round === "full" ? "rounded-full" : round === "lg" ? "rounded-[18px]" : "rounded-[20px]", className)}
      style={{ width: w, height: h }}
    />
  );
}
