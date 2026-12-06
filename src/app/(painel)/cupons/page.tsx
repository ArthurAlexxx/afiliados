"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Baby, Copy, ExternalLink, EyeOff, MousePointerClick, RefreshCw, Send, Ticket, Trash2, Wallet } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";

type BabyCoupon = { campaignId: string; title: string; discountType: "PERCENT" | "FIXED"; value: number; minAmount: number | null; cap: string | null; expires: string | null; container: string; listUrl: string };
type Liberados = { rows: BabyCoupon[]; at: string | null; bookmarklet: string; preview: string | null; groups: { jid: string; name: string; announced: string[]; lastDay: string | null }[]; off: boolean };
type Coupon = { code: string; status: "novo" | "ativo" | "expirado"; campaign_id: string | null; title: string | null; min_amount: string | null; cap: string | null; expires_at: string | null; channels: string; seen: number; first_seen: string; last_seen: string; synced_at: string | null };

const EASE = [0.23, 1, 0.32, 1] as const;
const COUPONS_PAGE = "https://www.mercadolivre.com.br/cupons/filter?all=true&tb_vertical=true";
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: n % 1 ? 2 : 0 });
const when = (iso: string | null) => {
  if (!iso) return "—";
  const d = new Date(iso.includes("T") || iso.endsWith("Z") ? iso : iso.replace(" ", "T") + "Z");
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).replace(".", "");
};
const off = (c: BabyCoupon) => (c.discountType === "PERCENT" ? `${c.value}%` : brl(c.value));

function Card({ className, children, delay = 0 }: { className?: string; children: React.ReactNode; delay?: number }) {
  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.35, ease: EASE }} className={cn("rounded-[26px] bg-card p-5", className)}>
      {children}
    </motion.section>
  );
}

function Head({ icon: Icon, title, sub, right }: { icon: React.ElementType; title: string; sub: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border text-foreground/70">
          <Icon className="size-[17px]" strokeWidth={1.9} />
        </span>
        <div>
          <h2 className="text-[15px] font-bold">{title}</h2>
          <p className="text-[12px] text-muted-foreground">{sub}</p>
        </div>
      </div>
      {right}
    </div>
  );
}

function WaText({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((l, i, a) => (
        <React.Fragment key={i}>
          {l.split(/(\*[^*\n]+\*|~[^~\n]+~|_[^_\n]+_)/g).map((p, j) =>
            /^\*.+\*$/.test(p) ? <b key={j}>{p.slice(1, -1)}</b> : /^~.+~$/.test(p) ? <s key={j}>{p.slice(1, -1)}</s> : /^_.+_$/.test(p) ? <i key={j}>{p.slice(1, -1)}</i> : <React.Fragment key={j}>{p}</React.Fragment>,
          )}
          {i < a.length - 1 ? <br /> : null}
        </React.Fragment>
      ))}
    </>
  );
}

/* ---------------- cupons liberados ---------------- */

function Hero({ d, onToggle }: { d: Liberados | null; onToggle: (off: boolean) => void }) {
  const best = d?.rows[0];
  const g = d?.groups[0];
  const announced = g ? g.announced.length : 0;
  return (
    <Card className="relative overflow-hidden bg-primary text-white">
      <div className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-white/10" />
      <div className="relative flex h-full flex-col">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[12px] font-semibold">
            <Baby className="size-3.5" /> Cupons de bebê liberados
          </span>
          <button
            role="switch"
            aria-checked={d ? !d.off : false}
            disabled={!d}
            onClick={() => d && onToggle(!d.off)}
            className="flex items-center gap-2 text-[12px] font-semibold"
          >
            {d ? (d.off ? "Automático desligado" : "Automático ligado") : <Skel w={110} h={10} onGreen />}
            <span className={cn("relative h-6 w-11 rounded-full transition-colors", d && !d.off ? "bg-accent" : "bg-white/25")}>
              <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]", d && !d.off ? "left-[22px]" : "left-0.5")} />
            </span>
          </button>
        </div>
        <div className="mt-6 flex items-end gap-3">
          <div className="text-[56px] font-extrabold leading-none tracking-tight tabular-nums">{d ? d.rows.length : <Skel w={70} h={50} onGreen className="!align-bottom" />}</div>
          <div className="pb-1.5 text-[13px] text-white/80">cupons valendo agora</div>
        </div>
        <div className="mt-2 text-[13px] text-white/80">
          {d ? best ? <>O maior: <b className="text-accent">{off(best)} OFF</b>{best.title.includes(off(best)) ? "" : ` em ${best.title}`}</> : "Nenhum cupom guardado. Use o favorito ao lado." : <Skel w={220} h={11} onGreen />}
        </div>
        <div className="mt-auto grid grid-cols-2 gap-2 pt-6">
          <div className="rounded-[18px] bg-white/12 px-3 py-2.5">
            <div className="text-[11px] text-white/70">Lidos em</div>
            <div className="mt-0.5 text-[14px] font-bold">{d ? when(d.at) : <Skel w={80} h={12} onGreen />}</div>
          </div>
          <div className="rounded-[18px] bg-white/12 px-3 py-2.5">
            <div className="text-[11px] text-white/70">Já anunciados no grupo</div>
            <div className="mt-0.5 text-[14px] font-bold tabular-nums">{d ? `${announced} de ${d.rows.length}` : <Skel w={50} h={12} onGreen />}</div>
          </div>
        </div>
      </div>
    </Card>
  );
}

