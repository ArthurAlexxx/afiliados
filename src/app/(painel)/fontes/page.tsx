"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Ban, Camera, Layers, Send, ChevronDown, ExternalLink, ImageOff, ShieldCheck, TriangleAlert } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";
import { WaPreview } from "@/components/wa-preview";
import { Abas, GRUPOS, useGrupo } from "@/components/grupo-tabs";
import type { Previa, PreviaItem } from "@/lib/fontesprevia";

/**
 * Fontes, em tempo real: as promoções do Mercado Livre que chegam nos grupos fonte de cada nicho, já no nosso formato,
 * com a chave de postar no grupo e o motivo de cada oferta que não vai. Uma aba por grupo, no canto direito.
 */
const EASE = [0.23, 1, 0.32, 1] as const;
/** Um nicho por vez: cada um tem os seus grupos fonte, o seu grupo e a sua chave de postar (lib/nichosfonte). */

const PERIODOS = [
  { h: 6, label: "6 h" },
  { h: 24, label: "24 h" },
  { h: 48, label: "48 h" },
];
const ATUALIZA_MS = 10_000;
const DE_FONTE: Record<string, string> = {
  grupo: "do grupo",
  nenhum: "sem DE (ou abaixo de 10%)",
};

type NaGrade = Record<string, { status: string; slot_at: string | null }>;
type Dados = Previa & { postar?: { ligado: boolean; tenis?: boolean; naGrade: NaGrade; motivos?: Record<string, string> } };
const chave = (k: string | null) => String(k || "").trim().toUpperCase().replace(/^MLB-/, "MLB");
const SITUACAO: Record<string, string> = { biblioteca: "Na Biblioteca", queued: "Na grade", sending: "Enviando", sent: "Postado", removed: "Pulado", failed: "Falhou", missed: "Passou do horário" };

const brl = (n: number | null) => (n == null ? "" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));

