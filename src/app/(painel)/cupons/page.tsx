"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Baby, Bot, Globe, Copy, ExternalLink, EyeOff, LogIn, MousePointerClick, Play, RefreshCw, Send, ShoppingBag, Ticket, Trash2, Wallet } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";

type BabyCoupon = { campaignId: string; title: string; discountType: "PERCENT" | "FIXED"; value: number; minAmount: number | null; cap: string | null; expires: string | null; container: string; listUrl: string };
type Liberados = { rows: BabyCoupon[]; at: string | null; bookmarklet: string; preview: string | null; groups: { jid: string; name: string; announced: string[]; lastDay: string | null }[]; off: boolean };
type Coupon = { code: string; status: "novo" | "ativo" | "expirado"; campaign_id: string | null; title: string | null; min_amount: string | null; cap: string | null; expires_at: string | null; channels: string; seen: number; first_seen: string; last_seen: string; synced_at: string | null };

type Robo = {
  status: { at: string; estado: string; detalhe?: string; versao?: string } | null;
  nosPosts: boolean;
  contagem: { conferidos24h: number; comCupom24h: number; cuponsPagina24h: number; pendentes: number };
  produtos: { pkey: string; url: string; pct: number | null; valor: number | null; codigo: string | null; minimo: number | null; texto: string | null; checked_at: string; titulo: string | null }[];
};
type App2r = { cupons?: (acao: "entrar" | "rodar" | "estado") => Promise<{ estado: string; detalhe: string; rodando: boolean }> };
const app2r = () => (typeof window !== "undefined" ? ((window as unknown as { app2r?: App2r }).app2r ?? null) : null);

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


/* ---------------- robô de cupons (app do PC) ---------------- */

const ESTADO: Record<string, { txt: string; cls: string }> = {
  ok: { txt: "Funcionando", cls: "bg-primary-soft text-primary" },
  rodando: { txt: "Lendo o ML agora", cls: "bg-accent text-accent-foreground" },
  sem_login: { txt: "Precisa entrar no ML", cls: "bg-danger/10 text-danger" },
  captcha: { txt: "ML pediu verificação", cls: "bg-danger/10 text-danger" },
  erro: { txt: "Erro na última rodada", cls: "bg-danger/10 text-danger" },
};