function Bookmark({ d }: { d: Liberados | null }) {
  return (
    <Card delay={0.05} className="flex flex-col">
      <Head icon={MousePointerClick} title="Atualizar os cupons" sub="O ML bloqueia o servidor, então a leitura é pelo seu navegador" />
      <ol className="mt-4 flex flex-1 flex-col gap-3 text-[13px]">
        <li className="flex gap-3">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[11.5px] font-bold text-primary">1</span>
          <div className="min-w-0">
            Arraste este botão para a barra de favoritos (só uma vez):
            <div className="mt-2">
              {d ? (
                <span
                  dangerouslySetInnerHTML={{
                    __html: `<a href="${d.bookmarklet.replace(/"/g, "&quot;")}" onclick="event.preventDefault()" title="Arraste para a barra de favoritos" style="display:inline-flex;align-items:center;gap:6px;border-radius:999px;background:#c6f24e;color:#142010;padding:8px 14px;font-size:13px;font-weight:700;cursor:grab">🎟️ Mandar cupons pro painel</a>`,
                  }}
                />
              ) : (
                <Skel w={190} h={34} />
              )}
            </div>
          </div>
        </li>
        <li className="flex gap-3">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[11.5px] font-bold text-primary">2</span>
          <div>
            Abra a{" "}
            <a href={COUPONS_PAGE} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
              página de cupons do ML <ExternalLink className="size-3" />
            </a>{" "}
            logado na sua conta.
          </div>
        </li>
        <li className="flex gap-3">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[11.5px] font-bold text-primary">3</span>
          <div>Clique no favorito. Os cupons de bebê chegam aqui na hora.</div>
        </li>
      </ol>
    </Card>
  );
}

function Preview({ d, onSend }: { d: Liberados | null; onSend: () => Promise<void> }) {
  const [confirm, setConfirm] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [imgOk, setImgOk] = React.useState(true);
  const [imgLoaded, setImgLoaded] = React.useState(false);
  return (
    <Card delay={0.1} className="flex flex-col">
      <Head icon={Send} title="Post de cupons" sub={d?.groups[0] ? `Vai para ${d.groups[0].name}, marcando todos` : "Prévia do que vai para o grupo"} />
      <div className="mt-4 flex flex-1 flex-col rounded-[20px] bg-[#e7efe9] p-3">
        {!d ? (
          <Skel w="100%" h={210} round="lg" className="!block" />
        ) : d.preview ? (
          <div className="flex max-w-full gap-2 self-start overflow-hidden rounded-[14px] rounded-tl-[4px] bg-white p-1 text-[12.5px] leading-[1.45] text-[#111b21] shadow-sm">
            {imgOk ? (
              <span className="relative size-[132px] shrink-0 overflow-hidden rounded-[10px]">
                {!imgLoaded ? <Skel w="100%" h="100%" round="lg" className="absolute inset-0 !block" /> : null}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/api/cupons/liberados?img=1" alt="" onLoad={() => setImgLoaded(true)} onError={() => setImgOk(false)} className="size-full object-cover" />
              </span>
            ) : null}
            <div className="scroll-thin max-h-[200px] overflow-y-auto px-2 py-1">
              <WaText text={d.preview} />
            </div>
          </div>
        ) : (
          <p className="m-auto text-center text-[12.5px] text-muted-foreground">Sem cupom guardado para montar o post.</p>
        )}
      </div>
      <div className="mt-4 flex justify-end">
        {confirm ? (
          <div className="flex items-center gap-1.5 rounded-full bg-muted p-1 pl-3.5 text-[12.5px]">
            <span className="font-semibold">Pôr na fila agora?</span>
            <button onClick={() => setConfirm(false)} className="h-8 rounded-full px-3 font-semibold text-muted-foreground hover:bg-card">
              Não
            </button>
            <button
              onClick={async () => {
                setBusy(true);
                await onSend();
                setBusy(false);
                setConfirm(false);
              }}
              disabled={busy}
              className="h-8 rounded-full bg-primary px-3.5 font-semibold text-white hover:bg-primary-strong disabled:opacity-60"
            >
              {busy ? "Enviando…" : "Mandar"}
            </button>
          </div>
        ) : (
          <button
            onClick={() => setConfirm(true)}
            disabled={!d?.preview}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold text-white transition-colors hover:bg-primary-strong disabled:opacity-50"
          >
            <Send className="size-4" /> Mandar no grupo agora
          </button>
        )}
      </div>
    </Card>
  );
}

