"use client";

import * as React from "react";
import { toast } from "sonner";
import { Copy, ExternalLink, RefreshCw, EyeOff, Trash2, Send } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { api, useApi, timeAgo } from "@/lib/client";

type BabyCoupon = { campaignId: string; title: string; discountType: string; value: number; minAmount: number | null; cap: string | null; expires: string | null; container: string; listUrl: string };
type Liberados = { rows: BabyCoupon[]; at: string | null; bookmarklet: string; preview: string | null; groups: { jid: string; name: string; announced: string[]; lastDay: string | null }[]; off: boolean };

function LiberadosCard() {
  const { data, reload } = useApi<Liberados>("/api/cupons/liberados");
  const [busy, setBusy] = React.useState(false);
  const [imgKey, setImgKey] = React.useState(0);
  const send = async () => {
    setBusy(true);
    try {
      const r = await api<{ result: string }>("/api/cupons/liberados", { method: "POST", json: { action: "send" } });
      toast.success(r.result);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const toggle = async (on: boolean) => {
    await api("/api/cupons/liberados", { method: "POST", json: { action: "toggle", off: !on } });
    reload();
  };
  const announced = new Set((data?.groups || []).flatMap((g) => g.announced));
  return (
    <Card className="mb-6 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div>
          <div className="text-[15px] font-semibold">Cupons liberados · Mamãe &amp; Bebê</div>
          <div className="text-[12.5px] text-muted-foreground">
            Post com a etiqueta “cupons liberados”, onde ativar e o link da lista de produtos. Marca todo mundo do grupo. Sai sozinho no máximo 1x por dia (10h–20h), quando há um cupom de bebê ainda não anunciado.
          </div>
        </div>
        <div className="flex items-center gap-3">
          {data ? <Switch checked={!data.off} onChange={toggle} label="Automático" /> : null}
          <Button size="sm" onClick={send} disabled={busy || !data?.rows.length}>
            <Send className="size-3.5" /> Mandar agora
          </Button>
        </div>
      </div>
      <div className="grid gap-4 p-4 md:grid-cols-[280px_1fr]">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={imgKey} src={`/api/cupons/liberados?img=1&k=${imgKey}`} alt="Imagem do post de cupons" className="w-full rounded-lg border" onError={() => setImgKey((k) => k)} />
          {data?.preview ? (
            <pre className="mt-3 whitespace-pre-wrap rounded-lg bg-muted/50 p-3 font-sans text-[12.5px] leading-relaxed">{data.preview}</pre>
          ) : null}
        </div>
        <div className="min-w-0">
          <div className="mb-3 rounded-lg border border-dashed p-3 text-[12.5px] text-muted-foreground">
            <div className="mb-2 font-medium text-foreground">Como os cupons chegam aqui</div>
            O Mercado Livre bloqueia o servidor com captcha, então a leitura é feita no seu navegador. Arraste o botão abaixo para a barra de favoritos.
            Uma vez por dia, com a sua conta do ML aberta, clique nele em qualquer página do Mercado Livre: ele lê os cupons de bebê e manda para cá. O post sai sozinho.
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {data?.bookmarklet ? (
                <span
                  dangerouslySetInnerHTML={{
                    __html: `<a href="${data.bookmarklet.replace(/"/g, "&quot;")}" class="inline-flex items-center gap-1.5 rounded-full bg-[#FFE600] px-3 py-1.5 text-[13px] font-semibold text-[#2D3277] shadow-sm" onclick="event.preventDefault()" title="Arraste para a barra de favoritos">🎟️ Mandar cupons pro painel</a>`,
                  }}
                />
              ) : null}
              <a className="text-sky-600 hover:underline" href="https://www.mercadolivre.com.br/cupons/filter?all=true&tb_vertical=true" target="_blank" rel="noreferrer">
                Abrir Cupons de bebê no ML
              </a>
            </div>
          </div>
          <div className="mb-2 text-[13px] font-medium">
            Cupons de bebê guardados ({data?.rows.length ?? "…"}){" "}
            <span className="font-normal text-muted-foreground">{data?.at ? `· lidos ${timeAgo(data.at.replace("T", " ").replace(/\..*$/, ""))}` : "· ainda não lidos"}</span>
          </div>
          <ul className="divide-y rounded-lg border">
            {(data?.rows || []).map((c) => (
              <li key={c.campaignId} className="flex flex-wrap items-center gap-2 px-3 py-2 text-[12.5px]">
                <span className="font-semibold">{c.title}</span>
                {announced.has(c.campaignId) ? <Badge tone="success">já anunciado</Badge> : <Badge tone="info">novo</Badge>}
                <span className="text-muted-foreground">{[c.minAmount ? `mín. R$ ${c.minAmount}` : null, c.cap, validade(c.expires)].filter(Boolean).join(" · ")}</span>
                <a className="ml-auto text-sky-600 hover:underline" href={c.listUrl} target="_blank" rel="noreferrer">
                  produtos
                </a>
              </li>
            ))}
            {data && !data.rows.length ? <li className="px-3 py-6 text-center text-muted-foreground">Nenhum cupom guardado. Use o botão “Mandar cupons pro painel” no site do ML.</li> : null}
          </ul>
        </div>
      </div>
    </Card>
  );
}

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
  const d = new Date(/T\d\d:\d\dZ$/.test(iso) ? iso.replace(/Z$/, ":00Z") : iso);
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
        description="Post de cupons liberados do Mercado Livre e os códigos que os canais soltam."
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

      <LiberadosCard />
      <div className="mb-2 text-[15px] font-semibold">Códigos dos canais <span className="font-normal text-muted-foreground">(guardados; por enquanto não entram nos posts)</span></div>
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