function haQuanto(ts: number, agora: number) {
  const min = Math.max(0, Math.round((agora - ts) / 60_000));
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  return new Date(ts).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function horaDe(ts: number) {
  return new Date(ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
}

/**
 * Oferta compacta (Arthur, 10/dez: os cards com a foto inteira do post ficavam "estratosféricos"): miniatura do post,
 * título, preço e situação em poucas linhas, para caberem várias por tela. O post como vai no WhatsApp, os grupos de onde
 * veio e a mensagem original abrem em "Detalhes".
 */
function Oferta({ it, destino, nova, agora, grade, motivo }: { it: PreviaItem; destino: string | null; nova: boolean; agora: number; grade?: { status: string; slot_at: string | null }; motivo?: string }) {
  const [aberto, setAberto] = React.useState(false);
  const [semFoto, setSemFoto] = React.useState(false);
  const foto = it.foto && destino ? `/api/fontes-previa/foto?url=${encodeURIComponent(it.foto)}&pct=${it.pct || ""}&jid=${encodeURIComponent(destino)}` : null;
  const fora = it.nicho && !it.nicho.ok ? `Fora do nicho · ${it.nicho.motivo || "não é do nicho"}` : null;
  const naoVai = !it.ok ? `Não deu para montar o post · ${it.erro || ""}` : fora || (motivo ? motivo : null);
  const situacao = grade ? (
    <span className={cn("rounded-full px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap tabular-nums", grade.status === "sent" ? "bg-primary-soft text-primary" : grade.status === "biblioteca" || grade.status === "queued" || grade.status === "sending" ? "bg-accent/15 text-accent-foreground" : "bg-muted text-muted-foreground")}>
      {SITUACAO[grade.status] || grade.status}
      {grade.status === "queued" && grade.slot_at ? ` · ${horaDe(Date.parse(grade.slot_at))}` : ""}
    </span>
  ) : naoVai ? (
    <span className="rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap text-muted-foreground">Não vai</span>
  ) : null;
  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: EASE }}
      className={cn("flex min-w-0 flex-col rounded-[22px] bg-card p-3 ring-2 ring-transparent", nova && "ring-primary/60")}
    >
      <div className="flex min-w-0 gap-3">
        <span className="relative size-[84px] shrink-0 overflow-hidden rounded-[16px] bg-muted ring-1 ring-border">
          {foto && !semFoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={foto} alt="" loading="lazy" onError={() => setSemFoto(true)} className="size-full object-cover" />
          ) : (
            <span className="flex size-full items-center justify-center text-muted-foreground">
              <ImageOff className="size-5" />
            </span>
          )}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <p className="min-w-0 truncate text-[11.5px] text-muted-foreground" title={it.grupo}>
              <span className="tabular-nums">{horaDe(it.quando)}</span> · {it.grupo}
            </p>
            <div className="flex shrink-0 items-center gap-1">
              {nova ? <span className="rounded-full bg-primary px-2 py-0.5 text-[10.5px] font-bold text-white">Nova</span> : null}
              {situacao}
            </div>
          </div>
          <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug font-semibold break-words" title={it.titulo || ""}>
            {it.titulo || "Sem título"}
          </p>
          <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-1 text-[12px]">
            <span className="font-bold tabular-nums">{it.por ? brl(it.por) : "—"}</span>
            {it.de ? (
              <span className="text-muted-foreground line-through tabular-nums" title={DE_FONTE[it.deFonte || "nenhum"]}>
                {brl(it.de)}
              </span>
            ) : null}
            {it.pct ? <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10.5px] font-bold text-accent-foreground">-{it.pct}%</span> : null}
            {it.fontes.length > 1 ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground" title={it.fontes.map((f) => f.grupo).join("\n")}>
                <Layers className="size-3" /> {it.fontes.length} grupos
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {naoVai ? (
        <p className={cn("mt-2 flex min-w-0 items-start gap-1.5 rounded-[12px] px-2.5 py-1.5 text-[11.5px] leading-snug", !it.ok ? "bg-danger/10 text-danger" : "bg-muted text-foreground/80")}>
          {!it.ok ? <TriangleAlert className="mt-px size-3.5 shrink-0" /> : <Ban className="mt-px size-3.5 shrink-0 text-muted-foreground" />}
          <span className="min-w-0 [overflow-wrap:anywhere]">{naoVai}</span>
        </p>
      ) : null}

      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        className="mt-2 inline-flex h-8 items-center justify-between gap-2 rounded-full px-2.5 text-[12px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        Detalhes
        <ChevronDown className={cn("size-4 transition-transform", aberto && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {aberto ? (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease: EASE }} className="overflow-hidden">
            <div className="flex flex-col gap-3 pt-2">
              {it.ok ? (
                <div className="mx-auto w-full max-w-[340px]">
                  <WaPreview text={it.texto} image={foto} time={horaDe(it.quando)} className="p-2.5" />
                  <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    {foto ? <Camera className="size-3.5 shrink-0" /> : <ImageOff className="size-3.5 shrink-0" />}
                    {foto ? "Como sai no grupo, com a nossa marca d'água" : "Sem foto do produto"}
                  </p>
                </div>
              ) : null}
              {it.fontes.length > 1 ? (
                <div className="rounded-[14px] bg-primary-soft px-3 py-2 text-[11.5px]">
                  <p className="font-semibold text-primary">Veio de {it.fontes.length} grupos e vira 1 post só</p>
                  <ul className="mt-1 space-y-0.5 text-foreground/80">
                    {it.fontes.map((f, i) => (
                      <li key={i} className="flex min-w-0 justify-between gap-2">
                        <span className="truncate">{f.grupo}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {horaDe(f.quando)}
                          {f.por ? ` · ${brl(f.por)}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div>
                <p className="mb-1 text-[11.5px] font-semibold text-muted-foreground">Mensagem original · {haQuanto(it.quando, agora)}</p>
                <pre className="scroll-thin max-h-56 overflow-auto rounded-[14px] bg-muted p-3 font-sans text-[12px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{it.original}</pre>
                <a href={it.linkOriginal.startsWith("http") ? it.linkOriginal : `https://${it.linkOriginal}`} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-primary hover:underline">
                  Link deles <ExternalLink className="size-3" />
                </a>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.article>
  );
}

function OfertaSkeleton({ i }: { i: number }) {
  return (
    <div className="flex flex-col rounded-[22px] bg-card p-3">
      <div className="flex gap-3">
        <Skel w={84} h={84} round="lg" className="shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col gap-2 py-0.5">
          <Skel w={[150, 120, 170][i % 3]} h={10} />
          <Skel w="90%" h={12} />
          <Skel w="60%" h={12} />
          <Skel w={110} h={12} className="mt-auto" />
        </div>
      </div>
      <Skel w={80} h={14} className="mt-3 ml-2.5" />
    </div>
  );
}

export default function FontesAoVivo() {
  const [nicho, setNicho] = useGrupo();
  const [horas, setHoras] = React.useState(24);
  const [grupo, setGrupo] = React.useState<string | null>(null);
  const [verFora, setVerFora] = React.useState(false);
  const { data, loading, reload } = useApi<Dados>(`/api/fontes-previa?nicho=${nicho}&horas=${horas}`, ATUALIZA_MS);
  const [agora, setAgora] = React.useState(() => Date.now());
  // ofertas que chegaram depois que a tela abriu ganham o selo "Nova"
  const vistas = React.useRef<Set<string> | null>(null);
  const [novas, setNovas] = React.useState<Set<string>>(new Set());

  React.useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  React.useEffect(() => {
    vistas.current = null;
    setNovas(new Set());
    setGrupo(null);
  }, [horas, nicho]);
  React.useEffect(() => {
    if (!data || (data.nicho || "bebe") !== nicho || data.horas !== horas) return;
    setAgora(Date.now());
    if (!vistas.current) {
      vistas.current = new Set(data.itens.map((i) => i.id));
      return;
    }
    const chegaram = data.itens.filter((i) => !vistas.current!.has(i.id)).map((i) => i.id);
    if (chegaram.length) {
      chegaram.forEach((id) => vistas.current!.add(id));
      setNovas((s) => new Set([...s, ...chegaram]));
    }
  }, [data, nicho, horas]);

  const ligado = !!data?.postar?.ligado;
  const [trocando, setTrocando] = React.useState(false);
  async function alternar() {
    setTrocando(true);
    try {
      const r = await api<{ ligado: boolean }>("/api/fontes-previa", { method: "POST", json: { nicho, ligado: !ligado } });
      toast.success(r.ligado ? "Ligado: cada oferta pronta entra na Biblioteca de produtos para você enviar" : "Desligado: as ofertas das fontes param de entrar na Biblioteca");
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setTrocando(false);
    }
  }
  const tenis = !!data?.postar?.tenis;
  const [trocandoTenis, setTrocandoTenis] = React.useState(false);
  async function alternarTenis() {
    setTrocandoTenis(true);
    try {
      const r = await api<{ tenis: boolean }>("/api/fontes-previa", { method: "POST", json: { tenis: !tenis } });
      toast.success(r.tenis ? "Tênis liberado de novo no grupo masculino" : "Tênis fora: o grupo masculino fica só com perfume e relógio");
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setTrocandoTenis(false);
    }
  }
  const carregando = loading || !data || !data.horas || data.horas !== horas || (data.nicho || "bebe") !== nicho;
  const fora = (data?.itens || []).filter((i) => i.nicho && !i.nicho.ok);
  const itens = (data?.itens || []).filter((i) => (!grupo || i.fontes.some((f) => f.grupoJid === grupo)) && (verFora || !(i.nicho && !i.nicho.ok)));
  const total = data?.itens.length || 0;
  const montados = data?.itens.filter((i) => i.ok && i.nicho?.ok !== false).length || 0;
  const outras = data?.grupos.reduce((a, g) => a + g.outras, 0) || 0;
  const mensagensMl = data?.grupos.reduce((a, g) => a + g.ml, 0) || 0;

  return (
    <div className="pr-1">
      <div>
        <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[34px] leading-tight font-semibold tracking-tight">Fontes</h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" />
                  <span className="relative inline-flex size-2 rounded-full bg-primary" />
                </span>
                Atualiza sozinha a cada 10 s
              </span>
              <span className="inline-flex items-center gap-1.5">
                {ligado ? (
                  <>
                    <Send className="size-3.5 text-primary" /> Ligado: cada oferta pronta entra na Biblioteca para você enviar
                  </>
                ) : (
                  <>
                    <ShieldCheck className="size-3.5 text-primary" /> Só prévia: nada é enviado para os grupos
                  </>
                )}
              </span>
            </p>
          </div>
          <div className="ml-auto flex max-w-full min-w-0 flex-wrap items-center justify-end gap-3">
          <label className="flex h-11 cursor-pointer items-center gap-2.5 rounded-full bg-card pr-4 pl-2 text-[13px] font-semibold">
            <button
              type="button"
              role="switch"
              aria-checked={ligado}
              disabled={trocando || !data?.postar}
              onClick={alternar}
              className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60", ligado ? "bg-primary" : "bg-border")}
            >
              <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]", ligado ? "left-[22px]" : "left-0.5")} />
            </button>
            Mandar para a Biblioteca
          </label>
          {nicho === "masculino" && (
            <label className="flex h-11 cursor-pointer items-center gap-2.5 rounded-full bg-card pr-4 pl-2 text-[13px] font-semibold">
              <button
                type="button"
                role="switch"
                aria-checked={tenis}
                disabled={trocandoTenis || !data?.postar}
                onClick={alternarTenis}
                className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60", tenis ? "bg-primary" : "bg-border")}
              >
                <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]", tenis ? "left-[22px]" : "left-0.5")} />
              </button>
              Aceitar tênis
            </label>
          )}
          <div role="tablist" aria-label="Período" className="flex shrink-0 gap-1 rounded-full bg-card p-1">
            {PERIODOS.map((p) => (
              <button
                key={p.h}
                role="tab"
                aria-selected={horas === p.h}
                onClick={() => setHoras(p.h)}
                className={cn("h-9 rounded-full px-4 text-[13px] font-semibold transition-colors", horas === p.h ? "bg-primary text-white" : "hover:text-primary")}
              >
                {p.label}
              </button>
            ))}
          </div>
          <Abas value={nicho} onChange={setNicho} options={GRUPOS} />
          </div>
        </div>

        <section className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { k: `Produtos do ML (${mensagensMl} msgs)`, v: total },
            { k: "Entrariam no grupo", v: montados },
            { k: "Fora do nicho", v: fora.length },
            { k: "Outras lojas (fora)", v: outras },
          ].map((c) => (
            <div key={c.k} className="min-w-0 rounded-[22px] bg-card px-4 py-3">
              <p className="truncate text-[11.5px] text-muted-foreground">{c.k}</p>
              <p className="text-[24px] font-semibold tabular-nums">{carregando ? <Skel w={40} h={22} /> : c.v}</p>
            </div>
          ))}
        </section>

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="scroll-thin -m-1 flex min-w-0 max-w-full gap-2 overflow-x-auto p-1">
          {carregando ? (
            [140, 180, 160].map((w) => <Skel key={w} w={w} h={40} />)
          ) : (
            <>
              <button
                onClick={() => setGrupo(null)}
                className={cn("flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors", !grupo ? "bg-primary text-white" : "bg-card hover:text-primary")}
              >
                Todos
              </button>
              {data!.grupos.map((g) => (
                <button
                  key={g.jid}
                  onClick={() => setGrupo(g.jid)}
                  title={g.erro ? `Erro ao ler: ${g.erro}` : `${g.lidas} mensagens lidas · ${g.ml} do ML · ${g.outras} de outras lojas`}
                  className={cn(
                    "flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors",
                    grupo === g.jid ? "bg-primary text-white" : "bg-card hover:text-primary",
                  )}
                >
                  <span className="max-w-[220px] truncate">{g.nome}</span>
                  <span className={cn("rounded-full px-2 py-0.5 text-[10.5px] tabular-nums", grupo === g.jid ? "bg-white/20" : g.erro ? "bg-danger/10 text-danger" : "bg-muted text-muted-foreground")}>
                    {g.erro ? "erro" : g.ml}
                  </span>
                </button>
              ))}
            </>
          )}
        </div>
        <label className="flex shrink-0 cursor-pointer items-center gap-2.5 text-[12.5px] font-semibold">
          <button
            type="button"
            role="switch"
            aria-checked={verFora}
            onClick={() => setVerFora((v) => !v)}
            className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", verFora ? "bg-primary" : "bg-border")}
          >
            <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]", verFora ? "left-[22px]" : "left-0.5")} />
          </button>
          Mostrar os de fora do nicho {carregando ? null : `(${fora.length})`}
        </label>
        </div>

        {carregando ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {Array.from({ length: 12 }, (_, i) => (
              <OfertaSkeleton key={i} i={i} />
            ))}
          </div>
        ) : itens.length ? (
          <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {itens.map((it) => (
              <Oferta key={it.id} it={it} destino={data!.destino} nova={novas.has(it.id)} agora={agora} grade={data!.postar?.naGrade[chave(it.pkey)]} motivo={data!.postar?.motivos?.[it.id]} />
            ))}
          </div>
        ) : (
          <div className="rounded-[26px] bg-card px-6 py-14 text-center">
            <p className="text-[15px] font-bold">Nenhuma oferta do Mercado Livre nesse período</p>
            <p className="mt-1 text-[12.5px] text-muted-foreground">Assim que um grupo de fonte mandar uma, ela aparece aqui sozinha.</p>
          </div>
        )}
      </div>
    </div>
  );
}
