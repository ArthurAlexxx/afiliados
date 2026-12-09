"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { UserPlus, UserMinus, Users, Megaphone, Filter, Clock, MessagesSquare, LogOut, RefreshCw, Info, Globe, Timer, Coins } from "lucide-react";
import { api } from "@/lib/client";
import { Skel } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { Analise, Bucket } from "@/lib/analisegrupo";

/* Cores (validadas no dataviz para daltonismo): entradas = verde da marca, saídas = violeta. */
const ENT = "bg-primary";
const SAI = "bg-violet-500";
const EASE = [0.23, 1, 0.32, 1] as const;
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const nf = new Intl.NumberFormat("pt-BR");
const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const pct = (v: number | null) => (v == null ? "—" : `${Math.round(v * 100)}%`);
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const ORIGEM: Record<string, string> = { meta: "Anúncio (Meta)", google: "Google Ads", busca: "Busca orgânica", direto: "Direto / link", outro: "Outros sites" };

const hojeSP = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const menosDias = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) - n * 86400_000).toISOString().slice(0, 10);
const diaCurto = (d: string) => `${Number(d.slice(8, 10))} ${MESES[Number(d.slice(5, 7)) - 1]}`;
const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
function rotulo(b: Bucket, gran: Analise["granularidade"], variosDias: boolean) {
  if (gran === "dia") return diaCurto(b.t);
  const h = `${Number(b.t.slice(11, 13))}h`;
  return variosDias ? `${diaCurto(b.t.slice(0, 10))}, ${h}` : h;
}
const duracao = (min: number | null) => (min == null ? "—" : min < 60 ? `${min} min` : min < 48 * 60 ? `${n1(min / 60)} h` : `${Math.round(min / 1440)} dias`);

type Periodo = "hoje" | "ontem" | "7d" | "30d";
const PERIODOS: [Periodo, string][] = [
  ["hoje", "Hoje"],
  ["ontem", "Ontem"],
  ["7d", "7 dias"],
  ["30d", "30 dias"],
];
function intervalo(p: Periodo) {
  const h = hojeSP();
  if (p === "ontem") return { de: menosDias(h, 1), ate: menosDias(h, 1) };
  if (p === "7d") return { de: menosDias(h, 6), ate: h };
  if (p === "30d") return { de: menosDias(h, 29), ate: h };
  return { de: h, ate: h };
}

/* ---------- peças ---------- */

function Card({ className, children, delay = 0 }: { className?: string; children: React.ReactNode; delay?: number }) {
  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.35, ease: EASE }} className={cn("min-w-0 rounded-[26px] bg-card p-5", className)}>
      {children}
    </motion.section>
  );
}

