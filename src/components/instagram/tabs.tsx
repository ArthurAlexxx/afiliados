"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

/** Abas entre as telas do Instagram no painel. */
export function InstagramTabs({ active }: { active: "posts" | "videos" | "direct" | "dm" }) {
  return (
    <div className="scroll-thin flex max-w-full items-center gap-1 overflow-x-auto rounded-full bg-card p-1">
      {(
        [
          ["posts", "/instagram", "Aprovar posts"],
          ["videos", "/instagram/videos", "Próximos vídeos"],
          ["dm", "/instagram/dm", "DM automática"],
          ["direct", "/atendimento?aba=instagram", "Direct e comentários"],
        ] as const
      ).map(([k, href, l]) => (
        <Link key={k} href={href} className={cn("flex h-8 shrink-0 items-center rounded-full px-3.5 text-[12.5px] font-semibold transition-colors", active === k ? "bg-primary text-white" : "text-foreground/70 hover:text-primary")}>
          {l}
        </Link>
      ))}
    </div>
  );
}