function RoboCard({ r, onTogglePosts, reload, d }: { r: Robo | null; onTogglePosts: (v: boolean) => void; reload: () => void; d: Liberados | null }) {
  const [temApp, setTemApp] = React.useState<boolean | null>(null);
  const [fav, setFav] = React.useState(false);
  React.useEffect(() => setTemApp(!!app2r()?.cupons), []);
  const st = r?.status;
  const e = st ? ESTADO[st.estado] || { txt: st.estado, cls: "bg-muted text-muted-foreground" } : null;
  async function chamar(acao: "entrar" | "rodar") {
    const a = app2r();
    if (!a?.cupons) return;
    await a.cupons(acao);
    toast.success(acao === "entrar" ? "Janela do ML aberta. Entre com a conta Radar Ofertas e feche quando terminar." : "Rodada de cupons começou");
    setTimeout(reload, 4000);
  }
  return (
    <Card delay={0.05} className="flex flex-col">
      <Head icon={Bot} title="Robô de cupons" sub="O app do PC lê os cupons no ML a cada hora, das 7h às 23h" />
      <div className="mt-4 flex flex-wrap items-center gap-2 text-[12.5px]">
        {r ? (
          <>
            <span className={cn("inline-flex rounded-full px-2.5 py-1 text-[11.5px] font-semibold", e ? e.cls : "bg-muted text-muted-foreground")}>{e ? e.txt : "Ainda não rodou"}</span>
            {st ? <span className="text-muted-foreground">{when(st.at)}</span> : null}
          </>
        ) : (
          <Skel w={160} h={24} />
        )}
      </div>
      <p className="mt-2 min-h-[18px] text-[12.5px] text-muted-foreground">{r ? st?.detalhe || "Abra o app do PC e entre na conta de afiliado para começar." : <Skel w={220} h={10} />}</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {[
          ["Cupons no ML", r?.contagem.cuponsPagina24h],
          ["Produtos vistos", r?.contagem.conferidos24h],
          ["Com cupom", r?.contagem.comCupom24h],
        ].map(([k, v]) => (
          <div key={k as string} className="rounded-[18px] bg-muted/70 px-3 py-2.5">
            <div className="truncate text-[11px] text-muted-foreground">{k}</div>
            <div className="mt-0.5 text-[16px] font-bold tabular-nums">{r ? (v as number) : <Skel w={30} h={14} />}</div>
          </div>
        ))}
      </div>
      <button
        role="switch"
        aria-checked={!!r?.nosPosts}
        disabled={!r}
        onClick={() => r && onTogglePosts(!r.nosPosts)}
        className="mt-3 flex items-center justify-between gap-3 rounded-[18px] border border-border px-3.5 py-2.5 text-left text-[13px]"
      >
        <span>
          <span className="block font-semibold">Cupom nos posts da grade</span>
          <span className="block text-[11.5px] text-muted-foreground">Só o cupom que o robô viu na página do produto até 2h antes do envio</span>
        </span>
        <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", r?.nosPosts ? "bg-primary" : "bg-muted-foreground/30")}>
          <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]", r?.nosPosts ? "left-[22px]" : "left-0.5")} />
        </span>
      </button>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
        {temApp === null ? (
          <Skel w={180} h={40} />
        ) : temApp ? (
          <>
            <button onClick={() => chamar("rodar")} className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold text-white hover:bg-primary-strong">
              <Play className="size-4" /> Rodar agora
            </button>
            <button onClick={() => chamar("entrar")} className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-[13px] font-semibold hover:border-primary hover:text-primary">
              <LogIn className="size-4" /> Abrir o ML do robô
            </button>
          </>
        ) : (
          <span className="text-[12.5px] text-muted-foreground">Os botões aparecem no app do PC (Achadinhos 2R).</span>
        )}
        <button onClick={() => setFav(!fav)} className="ml-auto inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground hover:text-primary">
          <MousePointerClick className="size-3.5" /> Favorito
        </button>
      </div>
      {fav ? (
        <div className="mt-3 rounded-[18px] bg-muted/70 p-3 text-[12px] text-muted-foreground">
          Sem o app: arraste{" "}
          {d ? (
            <span
              dangerouslySetInnerHTML={{
                __html: `<a href="${d.bookmarklet.replace(/"/g, "&quot;")}" onclick="event.preventDefault()" title="Arraste para a barra de favoritos" style="display:inline-flex;align-items:center;gap:6px;border-radius:999px;background:#c6f24e;color:#142010;padding:4px 10px;font-size:12px;font-weight:700;cursor:grab">🎟️ Mandar cupons pro painel</a>`,
              }}
            />
          ) : null}{" "}
          para os favoritos e clique nele na{" "}
          <a href={COUPONS_PAGE} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">
            página de cupons do ML
          </a>
          . Só atualiza os cupons de bebê.
        </div>
      ) : null}
    </Card>
  );
}

