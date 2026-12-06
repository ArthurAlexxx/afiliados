"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Camera, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import WhatsAppInbox from "@/components/inbox/whatsapp";
import InstagramInbox from "@/components/inbox/instagram";
import { useUnread } from "@/components/inbox/unread";

type Aba = "whatsapp" | "instagram";

function Atendimento() {
  const sp = useSearchParams();
  const router = useRouter();
  const aba: Aba = sp.get("aba") === "instagram" ? "instagram" : "whatsapp";
  const { wa, ig } = useUnread();
  const go = (a: Aba) => router.replace(`/atendimento?aba=${a}`, { scroll: false });
  const total = wa + ig;
  return (
    <div className="pr-1">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[34px] font-semibold tracking-tight">
            Mensagens <span className="text-muted-foreground">no privado</span>
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">Quem chamou no WhatsApp e no Instagram. Leia e responda daqui.</p>
        </div>
        <span className="inline-flex h-10 items-center gap-2 rounded-full bg-card px-4 text-[13px] font-semibold">
          <span className={cn("size-2 rounded-full", total ? "bg-[#25d366]" : "bg-primary")} />
          {total ? `${total} ${total === 1 ? "mensagem esperando" : "mensagens esperando"}` : "Tudo respondido"}
        </span>
      </div>
      <div className="mb-3 flex gap-2" role="tablist">
        {(
          [
            ["whatsapp", "WhatsApp", MessageCircle, wa],
            ["instagram", "Instagram", Camera, ig],
          ] as const
        ).map(([k, l, Icon, n]) => (
          <button
            key={k}
            role="tab"
            aria-selected={aba === k}
            onClick={() => go(k)}
            className={cn("inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors", aba === k ? "bg-primary text-white" : "bg-card hover:text-primary")}
          >
            <Icon className="size-4" strokeWidth={2} />
            {l}
            {n ? <span className={cn("flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold", aba === k ? "bg-white text-primary" : "bg-[#25d366] text-white")}>{n}</span> : null}
          </button>
        ))}
      </div>
      {aba === "whatsapp" ? <WhatsAppInbox /> : <InstagramInbox />}
    </div>
  );
}

export default function AtendimentoPage() {
  return (
    <React.Suspense fallback={null}>
      <Atendimento />
    </React.Suspense>
  );
}