function Head({ icon: Icon, title, sub, right }: { icon: React.ElementType; title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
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

function Legenda() {
  return (
    <div className="flex items-center gap-3 text-[11.5px] text-muted-foreground">
      <span className="flex items-center gap-1.5"><span className={cn("size-2.5 rounded-full", ENT)} /> Entradas</span>
      <span className="flex items-center gap-1.5"><span className={cn("size-2.5 rounded-full", SAI)} /> Saídas</span>
    </div>
  );
}

function Aviso({ children, tom = "info" }: { children: React.ReactNode; tom?: "info" | "erro" }) {
  return (
    <p className={cn("flex items-start gap-2 rounded-[16px] px-3.5 py-2.5 text-[12px] leading-relaxed", tom === "erro" ? "bg-red-50 text-danger" : "bg-muted text-muted-foreground")}>
      <Info className="mt-0.5 size-3.5 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/* ---------- números do topo ---------- */

function Tile({ icon: Icon, label, value, sub, destaque, delay }: { icon: React.ElementType; label: string; value: React.ReactNode; sub?: React.ReactNode; destaque?: boolean; delay: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35, ease: EASE }}
      className={cn("flex min-w-0 flex-col gap-2 rounded-[22px] p-4", destaque ? "bg-primary text-white" : "bg-card")}
    >
      <div className={cn("flex items-center gap-2 text-[12px]", destaque ? "text-white/80" : "text-muted-foreground")}>
        <Icon className="size-3.5 shrink-0" strokeWidth={2} />
        <span className="truncate">{label}</span>
      </div>
      <div className="truncate text-[24px] leading-none font-extrabold tracking-tight tabular-nums sm:text-[26px]">{value}</div>
      <div className={cn("min-h-[16px] truncate text-[11.5px]", destaque ? "text-white/75" : "text-muted-foreground")}>{sub}</div>
    </motion.div>
  );
}

function Numeros({ d }: { d: Analise | null }) {
  const r = d?.resumo;
  const sk = (w = 70) => <Skel w={w} h={22} onGreen={false} />;
  const tiles: [React.ElementType, string, React.ReactNode, React.ReactNode, boolean?][] = [
    [UserPlus, "Entradas", r ? nf.format(r.entradas) : sk(), r ? (r.entradas ? `${pct(r.retencao)} ainda no grupo` : "nenhuma no período") : null],
    [UserMinus, "Saídas", r ? nf.format(r.saidas + r.removidos) : sk(), r ? (r.removidos ? `${r.removidos} removido(s) por admin` : "todas por conta própria") : null],
    [Users, "Saldo do período", r ? `${r.liquido > 0 ? "+" : ""}${nf.format(r.liquido)}` : sk(), r ? (r.membrosAgora != null ? `${nf.format(r.membrosAgora)} pessoas no grupo agora` : "") : null],
    [Megaphone, "Gasto no Meta", r ? brl(r.gastoTotal) : sk(90), r ? (Math.abs(r.gastoTotal - r.gastoMedido) > 0.01 ? `${brl(r.gastoMedido)} desde o início da medição` : "no período") : null],
    [Coins, "Custo por entrada", r ? (r.custoEntrada != null ? brl(r.custoEntrada) : "—") : sk(80), r ? "gasto ÷ entradas" : null, true],
    [Coins, "Custo por membro que ficou", r ? (r.custoLiquido != null ? brl(r.custoLiquido) : "—") : sk(80), r ? "gasto ÷ (entradas − saídas)" : null],
    [Coins, "Custo por saída", r ? (r.custoSaida != null ? brl(r.custoSaida) : "—") : sk(80), r ? "gasto ÷ saídas" : null],
    [Timer, "Tempo até sair", r ? (r.medianaPermanenciaH != null ? duracao(Math.round(r.medianaPermanenciaH * 60)) : "—") : sk(60), r ? (r.saidas24h ? `${r.saidas24h} saíram em menos de 24 h` : "mediana de quem entrou e saiu") : null],
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {tiles.map(([icon, label, value, sub, destaque], i) => (
        <Tile key={label} icon={icon} label={label} value={value} sub={sub ?? <Skel w={110} h={9} />} destaque={destaque} delay={0.02 * i} />
      ))}
    </div>
  );
}

/* ---------- funil ---------- */

function Funil({ d }: { d: Analise | null }) {
  const f = d?.funil;
  const gasto = d?.resumo.gastoTotal || 0;
  const passos: { label: string; valor: number; nota?: string }[] = f
    ? [
        { label: "Impressões do anúncio", valor: f.impressoes, nota: "Meta" },
        { label: "Cliques no link", valor: f.cliquesLink, nota: "Meta" },
        { label: "Visitas na landing", valor: f.visitas, nota: `${nf.format(f.visitasMeta)} do anúncio · Meta conta ${nf.format(f.lpvMeta)}` },
        { label: "Cliques em entrar", valor: f.cliquesEntrar, nota: "botão da landing" },
        { label: "Entradas no grupo", valor: f.entradas, nota: "WhatsApp (todas as origens)" },
        { label: "Ainda no grupo", valor: f.ficaram },
      ]
    : [];
  const max = Math.max(1, ...passos.map((p) => p.valor));
  return (
    <Card delay={0.05} className="flex h-full flex-col gap-4">
      <Head icon={Filter} title="Funil anúncio → landing → grupo" sub="Quanto passa de uma etapa para a outra e quanto custou cada uma" />
      <div className="flex flex-col gap-2.5">
        {!f
          ? Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="flex flex-col gap-1.5">
                <div className="flex justify-between"><Skel w={120} h={10} /><Skel w={60} h={10} /></div>
                <Skel w={`${100 - i * 14}%`} h={22} round="lg" className="block !rounded-[8px]" />
              </div>
            ))
          : passos.map((p, i) => {
              const ant = i ? passos[i - 1].valor : null;
              const conv = ant ? p.valor / ant : null;
              return (
                <div key={p.label} className="min-w-0">
                  <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                    <span className="min-w-0 truncate font-semibold">{p.label}</span>
                    <span className="shrink-0 tabular-nums">
                      <b>{nf.format(p.valor)}</b>
                      {conv != null ? <span className="ml-1.5 text-muted-foreground">{pct(conv)}</span> : null}
                    </span>
                  </div>
                  <div className="mt-1 h-[22px] overflow-hidden rounded-[8px] bg-muted">
                    <div className="h-full rounded-[8px] bg-primary transition-[width] duration-500" style={{ width: `${Math.max(p.valor ? 1.5 : 0, (p.valor / max) * 100)}%`, opacity: 1 - i * 0.1 }} />
                  </div>
                  <div className="mt-0.5 flex justify-between gap-2 text-[11px] text-muted-foreground">
                    <span className="truncate">{p.nota}</span>
                    {gasto && p.valor && i ? <span className="shrink-0 tabular-nums">{brl(gasto / p.valor)} cada</span> : null}
                  </div>
                </div>
              );
            })}
      </div>
      {d && !d.landingDesde ? <Aviso>As visitas e os cliques da landing passam a contar a partir de hoje (antes não eram gravados).</Aviso> : null}
    </Card>
  );
}

