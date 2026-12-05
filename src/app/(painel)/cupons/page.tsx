"use client";

import * as React from "react";
import { toast } from "sonner";
import { Copy, ExternalLink, RefreshCw, EyeOff, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { api, useApi, timeAgo } from "@/lib/client";

type Coupon = {
  code: string;
  status: "novo" | "ativo" | "expirado";
  campaign_id: string | null;
  title: string | null;
  min_amount: string | null;
  cap: string | null;
  expires_at: string | null;
  channels: string;
  seen: number;
  first_seen: string;
  last_seen: string;
};

const TONE = { novo: "warning", ativo: "success", expirado: "neutral" } as const;
const LABEL = { novo: "Ativar no ML", ativo: "Ativo · entra nos posts", expirado: "Fora" } as const;

function validade(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso.replace(/Z$/, ":00Z"));
  return Number.isNaN(d.getTime()) ? "" : `vale até ${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`;
}

export default function CuponsPage() {
  const { data, reload } = useApi<{ rows: Coupon[]; syncedAt: string | null }>("/api/cupons", 30000);
  const [busy, setBusy] = React.useState(false);
  const rows = data?.rows || [];
  const novos = rows.filter((r) => r.status === "novo");

  const sync = async () => {
    setBusy(true);
    try {
      const r = await api<{ active: number }>("/api/cupons", { method: "POST", json: { action: "sync" } });
      toast.success(`${r.active} cupom(ns) ativo(s) na sua conta do ML`);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const act = async (action: "ignore" | "delete", code: string) => {
    await api("/api/cupons", { method: "POST", json: { action, code } }).catch((e) => toast.error((e as Error).message));
    reload();
  };
  const copy = (code: string) => {
    navigator.clipboard?.writeText(code);
    toast.success(`${code} copiado. Cole em "Inserir código" no ML.`);
  };

  return (
    <>
      <PageHeader
        title="Cupons"
        description="Códigos do Mercado Livre que os canais soltam. Ative o código na sua conta do ML e ele passa a entrar sozinho no post de cada produto em que vale."
        actions={
          <>
            <Button size="sm" variant="outline" onClick={() => window.open("https://www.mercadolivre.com.br/cupons", "_blank")}>
              <ExternalLink className="size-3.5" /> Cupons no ML
            </Button>
            <Button size="sm" onClick={sync} disabled={busy}>
              <RefreshCw className={busy ? "size-3.5 animate-spin" : "size-3.5"} /> Ler meus cupons
            </Button>
          </>
        }
      />

      <Card className="mb-4 px-4 py-3 text-[13px] text-muted-foreground">
        {novos.length ? (
          <>
            <b className="text-foreground">{novos.length} código(s) novo(s)</b> para ativar: copie, cole em “Inserir código” na página de Cupons do ML
            e depois clique em “Ler meus cupons”.
          </>
        ) : (
          <>Nenhum código novo para ativar.</>
        )}{" "}
        {data?.syncedAt ? <>Última leitura dos seus cupons: {timeAgo(data.syncedAt.replace("T", " ").replace(/\..*$/, ""))}.</> : null}
      </Card>

      <Card className="overflow-hidden">
        {rows.length ? (
          <ul className="divide-y">
            {rows.map((c) => (
              <li key={c.code} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <button onClick={() => copy(c.code)} className="font-mono text-[15px] font-semibold tracking-wide hover:underline" title="Copiar">
                  {c.code}
                </button>
                <Badge tone={TONE[c.status]} dot>
                  {LABEL[c.status]}
                </Badge>
                <div className="min-w-0 flex-1 text-[12.5px] text-muted-foreground">
                  {[c.title, c.min_amount, c.cap, validade(c.expires_at)].filter(Boolean).join(" · ")}
                  {c.channels ? (
                    <div className="truncate">
                      Visto {c.seen}x em {c.channels.split(",").join(", ")} · último {timeAgo(c.last_seen)}
                    </div>
                  ) : null}
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => copy(c.code)}>
                    <Copy className="size-3.5" /> Copiar
                  </Button>
                  {c.status === "novo" ? (
                    <Button size="sm" variant="outline" onClick={() => act("ignore", c.code)} title="Não usar este código">
                      <EyeOff className="size-3.5" />
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => act("delete", c.code)} title="Apagar">
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="px-4 py-12 text-center text-[13px] text-muted-foreground">
            Nenhum código ainda. Eles aparecem aqui conforme os canais do Telegram postam.
          </div>
        )}
      </Card>
    </>
  );
}