function ProdutosCupom({ r }: { r: Robo | null }) {
  const com = (r?.produtos || []).filter((p) => p.pct || p.valor || p.codigo);
  const brlN = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  return (
    <Card delay={0.12} className="mt-4">
      <Head
        icon={ShoppingBag}
        title="Cupons nos produtos da grade"
        sub={r ? `${com.length} de ${r.produtos.length} produtos conferidos com cupom · ${r.contagem.pendentes} na fila para conferir` : <Skel w={240} h={10} />}
      />
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {!r
          ? [0, 1, 2].map((i) => (
              <div key={i} className="flex gap-3 rounded-[20px] bg-muted/70 p-3">
                <Skel w={64} h={64} round="lg" className="shrink-0" />
                <div className="flex flex-1 flex-col gap-2 pt-1">
                  <Skel w="85%" h={11} />
                  <Skel w="50%" h={10} />
                </div>
              </div>
            ))
          : com.map((p) => (
              <div key={p.pkey} className="flex min-w-0 gap-3 rounded-[20px] bg-muted/70 p-3">
                <div className="flex size-16 shrink-0 flex-col items-center justify-center rounded-[16px] bg-accent text-accent-foreground">
                  <span className="text-[16px] font-extrabold leading-none">{p.pct ? `${p.pct}%` : p.valor ? `R$${brlN(p.valor)}` : "🎟️"}</span>
                  <span className="mt-0.5 text-[10px] font-bold">{p.pct || p.valor ? "OFF" : "CÓDIGO"}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 text-[13px] font-semibold leading-snug" title={p.titulo || p.pkey}>
                    {p.titulo || p.pkey}
                  </div>
                  <div className="mt-1 truncate text-[11.5px] text-muted-foreground" title={p.texto || ""}>
                    {p.codigo ? <b className="font-mono text-foreground">{p.codigo}</b> : "Sem código, é tocar em Aplicar"}
                    {p.minimo ? ` · mín. R$ ${brlN(p.minimo)}` : ""}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2 text-[11.5px]">
                    <span className="text-muted-foreground">visto {when(p.checked_at)}</span>
                    <a href={p.url} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                      Produto <ExternalLink className="size-3" />
                    </a>
                  </div>
                </div>
              </div>
            ))}
      </div>
      {r && !com.length ? <p className="py-8 text-center text-[13px] text-muted-foreground">Nenhum produto da grade com cupom visto nas últimas 48h.</p> : null}
    </Card>
  );
}


/* ---------------- códigos dos sites de cupons (Promobit, Cuponomia, Méliuz) ---------------- */

type Sites = {
  fontes: { id: string; nome: string; url: string }[];
  coleta: { at: string | null; res: { fonte: string; status: number; cupons: number; erro?: string }[] };
  cupons: { code: string; fontes: string; titulo: string; regras: string; pct: number | null; valor: number | null; minimo: number | null; teto: number | null; categoria: string | null; categoriaNome: string; usos: number | null; last_seen: string }[];
};

function regraTxt(c: Sites["cupons"][number]) {
  const p: string[] = [];
  if (c.pct) p.push(`${c.pct}% OFF`);
  else if (c.valor) p.push(`${brl(c.valor)} OFF`);
  if (c.minimo && c.minimo > 1) p.push(`acima de ${brl(c.minimo)}`);
  if (c.teto && c.pct) p.push(`até ${brl(c.teto)}`);
  return p.join(" · ");
}