/* ---------- movimento no tempo ---------- */

function Movimento({ d }: { d: Analise | null }) {
  const [hover, setHover] = React.useState<number | null>(null);
  const serie = d?.serie || [];
  const varios = !!d && d.de !== d.ate;
  const max = Math.max(1, ...serie.map((b) => Math.max(b.entradas || 0, b.saidas || 0)));
  const maxGasto = Math.max(0.01, ...serie.map((b) => b.gasto));
  const foco = hover ?? (serie.length ? serie.length - 1 : null);
  const b = foco != null ? serie[foco] : null;
  return (
    <Card delay={0.08} className="flex h-full flex-col">
      <Head icon={Users} title="Entradas e saídas no tempo" sub={d ? (d.granularidade === "hora" ? "Hora a hora · faixa verde-clara = anúncio rodando" : "Dia a dia · faixa verde-clara = anúncio rodando") : <Skel w={180} h={9} />} right={<Legenda />} />
      <div className="mt-4 flex min-h-[22px] flex-wrap items-baseline gap-x-3 gap-y-1 text-[12.5px]">
        {b && d ? (
          <>
            <span className="font-bold">{rotulo(b, d.granularidade, varios)}</span>
            <span className="text-muted-foreground">Entradas <b className="text-foreground tabular-nums">{b.entradas ?? "—"}</b></span>
            <span className="text-muted-foreground">Saídas <b className="text-foreground tabular-nums">{b.saidas ?? "—"}</b></span>
            <span className="text-muted-foreground">Mensagens <b className="text-foreground tabular-nums">{b.mensagens}</b></span>
            <span className="text-muted-foreground">Gasto <b className="text-foreground tabular-nums">{brl(b.gasto)}</b></span>
            {b.membros != null ? <span className="text-muted-foreground">Membros <b className="text-foreground tabular-nums">{b.membros}</b></span> : null}
          </>
        ) : (
          <Skel w={260} h={10} />
        )}
      </div>
      {/* entradas para cima, saídas para baixo, da mesma linha de base */}
      <div className="relative mt-3 flex h-[190px] gap-[2px]" onMouseLeave={() => setHover(null)}>
        {!d
          ? Array.from({ length: 24 }, (_, i) => (
              <div key={i} className="flex flex-1 flex-col justify-center gap-[2px]">
                <Skel w="100%" h={10 + ((i * 29) % 60)} className="block !rounded-[4px]" />
              </div>
            ))
          : serie.map((x, i) => (
              <div key={x.t} onMouseEnter={() => setHover(i)} className={cn("relative flex min-w-0 flex-1 cursor-default flex-col rounded-[4px]", x.anuncio && "bg-primary-soft/70")}>
                <div className="flex flex-1 flex-col items-center justify-end px-[12%] pb-[1px]">
                  {x.entradas ? <div className={cn("w-full max-w-[30px] rounded-t-[4px]", ENT, foco === i ? "opacity-100" : "opacity-80")} style={{ height: `${(x.entradas / max) * 100}%` }} /> : null}
                </div>
                <div className={cn("h-px", x.entradas == null ? "bg-border/50" : "bg-foreground/25")} />
                <div className="flex flex-1 flex-col items-center justify-start px-[12%] pt-[1px]">
                  {x.saidas ? <div className={cn("w-full max-w-[30px] rounded-b-[4px]", SAI, foco === i ? "opacity-100" : "opacity-80")} style={{ height: `${(x.saidas / max) * 100}%` }} /> : null}
                </div>
                {foco === i ? <div className="pointer-events-none absolute inset-0 rounded-[4px] ring-1 ring-foreground/15" /> : null}
              </div>
            ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground tabular-nums">
        {d && serie.length ? (
          <>
            <span>{rotulo(serie[0], d.granularidade, varios)}</span>
            <span>{rotulo(serie[serie.length - 1], d.granularidade, varios)}</span>
          </>
        ) : (
          <Skel w="100%" h={8} />
        )}
      </div>
      {/* gasto: gráfico próprio (nunca dois eixos no mesmo gráfico) */}
      <div className="mt-4 flex justify-between gap-2 text-[12px] font-semibold text-muted-foreground">
        <span>Gasto no Meta</span>
        {d ? <span className="tabular-nums">{d.anuncio.erro ? "sem dados do Meta" : brl(d.resumo.gastoTotal)}</span> : null}
      </div>
      <div className="mt-1.5 flex h-[44px] items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
        {d
          ? serie.map((x, i) => (
              <div key={x.t} onMouseEnter={() => setHover(i)} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end px-[12%]">
                <div className={cn("w-full max-w-[30px] rounded-t-[3px] bg-foreground/25", foco === i && "bg-foreground/45")} style={{ height: x.gasto ? `${Math.max(6, (x.gasto / maxGasto) * 100)}%` : "2px" }} />
              </div>
            ))
          : <Skel w="100%" h={30} className="block !rounded-[6px]" />}
      </div>
      {d?.medicaoDesde && Date.parse(d.medicaoDesde) > Date.parse(`${d.de}T03:00:00Z`) ? (
        <div className="mt-3">
          <Aviso>Entradas e saídas medidas desde {quando(d.medicaoDesde)}. Antes disso o painel não gravava quem entrava e saía, e as horas sem medição ficam sem barra.</Aviso>
        </div>
      ) : null}
      {d && !d.medicaoDesde ? <div className="mt-3"><Aviso>A medição começa na primeira conferência dos membros do grupo (em até 5 minutos depois da publicação).</Aviso></div> : null}
    </Card>
  );
}

/* ---------- com e sem anúncio ---------- */

function ComSem({ d }: { d: Analise | null }) {
  const a = d?.anuncio;
  const linha = (titulo: string, x: { horas: number; entradas: number; saidas: number } | undefined, cor: string) => (
    <div className="flex min-w-0 flex-col gap-2 rounded-[20px] border border-border p-4">
      <div className="flex items-center gap-2 text-[12.5px] font-bold"><span className={cn("size-2.5 rounded-full", cor)} />{titulo}</div>
      {x ? (
        <>
          <div className="text-[26px] leading-none font-extrabold tracking-tight tabular-nums">{x.horas ? n1(x.entradas / x.horas) : "—"}<span className="ml-1 text-[12px] font-semibold text-muted-foreground">entradas/h</span></div>
          <div className="text-[12px] text-muted-foreground tabular-nums">{nf.format(x.entradas)} entradas · {nf.format(x.saidas)} saídas · {n1(x.horas)} h medidas</div>
          <div className="text-[12px] text-muted-foreground tabular-nums">{x.horas ? `${n1(x.saidas / x.horas)} saídas/h` : "—"}</div>
        </>
      ) : (
        <>
          <Skel w={90} h={24} />
          <Skel w="85%" h={9} />
          <Skel w="50%" h={9} />
        </>
      )}
    </div>
  );
  return (
    <Card delay={0.1} className="flex h-full flex-col gap-4">
      <Head
        icon={Megaphone}
        title="Com anúncio x sem anúncio"
        sub="Entradas por hora com o anúncio rodando e com ele parado (orgânico)"
        right={a ? <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold", a.ativoAgora ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>{a.ativoAgora ? "Rodando agora" : a.ativoAgora === false ? "Parado agora" : "Sem dado"}</span> : <Skel w={90} h={24} />}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {linha("Anúncio rodando", a?.com, "bg-primary")}
        {linha("Anúncio parado", a?.sem, "bg-foreground/30")}
      </div>
      {a?.erro ? <Aviso tom="erro">{a.erro}</Aviso> : null}
      <div className="flex flex-col gap-2">
        <div className="text-[12px] font-semibold text-muted-foreground">Campanhas no período</div>
        {!a
          ? [0, 1].map((i) => <Skel key={i} w="100%" h={44} round="lg" className="block" />)
          : a.campanhas.length
            ? a.campanhas.map((c) => (
                <div key={c.nome} className="flex min-w-0 flex-col gap-1 rounded-[16px] bg-muted px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-[12.5px] font-semibold">{c.nome}</span>
                    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold", c.status === "ACTIVE" ? "bg-accent text-accent-foreground" : "bg-card text-muted-foreground")}>{c.status === "ACTIVE" ? "Ativa" : "Parada"}</span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 text-[11.5px] text-muted-foreground tabular-nums">
                    <span>{brl(c.gasto)}</span>
                    <span>{nf.format(c.impressoes)} impressões</span>
                    <span>{nf.format(c.cliques)} cliques</span>
                    <span>{c.cliques ? `${brl(c.gasto / c.cliques)} por clique` : ""}</span>
                  </div>
                </div>
              ))
            : <p className="text-[12px] text-muted-foreground">Nenhuma campanha gastou no período.</p>}
      </div>
    </Card>
  );
}

/* ---------- horários ---------- */

function Horarios({ d }: { d: Analise | null }) {
  const [modo, setModo] = React.useState<"hora" | "semana">("hora");
  const [hover, setHover] = React.useState<number | null>(null);
  const ph = d?.porHora || [];
  const max = Math.max(1, ...ph.map((x) => Math.max(x.entradas, x.saidas)));
  const top = (k: "entradas" | "saidas") => {
    const m = [...ph].filter((x) => x[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, 3);
    return m.length ? m.map((x) => `${x.h}h`).join(", ") : "—";
  };
  const h = hover != null ? ph[hover] : null;
  return (
    <Card delay={0.12} className="flex h-full flex-col">
      <Head
        icon={Clock}
        title="Horários que mais entram e saem"
        sub="Soma do período, pela hora do dia"
        right={
          <div className="flex items-center gap-1 rounded-full bg-muted p-1">
            {(["hora", "semana"] as const).map((m) => (
              <button key={m} onClick={() => setModo(m)} className={cn("h-7 rounded-full px-3 text-[12px] font-semibold transition-colors", modo === m ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground")}>
                {m === "hora" ? "Hora do dia" : "Dia da semana"}
              </button>
            ))}
          </div>
        }
      />
      <div className="mt-4 grid grid-cols-2 gap-2 text-[12px]">
        <div className="rounded-[16px] border border-border px-3 py-2">
          <div className="flex items-center gap-1.5 text-muted-foreground"><span className={cn("size-2 rounded-full", ENT)} />Mais entradas</div>
          <div className="mt-0.5 font-bold tabular-nums">{d ? top("entradas") : <Skel w={70} h={10} />}</div>
        </div>
        <div className="rounded-[16px] border border-border px-3 py-2">
          <div className="flex items-center gap-1.5 text-muted-foreground"><span className={cn("size-2 rounded-full", SAI)} />Mais saídas</div>
          <div className="mt-0.5 font-bold tabular-nums">{d ? top("saidas") : <Skel w={70} h={10} />}</div>
        </div>
      </div>
      {modo === "hora" ? (
        <>
          <div className="mt-3 flex min-h-[20px] items-baseline gap-3 text-[12px]">
            {h ? (
              <>
                <b>{h.h}h–{h.h + 1}h</b>
                <span className="text-muted-foreground">Entradas <b className="text-foreground">{h.entradas}</b></span>
                <span className="text-muted-foreground">Saídas <b className="text-foreground">{h.saidas}</b></span>
              </>
            ) : <span className="text-muted-foreground">Passe o dedo ou o mouse nas barras para ver cada hora.</span>}
          </div>
          <div className="mt-2 flex h-[150px] items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
            {!d
              ? Array.from({ length: 24 }, (_, i) => <Skel key={i} w="100%" h={20 + ((i * 41) % 110)} className="block !rounded-[4px]" />)
              : ph.map((x, i) => (
                  <div key={x.h} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} className="flex h-full min-w-0 flex-1 items-end justify-center gap-[1px]">
                    <div className={cn("w-1/2 max-w-[10px] rounded-t-[3px]", ENT, hover === i ? "opacity-100" : "opacity-85")} style={{ height: x.entradas ? `${(x.entradas / max) * 100}%` : "2px", opacity: x.entradas ? undefined : 0.15 }} />
                    <div className={cn("w-1/2 max-w-[10px] rounded-t-[3px]", SAI, hover === i ? "opacity-100" : "opacity-85")} style={{ height: x.saidas ? `${(x.saidas / max) * 100}%` : "2px", opacity: x.saidas ? undefined : 0.15 }} />
                  </div>
                ))}
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground tabular-nums">
            {[0, 6, 12, 18, 23].map((x) => <span key={x}>{x}h</span>)}
          </div>
        </>
      ) : (
        <Semana d={d} />
      )}
    </Card>
  );
}

function Semana({ d }: { d: Analise | null }) {
  const [tipo, setTipo] = React.useState<"entradas" | "saidas">("entradas");
  const m = d?.semana[tipo] || [];
  const max = Math.max(1, ...m.flat());
  return (
    <div className="mt-3 flex flex-col gap-2">
      <div className="flex gap-1.5">
        {(["entradas", "saidas"] as const).map((t) => (
          <button key={t} onClick={() => setTipo(t)} className={cn("flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold", tipo === t ? "bg-foreground text-white" : "bg-muted text-muted-foreground")}>
            <span className={cn("size-2 rounded-full", t === "entradas" ? ENT : SAI)} />
            {t === "entradas" ? "Entradas" : "Saídas"}
          </button>
        ))}
      </div>
      <div className="scroll-thin overflow-x-auto">
        <div className="grid min-w-[420px] gap-[2px]" style={{ gridTemplateColumns: "34px repeat(24, minmax(0, 1fr))" }}>
          {SEMANA.map((nome, di) => (
            <React.Fragment key={nome}>
              <span className="pr-1 text-right text-[10.5px] leading-[16px] text-muted-foreground">{nome}</span>
              {Array.from({ length: 24 }, (_, h) => {
                const v = m[di]?.[h] || 0;
                return (
                  <div
                    key={h}
                    title={`${nome} ${h}h: ${v} ${tipo === "entradas" ? "entrada(s)" : "saída(s)"}`}
                    className={cn("h-4 rounded-[3px]", v ? (tipo === "entradas" ? ENT : SAI) : "bg-muted")}
                    style={v ? { opacity: 0.25 + 0.75 * (v / max) } : undefined}
                  />
                );
              })}
            </React.Fragment>
          ))}
          <span />
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="text-center text-[9.5px] text-muted-foreground">{h % 6 === 0 ? `${h}h` : ""}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------- saídas x mensagens ---------- */

function SaidasMensagens({ d }: { d: Analise | null }) {
  const m = d?.mensagens;
  const j = m?.janela10;
  const lift = j?.pctSaidas != null && j.pctTempo ? j.pctSaidas / j.pctTempo : null;
  const maxDens = Math.max(0.01, ...(m?.porDensidade || []).map((f) => f.porHora));
  let veredito: React.ReactNode = null;
  const semMsgs = !!m && (!!m.erro || !m.total);
  if (m && !semMsgs && j?.pctSaidas != null && j.pctTempo != null) {
    veredito =
      lift != null && lift >= 1.5
        ? <>As saídas se concentram logo depois das mensagens: <b>{pct(j.pctSaidas)}</b> delas aconteceram até 10 min depois de uma mensagem, numa janela que cobre só <b>{pct(j.pctTempo)}</b> do tempo. Vale espaçar os posts.</>
        : <><b>{pct(j.pctSaidas)}</b> das saídas aconteceram até 10 min depois de uma mensagem, e essa janela cobre <b>{pct(j.pctTempo)}</b> do tempo. Por enquanto as saídas não se concentram depois dos posts.</>;
  }
  return (
    <Card delay={0.14} className="flex h-full flex-col gap-4">
      <Head icon={MessagesSquare} title="Saídas x mensagens no grupo" sub={m ? `${nf.format(m.total)} mensagens nossas no período${m.saidasPor100 != null ? ` · ${n1(m.saidasPor100)} saídas a cada 100 mensagens` : ""}` : <Skel w={200} h={9} />} />
      {m?.erro ? <Aviso tom="erro">{m.erro}</Aviso> : null}
      <div className="text-[12.5px] leading-relaxed">
        {m ? veredito || <span className="text-muted-foreground">{semMsgs ? "Sem as mensagens do grupo não dá para cruzar com as saídas." : "Ainda sem saídas medidas no período para comparar."}</span> : <Skel w="95%" h={10} />}
      </div>
      <div>
        <div className="text-[12px] font-semibold text-muted-foreground">Saídas por hora conforme as mensagens nossas na hora (msg/h)</div>
        <div className="mt-2 flex flex-col gap-2">
          {!m
            ? [0, 1, 2, 3].map((i) => <Skel key={i} w="100%" h={18} className="block !rounded-[6px]" />)
            : m.porDensidade.map((f) => (
                <div key={f.rotulo} className="grid grid-cols-[76px_1fr_auto] items-center gap-2 text-[12px]">
                  <span className="text-muted-foreground">{f.rotulo}</span>
                  <div className="h-[18px] overflow-hidden rounded-[6px] bg-muted">
                    <div className={cn("h-full rounded-[6px]", SAI)} style={{ width: `${f.porHora ? Math.max(3, (f.porHora / maxDens) * 100) : 0}%` }} />
                  </div>
                  <span className="w-[112px] text-right tabular-nums">
                    <b>{n1(f.porHora)}</b> <span className="text-muted-foreground">saídas/h · {n1(f.horas)} h</span>
                  </span>
                </div>
              ))}
        </div>
      </div>
      <div>
        <div className="text-[12px] font-semibold text-muted-foreground">Posts que vieram logo antes de uma saída (até 10 min)</div>
        <div className="mt-2 flex flex-col gap-1.5">
          {!m
            ? [0, 1, 2].map((i) => <Skel key={i} w="100%" h={30} round="lg" className="block" />)
            : m.postsAntes.length
              ? m.postsAntes.map((p) => (
                  <div key={p.titulo} className="flex items-center justify-between gap-2 rounded-[14px] bg-muted px-3 py-2 text-[12px]">
                    <span className="min-w-0 truncate">{p.titulo}</span>
                    <span className="shrink-0 font-bold tabular-nums">{p.saidas} saída{p.saidas > 1 ? "s" : ""}</span>
                  </div>
                ))
              : <p className="text-[12px] text-muted-foreground">Nenhuma saída até 10 min depois de um post no período.</p>}
        </div>
      </div>
    </Card>
  );
}

/* ---------- origem das visitas ---------- */

function Origens({ d }: { d: Analise | null }) {
  const o = d?.origens || [];
  const max = Math.max(1, ...o.map((x) => x.visitas));
  return (
    <Card delay={0.16} className="flex h-full flex-col gap-4">
      <Head icon={Globe} title="De onde vêm as visitas da landing" sub="Visitas e cliques em entrar, por origem" />
      <div className="flex flex-col gap-2.5">
        {!d
          ? [0, 1, 2].map((i) => <Skel key={i} w="100%" h={34} round="lg" className="block" />)
          : o.length
            ? o.map((x) => (
                <div key={x.src} className="min-w-0">
                  <div className="flex justify-between gap-2 text-[12.5px]">
                    <span className="truncate font-semibold">{ORIGEM[x.src] || x.src}</span>
                    <span className="shrink-0 tabular-nums"><b>{nf.format(x.visitas)}</b> <span className="text-muted-foreground">visitas · {nf.format(x.cliques)} cliques · {x.visitas ? pct(x.cliques / x.visitas) : "—"}</span></span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(x.visitas / max) * 100}%` }} />
                  </div>
                </div>
              ))
            : <p className="text-[12px] text-muted-foreground">Nenhuma visita gravada no período. As visitas passam a contar a partir de hoje.</p>}
      </div>
    </Card>
  );
}

/* ---------- lista de saídas ---------- */

function ListaSaidas({ d }: { d: Analise | null }) {
  const [todas, setTodas] = React.useState(false);
  const tudo = d?.saidasLista || [];
  const l = todas ? tudo : tudo.slice(0, 10);
  const ficou = (s: Analise["saidasLista"][number]) => (s.ficou != null ? duracao(s.ficou) : "entrou antes da medição");
  const removido = <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10.5px] font-semibold text-muted-foreground">removido</span>;
  return (
    <Card delay={0.18} className="flex flex-col gap-4">
      <Head icon={LogOut} title="Quem saiu e o que veio antes" sub="Cada saída com o último post enviado antes dela e quantas mensagens foram nos 30 min anteriores" />
      {!d ? (
        <div className="flex flex-col gap-2">
          {[0, 1, 2, 3].map((i) => <Skel key={i} w="100%" h={40} round="lg" className="block" />)}
        </div>
      ) : !tudo.length ? (
        <p className="py-4 text-center text-[12.5px] text-muted-foreground">Ninguém saiu no período.</p>
      ) : (
        <>
          {/* computador: tabela */}
          <div className="hidden md:block">
            <table className="w-full table-fixed text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-[11.5px] text-muted-foreground">
                  <th className="w-[110px] py-2 pr-3 font-semibold">Quando</th>
                  <th className="w-[190px] py-2 pr-3 font-semibold">Membro</th>
                  <th className="w-[160px] py-2 pr-3 font-semibold">Ficou no grupo</th>
                  <th className="w-[110px] py-2 pr-3 text-right font-semibold">Msgs em 30 min</th>
                  <th className="w-[120px] py-2 pr-3 text-right font-semibold">Última msg</th>
                  <th className="py-2 font-semibold">Último post antes</th>
                </tr>
              </thead>
              <tbody>
                {l.map((s, i) => (
                  <tr key={i} className="border-b border-border/60 last:border-0">
                    <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums">{quando(s.at)}</td>
                    <td className="truncate py-2.5 pr-3 whitespace-nowrap">{s.membro}{s.acao === "removido" ? removido : null}</td>
                    <td className={cn("truncate py-2.5 pr-3 whitespace-nowrap tabular-nums", s.ficou == null && "text-muted-foreground")}>{ficou(s)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{s.msgs30}</td>
                    <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">{s.minDesdeMsg != null ? `${s.minDesdeMsg} min antes` : "—"}</td>
                    <td className="truncate py-2.5" title={s.ultimo || ""}>{s.ultimo || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* celular: um cartão por saída */}
          <div className="flex flex-col gap-2 md:hidden">
            {l.map((s, i) => (
              <div key={i} className="min-w-0 rounded-[16px] bg-muted px-3.5 py-2.5 text-[12px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate font-semibold">{s.membro}{s.acao === "removido" ? removido : null}</span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">{quando(s.at)}</span>
                </div>
                <div className="mt-1 text-muted-foreground">
                  Ficou {ficou(s)} · {s.msgs30} msgs em 30 min{s.minDesdeMsg != null ? ` · última ${s.minDesdeMsg} min antes` : ""}
                </div>
                {s.ultimo ? <div className="mt-1 truncate">{s.ultimo}</div> : null}
              </div>
            ))}
          </div>
          {tudo.length > 10 ? (
            <button onClick={() => setTodas(!todas)} className="self-center rounded-full bg-muted px-4 py-2 text-[12.5px] font-semibold transition-colors hover:bg-primary-soft">
              {todas ? "Mostrar menos" : `Ver todas (${tudo.length})`}
            </button>
          ) : null}
        </>
      )}
    </Card>
  );
}

/* ---------- tela ---------- */

export default function AnaliseGrupo() {
  const [periodo, setPeriodo] = React.useState<Periodo>("hoje");
  const [jid, setJid] = React.useState<string | null>(null);
  const [d, setD] = React.useState<Analise | null>(null);
  const [spin, setSpin] = React.useState(false);
  const { de, ate } = intervalo(periodo);
  const url = `/api/analise-grupo?de=${de}&ate=${ate}${jid ? `&jid=${encodeURIComponent(jid)}` : ""}`;

  const carregar = React.useCallback(
    async (limpar: boolean) => {
      if (limpar) setD(null);
      try {
        setD(await api<Analise>(url));
      } catch (e) {
        toast.error((e as Error).message, { id: "analise-erro" });
      }
    },
    [url],
  );
  React.useEffect(() => {
    carregar(true);
    const t = setInterval(() => carregar(false), 5 * 60_000);
    return () => clearInterval(t);
  }, [carregar]);

  async function atualizar() {
    setSpin(true);
    await carregar(false);
    setTimeout(() => setSpin(false), 400);
  }

  return (
    <div className="pr-1">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="min-w-0 text-[28px] font-semibold tracking-tight sm:text-[34px]">
          Grupo x anúncios
        </h1>
        {/* abas do período: sempre fixas à direita do cabeçalho */}
        <div className="ml-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-full bg-card p-1 [scrollbar-width:none]" role="tablist" aria-label="Período">
          {PERIODOS.map(([k, l]) => (
            <button
              key={k}
              role="tab"
              aria-selected={periodo === k}
              onClick={() => setPeriodo(k)}
              className={cn("flex h-8 shrink-0 items-center rounded-full px-3.5 text-[12.5px] font-semibold transition-colors", periodo === k ? "bg-primary text-white" : "text-foreground/70 hover:text-primary")}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {d && d.grupos.length > 1 ? (
          <select value={d.jid || ""} onChange={(e) => setJid(e.target.value)} className="h-10 max-w-full min-w-0 rounded-full bg-card px-4 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {d.grupos.map((g) => (
              <option key={g.jid} value={g.jid}>{g.name}</option>
            ))}
          </select>
        ) : (
          <span className="flex h-10 min-w-0 items-center gap-2 rounded-full bg-card px-4 text-[13px] font-medium">
            <Users className="size-4 shrink-0 text-foreground/70" />
            <span className="truncate">{d ? d.grupos.find((g) => g.jid === d.jid)?.name || "Nenhum grupo nosso" : <Skel w={180} h={10} />}</span>
          </span>
        )}
        <span className="flex h-10 items-center rounded-full bg-card px-4 text-[13px] font-medium tabular-nums">{de === ate ? diaCurto(de) : `${diaCurto(de)} a ${diaCurto(ate)}`}</span>
        <button onClick={atualizar} className="flex h-10 items-center gap-2 rounded-full bg-card px-4 text-[13px] font-semibold transition-colors hover:bg-primary-soft">
          <RefreshCw className={cn("size-4", spin && "animate-spin")} /> Atualizar
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-12">
          <Numeros d={d} />
        </div>
        <div className="xl:col-span-8">
          <Movimento d={d} />
        </div>
        <div className="xl:col-span-4">
          <Funil d={d} />
        </div>
        <div className="xl:col-span-6">
          <ComSem d={d} />
        </div>
        <div className="xl:col-span-6">
          <Horarios d={d} />
        </div>
        <div className="xl:col-span-7">
          <SaidasMensagens d={d} />
        </div>
        <div className="xl:col-span-5">
          <Origens d={d} />
        </div>
        <div className="xl:col-span-12">
          <ListaSaidas d={d} />
        </div>
      </div>
    </div>
  );
}
