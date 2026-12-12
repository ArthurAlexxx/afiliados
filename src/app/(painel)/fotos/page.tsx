"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { Check, Clock, Crop, ExternalLink, ImageOff, ImagePlus, Loader2, RotateCcw, Search, Send, Trash2, Upload, X } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { mlUrl } from "@/lib/ml";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";
import { Abas, GRUPOS, useGrupo } from "@/components/grupo-tabs";
import { Enquadrar } from "@/components/enquadrar";

/**
 * Biblioteca de produtos (Arthur, 10/dez): cada produto das fontes, em tempo real. Desde 11/dez o que chega das fontes
 * espera aqui, em "Para enviar", e só vai ao grupo pelo botão "Enviar para o grupo" (Arthur: "os produtos que forem chegando
 * manda pro Biblioteca de produtos antes de ir pro grupo, pra eu ir arrumando as fotos"); o post sai com a foto salva na hora
 * e a legenda montada quando a oferta chegou. "Enviados" tem o que já saiu, do mais recente. Clicando
 * na foto abre o produto: dá para escolher outra foto da galeria do anúncio ou enviar uma foto mais profissional. Da
 * próxima vez que o produto sair, o post usa essa foto (com a marca d'água do grupo) e nem pede a galeria ao ML.
 * A foto (escolhida, arrastada do Google para o produto ou a atual) passa pelo editor de enquadramento: o quadrado do post,
 * centralizado à mão, é o que vai para o grupo.
 * "Para depois" (Arthur, 10/dez): produto separado para ajustar a foto mais tarde, numa lista própria. Não segura o post;
 * sai da lista sozinho quando a foto é salva.
 */
type Item = {
  pkey: string;
  titulo: string;
  de: number | null;
  por: number | null;
  pct: number | null;
  link: string | null;
  fonte: string;
  /** id do post pendente na Biblioteca (null = não está esperando envio) */
  pendente: number | null;
  /** por que a última tentativa de envio falhou */
  erro: string | null;
  legenda: string | null;
  chegouEm: string | null;
  /** relógio novo: hora em que sai sozinho com a foto 1 da fonte, se o Arthur não trocar a foto (null = só pelo botão) */
  saiSozinhoEm: string | null;
  saiuEm: string | null;
  vezes: number;
  fotoDoPost: string | null;
  manual: {
    url: string;
    tipo: "enviada" | "galeria";
    em: string | null;
  } | null;
  fotos: string[];
  depois: boolean;
};
type Lista = "enviar" | "enviados" | "depois";
const LISTAS: { id: Lista; label: string }[] = [
  { id: "enviar", label: "Para enviar" },
  { id: "enviados", label: "Enviados" },
  { id: "depois", label: "Para depois" },
];
type Biblioteca = {
  nicho: string;
  lista: Lista;
  paraEnviar: number;
  paraDepois: number;
  grupo: string | null;
  jid?: string;
  itens: Item[];
  total: number;
  comFoto: number;
};

const PERIODOS = [
  { d: 1, label: "Hoje" },
  { d: 7, label: "7 dias" },
  { d: 30, label: "30 dias" },
] as const;
const TZ = "America/Sao_Paulo";
const brl = (n: number | null) => (n == null ? "" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
/** Busca do nome do produto no Google Imagens (Arthur, 10/dez: achar uma foto melhor para subir na biblioteca). */
const googleImagens = (titulo: string) => `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(titulo)}`;
const mostravel = (u: string | null | undefined): u is string => !!u && /^https?:\/\//.test(u);

/** "chegou às 14:05" para o pendente, "saiu às 14:05" para o que já foi ao grupo. */
function quando(it: Item) {
  const iso = it.pendente != null || !it.saiuEm ? it.chegouEm : it.saiuEm;
  if (!iso) return "";
  const verbo = it.pendente != null || !it.saiuEm ? "chegou" : "saiu";
  const d = new Date(iso);
  const hoje = new Date().toLocaleDateString("pt-BR", { timeZone: TZ });
  const dia = d.toLocaleDateString("pt-BR", { timeZone: TZ });
  const hora = d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  });
  return dia === hoje ? `${verbo} às ${hora}` : `${verbo} ${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: TZ })}, ${hora}`;
}