function SitesCupons() {
  const { data, reload } = useApi<Sites>("/api/cupons/sites", 120000);
  const [lendo, setLendo] = React.useState(false);
  const [filtro, setFiltro] = React.useState<"posts" | "todos">("posts");
  const nome = (id: string) => data?.fontes.find((f) => f.id === id)?.nome || id;
  const usavel = (c: Sites["cupons"][number]) => !!c.categoria && c.categoria !== "marca" && c.minimo != null;
  const rows = (data?.cupons || []).filter((c) => filtro === "todos" || usavel(c));
  async function ler() {
    setLendo(true);
    try {
      const r = await api<{ res: Sites["coleta"]["res"] }>("/api/cupons/sites", { method: "POST", json: { acao: "coletar" } });
      toast.success(`${r.res.reduce((a, x) => a + x.cupons, 0)} códigos lidos`);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLendo(false);
    }
  }
  return (
    <Card delay={0.14} className="mt-4">
      <Head
        icon={Globe}
        title="Códigos dos sites de cupons"
        sub={data ? `${data.cupons.length} códigos do ML · lidos ${when(data.coleta.at)} · só consulta: não entram sozinhos nos posts (podem estar esgotados)` : <Skel w={240} h={10} />}
        right={
          <button onClick={ler} disabled={lendo || !data} className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-[13px] font-semibold hover:border-primary hover:text-primary disabled:opacity-60">
            <RefreshCw className={cn("size-4", lendo && "animate-spin")} /> {lendo ? "Lendo…" : "Ler agora"}
          </button>
        }
      />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {data
          ? data.fontes.map((f) => {
              const r = data.coleta.res.find((x) => x.fonte === f.id);
              return (
                <a key={f.id} href={f.url} target="_blank" rel="noreferrer" className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold", r?.erro ? "bg-danger/10 text-danger" : "bg-muted text-foreground/80 hover:text-primary")}>
                  {f.nome} <span className="tabular-nums text-muted-foreground">{r ? (r.erro ? r.erro : r.cupons) : "—"}</span>
                </a>
              );
            })
          : [0, 1, 2].map((i) => <Skel key={i} w={110} h={26} />)}
        <div className="ml-auto flex rounded-full bg-muted p-1 text-[12px] font-semibold">
          {(["posts", "todos"] as const).map((k) => (
            <button key={k} onClick={() => setFiltro(k)} className={cn("h-7 rounded-full px-3", filtro === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}>
              {k === "posts" ? "De categoria" : "Todos"}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[760px] table-fixed text-left">
          <colgroup>
            <col className="w-[190px]" />
            <col />
            <col className="w-[150px]" />
            <col className="w-[170px]" />
          </colgroup>
          <thead>
            <tr className="text-[12px] text-muted-foreground">
              <th className="pb-2 pl-3 font-medium">Código</th>
              <th className="pb-2 font-medium">Regra</th>
              <th className="pb-2 font-medium">Vale em</th>
              <th className="pb-2 pr-3 font-medium">Fontes</th>
            </tr>
          </thead>
          <tbody>
            {!data
              ? [0, 1, 2, 3].map((i) => (
                  <tr key={i} className="odd:bg-muted/70 [&>td:first-child]:rounded-l-2xl [&>td:last-child]:rounded-r-2xl">
                    <td className="py-3 pl-3"><Skel w={120} h={12} /></td>
                    <td><Skel w={[240, 180, 260, 200][i]} h={11} /></td>
                    <td><Skel w={90} h={22} /></td>
                    <td className="pr-3"><Skel w={120} h={10} /></td>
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
                        <span className="truncate">{c.code}</span> <Copy className="size-3 shrink-0 text-muted-foreground" />
                      </button>
                    </td>
                    <td className="truncate pr-3" title={`${c.titulo} — ${c.regras}`}>
                      <b className="font-semibold">{regraTxt(c) || "—"}</b>
                      <span className="text-muted-foreground"> · {c.titulo}</span>
                    </td>
                    <td>
                      <span className={cn("inline-flex max-w-full truncate rounded-full px-2.5 py-1 text-[11px] font-semibold", usavel(c) ? "bg-primary-soft text-primary" : "bg-card text-muted-foreground")}>{c.categoriaNome}</span>
                    </td>
                    <td className="pr-3 text-[12px] leading-tight text-muted-foreground">
                      <div className="truncate">{c.fontes.split(",").map(nome).join(", ")}</div>
                      {c.usos ? <div className="truncate text-[11px]">{c.usos} usos hoje</div> : null}
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
        {data && !rows.length ? <p className="py-8 text-center text-[13px] text-muted-foreground">{filtro === "posts" ? "Nenhum código de categoria agora." : "Nenhum código lido ainda."}</p> : null}
      </div>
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
    const a = app2r();
    if (a?.cupons) {
      await a.cupons("rodar");
      toast.success("O robô do app está lendo Meus cupons");
      setTimeout(() => {
        reload();
        setSyncing(false);
      }, 8000);
      return;
    }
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
  const robo = useApi<Robo>("/api/cupons/robo", 30000);
  async function togglePosts(v: boolean) {
    if (!robo.data) return;
    robo.setData({ ...robo.data, nosPosts: v });
    try {
      await api("/api/cupons/robo", { method: "POST", json: { acao: "posts", ligado: v } });
    } catch (e) {
      toast.error((e as Error).message);
      robo.reload();
    }
  }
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
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Hero d={data} onToggle={toggle} />
        <RoboCard r={robo.data ?? null} onTogglePosts={togglePosts} reload={robo.reload} d={data} />
        <div className="md:col-span-2 xl:col-span-1">
          <Preview d={data} onSend={send} />
        </div>
      </div>
      <SitesCupons />
      <ProdutosCupom r={robo.data ?? null} />
      <BabyList d={data} />
      <MyCoupons />
    </div>
  );
}
