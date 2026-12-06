"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Wallet, RefreshCw, Megaphone, AudioLines, Bot, KeyRound, Save, Loader2, CalendarDays, AlertTriangle, ExternalLink, BarChart3 } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { Skel } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { CostsReport, CostBlock } from "@/lib/costs";

const EASE = [0.23, 1, 0.32, 1] as const;
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const usd = (v: number) => `US$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: v < 1 && v > 0 ? 4 : 2 })}`;
const money = (v: number, c: "BRL" | "USD") => (c === "USD" ? usd(v) : brl(v));
const nf = new Intl.NumberFormat("pt-BR");
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const dm = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;

const FEATURE: Record<string, string> = {
  agente: "Agente da fila (aprova ofertas)",
  "agente-nicho": "Agente do nicho (filtra produtos)",
  "instagram-dm": "Instagram: DM automática",
  "instagram-legenda": "Instagram: legendas",
  extracao: "Leitura de mensagens",
};

function Card({ className, children, delay = 0 }: { className?: string; children: React.ReactNode; delay?: number }) {
  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.35, ease: EASE }} className={cn("min-w-0 rounded-[26px] bg-card p-5", className)}>
      {children}
    </motion.section>
  );
}

function Head({ icon: Icon, title, sub, right }: { icon: React.ElementType; title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border text-foreground/70">
          <Icon className="size-[17px]" strokeWidth={1.9} />
        </span>
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold">{title}</h2>
          {sub ? <p className="text-[12px] text-muted-foreground">{sub}</p> : null}
        </div>
      </div>
      {right}
    </div>
  );
}

function StatusChip({ status }: { status?: CostBlock["status"] }) {
  if (!status) return <Skel w={74} h={24} />;
  const map = {
    api: ["Valor real", "bg-accent text-accent-foreground"],
    estimativa: ["Estimativa", "bg-amber-50 text-warning"],
    "sem-chave": ["Falta chave", "bg-muted text-muted-foreground"],
    erro: ["Erro", "bg-red-50 text-danger"],
  } as const;
  const [label, cls] = map[status];
  return <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap", cls)}>{label}</span>;
}

/* ---------- total do mês ---------- */

