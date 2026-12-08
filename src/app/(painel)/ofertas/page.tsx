"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Bot, Layers, LogIn, Play, Plus, RefreshCw, Search, Sparkles, Tag, Trash2 } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";

type Item = { id: string; catalogo: string | null; titulo: string; de: number | null; por: number | null; pct: number | null; selo: string | null; cupom: string | null; foto: string | null; url: string | null; first_seen: string; cat: string };
type Conta = { n: number; novos: number | null };
type Dados = {
  robo: { estado: string; detalhe?: string; versao?: string; at: string } | null;
  hub: { ligado: boolean; minPct: number; ultima: string | null; unicos: number };
  contagem: { bebes: Conta; todas: Conta; hub: Conta };
  bebes: Item[];
  hubItens: Item[];
  runs: { id: number; at: string; fonte: string; cat: string | null; status: string; produtos: number; detalhe: string | null }[];
  categorias: Categoria[];
  porCategoria: Record<string, { n: number; novos: number | null; ultima: string }>;
  destinos: Record<string, string>;
  pedido: { id: string; cat: string; at: string } | null;
};
type Categoria = { cat: string; nome: string; maxPaginas: number; cadaHoras: number; ativo: boolean; destino: string | null };
type App2r = { ofertas?: (acao: "entrar" | "rodar" | "estado") => Promise<{ estado: string; detalhe: string; rodando: boolean }> };
const app2r = () => (typeof window !== "undefined" ? ((window as unknown as { app2r?: App2r }).app2r ?? null) : null);

const EASE = [0.23, 1, 0.32, 1] as const;
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: n % 1 ? 2 : 0 });
const dt = (iso: string) => new Date(iso.includes("T") || iso.endsWith("Z") ? iso : iso.replace(" ", "T") + "Z");
const when = (iso: string | null | undefined) =>
  iso ? dt(iso).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).replace(".", "") : "—";
const novo = (iso: string) => Date.now() - dt(iso).getTime() < 24 * 3600e3;
const foto = (id: string | null) => (id ? `https://http2.mlstatic.com/D_NQ_NP_2X_${id}-F.webp` : null);
const link = (i: Item) => i.url || (i.catalogo ? `https://www.mercadolivre.com.br/p/${i.catalogo}` : `https://produto.mercadolivre.com.br/MLB-${i.id.replace(/^MLB/, "")}`);

const ESTADO: Record<string, { txt: string; cls: string }> = {
  ok: { txt: "Funcionando", cls: "bg-primary-soft text-primary" },
  rodando: { txt: "Lendo o ML agora", cls: "bg-accent text-accent-foreground" },
  sem_login: { txt: "Precisa entrar no ML", cls: "bg-danger/10 text-danger" },
  captcha: { txt: "ML pediu verificação", cls: "bg-danger/10 text-danger" },
  erro: { txt: "Erro na última rodada", cls: "bg-danger/10 text-danger" },
};

function Card({ className, children, delay = 0 }: { className?: string; children: React.ReactNode; delay?: number }) {
  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.35, ease: EASE }} className={cn("min-w-0 rounded-[26px] bg-card p-5", className)}>
      {children}
    </motion.section>
  );
}

function Head({ icon: Icon, title, sub, right }: { icon: React.ElementType; title: string; sub: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border text-foreground/70">
          <Icon className="size-[17px]" strokeWidth={1.9} />
        </span>
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold">{title}</h2>
          <p className="text-[12px] text-muted-foreground">{sub}</p>
        </div>
      </div>
      {right}
    </div>
  );
}

function Numeros({ itens }: { itens: [string, number | null | undefined][] }) {
  return (
    <div className="mt-3 grid grid-cols-3 gap-2">
      {itens.map(([k, v]) => (
        <div key={k} className="min-w-0 rounded-[18px] bg-muted/70 px-3 py-2.5">
          <div className="truncate text-[11px] text-muted-foreground">{k}</div>
          <div className="mt-0.5 text-[16px] font-bold tabular-nums">{v == null ? <Skel w={30} h={14} /> : v}</div>
        </div>
      ))}
    </div>
  );
}