function BabyList({ d }: { d: Liberados | null }) {
  const announced = new Set(d?.groups.flatMap((g) => g.announced) || []);
  return (
    <Card delay={0.15} className="mt-4">
      <Head icon={Ticket} title="Cupons de bebê valendo" sub={d ? `${d.rows.length} cupons, do maior desconto para o menor` : <Skel w={140} h={10} />} />
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {!d
          ? [0, 1, 2, 3].map((i) => (
              <div key={i} className="flex gap-3 rounded-[20px] bg-muted/70 p-3">
                <Skel w={64} h={64} round="lg" className="shrink-0" />
                <div className="flex flex-1 flex-col gap-2 pt-1">
                  <Skel w="80%" h={11} />
                  <Skel w="55%" h={10} />
                  <Skel w="40%" h={10} />
                </div>
              </div>
            ))
          : d.rows.map((c) => (
              <div key={c.campaignId} className="flex gap-3 rounded-[20px] bg-muted/70 p-3">
                <div className="flex size-16 shrink-0 flex-col items-center justify-center rounded-[16px] bg-accent text-accent-foreground">
                  <span className="text-[17px] font-extrabold leading-none">{off(c)}</span>
                  <span className="mt-0.5 text-[10px] font-bold">OFF</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 text-[13px] font-semibold leading-snug" title={c.title}>
                    {c.title}
                  </div>
                  <div className="mt-1 text-[11.5px] text-muted-foreground">
                    {c.minAmount ? `Mínimo ${brl(c.minAmount)}` : "Sem mínimo"}
                    {c.cap ? ` · ${c.cap}` : ""}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2 text-[11.5px]">
                    {announced.has(c.campaignId) ? <span className="rounded-full bg-primary-soft px-2 py-0.5 font-semibold text-primary">Anunciado</span> : <span className="rounded-full bg-card px-2 py-0.5 font-semibold text-muted-foreground">Novo</span>}
                    <a href={c.listUrl} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                      Produtos <ExternalLink className="size-3" />
                    </a>
                  </div>
                </div>
              </div>
            ))}
      </div>
      {d && !d.rows.length ? <p className="py-8 text-center text-[13px] text-muted-foreground">Nenhum cupom de bebê guardado.</p> : null}
    </Card>
  );
}

/* ---------------- meus cupons (códigos) ---------------- */

const ST: Record<Coupon["status"], string> = { novo: "bg-accent text-accent-foreground", ativo: "bg-primary-soft text-primary", expirado: "bg-muted text-muted-foreground" };