function Total({ d }: { d: CostsReport | null }) {
  const progress = d ? Math.round((d.month.day / d.month.daysInMonth) * 100) : 0;
  return (
    <Card className="flex h-full flex-col gap-4">
      <Head icon={Wallet} title="Total do mês" sub={d ? `Meta Ads + ElevenLabs + Claude · ${d.month.label}` : <Skel w={170} h={10} />} />
      <div className="relative flex flex-1 flex-col overflow-hidden rounded-[22px] bg-primary p-5 text-white">
        <div className="pointer-events-none absolute -top-16 -right-10 size-44 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -right-16 -bottom-20 size-48 rounded-full bg-white/5" />
        <div className="relative text-[12px] text-white/75">Gasto até hoje</div>
        <div className="relative mt-1 text-[36px] leading-none font-extrabold tracking-tight tabular-nums">
          {d ? brl(d.totalBrl.spent) : <Skel onGreen w={150} h={32} className="my-[2px] !align-top" />}
        </div>
        <div className="relative mt-4 text-[12px] text-white/75">Previsão para o mês</div>
        <div className="relative mt-1 text-[20px] font-bold tabular-nums">{d ? brl(d.totalBrl.forecast) : <Skel onGreen w={110} h={20} />}</div>
        <div className="relative mt-auto pt-5">
          <div className="h-1.5 overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-accent" style={{ width: `${progress}%` }} />
          </div>
          <div className="mt-2 flex justify-between text-[11.5px] text-white/80">
            <span>{d ? `Dia ${d.month.day} de ${d.month.daysInMonth}` : <Skel onGreen w={80} h={9} />}</span>
            <span>{d ? `US$ 1 = ${d.fx.rate.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}${d.fx.source === "valor padrão" ? " (aprox.)" : ""}` : <Skel onGreen w={70} h={9} />}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

/* ---------- cartão de cada serviço ---------- */

function Service({
  icon,
  title,
  sub,
  block,
  fx,
  delay,
  children,
}: {
  icon: React.ElementType;
  title: string;
  sub: string;
  block?: CostBlock;
  fx?: number;
  delay: number;
  children?: React.ReactNode;
}) {
  const inBrl = (v: number) => (block?.currency === "USD" && fx ? v * fx : v);
  const off = block && (block.status === "sem-chave" || (block.status === "erro" && !block.spent));
  return (
    <Card delay={delay} className="flex h-full flex-col">
      <Head icon={icon} title={title} sub={sub} right={<StatusChip status={block?.status} />} />
      <div className="mt-5 text-[12px] text-muted-foreground">Gasto no mês</div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className={cn("text-[28px] leading-none font-extrabold tracking-tight tabular-nums", off && "text-muted-foreground")}>
          {block ? (off ? "—" : brl(inBrl(block.spent))) : <Skel w={120} h={26} />}
        </span>
        {block && !off && block.currency === "USD" ? <span className="text-[12px] text-muted-foreground tabular-nums">{usd(block.spent)}</span> : null}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 rounded-[16px] bg-muted px-3.5 py-2.5 text-[12.5px]">
        <span className="text-muted-foreground">Previsão do mês</span>
        <span className="font-semibold tabular-nums">{block ? (off ? "—" : brl(inBrl(block.forecast))) : <Skel w={70} h={10} />}</span>
      </div>
      {children}
      <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">{block ? block.note : <Skel w="90%" h={9} />}</p>
      {block?.error ? (
        <p className="mt-1.5 flex items-start gap-1.5 text-[11.5px] leading-relaxed break-words text-danger">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          <span className="min-w-0">{block.error}</span>
        </p>
      ) : null}
    </Card>
  );
}

function ElevenUsage({ d }: { d: CostsReport | null }) {
  const e = d?.eleven;
  if (d && (!e || e.status !== "api")) return null;
  const pct = e?.limit ? Math.min(100, Math.round(((e.chars || 0) / e.limit) * 100)) : 0;
  return (
    <div className="mt-3">
      <div className="flex justify-between gap-2 text-[12px]">
        <span className="text-muted-foreground">{e ? `Plano ${e.tier || "—"} · caracteres` : <Skel w={110} h={9} />}</span>
        <span className="font-semibold tabular-nums">{e ? `${nf.format(e.chars || 0)} / ${nf.format(e.limit || 0)}` : <Skel w={80} h={9} />}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full", pct > 85 ? "bg-warning" : "bg-primary")} style={{ width: `${pct}%` }} />
      </div>
      {e?.resetAt ? <div className="mt-1.5 text-[11px] text-muted-foreground">Renova em {new Date(e.resetAt * 1000).toLocaleDateString("pt-BR")}</div> : null}
    </div>
  );
}

function ClaudeUsage({ d }: { d: CostsReport | null }) {
  const c = d?.claude;
  return (
    <div className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
      <div className="rounded-[16px] border border-border px-3 py-2">
        <div className="text-muted-foreground">Chamadas</div>
        <div className="mt-0.5 font-semibold tabular-nums">{c ? nf.format(c.calls) : <Skel w={40} h={10} />}</div>
      </div>
      <div className="rounded-[16px] border border-border px-3 py-2">
        <div className="text-muted-foreground">Tokens</div>
        <div className="mt-0.5 font-semibold tabular-nums">{c ? nf.format(c.tokensIn + c.tokensOut) : <Skel w={60} h={10} />}</div>
      </div>
    </div>
  );
}

/* ---------- gasto por dia ---------- */

function Daily({ d }: { d: CostsReport | null }) {
  const days: { day: string; meta: number; claude: number }[] = [];
  if (d) {
    const start = new Date(d.month.startSp + "T12:00:00Z");
    for (let i = 0; i < d.month.day; i++) {
      const day = new Date(start.getTime() + i * 86400e3).toISOString().slice(0, 10);
      const m = d.meta.days.find((x) => x.day === day)?.spend || 0;
      const c = (d.claude.days.find((x) => x.day === day)?.usd || 0) * d.fx.rate;
      days.push({ day, meta: d.meta.currency === "USD" ? m * d.fx.rate : m, claude: c });
    }
  }
  const max = Math.max(0.01, ...days.map((x) => x.meta + x.claude));
  const [hover, setHover] = React.useState<number | null>(null);
  const focus = hover ?? (days.length ? days.length - 1 : null);
  const f = focus !== null ? days[focus] : null;
  return (
    <Card delay={0.16} className="flex h-full flex-col">
      <Head
        icon={BarChart3}
        title="Gasto por dia"
        sub="Meta Ads e Claude, em reais · ElevenLabs é mensal"
        right={
          <div className="hidden items-center gap-3 text-[11.5px] text-muted-foreground sm:flex">
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-primary" /> Meta Ads</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-accent-strong" /> Claude</span>
          </div>
        }
      />
      <div className="mt-4 flex min-h-[22px] flex-wrap items-baseline gap-x-3 gap-y-1 text-[12.5px]">
        {f ? (
          <>
            <span className="font-bold">{dm(f.day)}</span>
            <span className="text-muted-foreground">Meta <b className="text-foreground tabular-nums">{brl(f.meta)}</b></span>
            <span className="text-muted-foreground">Claude <b className="text-foreground tabular-nums">{brl(f.claude)}</b></span>
          </>
        ) : d ? (
          <span className="text-muted-foreground">Sem gasto registrado ainda.</span>
        ) : (
          <Skel w={220} h={10} />
        )}
      </div>
      <div className="mt-3 flex min-h-[170px] flex-1 items-end gap-[3px] sm:gap-1.5" onMouseLeave={() => setHover(null)}>
        {!d
          ? Array.from({ length: 14 }, (_, i) => <Skel key={i} w="100%" h={30 + ((i * 37) % 110)} round="lg" className="!rounded-[6px]" />)
          : days.map((x, i) => {
              const total = x.meta + x.claude;
              const h = total ? Math.max(4, (total / max) * 100) : 2;
              return (
                <div key={x.day} onMouseEnter={() => setHover(i)} className="flex h-full min-w-0 flex-1 cursor-default flex-col justify-end">
                  <div className={cn("mx-auto flex w-full max-w-[36px] flex-col overflow-hidden rounded-[6px] transition-opacity", focus === i ? "opacity-100" : "opacity-70")} style={{ height: `${h}%` }}>
                    {total ? (
                      <>
                        <div className="bg-accent-strong" style={{ height: `${(x.claude / total) * 100}%` }} />
                        <div className="flex-1 bg-primary" />
                      </>
                    ) : (
                      <div className="h-full bg-border" />
                    )}
                  </div>
                </div>
              );
            })}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
        {d ? (
          <>
            <span>{dm(d.month.startSp)}</span>
            <span>{dm(d.month.today)}</span>
          </>
        ) : (
          <>
            <Skel w={34} h={9} />
            <Skel w={34} h={9} />
          </>
        )}
      </div>
    </Card>
  );
}

/* ---------- campanhas e onde o Claude gasta ---------- */

const STATUS_PT: Record<string, string> = {
  ACTIVE: "Ativa",
  PAUSED: "Pausada",
  CAMPAIGN_PAUSED: "Pausada",
  ARCHIVED: "Arquivada",
  DELETED: "Apagada",
  IN_PROCESS: "Em análise",
  WITH_ISSUES: "Com problema",
};

function Campaigns({ d }: { d: CostsReport | null }) {
  const m = d?.meta;
  const cur = m?.currency || "BRL";
  return (
    <Card delay={0.2} className="flex h-full flex-col">
      <Head icon={Megaphone} title="Campanhas do Meta Ads" sub={m?.account ? `${m.account.name} · ${m.account.id}` : "Gasto de cada campanha no mês"} />
      <div className="mt-4 flex flex-col divide-y divide-border">
        {!d
          ? [0, 1, 2].map((i) => (
              <div key={i} className="flex items-center justify-between gap-3 py-3">
                <Skel w={[180, 150, 200][i]} h={11} />
                <Skel w={60} h={11} />
              </div>
            ))
          : m && m.campaigns.length
            ? m.campaigns.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-semibold">{c.name}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11.5px] text-muted-foreground">
                      <span className={cn("font-semibold", c.status === "ACTIVE" ? "text-primary" : "")}>{STATUS_PT[c.status] || c.status.toLowerCase()}</span>
                      {c.dailyBudget ? <span>· {money(c.dailyBudget, cur)}/dia</span> : null}
                    </div>
                  </div>
                  <span className="shrink-0 text-[13px] font-bold tabular-nums">{money(c.spent, cur)}</span>
                </div>
              ))
            : (
              <p className="py-3 text-[12.5px] text-muted-foreground">
                {m?.status === "api" ? "Nenhuma campanha nesta conta." : "As campanhas aparecem aqui quando o painel conseguir ler o Meta Ads."}
              </p>
            )}
      </div>
    </Card>
  );
}