function RoboCard({ d, reload }: { d: Dados | null; reload: () => void }) {
  const [temApp, setTemApp] = React.useState<boolean | null>(null);
  React.useEffect(() => setTemApp(!!app2r()?.ofertas), []);
  const st = d?.robo;
  const e = st ? ESTADO[st.estado] || { txt: st.estado, cls: "bg-muted text-muted-foreground" } : null;
  async function chamar(acao: "entrar" | "rodar") {
    const a = app2r();
    if (!a?.ofertas) return;
    await a.ofertas(acao);
    toast.success(acao === "entrar" ? "Janela do ML aberta. Confira se está na conta Radar Ofertas e feche quando terminar." : "Leitura das Ofertas do dia começou");
    setTimeout(reload, 5000);
  }
  return (
    <Card delay={0.03} className="flex flex-col">
      <Head icon={Bot} title="Página Ofertas do dia" sub="O app do PC lê a página do ML a cada hora, das 6h às 23h" />
      <div className="mt-4 flex min-h-[24px] flex-wrap items-center gap-2 text-[12.5px]">
        {d ? (
          <>
            <span className={cn("inline-flex rounded-full px-2.5 py-1 text-[11.5px] font-semibold", e ? e.cls : "bg-muted text-muted-foreground")}>{e ? e.txt : "Ainda não rodou"}</span>
            {st ? <span className="text-muted-foreground">{when(st.at)}</span> : null}
          </>
        ) : (
          <Skel w={160} h={24} />
        )}
      </div>
      <p className="mt-2 min-h-[18px] text-[12.5px] text-muted-foreground">{d ? st?.detalhe || "Abra o app do PC (versão nova) com a conta de afiliado logada para começar." : <Skel w={220} h={10} />}</p>
      <Numeros
        itens={[
          ["Bebês agora", d?.contagem.bebes.n],
          ["Novas em 24h", d ? d.contagem.bebes.novos || 0 : null],
          ["Geral agora", d?.contagem.todas.n],
        ]}
      />
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
        {temApp === null ? (
          <Skel w={180} h={40} />
        ) : temApp ? (
          <>
            <button onClick={() => chamar("rodar")} className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold text-white hover:bg-primary-strong">
              <Play className="size-4" /> Ler agora
            </button>
            <button onClick={() => chamar("entrar")} className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-[13px] font-semibold hover:border-primary hover:text-primary">
              <LogIn className="size-4" /> Abrir o ML do robô
            </button>
          </>
        ) : (
          <span className="text-[12.5px] text-muted-foreground">Os botões aparecem no app do PC (Achadinhos 2R).</span>
        )}
      </div>
    </Card>
  );
}