/** Arquivo como data URL, sem reduzir nem recomprimir: o editor recorta direto da foto original. */
function lerFoto(f: Blob): Promise<string> {
  return new Promise((ok, falha) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => falha(new Error("Não deu para ler a foto"));
    r.readAsDataURL(f);
  });
}
async function tamanho(src: string) {
  const i = new Image();
  i.src = src;
  await i.decode();
  return i.naturalWidth * i.naturalHeight;
}

/** O que foi solto no produto: um arquivo, ou os endereços que o navegador manda ao arrastar uma foto (Google Imagens). */
type Solta = { arquivo: File | null; urls: string[] };
function lerSolta(dt: DataTransfer): Solta {
  const arquivo = [...dt.files].find((f) => f.type.startsWith("image/")) || null;
  const html = dt.getData("text/html");
  const attr = (nome: string) => [...html.matchAll(new RegExp(`${nome}="([^"]+)"`, "gi"))].map((m) => m[1].replace(/&amp;/g, "&"));
  // srcset: cada endereço (o maior costuma vir por último)
  const srcset = attr("srcset")
    .flatMap((v) => v.split(",").map((p) => p.trim().split(/\s+/)[0]))
    .reverse();
  const lista = dt
    .getData("text/uri-list")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#"));
  const texto = dt.getData("text/plain").trim();
  const urls = [...lista, ...attr("href"), ...srcset, ...attr("data-src"), ...attr("src"), texto].filter((u) => /^(https?:|data:image\/)/.test(u));
  return { arquivo, urls: [...new Set(urls)] };
}
const temImagem = (dt: DataTransfer) => [...dt.types].some((t) => t === "Files" || t === "text/uri-list" || t === "text/html");

/**
 * Abre o que foi solto como data URL, na maior resolução que der. Arrastando do Google, o Chrome manda junto um arquivo que
 * é só a miniatura da tela; o painel busca os endereços (a foto original vem no link do Google) e fica com a maior das duas.
 */
async function abrirSolta(d: Solta): Promise<string> {
  const web = d.urls.filter((u) => /^https?:/.test(u));
  const doArquivo = d.arquivo ? await lerFoto(d.arquivo) : d.urls.find((u) => u.startsWith("data:image/")) || null;
  if (web.length) {
    try {
      const r = await api<{ dataUrl: string; largura: number; altura: number }>("/api/fotos-dia", { method: "POST", json: { action: "baixar", urls: web } });
      if (!doArquivo || r.largura * r.altura >= (await tamanho(doArquivo))) return r.dataUrl;
      return doArquivo;
    } catch (e) {
      if (!doArquivo) throw e;
    }
  }
  if (doArquivo) return doArquivo;
  throw new Error("Não veio nenhuma imagem. Arraste a própria foto (não o link da página).");
}

function Foto({ url, className }: { url: string | null; className?: string }) {
  const [erro, setErro] = React.useState(false);
  React.useEffect(() => setErro(false), [url]);
  if (!mostravel(url) || erro)
    return (
      <span className={cn("flex items-center justify-center bg-muted text-muted-foreground", className)}>
        <ImageOff className="size-5" />
      </span>
    );
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" loading="lazy" onError={() => setErro(true)} className={cn("bg-white object-contain", className)} />;
}

function BotaoDepois({ it, onDepois, grande }: { it: Item; onDepois: (v: boolean) => void; grande?: boolean }) {
  const label = it.depois ? "Tirar de Para depois" : "Deixar para depois";
  if (grande)
    return (
      <button
        type="button"
        onClick={() => onDepois(!it.depois)}
        className={cn("inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-semibold", it.depois ? "bg-primary text-white" : "bg-muted hover:text-primary")}
      >
        <Clock className="size-4" /> {label}
      </button>
    );
  return (
    <button
      type="button"
      onClick={() => onDepois(!it.depois)}
      title={label}
      aria-label={label}
      aria-pressed={it.depois}
      className={cn(
        "absolute top-2 right-2 flex size-8 items-center justify-center rounded-full shadow-sm ring-1 transition-colors",
        it.depois ? "bg-primary text-white ring-primary" : "bg-white/95 text-foreground ring-border hover:text-primary",
      )}
    >
      <Clock className="size-4" />
    </button>
  );
}

