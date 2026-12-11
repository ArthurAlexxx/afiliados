"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, RefreshCw, Send, Radio, Layers, Ban, Users } from "lucide-react";
import Link from "next/link";
import { useApi } from "@/lib/client";
import { Skel } from "@/components/ui/skeleton";
import { mlUrl } from "@/lib/ml";
import { cn } from "@/lib/utils";
import { Abas, GRUPOS, type GrupoId } from "@/components/grupo-tabs";
import type { PostRecente, ResumoGrupo } from "@/lib/painel";

/**
 * Dashboard no modelo das fontes (Arthur, 10/dez): o número leitor lê os grupos fonte, o painel monta o post e posta
 * nos nossos grupos. Um cartão por grupo (os dois iguais), a atividade dos 14 dias, as fontes que mais rendem e os
 * últimos posts com a fonte de onde vieram.
 */
type Resumo = { geradoEm: number; grupos: ResumoGrupo[]; recentes: PostRecente[]; porFonte: { fonte: string; nicho: GrupoId; n: number }[] };

const EASE = [0.23, 1, 0.32, 1] as const;
const nf = new Intl.NumberFormat("pt-BR");
const WEEK = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const wd = (d: string) => WEEK[new Date(d + "T12:00:00Z").getUTCDay()];
const brl = (v: number | null) => (v == null ? "" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const curto = (id: GrupoId) => (id === "bebe" ? "Mamãe & Bebê" : "Estilo Masculino");

function Card({ className, children, delay = 0 }: { className?: string; children: React.ReactNode; delay?: number }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35, ease: EASE }}
      className={cn("min-w-0 rounded-[26px] bg-card p-5", className)}
    >
      {children}
    </motion.section>
  );
}

function CardTitle({ title, sub, icon: Icon, action }: { title: string; sub?: string; icon?: React.ElementType; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {Icon ? (
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border text-foreground/70">
            <Icon className="size-[17px]" strokeWidth={1.9} />
          </span>
        ) : null}
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold">{title}</h2>
          {sub ? <p className="mt-0.5 text-[12px] text-muted-foreground">{sub}</p> : null}
        </div>
      </div>
      {action}
    </div>
  );
}

function haQuanto(iso: string | null) {
  if (!iso) return "nenhum post ainda";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return "último post agora";
  if (m < 60) return `último post há ${m} min`;
  if (m < 1440) return `último post há ${Math.floor(m / 60)} h`;
  return `último post há ${Math.floor(m / 1440)} d`;
}

/* ---------- cartão de cada grupo ---------- */

function Numero({ label, value, tone }: { label: string; value: React.ReactNode; tone?: "danger" }) {
  return (
    <div className="min-w-0 rounded-[18px] bg-muted/70 px-3.5 py-3">
      <div className="truncate text-[11.5px] text-muted-foreground">{label}</div>
      <div className={cn("mt-0.5 text-[20px] font-extrabold tabular-nums", tone === "danger" && "text-danger")}>{value}</div>
    </div>
  );
}