function HubCard({ d, reload }: { d: Dados | null; reload: () => void }) {
  const [busy, setBusy] = React.useState(false);
  async function varrer() {
    setBusy(true);
    try {
      await api("/api/ofertas", { method: "POST", json: { acao: "hub" } });
      toast.success("Busca no hub começou. Leva uns 3 minutos.");
      setTimeout(reload, 60000);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card delay={0.08} className="flex flex-col">
      <Head icon={Search} title="Reserva pelo hub" sub={d ? `Roda no servidor a cada 6h, mesmo com o PC desligado · ${d.hub.minPct}% OFF ou mais` : <Skel w={200} h={10} />} />
      <p className="mt-4 min-h-[18px] text-[12.5px] text-muted-foreground">
        {d ? (d.hub.ultima ? `Última busca: ${when(d.hub.ultima)}` : "Ainda não buscou: a primeira rodada sai em alguns minutos.") : <Skel w={180} h={10} />}
      </p>
      <Numeros
        itens={[
          ["Com desconto", d?.hub.unicos],
          ["Cards lidos", d?.contagem.hub.n],
          ["Novos em 24h", d ? d.contagem.hub.novos || 0 : null],
        ]}
      />
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
        <button disabled={busy || !d} onClick={varrer} className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-[13px] font-semibold hover:border-primary hover:text-primary disabled:opacity-50">
          <RefreshCw className={cn("size-4", busy && "animate-spin")} /> Buscar agora
        </button>
      </div>
    </Card>
  );
}

function ComoFunciona() {
  return (
    <Card delay={0.12} className="flex flex-col">
      <Head icon={Sparkles} title="Como entra na grade" sub="Grupo Mamãe & Bebê" />
      <ul className="mt-4 space-y-2.5 text-[12.5px] leading-relaxed text-muted-foreground">
        <li>
          <b className="text-foreground">Ofertas do dia de Bebês</b> entram primeiro na grade do dia, maior desconto antes. As que aparecem depois da grade montada vão
          para a fila de hoje (até 80 por dia).
        </li>
        <li>
          <b className="text-foreground">Reserva do hub</b> entra junto com os Mais vendidos, quando o PC está desligado ou a página não abre.
        </li>
        <li>O agente do nicho confere cada produto antes de entrar, e fórmula infantil fica de fora.</li>
      </ul>
    </Card>
  );
}

const SEL = "h-9 rounded-full border border-border bg-card px-3 text-[12.5px] font-medium outline-none hover:border-primary focus:border-primary";
const HORAS = [1, 2, 3, 4, 6, 8, 12, 24];

function Categorias({ d, reload }: { d: Dados | null; reload: () => void }) {
  const [novaCat, setNovaCat] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  async function enviar(json: Record<string, unknown>, ok?: string) {
    setBusy(String(json.cat));
    try {
      await api("/api/ofertas", { method: "POST", json });
      if (ok) toast.success(ok);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function adicionar(e: React.FormEvent) {
    e.preventDefault();
    const cat = novaCat.trim().replace(/^MLB-?/i, "MLB");
    if (!cat) return;
    await enviar({ acao: "categoria", cat: /^\d+$/.test(cat) ? `MLB${cat}` : cat }, "Categoria adicionada. O robô lê na próxima rodada.");
    setNovaCat("");
  }
  return (
    <Card delay={0.14} className="mt-4">
      <Head icon={Layers} title="Categorias do robô" sub="O app da VPS lê cada categoria ativa no seu intervalo, das 6h às 23h" />
      <div className="mt-4 flex flex-col gap-2">
        {d
          ? d.categorias.map((c) => {
              const n = d.porCategoria[c.cat];
              const pedindo = d.pedido?.cat === c.cat;
              return (
                <div key={c.cat} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[20px] border border-border px-3.5 py-2.5", !c.ativo && "opacity-60")}>
                  <div className="min-w-[150px] flex-1">
                    <div className="truncate text-[13.5px] font-semibold">{c.nome}</div>
                    <div className="text-[11.5px] text-muted-foreground">
                      {c.cat === "todas" ? "todas as categorias" : c.cat} · {n ? `${n.n} ofertas agora${n.novos ? `, ${n.novos} novas em 24h` : ""}` : "nada lido nas últimas 8h"}
                    </div>
                  </div>
                  <select aria-label="Páginas" value={c.maxPaginas} onChange={(e) => enviar({ acao: "categoria", cat: c.cat, maxPaginas: Number(e.target.value) })} className={SEL}>
                    {[1, 2, 3, 5, 8, 10, 15].map((p) => (
                      <option key={p} value={p}>
                        {p} pág.
                      </option>
                    ))}
                  </select>
                  <select aria-label="Intervalo" value={c.cadaHoras} onChange={(e) => enviar({ acao: "categoria", cat: c.cat, cadaHoras: Number(e.target.value) })} className={SEL}>
                    {HORAS.map((h) => (
                      <option key={h} value={h}>
                        {h === 1 ? "toda hora" : `a cada ${h}h`}
                      </option>
                    ))}
                  </select>
                  <select aria-label="Destino" value={c.destino || ""} onChange={(e) => enviar({ acao: "categoria", cat: c.cat, destino: e.target.value || null })} className={SEL}>
                    <option value="">Só guardar</option>
                    {Object.entries(d.destinos).map(([k, v]) => (
                      <option key={k} value={k}>
                        Grade {v}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-2">
                    <Switch checked={c.ativo} onChange={(v) => enviar({ acao: "categoria", cat: c.cat, ativo: v })} />
                    <button
                      disabled={!!busy || pedindo}
                      onClick={() => enviar({ acao: "pedir", cat: c.cat, maxPaginas: c.maxPaginas }, "Pedido enviado. O app da VPS começa em até 1 minuto.")}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-[12.5px] font-semibold hover:border-primary hover:text-primary disabled:opacity-50"
                    >
                      <Play className="size-3.5" /> {pedindo ? "Na fila" : "Ler agora"}
                    </button>
                    <button
                      aria-label="Remover"
                      disabled={!!busy}
                      onClick={() => enviar({ acao: "removerCategoria", cat: c.cat }, "Categoria removida")}
                      className="inline-flex size-9 items-center justify-center rounded-full border border-border text-muted-foreground hover:border-danger hover:text-danger disabled:opacity-50"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          : Array.from({ length: 2 }).map((_, k) => (
              <div key={k} className="flex items-center gap-3 rounded-[20px] border border-border px-3.5 py-3">
                <div className="flex flex-1 flex-col gap-2">
                  <Skel w={120} h={12} />
                  <Skel w={200} h={10} />
                </div>
                <Skel w={260} h={36} />
              </div>
            ))}
      </div>
      <form onSubmit={adicionar} className="mt-3 flex flex-wrap items-center gap-2">
        <input
          value={novaCat}
          onChange={(e) => setNovaCat(e.target.value)}
          placeholder="Código da categoria no ML (ex.: MLB1132)"
          className="h-10 min-w-0 flex-1 rounded-full border border-border bg-card px-4 text-[13px] outline-none placeholder:text-muted-foreground hover:border-primary focus:border-primary sm:max-w-[340px]"
        />
        <button disabled={!novaCat.trim() || !!busy} className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold text-white hover:bg-primary-strong disabled:opacity-50">
          <Plus className="size-4" /> Adicionar
        </button>
        <span className="text-[11.5px] text-muted-foreground">O código fica no link da categoria: mercadolivre.com.br/ofertas?category=<b>MLB…</b></span>
      </form>
    </Card>
  );
}

function Produto({ i }: { i: Item }) {
  const f = foto(i.foto);
  return (
    <a href={link(i)} target="_blank" rel="noreferrer" className="group flex min-w-0 gap-3 rounded-[20px] border border-border p-2.5 transition-colors hover:border-primary">
      <div className="relative size-[76px] shrink-0 overflow-hidden rounded-[14px] bg-muted">
        {f ? <img src={f} alt="" loading="lazy" className="size-full object-contain" /> : null}
        {i.pct ? <span className="absolute left-1 top-1 rounded-full bg-primary px-1.5 py-0.5 text-[10.5px] font-bold text-white">-{i.pct}%</span> : null}
      </div>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[12.5px] font-semibold leading-snug group-hover:text-primary">{i.titulo}</p>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
          {i.de ? <span className="text-[11px] text-muted-foreground line-through">{brl(i.de)}</span> : null}
          {i.por ? <span className="text-[14px] font-bold tabular-nums">{brl(i.por)}</span> : null}
        </div>
        <div className="mt-1 flex flex-wrap gap-1">
          {novo(i.first_seen) ? <span className="rounded-full bg-accent px-2 py-0.5 text-[10.5px] font-semibold text-accent-foreground">Nova</span> : null}
          {i.selo ? <span className="max-w-full truncate rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-semibold text-foreground/70">{i.selo.replace(/\{[^}]*\}\s*/g, "")}</span> : null}
          {i.cupom ? <span className="max-w-full truncate rounded-full bg-primary-soft px-2 py-0.5 text-[10.5px] font-semibold text-primary">{i.cupom}</span> : null}
        </div>
      </div>
    </a>
  );
}

function Lista({ d }: { d: Dados | null }) {
  const [aba, setAba] = React.useState<"pagina" | "hub">("pagina");
  const [cat, setCat] = React.useState("MLB1384");
  const outra = aba === "pagina" && cat !== "MLB1384";
  const { data: daCat } = useApi<{ cat: string; itens: Item[] }>(outra ? `/api/ofertas?cat=${cat}` : null, 60000);
  const nomeCat = d?.categorias.find((c) => c.cat === cat)?.nome || cat;
  const itens = d ? (aba === "pagina" ? (outra ? (daCat?.cat === cat ? daCat.itens : null) : d.bebes) : d.hubItens) : null;
  return (
    <Card delay={0.16} className="mt-4">
      <Head
        icon={Tag}
        title={aba === "pagina" ? `Ofertas do dia · ${nomeCat}` : "Reserva do hub · Bebês"}
        sub={itens ? `${itens.length} produto(s), maior desconto primeiro` : <Skel w={140} h={10} />}
        right={
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {aba === "pagina" && d && d.categorias.length > 1 ? (
            <select aria-label="Categoria" value={cat} onChange={(e) => setCat(e.target.value)} className={SEL}>
              {d.categorias.map((c) => (
                <option key={c.cat} value={c.cat}>
                  {c.nome}
                </option>
              ))}
            </select>
          ) : null}
          <div className="flex items-center gap-1 rounded-full bg-muted/70 p-1">
            {(
              [
                ["pagina", "Página do ML"],
                ["hub", "Hub"],
              ] as const
            ).map(([k, l]) => (
              <button key={k} onClick={() => setAba(k)} className={cn("flex h-8 shrink-0 items-center rounded-full px-3.5 text-[12.5px] font-semibold transition-colors", aba === k ? "bg-primary text-white" : "text-foreground/70 hover:text-primary")}>
                {l}
              </button>
            ))}
          </div>
          </div>
        }
      />
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {itens == null
          ? Array.from({ length: 6 }).map((_, k) => (
              <div key={k} className="flex gap-3 rounded-[20px] border border-border p-2.5">
                <Skel w={76} h={76} round="lg" />
                <div className="flex flex-1 flex-col gap-2 pt-1">
                  <Skel w="90%" h={10} />
                  <Skel w="60%" h={10} />
                  <Skel w={70} h={14} />
                </div>
              </div>
            ))
          : itens.map((i) => <Produto key={i.id} i={i} />)}
      </div>
      {itens && !itens.length ? (
        <p className="py-8 text-center text-[13px] text-muted-foreground">
          {aba === "pagina" ? "Nenhuma oferta lida nas últimas 8h. Abra o app do PC para o robô ler a página." : "Nenhum produto com desconto ainda. A busca no hub roda sozinha a cada 6h."}
        </p>
      ) : null}
    </Card>
  );
}

export default function OfertasPage() {
  const { data, reload } = useApi<Dados>("/api/ofertas", 30000);
  return (
    <div className="pr-1">
      <div className="mb-6">
        <h1 className="text-[34px] font-semibold tracking-tight">
          Ofertas <span className="text-muted-foreground">do dia</span>
        </h1>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <RoboCard d={data} reload={reload} />
        <HubCard d={data} reload={reload} />
        <ComoFunciona />
      </div>
      <Categorias d={data} reload={reload} />
      <Lista d={data} />
    </div>
  );
}