function ClaudeBreakdown({ d }: { d: CostsReport | null }) {
  const c = d?.claude;
  const max = Math.max(0.000001, ...(c?.byFeature || []).map((x) => x.usd));
  return (
    <Card delay={0.24} className="flex h-full flex-col">
      <Head icon={Bot} title="Onde o Claude gasta" sub="Pelas chamadas registradas no painel neste mês" />
      <div className="mt-4 flex flex-col gap-3.5">
        {!c
          ? [0, 1, 2].map((i) => (
              <div key={i} className="flex flex-col gap-2">
                <div className="flex justify-between"><Skel w={150} h={10} /><Skel w={50} h={10} /></div>
                <Skel w="100%" h={6} />
              </div>
            ))
          : c.byFeature.length
            ? c.byFeature.map((x) => (
                <div key={x.feature}>
                  <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                    <span className="min-w-0 truncate font-medium">{FEATURE[x.feature] || x.feature}</span>
                    <span className="shrink-0 tabular-nums"><b>{usd(x.usd)}</b> <span className="text-muted-foreground">· {nf.format(x.calls)}×</span></span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-accent-strong" style={{ width: `${Math.max(3, (x.usd / max) * 100)}%` }} />
                  </div>
                </div>
              ))
            : <p className="text-[12.5px] text-muted-foreground">Nenhuma chamada registrada ainda. O registro começa a contar a partir desta versão do painel.</p>}
        {c && c.byModel.length ? (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {c.byModel.map((m) => (
              <span key={m.model} className="rounded-full bg-muted px-2.5 py-1 text-[11px] text-muted-foreground">
                {m.model || "modelo ?"} · {nf.format(m.calls)}×
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </Card>
  );
}

/* ---------- chaves ---------- */

type KeySettings = { metaAdsToken: string; metaAdAccountId: string; elevenlabsApiKey: string; anthropicAdminKey: string };
const INPUT =
  "h-10 w-full min-w-0 rounded-full border border-border bg-muted px-4 text-[13px] outline-none transition-colors placeholder:text-muted-foreground focus:border-primary focus:bg-card";

function Keys({ d, onSaved }: { d: CostsReport | null; onSaved: () => void }) {
  const { data: s } = useApi<KeySettings>("/api/settings");
  const [form, setForm] = React.useState<KeySettings | null>(null);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (s && !form) setForm({ metaAdsToken: s.metaAdsToken || "", metaAdAccountId: s.metaAdAccountId || "", elevenlabsApiKey: s.elevenlabsApiKey || "", anthropicAdminKey: s.anthropicAdminKey || "" });
  }, [s, form]);
  async function save() {
    if (!form) return;
    setBusy(true);
    try {
      await api("/api/settings", { method: "PUT", json: form });
      toast.success("Chaves salvas. Atualizando os custos…");
      onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const field = (k: keyof KeySettings, label: string, placeholder: string, hint: React.ReactNode) => (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-[12px] font-semibold text-foreground/80">{label}</span>
      {form ? (
        <input
          className={INPUT}
          type={k === "metaAdAccountId" ? "text" : "password"}
          autoComplete="off"
          placeholder={placeholder}
          value={form[k]}
          onChange={(e) => setForm({ ...form, [k]: e.target.value })}
        />
      ) : (
        <Skel w="100%" h={40} />
      )}
      <span className="text-[11px] leading-relaxed text-muted-foreground">{hint}</span>
    </label>
  );
  const link = (href: string, t: string) => (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-semibold text-primary hover:underline">
      {t} <ExternalLink className="size-3" />
    </a>
  );
  return (
    <Card delay={0.28}>
      <Head
        icon={KeyRound}
        title="Chaves dos custos"
        sub="Só leitura de gasto e uso. Ficam guardadas no painel, nunca aparecem inteiras."
        right={
          <button
            onClick={save}
            disabled={!form || busy}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold text-white transition-colors hover:bg-primary-strong disabled:opacity-60"
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            <span className="hidden sm:inline">Salvar</span>
          </button>
        }
      />
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {field(
          "metaAdsToken",
          "Token do Meta Ads (ads_read)",
          d?.keys.metaFromInstagram ? "Usando o token do Instagram" : "EAAG…",
          <>Vazio = tenta o token do Instagram. Crie em {link("https://business.facebook.com/settings/system-users", "Usuários do sistema")} com a permissão ads_read.</>,
        )}
        {field("metaAdAccountId", "Conta de anúncios", "act_123456789 (opcional)", "Vazio = a primeira conta que o token enxerga.")}
        {field("elevenlabsApiKey", "Chave da API do ElevenLabs", "sk_…", <>Em {link("https://elevenlabs.io/app/settings/api-keys", "ElevenLabs › API Keys")}, com acesso a “User” (leitura).</>)}
        {field(
          "anthropicAdminKey",
          "Admin API key da Anthropic (opcional)",
          "sk-ant-admin…",
          <>Dá o custo exato do Claude. Sem ela, o painel estima pelas chamadas. Crie em {link("https://console.anthropic.com/settings/admin-keys", "Console › Admin keys")}.</>,
        )}
      </div>
    </Card>
  );
}

/* ---------- tela ---------- */

export default function Custos() {
  const [force, setForce] = React.useState(0);
  const { data: d, reload, setData } = useApi<CostsReport>("/api/costs", 5 * 60e3);
  const [spin, setSpin] = React.useState(false);
  async function refresh() {
    setSpin(true);
    try {
      setData(await api<CostsReport>("/api/costs?force=1"));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setTimeout(() => setSpin(false), 400);
    }
  }
  React.useEffect(() => {
    if (force) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [force]);
  void reload;

  return (
    <div className="pr-1">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[30px] font-semibold tracking-tight sm:text-[34px]">
          Custos <span className="text-muted-foreground">do sistema</span>
        </h1>
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-2 rounded-full bg-card px-4 py-2.5 text-[13px] font-medium">
            <CalendarDays className="size-4 text-foreground/70" />
            {d ? d.month.label.charAt(0).toUpperCase() + d.month.label.slice(1) : <Skel w={96} h={10} />}
          </span>
          <button onClick={refresh} className="flex items-center gap-2 rounded-full bg-card px-4 py-2.5 text-[13px] font-semibold transition-colors hover:bg-primary-soft">
            <RefreshCw className={cn("size-4", spin && "animate-spin")} /> Atualizar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
        <div className="md:col-span-2 xl:col-span-4">
          <Total d={d} />
        </div>
        <div className="md:col-span-2 xl:col-span-8">
          <Daily d={d} />
        </div>

        <div className="xl:col-span-4">
          <Service icon={Megaphone} title="Meta Ads" sub="Gasto das campanhas" block={d?.meta} fx={d?.fx.rate} delay={0.04} />
        </div>
        <div className="xl:col-span-4">
          <Service icon={AudioLines} title="ElevenLabs" sub="Voz dos vídeos (assinatura)" block={d?.eleven} fx={d?.fx.rate} delay={0.08}>
            <ElevenUsage d={d} />
          </Service>
        </div>
        <div className="md:col-span-2 xl:col-span-4">
          <Service icon={Bot} title="Claude" sub="API da Anthropic" block={d?.claude} fx={d?.fx.rate} delay={0.12}>
            <ClaudeUsage d={d} />
          </Service>
        </div>

        <div className="md:col-span-2 xl:col-span-7">
          <Campaigns d={d} />
        </div>
        <div className="md:col-span-2 xl:col-span-5">
          <ClaudeBreakdown d={d} />
        </div>

        <div className="md:col-span-2 xl:col-span-12">
          <Keys d={d} onSaved={() => setForce((n) => n + 1)} />
        </div>
      </div>
    </div>
  );
}