function GrupoCard({ g, id, delay }: { g: ResumoGrupo | undefined; id: GrupoId; delay: number }) {
  const nome = GRUPOS.find((x) => x.id === id)!.label;
  const l = g?.leitura;
  const barradas = l ? l.lidas - l.foram : 0;
  return (
    <Card delay={delay} className="flex h-full flex-col gap-4">
      <CardTitle
        title={nome}
        sub={g ? g.grupo || "Grupo ainda não marcado em Grupos" : undefined}
        action={
          <Link href={`/posts?grupo=${id}`} aria-label={`Posts de ${nome}`} className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border text-foreground/70 hover:bg-muted">
            <ArrowUpRight className="size-[17px]" />
          </Link>
        }
      />
      {!g && <Skel w={180} h={10} className="-mt-3" />}
      <div className="relative overflow-hidden rounded-[22px] bg-primary p-5 text-white">
        <div className="pointer-events-none absolute -top-16 -right-10 size-44 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -right-16 -bottom-20 size-48 rounded-full bg-white/5" />
        <div className="relative flex items-center justify-between gap-2">
          <span className="text-[13px] font-bold">Postados hoje</span>
          {g ? (
            <span className={cn("flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold", g.ligado ? "bg-white/20" : "bg-black/25")}>
              <span className={cn("size-1.5 rounded-full", g.ligado ? "bg-accent" : "bg-white/60")} />
              {g.ligado ? "Recebendo" : "Desligado"}
            </span>
          ) : (
            <Skel onGreen w={70} h={22} />
          )}
        </div>
        <div className="relative mt-3 text-[38px] leading-none font-extrabold tracking-tight tabular-nums">
          {g ? nf.format(g.hoje.postados) : <Skel onGreen w={64} h={32} className="my-[3px] !align-top" />}
        </div>
        <div className="relative mt-4 flex items-center justify-between gap-2 text-[11.5px] text-white/80">
          <span className="truncate">{g ? haQuanto(g.ultimoPost) : <Skel onGreen w={110} h={10} />}</span>
          {g ? (
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2 py-0.5">
              <Users className="size-3" /> {g.membros != null ? nf.format(g.membros) : "—"}
            </span>
          ) : (
            <Skel onGreen w={40} h={10} />
          )}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Numero label="Para enviar" value={g ? g.hoje.fila : <Skel w={24} h={18} />} />
        <Numero label="Falharam" value={g ? g.hoje.falhas : <Skel w={24} h={18} />} tone={g?.hoje.falhas ? "danger" : undefined} />
        <Numero label="Grupos fonte" value={g ? g.fontes : <Skel w={24} h={18} />} />
      </div>
      <div className="mt-auto rounded-[20px] border border-border p-4">
        <div className="flex items-center justify-between gap-2 text-[12.5px]">
          <span className="font-semibold">Ofertas lidas nas fontes, 24 h</span>
          <Link href={`/fontes?grupo=${id}`} className="shrink-0 text-[12px] font-semibold text-primary hover:underline">
            Ver fontes
          </Link>
        </div>
        {!g ? (
          <div className="mt-3 flex flex-col gap-2">
            <Skel w="100%" h={8} />
            <Skel w={160} h={10} />
            <Skel w={200} h={10} />
          </div>
        ) : !l ? (
          <p className="mt-2 text-[12px] text-muted-foreground">A leitura das fontes ainda está carregando.</p>
        ) : (
          <>
            <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-muted" title={`${l.foram} foram ao grupo de ${l.lidas}`}>
              <div className="bg-primary" style={{ width: `${l.lidas ? (l.foram / l.lidas) * 100 : 0}%` }} />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground tabular-nums">
              <span>
                <b className="text-foreground">{nf.format(l.lidas)}</b> lidas
              </span>
              <span>
                <b className="text-primary">{nf.format(l.foram)}</b> foram ao grupo
              </span>
              <span>
                <b className="text-foreground">{nf.format(barradas)}</b> barradas
              </span>
            </div>
            {l.barradas.length ? (
              <ul className="mt-3 flex flex-col gap-1.5">
                {l.barradas.slice(0, 4).map((b) => (
                  <li key={b.motivo} className="flex items-center justify-between gap-3 text-[12px]">
                    <span className="flex min-w-0 items-center gap-2">
                      <Ban className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate">{b.motivo}</span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">{b.n}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        )}
      </div>
    </Card>
  );
}

/* ---------- atividade ---------- */

function Atividade({ grupos }: { grupos: ResumoGrupo[] | undefined }) {
  const [id, setId] = React.useState<GrupoId>("bebe");
  const g = grupos?.find((x) => x.nicho === id);
  const dias = g?.dias || [];
  const vals = dias.map((d) => d.n);
  const max = Math.max(1, ...vals);
  const step = Math.max(1, Math.ceil((max * 1.25) / 4));
  const top = step * 4;
  const ticks = [4, 3, 2, 1, 0].map((i) => i * step);
  const [hover, setHover] = React.useState<number | null>(null);
  const focus = hover ?? vals.length - 1;
  return (
    <Card delay={0.12} className="flex h-full flex-col">
      <CardTitle
        title="Posts por dia"
        sub="Últimos 14 dias"
        icon={Radio}
        action={<Abas value={id} onChange={setId} options={GRUPOS.map((x) => ({ id: x.id, label: curto(x.id) }))} className="bg-muted" />}
      />
      <div className="mt-6 flex min-h-[230px] flex-1 gap-3">
        <div className="flex flex-col justify-between pb-7 text-right text-[11px] text-muted-foreground tabular-nums">
          {ticks.map((t, ti) => (grupos ? <span key={t}>{t}</span> : <Skel key={ti} w={18} h={9} className="ml-auto" />))}
        </div>
        <div className="relative flex min-w-0 flex-1 flex-col">
          <div className="pointer-events-none absolute inset-x-0 top-0 bottom-7 flex flex-col justify-between">
            {ticks.map((t) => (
              <div key={t} className="border-t border-dashed border-border" />
            ))}
          </div>
          <div className="relative flex flex-1 justify-around gap-2 sm:gap-3" onMouseLeave={() => setHover(null)}>
            {(grupos ? dias : Array.from({ length: 14 }, (_, i) => ({ day: String(i), n: 0 }))).map((d, i) => {
              const v = vals[i] || 0;
              const h = (v / top) * 100;
              const on = i === focus;
              return (
                <div key={d.day} className="flex h-full w-full max-w-[64px] flex-col items-center" onMouseEnter={() => setHover(i)}>
                  <div className="relative flex w-full flex-1 items-end">
                    {grupos && on && v > 0 && (
                      <div className="absolute left-1/2 z-10 flex -translate-x-1/2 translate-y-[7px] flex-col items-center" style={{ bottom: `${h}%` }}>
                        <span className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-accent-foreground">{nf.format(v)}</span>
                        <span className="mt-1 h-3 w-px bg-primary" />
                        <span className="size-3.5 rounded-full border-[3px] border-card bg-primary" />
                      </div>
                    )}
                    {!grupos ? (
                      <span className="skel block w-full rounded-full" style={{ height: `${[48, 70, 56, 86, 62, 78, 52, 60, 44, 72, 66, 80, 58, 74][i]}%` }} />
                    ) : (
                      <motion.div
                        key={id}
                        initial={{ height: 0 }}
                        animate={{ height: `${Math.max(h, v ? 4 : 1.5)}%` }}
                        transition={{ delay: i * 0.04, duration: 0.55, ease: EASE }}
                        className={cn("w-full rounded-full", on ? "bar-hatch-strong" : "bar-hatch")}
                      />
                    )}
                  </div>
                  <span className={cn("flex h-7 items-end text-[10.5px] whitespace-nowrap uppercase", on ? "font-bold text-foreground" : "text-muted-foreground")}>
                    {!grupos ? "" : i === dias.length - 1 ? "hoje" : `${wd(d.day)} ${Number(d.day.slice(8, 10))}`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Card>
  );
}

/* ---------- fontes ---------- */

function Fontes({ rows }: { rows: Resumo["porFonte"] | undefined }) {
  const max = Math.max(1, ...(rows || []).map((r) => r.n));
  return (
    <Card delay={0.16} className="flex h-full flex-col">
      <CardTitle title="Fontes que mais postam" sub="Posts enviados nos últimos 7 dias" icon={Layers} />
      <ul className="mt-4 flex flex-1 flex-col gap-3">
        {!rows
          ? [0, 1, 2, 3, 4, 5].map((i) => (
              <li key={i} className="flex flex-col gap-1.5">
                <Skel w={[180, 150, 200, 140, 170, 160][i]} h={11} />
                <Skel w="100%" h={6} />
              </li>
            ))
          : rows.map((r) => (
              <li key={r.nicho + r.fonte} className="min-w-0">
                <div className="flex items-center justify-between gap-3 text-[12.5px]">
                  <span className="truncate font-medium" title={r.fonte}>
                    {r.fonte}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{r.n}</span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(r.n / max) * 100}%` }} />
                  </div>
                  <span className="shrink-0 text-[10.5px] text-muted-foreground">{curto(r.nicho)}</span>
                </div>
              </li>
            ))}
        {rows && !rows.length && <li className="py-6 text-center text-[13px] text-muted-foreground">Nenhum post das fontes nos últimos 7 dias.</li>}
      </ul>
    </Card>
  );
}

/* ---------- últimos posts ---------- */

const STATUS: Record<string, { label: string; dot: string }> = {
  sent: { label: "Enviado", dot: "bg-primary" },
  failed: { label: "Falhou", dot: "bg-danger" },
};

function Thumb({ url }: { url: string | null }) {
  const [err, setErr] = React.useState(false);
  if (url && !err && /^https?:/.test(url)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" onError={() => setErr(true)} className="size-10 shrink-0 rounded-full bg-white object-contain ring-1 ring-border" />;
  }
  return <span className="size-10 shrink-0 rounded-full bg-primary-soft" />;
}

function Recentes({ rows }: { rows: PostRecente[] | undefined }) {
  return (
    <Card delay={0.2}>
      <CardTitle
        title="Últimos posts"
        sub="O que saiu nos nossos grupos agora há pouco, e de qual fonte veio"
        icon={Send}
        action={
          <Link href="/posts" className="rounded-full bg-muted px-4 py-2 text-[12.5px] font-semibold hover:bg-primary-soft">
            Ver todos
          </Link>
        }
      />
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[820px] table-fixed text-left">
          <colgroup>
            <col />
            <col className="w-[140px]" />
            <col className="w-[150px]" />
            <col className="w-[80px]" />
            <col className="w-[140px]" />
            <col className="w-[200px]" />
          </colgroup>
          <thead>
            <tr className="h-8 text-[12px] text-muted-foreground">
              <th className="pb-2 pl-2 font-medium">Produto</th>
              <th className="pb-2 font-medium">Preço</th>
              <th className="pb-2 font-medium">Grupo</th>
              <th className="pb-2 font-medium">Hora</th>
              <th className="pb-2 font-medium">Status</th>
              <th className="pr-2 pb-2 font-medium">Fonte</th>
            </tr>
          </thead>
          <tbody>
            {rows === undefined
              ? [0, 1, 2, 3, 4, 5].map((i) => (
                  <tr key={i} className="text-[13px] odd:bg-muted/70 [&>td:first-child]:rounded-l-2xl [&>td:last-child]:rounded-r-2xl">
                    <td className="py-2.5 pl-2">
                      <div className="flex items-center gap-3">
                        <Skel w={40} h={40} />
                        <Skel w={[220, 180, 250, 200, 170, 230][i]} h={11} />
                      </div>
                    </td>
                    <td>
                      <Skel w={70} h={11} />
                    </td>
                    <td>
                      <Skel w={90} h={11} />
                    </td>
                    <td>
                      <Skel w={36} h={11} />
                    </td>
                    <td>
                      <Skel w={70} h={11} />
                    </td>
                    <td className="pr-2">
                      <Skel w={140} h={11} />
                    </td>
                  </tr>
                ))
              : rows.map((r) => {
                  const s = STATUS[r.status] || { label: r.status, dot: "bg-gray-400" };
                  const d = r.quando ? new Date(r.quando) : null;
                  return (
                    <tr key={r.id} className="text-[13px] odd:bg-muted/70 [&>td:first-child]:rounded-l-2xl [&>td:last-child]:rounded-r-2xl">
                      <td className="py-2.5 pl-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <Thumb url={r.image_url} />
                          <a href={mlUrl(r.pkey, r.link) || undefined} target="_blank" rel="noreferrer" className="min-w-0 truncate font-semibold hover:text-primary hover:underline" title={r.title}>
                            {r.title}
                          </a>
                        </div>
                      </td>
                      <td className="whitespace-nowrap">
                        {r.por ? (
                          <span className="flex items-center gap-2">
                            <span className="font-semibold tabular-nums">{brl(r.por)}</span>
                            {r.pct ? <span className="rounded-full bg-accent px-2 py-0.5 text-[10.5px] font-bold text-accent-foreground">-{r.pct}%</span> : null}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="truncate pr-2">{r.grupo}</td>
                      <td className="tabular-nums">{d ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : "—"}</td>
                      <td className="whitespace-nowrap">
                        <span className="inline-flex items-center gap-2" title={r.error || undefined}>
                          <span className={cn("size-2 rounded-full", s.dot)} />
                          {s.label}
                        </span>
                      </td>
                      <td className="truncate pr-2" title={r.fonte}>
                        {r.fonte}
                      </td>
                    </tr>
                  );
                })}
          </tbody>
        </table>
        {rows && !rows.length && <p className="py-8 text-center text-[13px] text-muted-foreground">Nenhum post ainda.</p>}
      </div>
    </Card>
  );
}

export default function Dashboard() {
  const { data, reload } = useApi<Resumo>("/api/stats", 15000);
  const [spin, setSpin] = React.useState(false);
  async function refresh() {
    setSpin(true);
    await reload();
    setTimeout(() => setSpin(false), 400);
  }
  const grupo = (id: GrupoId) => data?.grupos.find((g) => g.nicho === id);
  const total = data ? data.grupos.reduce((t, g) => t + g.hoje.postados, 0) : null;

  return (
    <div className="pr-1">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[34px] font-semibold tracking-tight">
            Bem-vindo de volta, <span className="text-muted-foreground">Arthur</span>
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {total == null ? <Skel w={240} h={11} /> : `${nf.format(total)} posts hoje nos dois grupos, todos vindos dos grupos fonte.`}
          </p>
        </div>
        <button onClick={refresh} className="flex shrink-0 items-center gap-2 rounded-full bg-card px-4 py-2.5 text-[13px] font-semibold transition-colors hover:bg-primary-soft">
          <RefreshCw className={cn("size-4", spin && "animate-spin")} /> Atualizar
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
        <div className="h-full xl:col-span-4">
          <GrupoCard g={grupo("bebe")} id="bebe" delay={0} />
        </div>
        <div className="h-full xl:col-span-4">
          <GrupoCard g={grupo("masculino")} id="masculino" delay={0.04} />
        </div>
        <div className="md:col-span-2 xl:col-span-4">
          <Fontes rows={data?.porFonte} />
        </div>
        <div className="md:col-span-2 xl:col-span-12">
          <Atividade grupos={data?.grupos} />
        </div>
        <div className="md:col-span-2 xl:col-span-12">
          <Recentes rows={data?.recentes} />
        </div>
      </div>
    </div>
  );
}