/** Botão "Enviar para o grupo": posta o pendente na hora, com a foto salva agora. */
function BotaoEnviar({ enviando, onEnviar, curto, className }: { enviando: boolean; onEnviar: () => void; curto?: boolean; className?: string }) {
  return (
    <button
      type="button"
      onClick={onEnviar}
      disabled={enviando}
      className={cn(
        "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold whitespace-nowrap text-white transition-opacity hover:opacity-90 disabled:opacity-70",
        className,
      )}
    >
      {enviando ? <Loader2 className="size-4 shrink-0 animate-spin" /> : <Send className="size-4 shrink-0" />}
      {enviando ? (
        <span className="truncate">Enviando…</span>
      ) : curto ? (
        <span className="truncate">
          Enviar<span className="hidden sm:inline"> ao grupo</span>
        </span>
      ) : (
        "Enviar para o grupo"
      )}
    </button>
  );
}

function Cartao({
  it,
  novo,
  enviando,
  onAbrir,
  onSoltar,
  onDepois,
  onEnviar,
  onDescartar,
}: {
  it: Item;
  novo: boolean;
  enviando: boolean;
  onAbrir: () => void;
  onSoltar: (d: Solta) => void;
  onDepois: (v: boolean) => void;
  onEnviar: () => void;
  onDescartar: () => void;
}) {
  const capa = it.manual?.url || it.fotoDoPost;
  const [alvo, setAlvo] = React.useState(false);
  return (
    <motion.li layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="flex min-w-0 flex-col rounded-[24px] bg-card p-3">
      <div className="relative">
        <button
          type="button"
          onClick={onAbrir}
          onDragOver={(e) => {
            if (!temImagem(e.dataTransfer)) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
            setAlvo(true);
          }}
          onDragLeave={() => setAlvo(false)}
          onDrop={(e) => {
            e.preventDefault();
            setAlvo(false);
            onSoltar(lerSolta(e.dataTransfer));
          }}
          className={cn("group relative block aspect-square w-full overflow-hidden rounded-[18px] ring-1 transition-shadow", alvo ? "ring-2 ring-primary" : "ring-border")}
          aria-label={`Trocar a foto de ${it.titulo}`}
        >
          <Foto url={capa} className="size-full transition-transform duration-300 group-hover:scale-[1.03]" />
          {alvo && (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-primary-soft/90 text-[12.5px] font-semibold text-primary">
              <Upload className="size-5" /> Solte para enquadrar
            </span>
          )}
          <span className="absolute inset-x-2 bottom-2 flex items-center justify-center gap-1.5 rounded-full bg-foreground/80 py-1.5 text-[12px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            <ImagePlus className="size-3.5" /> Trocar foto
          </span>
          <span className="absolute top-2 left-2 flex flex-wrap gap-1">
            {novo && <span className="rounded-full bg-accent px-2 py-0.5 text-[10.5px] font-bold text-accent-foreground">Novo</span>}
            {it.manual && (
              <span className="flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10.5px] font-bold text-white">
                <Check className="size-3" /> Sua foto
              </span>
            )}
            {it.depois && <span className="rounded-full bg-foreground/80 px-2 py-0.5 text-[10.5px] font-bold text-white">Para depois</span>}
          </span>
        </button>
        <BotaoDepois it={it} onDepois={onDepois} />
      </div>
      <div className="mt-3 min-w-0 px-1">
        <a
          href={googleImagens(it.titulo)}
          target="_blank"
          rel="noreferrer"
          title={`Buscar fotos de "${it.titulo}" no Google Imagens`}
          className="line-clamp-2 min-h-[2.6em] text-[13px] leading-snug font-semibold break-words hover:text-primary hover:underline"
        >
          {it.titulo}
        </a>
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[12px]">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-bold tabular-nums">{brl(it.por)}</span>
            {it.pct ? <span className="rounded-full bg-accent px-2 py-0.5 text-[10.5px] font-bold text-accent-foreground">-{it.pct}%</span> : null}
          </span>
          <a
            href={mlUrl(it.pkey, it.link) || undefined}
            target="_blank"
            rel="noreferrer"
            title="Abrir no Mercado Livre"
            aria-label="Abrir no Mercado Livre"
            className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-primary"
          >
            <ExternalLink className="size-3.5" />
          </a>
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
          <span className="truncate">{quando(it)}</span>
          {it.vezes > 1 ? <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 tabular-nums">saiu {it.vezes}x</span> : null}
        </div>
        <div className="mt-0.5 truncate text-[11.5px] text-muted-foreground" title={it.fonte}>
          {it.fonte || "—"}
        </div>
        {it.pendente != null && it.saiSozinhoEm && !it.erro ? (
          <p className="mt-1.5 rounded-[10px] bg-primary-soft px-2 py-1 text-[11px] leading-snug text-primary">
            {Date.parse(it.saiSozinhoEm) > Date.now()
              ? `Sai sozinho às ${new Date(it.saiSozinhoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ })} com a foto 1, se você não trocar`
              : "Na vez de sair sozinho, com a foto 1 da fonte"}
          </p>
        ) : null}
        {it.pendente != null && it.erro ? (
          <p className="mt-1.5 rounded-[10px] bg-amber-50 px-2 py-1 text-[11px] leading-snug text-warning" title={it.erro}>
            <span className="line-clamp-2 break-words">Não saiu: {it.erro}</span>
          </p>
        ) : null}
      </div>
      {it.pendente != null && (
        <div className="mt-auto flex items-center gap-1.5 pt-3">
          <BotaoEnviar enviando={enviando} onEnviar={onEnviar} curto className="h-9 min-w-0 flex-1 gap-1.5 px-3 text-[12.5px]" />
          <button
            type="button"
            onClick={onDescartar}
            disabled={enviando}
            title="Descartar: não vai ao grupo"
            aria-label="Descartar: não vai ao grupo"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-danger disabled:opacity-60"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      )}
    </motion.li>
  );
}

function CartaoSkel({ i, pendente }: { i: number; pendente?: boolean }) {
  return (
    <li className="flex flex-col rounded-[24px] bg-card p-3">
      <span className="skel block aspect-square w-full rounded-[18px]" />
      <div className="mt-3 flex flex-col gap-2 px-1">
        <Skel w={[170, 140, 190, 150][i % 4]} h={11} />
        <Skel w={110} h={11} />
        <Skel w={70} h={12} />
        <Skel w={120} h={9} />
      </div>
      {pendente && <span className="skel mt-3 block h-9 w-full rounded-full" />}
    </li>
  );
}

function Modal({
  it,
  jid,
  solta,
  enviando,
  onFechar,
  onMudou,
  onDepois,
  onEnviar,
}: {
  it: Item;
  jid: string | null;
  solta: Solta | null;
  enviando: boolean;
  onFechar: () => void;
  onMudou: () => void;
  onDepois: (v: boolean) => void;
  onEnviar: () => void;
}) {
  const [busy, setBusy] = React.useState<string | null>(null);
  const [editando, setEditando] = React.useState<string | null>(null);
  const [arrastando, setArrastando] = React.useState(false);
  const input = React.useRef<HTMLInputElement>(null);
  const atual = it.manual?.url || it.fotoDoPost;
  const [vendo, setVendo] = React.useState<string | null>(atual);
  React.useEffect(() => setVendo(it.manual?.url || it.fotoDoPost), [it]);
  // foto solta em cima do produto na lista: já abre no editor
  React.useEffect(() => {
    if (solta) abrir(() => abrirSolta(solta));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solta]);
  React.useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && (editando ? setEditando(null) : onFechar());
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onFechar, editando]);

  async function acao(nome: string, json: Record<string, unknown>, ok: string) {
    setBusy(nome);
    try {
      await api("/api/fotos-dia", {
        method: "POST",
        json: { pkey: it.pkey, ...json },
      });
      toast.success(ok);
      onMudou();
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusy(null);
    }
  }
  /** Abre a foto no editor de enquadramento. */
  async function abrir(ler: () => Promise<string>) {
    setBusy("abrir");
    try {
      setEditando(await ler());
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  function escolher(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) return void toast.error("Escolha uma imagem (JPG, PNG ou WEBP)");
    abrir(() => lerFoto(f));
  }
  async function salvar(base64: string) {
    if (await acao("salvar", { action: "cena", base64 }, "Enquadramento salvo: o próximo post deste produto sai com ele")) {
      setEditando(null);
    }
  }
  const previa = mostravel(vendo) && jid ? `/api/fontes-previa/foto?url=${encodeURIComponent(vendo)}&pct=${it.pct || ""}&jid=${encodeURIComponent(jid)}` : null;

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/40 p-0 sm:items-center sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onFechar}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={it.titulo}
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 24, opacity: 0 }}
        transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-[920px] flex-col overflow-hidden rounded-t-[28px] bg-card sm:rounded-[28px]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 className="line-clamp-2 text-[15px] leading-snug font-bold">{it.titulo}</h2>
            <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
              {it.pkey} · {quando(it)} · {it.fonte}
            </p>
          </div>
          <button onClick={onFechar} aria-label="Fechar" className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border hover:bg-muted" autoFocus>
            <X className="size-4" />
          </button>
        </div>
        {editando ? (
          <Enquadrar src={editando} salvando={busy === "salvar"} onCancelar={() => setEditando(null)} onSalvar={salvar} />
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              <p className="mb-2 text-[12px] font-semibold text-muted-foreground">Como sai no grupo</p>
              <div className="aspect-square w-full overflow-hidden rounded-[20px] bg-muted ring-1 ring-border">
                {previa ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={previa} src={previa} alt="Prévia do post" className="size-full object-contain" />
                ) : (
                  <Foto url={vendo} className="size-full" />
                )}
              </div>
              <p className="mt-2 text-[12px] text-muted-foreground">
                {it.manual
                  ? it.manual.tipo === "enviada"
                    ? `Está com a foto que você enquadrou. ${it.pendente != null ? "O envio sai com ela." : "O próximo post sai com ela."}`
                    : `Está com a foto que você escolheu da galeria. ${it.pendente != null ? "O envio sai com ela." : "O próximo post sai com ela."}`
                  : "Ainda com a foto automática do anúncio."}
              </p>
              {mostravel(atual) && (
                <button
                  type="button"
                  onClick={() =>
                    abrir(
                      async () =>
                        (
                          await api<{ dataUrl: string }>("/api/fotos-dia", {
                            method: "POST",
                            json: { action: "baixar", urls: [atual] },
                          })
                        ).dataUrl,
                    )
                  }
                  disabled={!!busy}
                  className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-muted px-4 text-[13px] font-semibold hover:text-primary disabled:opacity-60"
                >
                  <Crop className="size-4" /> {busy === "abrir" ? "Abrindo…" : "Ajustar o enquadramento desta foto"}
                </button>
              )}
              {it.legenda ? (
                <div className="mt-4">
                  <p className="mb-2 text-[12px] font-semibold text-muted-foreground">Legenda que vai junto</p>
                  <p className="max-h-48 overflow-y-auto rounded-[16px] bg-muted px-3 py-2.5 text-[12px] leading-relaxed break-words whitespace-pre-wrap">{it.legenda}</p>
                </div>
              ) : null}
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              <div>
                <p className="mb-2 text-[12px] font-semibold text-muted-foreground">Enviar uma foto mais profissional</p>
                <button
                  type="button"
                  onClick={() => input.current?.click()}
                  onDragOver={(e) => {
                    if (!temImagem(e.dataTransfer)) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "copy";
                    setArrastando(true);
                  }}
                  onDragLeave={() => setArrastando(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setArrastando(false);
                    const d = lerSolta(e.dataTransfer);
                    abrir(() => abrirSolta(d));
                  }}
                  disabled={!!busy}
                  className={cn(
                    "flex w-full flex-col items-center justify-center gap-1.5 rounded-[20px] border-2 border-dashed px-4 py-6 text-center transition-colors disabled:opacity-60",
                    arrastando ? "border-primary bg-primary-soft" : "border-border hover:border-primary hover:bg-primary-soft/50",
                  )}
                >
                  <Upload className="size-5 text-primary" />
                  <span className="text-[13px] font-semibold">{busy === "abrir" ? "Abrindo a foto…" : "Escolher ou arrastar a foto"}</span>
                  <span className="text-[11.5px] text-muted-foreground">Do computador ou direto do Google Imagens. Depois você enquadra no quadrado do post.</span>
                </button>
                <input
                  ref={input}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    escolher(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </div>
              <div>
                <p className="mb-2 text-[12px] font-semibold text-muted-foreground">Ou escolher na galeria do anúncio {it.fotos.length ? `(${it.fotos.length})` : ""}</p>
                {it.fotos.length ? (
                  <ul className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                    {it.fotos.map((u) => {
                      const escolhida = it.manual?.url === u;
                      return (
                        <li key={u}>
                          <button
                            type="button"
                            onMouseEnter={() => setVendo(u)}
                            onFocus={() => setVendo(u)}
                            onMouseLeave={() => setVendo(atual)}
                            onClick={() => acao(u, { action: "cover", url: u }, "Foto escolhida: o próximo post deste produto sai com ela")}
                            disabled={!!busy}
                            className={cn(
                              "relative block aspect-square w-full overflow-hidden rounded-[14px] ring-1 transition-shadow",
                              escolhida ? "ring-2 ring-primary" : "ring-border hover:ring-primary",
                            )}
                            aria-label="Usar esta foto"
                          >
                            <Foto url={u} className="size-full" />
                            {escolhida && (
                              <span className="absolute right-1 bottom-1 flex size-5 items-center justify-center rounded-full bg-primary text-white">
                                <Check className="size-3" />
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="rounded-[16px] bg-muted px-3 py-3 text-[12px] text-muted-foreground">A galeria deste anúncio ainda não foi lida.</p>
                )}
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                <BotaoDepois it={it} onDepois={onDepois} grande />
                {it.manual && (
                  <button
                    onClick={() => acao("clear", { action: "clear" }, "Voltou para a foto automática do anúncio")}
                    disabled={!!busy}
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-[13px] font-semibold hover:text-danger disabled:opacity-60"
                  >
                    <RotateCcw className="size-4" /> Voltar para a automática
                  </button>
                )}
                <a
                  href={googleImagens(it.titulo)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-muted px-4 text-[13px] font-semibold hover:text-primary"
                >
                  <Search className="size-4" /> Buscar no Google Imagens
                </a>
                <a
                  href={mlUrl(it.pkey, it.link) || undefined}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-muted px-4 text-[13px] font-semibold hover:text-primary"
                >
                  <ExternalLink className="size-4" /> Ver no Mercado Livre
                </a>
              </div>
            </div>
          </div>
        )}
        {it.pendente != null && !editando && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3">
            <p className="min-w-0 flex-1 text-[12px] text-muted-foreground">
              {it.erro ? <span className="text-warning">Não saiu da última vez: {it.erro}</span> : "Sai na hora no grupo, com a foto e a legenda acima."}
            </p>
            <BotaoEnviar enviando={enviando} onEnviar={onEnviar} className="w-full sm:w-auto" />
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

const chaveNovo = (i: Item) => `${i.pkey}${i.pendente ?? ""}${i.saiuEm ?? ""}`;

export default function BibliotecaPage() {
  const [grupo, setGrupo] = useGrupo();
  const [dias, setDias] = React.useState<number>(7);
  const [lista, setLista] = React.useState<Lista>("enviar");
  const [busca, setBusca] = React.useState("");
  const [q, setQ] = React.useState("");
  React.useEffect(() => {
    const t = setTimeout(() => setQ(busca.trim()), 300);
    return () => clearTimeout(t);
  }, [busca]);
  const url = `/api/biblioteca?nicho=${grupo}&lista=${lista}&dias=${dias}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  const { data: raw, reload } = useApi<Biblioteca & { _url?: string }>(url, 10_000);
  const data = raw && raw.nicho === grupo && raw.lista === lista ? raw : null;
  const [aberto, setAberto] = React.useState<string | null>(null);
  const [solta, setSolta] = React.useState<Solta | null>(null);

  // produtos que chegaram (ou saíram) depois que a tela abriu ganham o selo "Novo"
  const vistos = React.useRef<Set<string> | null>(null);
  const [novos, setNovos] = React.useState<Set<string>>(new Set());
  React.useEffect(() => {
    vistos.current = null;
    setNovos(new Set());
  }, [grupo, dias, q, lista]);
  React.useEffect(() => {
    if (!data) return;
    if (!vistos.current) {
      vistos.current = new Set(data.itens.map(chaveNovo));
      return;
    }
    const chegaram = data.itens.map(chaveNovo).filter((k) => !vistos.current!.has(k));
    if (chegaram.length) {
      chegaram.forEach((k) => vistos.current!.add(k));
      setNovos((s) => new Set([...s, ...chegaram]));
    }
  }, [data]);

  const itemAberto = data?.itens.find((i) => i.pkey === aberto) || null;
  // na lista "Para depois", o produto tirado da lista some dela; o modal continua aberto com ele
  const [ultimo, setUltimo] = React.useState<Item | null>(null);
  React.useEffect(() => {
    if (itemAberto) setUltimo(itemAberto);
  }, [itemAberto]);
  const noModal = itemAberto || (aberto && ultimo?.pkey === aberto ? ultimo : null);

  const [enviando, setEnviando] = React.useState<Set<number>>(new Set());
  async function enviar(it: Item) {
    const id = it.pendente;
    if (id == null || enviando.has(id)) return;
    setEnviando((s) => new Set(s).add(id));
    try {
      await api("/api/biblioteca", { method: "POST", json: { acao: "enviar", id } });
      toast.success(`Enviado no grupo: ${it.titulo.slice(0, 60)}`);
      if (aberto === it.pkey) setAberto(null);
    } catch (e) {
      toast.error(`Não saiu: ${(e as Error).message}`);
    } finally {
      setEnviando((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
      reload();
    }
  }
  async function descartar(it: Item) {
    if (it.pendente == null) return;
    try {
      await api("/api/biblioteca", { method: "POST", json: { acao: "descartar", id: it.pendente } });
      toast.success("Descartado: não vai ao grupo");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      reload();
    }
  }

  async function marcarDepois(it: Item, v: boolean) {
    try {
      await api("/api/biblioteca", { method: "POST", json: { pkey: it.pkey, depois: v } });
      toast.success(v ? "Separado em Para depois" : "Tirado de Para depois");
      setUltimo((u) => (u?.pkey === it.pkey ? { ...u, depois: v } : u));
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="pr-1">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[34px] font-semibold tracking-tight">Biblioteca de produtos</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-primary" />
              </span>
              Ao vivo
            </span>
            {data ? <span className="truncate">{data.grupo || "Grupo não marcado em Grupos"}</span> : <Skel w={180} h={11} />}
          </p>
        </div>
        <Abas value={grupo} onChange={setGrupo} options={GRUPOS} />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div role="tablist" aria-label="Lista" className="flex w-full shrink-0 gap-1 rounded-full bg-card p-1 sm:w-auto">
            {LISTAS.map((l) => {
              const n = l.id === "enviados" ? null : raw && raw.nicho === grupo ? (l.id === "enviar" ? raw.paraEnviar : raw.paraDepois) : undefined;
              return (
                <button
                  key={l.id}
                  role="tab"
                  aria-selected={lista === l.id}
                  onClick={() => setLista(l.id)}
                  className={cn(
                    "inline-flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-semibold whitespace-nowrap transition-colors sm:flex-none sm:px-4 sm:text-[13px]",
                    lista === l.id ? "bg-primary text-white" : "hover:text-primary",
                  )}
                >
                  {l.id === "enviar" ? <Send className="hidden size-3.5 sm:block" /> : l.id === "depois" ? <Clock className="hidden size-3.5 sm:block" /> : null}
                  {l.label}
                  {n !== null && (
                    <span className={cn("min-w-5 rounded-full px-1.5 text-center text-[11px] tabular-nums", lista === l.id ? "bg-white/25" : "bg-muted")}>{n ?? "·"}</span>
                  )}
                </button>
              );
            })}
          </div>
          {lista === "enviados" && (
            <div role="tablist" aria-label="Período" className="flex shrink-0 gap-1 rounded-full bg-card p-1">
              {PERIODOS.map((p) => (
                <button
                  key={p.d}
                  role="tab"
                  aria-selected={dias === p.d}
                  onClick={() => setDias(p.d)}
                  className={cn("h-9 rounded-full px-4 text-[13px] font-semibold transition-colors", dias === p.d ? "bg-primary text-white" : "hover:text-primary")}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
          <p className="text-[12.5px] text-muted-foreground tabular-nums">
            {data ? (
              lista === "depois" ? (
                `${data.total} para ajustar a foto`
              ) : lista === "enviar" ? (
                `${data.total} esperando envio · ${data.comFoto} com foto sua`
              ) : (
                `${data.total} produtos · ${data.comFoto} com foto sua`
              )
            ) : (
              <Skel w={160} h={11} />
            )}
          </p>
        </div>
        <label className="flex h-11 w-full items-center gap-2 rounded-full bg-card px-4 sm:w-[300px]">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar produto ou MLB" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none" />
        </label>
      </div>

      {!data ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {Array.from({ length: 12 }, (_, i) => (
            <CartaoSkel key={i} i={i} pendente={lista === "enviar"} />
          ))}
        </ul>
      ) : data.itens.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {data.itens.map((it) => (
            <Cartao
              key={it.pkey}
              it={it}
              novo={novos.has(chaveNovo(it))}
              enviando={it.pendente != null && enviando.has(it.pendente)}
              onAbrir={() => setAberto(it.pkey)}
              onSoltar={(d) => {
                setSolta(d);
                setAberto(it.pkey);
              }}
              onDepois={(v) => marcarDepois(it, v)}
              onEnviar={() => enviar(it)}
              onDescartar={() => descartar(it)}
            />
          ))}
        </ul>
      ) : (
        <div className="rounded-[26px] bg-card px-6 py-14 text-center">
          <p className="text-[15px] font-bold">
            {q ? "Nenhum produto com essa busca" : lista === "depois" ? "Nada separado para depois" : lista === "enviar" ? "Nenhum produto esperando envio" : "Nenhum produto saiu nesse período"}
          </p>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            {lista === "depois"
              ? "Toque no relógio de um produto para separar aqui e ajustar a foto depois."
              : lista === "enviar"
                ? "Cada oferta que chegar das fontes aparece aqui sozinha. Ajuste a foto e toque em Enviar para o grupo."
                : "Cada produto enviado ao grupo aparece aqui sozinho."}
          </p>
        </div>
      )}

      <AnimatePresence>
        {noModal && (
          <Modal
            it={noModal}
            jid={data?.jid || null}
            solta={solta}
            onFechar={() => {
              setAberto(null);
              setSolta(null);
            }}
            enviando={noModal.pendente != null && enviando.has(noModal.pendente)}
            onMudou={reload}
            onDepois={(v) => marcarDepois(noModal, v)}
            onEnviar={() => enviar(noModal)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
