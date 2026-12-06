"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import WhatsAppInbox from "@/components/inbox/whatsapp";
import { useUnread } from "@/components/inbox/unread";

export default function AtendimentoPage() {
  const { wa } = useUnread();
  return (
    <div className="pr-1">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[34px] font-semibold tracking-tight">
            Mensagens <span className="text-muted-foreground">no privado</span>
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">As conversas do nosso WhatsApp. Leia e responda quem chamou no privado.</p>
        </div>
        <span className="inline-flex h-10 items-center gap-2 rounded-full bg-card px-4 text-[13px] font-semibold">
          <span className={cn("size-2 rounded-full", wa ? "bg-[#25d366]" : "bg-primary")} />
          {wa ? `${wa} ${wa === 1 ? "mensagem esperando" : "mensagens esperando"}` : "Tudo respondido"}
        </span>
      </div>
      <WhatsAppInbox />
    </div>
  );
}
