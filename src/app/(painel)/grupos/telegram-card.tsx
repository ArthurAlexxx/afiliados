"use client";

import * as React from "react";
import { toast } from "sonner";
import { Send, X } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, timeAgo, useApi } from "@/lib/client";

type Data = {
  group: { jid: string; name: string } | null;
  channels: { username: string; title: string; checkedAt: string | null; total: number; sent: number | null; queued: number | null }[];
  posts: { id: number; status: string; reason: string | null; source: string; title: string; created_at: string }[];
};

const STATUS: Record<string, string> = { queued: "Na fila", sending: "Enviando", sent: "Enviado", skipped: "Descartado", duplicate: "Repetido", failed: "Falhou" };

const FEEDS = {
  general: {
    title: "Grupo geral (canais do Telegram)",
    role: "Geral",
    description: (g: string) => `Tudo o que esses canais postarem com link do Mercado Livre vai para "${g}", com a foto deles, o nosso modelo e o nosso link.`,
    postsTitle: "Últimos posts do grupo geral",
  },
  baby: {
    title: "Mamãe & Bebê (canais do Telegram)",
    role: "Bebê",
    description: (g: string) =>
      `Tudo o que esses canais de bebê postarem com link do Mercado Livre vai para "${g}". Dos canais do grupo geral, entra só o que for de maternidade, bebê ou brinquedo.`,
    postsTitle: "Últimos posts do Mamãe & Bebê",
  },
} as const;

/** Grupo alimentado por canais do Telegram: o geral (todas as ofertas) ou o Mamãe & Bebê (só o nicho). */
export function TelegramCard({ feed = "general" }: { feed?: keyof typeof FEEDS }) {
  const f = FEEDS[feed];
  const url = `/api/telegram?feed=${feed}`;
  const { data, reload } = useApi<Data>(url, 30000);
  const [add, setAdd] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  if (!data) return null;

  const patch = async (json: object, ok: string) => {
    setBusy(true);
    try {
      await api(url, { method: "PATCH", json });
      toast.success(ok);
      setAdd("");
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mb-4">
      <CardHeader
        title={f.title}
        description={data.group ? f.description(data.group.name) : `Marque o grupo como "${f.role}" na lista abaixo para começar.`}
      />
      <CardContent className="space-y-4">
        <ul className="divide-y rounded-lg border text-[12.5px]">
          {data.channels.map((c) => (
            <li key={c.username} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
              <Send className="size-3.5 text-muted-foreground" />
              <a href={`https://t.me/s/${c.username}`} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-medium hover:underline">
                {c.title} <span className="font-normal text-muted-foreground">@{c.username}</span>
              </a>
              <span className="text-muted-foreground tabular-nums">
                24h: {c.sent || 0} enviados · {c.queued || 0} na fila · {c.total} vistos
              </span>
              <span className="text-muted-foreground">{c.checkedAt ? `olhado ${timeAgo(c.checkedAt)}` : "ainda não olhado"}</span>
              <button
                onClick={() => patch({ remove: c.username }, "Canal removido")}
                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                title="Remover canal"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
          {!data.channels.length && <li className="px-3 py-2 text-muted-foreground">Nenhum canal.</li>}
        </ul>
        <div className="flex flex-wrap items-center gap-2">
          <Input className="w-64" placeholder="t.me/canal" value={add} onChange={(e) => setAdd(e.target.value)} />
          <Button size="sm" loading={busy} disabled={!add.trim()} onClick={() => patch({ add }, "Canal adicionado")}>
            Adicionar canal
          </Button>
          {data.group && (
            <Button size="sm" variant="outline" loading={busy} onClick={() => patch({ poll: true }, "Canais olhados agora")}>
              Olhar agora
            </Button>
          )}
        </div>
        <p className="text-[12px] text-muted-foreground">
          Os canais são olhados a cada minuto. Ofertas só da Amazon, Shopee e outras lojas são descartadas. O mesmo produto não repete em 12h, mesmo que venha de canais diferentes.
        </p>

        {data.group && (
          <div>
            <div className="mb-2 text-[13px] font-medium">{f.postsTitle}</div>
            <ul className="divide-y rounded-lg border text-[12.5px]">
              {data.posts.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                  <Badge tone={p.status === "sent" ? "success" : p.status === "queued" || p.status === "sending" ? "warning" : "neutral"}>{STATUS[p.status] || p.status}</Badge>
                  <span className="min-w-0 flex-1 truncate font-medium" title={p.reason || ""}>
                    #{p.id} {p.title || p.reason || "(sem título)"}
                  </span>
                  <span className="text-muted-foreground">{p.source} · {timeAgo(p.created_at)}</span>
                </li>
              ))}
              {!data.posts.length && <li className="px-3 py-2 text-muted-foreground">Ainda nada. Aparece aqui quando um canal postar.</li>}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