function MyCoupons() {
  const { data, reload } = useApi<{ rows: Coupon[]; syncedAt: string | null }>("/api/cupons");
  const [syncing, setSyncing] = React.useState(false);
  async function sync() {
    setSyncing(true);
    try {
      const r = await api<{ active: number }>("/api/cupons", { method: "POST", json: { action: "sync" } });
      toast.success(`${r.active} cupons ativos na conta`);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSyncing(false);
    }
  }
  async function act(action: "ignore" | "delete", code: string) {
    try {
      await api("/api/cupons", { method: "POST", json: { action, code } });
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  const rows = data?.rows || [];
  return (
    <Card delay={0.2} className="mt-4">
      <Head
        icon={Wallet}
        title="Códigos de cupom"
        sub={data ? `${rows.length} códigos vistos nos grupos e na conta · conferido ${when(data.syncedAt)}` : <Skel w={200} h={10} />}
        right={
          <button onClick={sync} disabled={syncing || !data} className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-[13px] font-semibold hover:border-primary hover:text-primary disabled:opacity-60">
            <RefreshCw className={cn("size-4", syncing && "animate-spin")} /> {syncing ? "Conferindo…" : "Conferir na conta do ML"}
          </button>
        }
      />
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[760px] table-fixed text-left">
          <colgroup>
            <col className="w-[170px]" />
            <col />
            <col className="w-[110px]" />
            <col className="w-[130px]" />
            <col className="w-[100px]" />
            <col className="w-[84px]" />
          </colgroup>
          <thead>
            <tr className="text-[12px] text-muted-foreground">
              <th className="pb-2 pl-3 font-medium">Código</th>
              <th className="pb-2 font-medium">Cupom</th>
              <th className="pb-2 font-medium">Status</th>
              <th className="pb-2 font-medium">Vence</th>
              <th className="pb-2 font-medium">Visto</th>
              <th className="pb-2" />
            </tr>
          </thead>
          <tbody>
            {!data
              ? [0, 1, 2, 3, 4].map((i) => (
                  <tr key={i} className="odd:bg-muted/70 [&>td:first-child]:rounded-l-2xl [&>td:last-child]:rounded-r-2xl">
                    <td className="py-3 pl-3"><Skel w={100} h={12} /></td>
                    <td><Skel w={[220, 160, 260, 190, 140][i]} h={11} /></td>
                    <td><Skel w={60} h={22} /></td>
                    <td><Skel w={80} h={10} /></td>
                    <td><Skel w={30} h={10} /></td>
                    <td className="pr-3"><Skel w={60} h={28} /></td>
                  </tr>
                ))
              : rows.map((c) => (
                  <tr key={c.code} className="text-[13px] odd:bg-muted/70 [&>td:first-child]:rounded-l-2xl [&>td:last-child]:rounded-r-2xl">
                    <td className="py-2.5 pl-3">
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(c.code);
                          toast.success("Código copiado");
                        }}
                        className="inline-flex max-w-full items-center gap-1.5 truncate font-mono text-[12.5px] font-bold hover:text-primary"
                        title="Copiar"
                      >
                        {c.code} <Copy className="size-3 shrink-0 text-muted-foreground" />
                      </button>
                    </td>
                    <td className="truncate pr-3" title={c.title || ""}>
                      {c.title || <span className="text-muted-foreground">Sem detalhes</span>}
                      {c.min_amount ? <span className="text-muted-foreground"> · mín. {c.min_amount}</span> : null}
                    </td>
                    <td>
                      <span className={cn("inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize", ST[c.status])}>{c.status}</span>
                    </td>
                    <td className="text-muted-foreground">{c.expires_at ? when(c.expires_at) : "—"}</td>
                    <td className="text-muted-foreground tabular-nums">{c.seen}×</td>
                    <td className="pr-3">
                      <div className="flex justify-end gap-1">
                        {c.status !== "expirado" ? (
                          <button onClick={() => act("ignore", c.code)} title="Marcar como expirado" aria-label="Marcar como expirado" className="inline-flex size-8 items-center justify-center rounded-full border border-border bg-card text-foreground/60 hover:text-foreground">
                            <EyeOff className="size-3.5" />
                          </button>
                        ) : null}
                        <button onClick={() => act("delete", c.code)} title="Apagar" aria-label="Apagar" className="inline-flex size-8 items-center justify-center rounded-full border border-border bg-card text-foreground/60 hover:text-danger">
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
        {data && !rows.length ? <p className="py-8 text-center text-[13px] text-muted-foreground">Nenhum código ainda.</p> : null}
      </div>
    </Card>
  );
}

export default function CuponsPage() {
  const { data, setData, reload } = useApi<Liberados>("/api/cupons/liberados", 60000);
  async function toggle(v: boolean) {
    if (!data) return;
    setData({ ...data, off: v });
    try {
      await api("/api/cupons/liberados", { method: "POST", json: { action: "toggle", off: v } });
    } catch (e) {
      toast.error((e as Error).message);
      reload();
    }
  }
  async function send() {
    try {
      const r = await api<{ result: string }>("/api/cupons/liberados", { method: "POST", json: { action: "send" } });
      toast.success(r.result || "Post de cupons na fila");
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  return (
    <div className="pr-1">
      <div className="mb-6">
        <h1 className="text-[34px] font-semibold tracking-tight">
          Cupons <span className="text-muted-foreground">do ML</span>
        </h1>
        <p className="mt-1 text-[13px] text-muted-foreground">Cupons liberados de bebê para anunciar no grupo e os códigos que aparecem por aí.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Hero d={data} onToggle={toggle} />
        <Bookmark d={data} />
        <div className="md:col-span-2 xl:col-span-1">
          <Preview d={data} onSend={send} />
        </div>
      </div>
      <BabyList d={data} />
      <MyCoupons />
    </div>
  );
}
