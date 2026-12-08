"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { Upload, X } from "lucide-react";
import { api } from "@/lib/client";
import { Skel } from "@/components/ui/skeleton";
import { PostCard, TestMode, UploadCard, ST, type Account, type Post } from "@/components/videos/posts";
import { Showcase, when, type Tile } from "@/components/videos/showcase";
import { Kanban, type Fila, type PlanItem } from "@/components/videos/kanban";

const TZ = "America/Sao_Paulo";
const spDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const FINAL: PlanItem["status"][] = ["previa_aprovada", "voz", "renderizado"];

/**
 * Vídeos do Instagram numa página só (Arthur, 08/12):
 * no topo o que vai sair e o que já saiu; embaixo o kanban dos próximos, com a aprovação de roteiro e prévia direto no card.
 */
export default function VideosPage() {
  const [posts, setPosts] = React.useState<Post[] | null>(null);
  const [plan, setPlan] = React.useState<PlanItem[] | null>(null);
  const [fila, setFila] = React.useState<Fila | null>(null);
  const [missing, setMissing] = React.useState(false);
  const [openPlan, setOpenPlan] = React.useState<string | null>(null);
  const [openPost, setOpenPost] = React.useState<number | null>(null);
  const [acc, setAcc] = React.useState<Account["account"] | null | undefined>(undefined);
  const [dry, setDry] = React.useState<boolean | undefined>(undefined);
  const [uploading, setUploading] = React.useState(false);

  const loadPosts = React.useCallback(async () => {
    try {
      const r = await api<{ posts?: Post[]; rows?: Post[] } | Post[]>("/api/instagram/posts");
      setPosts(Array.isArray(r) ? r : r.posts || r.rows || []);
    } catch {
      setPosts((p) => p || []);
    }
  }, []);
  const loadPlan = React.useCallback(async () => {
    const now = Date.now();
    const from = spDay(new Date(now - 3 * 86400e3));
    const to = spDay(new Date(now + 60 * 86400e3));
    try {
      const r = await api<{ items: PlanItem[]; fila?: Fila }>(`/api/instagram/plan?from=${from}&to=${to}`);
      setPlan((r.items || []).filter((i) => i.status !== "pulado" && i.status !== "publicado"));
      setFila(r.fila || null);
      setMissing(false);
    } catch {
      setPlan((p) => p || []);
      setMissing(true);
    }
  }, []);
  const load = React.useCallback(() => Promise.all([loadPosts(), loadPlan()]), [loadPosts, loadPlan]);

  React.useEffect(() => {
    load();
  }, [load]);
  // Atualiza sozinho: mais rápido enquanto algo está na fila ou gerando.
  const busy = (plan || []).some((i) => ["aprovado", "gerando", "previa_aprovada", "voz"].includes(i.status));
  React.useEffect(() => {
    const t = setInterval(load, busy ? 20000 : 45000);
    return () => clearInterval(t);
  }, [busy, load]);

  React.useEffect(() => {
    api<Account>("/api/instagram")
      .then((r) => {
        setAcc(r.account || null);
        setDry(r.config?.dryRun !== false);
      })
      .catch(() => {
        setAcc(null);
        setDry(true);
      });
    const q = new URLSearchParams(window.location.search);
    const c = q.get("conexao");
    if (c) {
      if (c.startsWith("ok")) toast.success(`Instagram conectado ${c.slice(3)}`);
      else toast.error(`Não conectou: ${c.slice(5)}`);
      window.history.replaceState(null, "", "/videos");
    }
  }, []);
  // Quem chega por /videos/proximos (link antigo) cai direto no kanban.
  React.useEffect(() => {
    if (window.location.hash === "#proximos" && plan) document.getElementById("proximos")?.scrollIntoView({ behavior: "smooth" });
  }, [plan]);

  async function setDryRun(v: boolean) {
    try {
      await api("/api/instagram", { method: "PUT", json: { dryRun: v } });
      setDry(v);
      toast.success(v ? "Modo teste ligado: o robô só simula" : "Agora o robô publica de verdade no horário");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function act(id: string, action: string, extra: Record<string, unknown> = {}) {
    try {
      await api("/api/instagram/plan", { method: "POST", json: { action, id, ...extra } });
      toast.success(
        action === "regenerate"
          ? "O agente vai refazer o roteiro"
          : action === "approve"
            ? "Roteiro aprovado: a prévia sem áudio entrou na fila"
            : action === "approve_preview"
              ? "Vídeo aprovado: a voz da Bea e o vídeo final entraram na fila"
              : action === "reject_preview"
                ? "A prévia vai ser refeita"
                : action === "skip"
                  ? "Horário pulado"
                  : "Feito",
      );
      await load();
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    }
  }

  // Topo: posts agendados/rascunhos/erros + itens da pauta já aprovados que ainda estão virando vídeo final.
  const postIds = new Set((posts || []).map((p) => p.id));
  const upcoming: Tile[] | null =
    posts && plan
      ? [
          ...posts
            .filter((p) => ["scheduled", "publishing", "draft", "failed", "held"].includes(p.status))
            .map((p) => ({
              key: `p${p.id}`,
              at: p.scheduled_at || "",
              title: p.video_title || "Vídeo",
              when: when(p.scheduled_at),
              badge: p.status === "scheduled" ? { label: "Agendado", cls: "bg-primary text-white" } : ST[p.status],
              video: p.video_url,
              poster: p.thumb_url,
              alert: p.status === "failed" || p.status === "held",
              onOpen: () => setOpenPost(p.id),
            })),
          ...plan
            .filter((i) => (FINAL.includes(i.status) || (i.status === "gerando" && i.etapa === "final")) && !(i.post_id && postIds.has(i.post_id)))
            .map((i) => ({
              key: `i${i.id}`,
              at: i.data_post,
              title: i.titulo,
              when: when(i.data_post),
              badge: { label: "Aprovado · finalizando", cls: "bg-accent text-accent-foreground" },
              video: i.reels_url || i.previa_url,
              poster: i.thumb_url,
              onOpen: () => setOpenPlan(i.id),
            })),
        ]
          .sort((a, b) => (a.at ? new Date(a.at).getTime() : Infinity) - (b.at ? new Date(b.at).getTime() : Infinity))
      : null;
  const published: Tile[] | null = posts
    ? posts
        .filter((p) => p.status === "published")
        .sort((a, b) => (b.published_at || b.scheduled_at || "").localeCompare(a.published_at || a.scheduled_at || ""))
        .map((p) => ({
          key: `p${p.id}`,
          title: p.video_title || "Vídeo",
          when: when(p.published_at || p.scheduled_at),
          badge: { label: p.simulated ? "Publicado (teste)" : "Publicado", cls: "bg-white text-primary" },
          video: p.video_url,
          poster: p.thumb_url,
          permalink: p.permalink,
          onOpen: () => setOpenPost(p.id),
        }))
    : null;
  const problems = (posts || []).filter((p) => p.status === "failed" || p.status === "held").length;
  const post = (posts || []).find((p) => p.id === openPost) || null;

  return (
    <div className="flex flex-col gap-5 pr-1">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[26px] font-semibold tracking-tight sm:text-[30px]">
          Vídeos <span className="text-muted-foreground">do Instagram</span>
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          {acc === undefined ? (
            <Skel w={190} h={40} />
          ) : acc?.connected ? (
            <span className="inline-flex h-10 items-center gap-2 rounded-full bg-card px-4 text-[13px] font-semibold">
              <span className="size-2 rounded-full bg-primary" /> {acc.username ? `@${acc.username}` : "Instagram"} conectado
            </span>
          ) : (
            <span className="inline-flex h-10 items-center gap-2 rounded-full bg-card px-4 text-[13px] font-semibold text-danger">
              <span className="size-2 rounded-full bg-danger" /> Instagram desconectado
            </span>
          )}
          <TestMode on={dry} onChange={setDryRun} />
          <button onClick={() => setUploading((v) => !v)} className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold text-white hover:bg-primary-strong">
            <Upload className="size-4" /> Enviar vídeo
          </button>
        </div>
      </div>

      {uploading ? <UploadCard onDone={load} onClose={() => setUploading(false)} /> : null}

      <Showcase upcoming={upcoming} published={published} problems={problems} />

      <Kanban items={plan} fila={fila} missing={missing} onAct={act} openId={openPlan} setOpenId={setOpenPlan} />

      <AnimatePresence>
        {post ? (
          <motion.div key="post" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px] sm:items-center sm:p-6" onClick={() => setOpenPost(null)}>
            <div className="scroll-thin relative max-h-[92dvh] w-full max-w-[760px] overflow-y-auto rounded-t-[28px] sm:rounded-[28px]" onClick={(e) => e.stopPropagation()}>
              <button onClick={() => setOpenPost(null)} aria-label="Fechar" className="absolute right-3 top-3 z-10 flex size-9 items-center justify-center rounded-full bg-muted hover:bg-border">
                <X className="size-4" />
              </button>
              <PostCard p={post} i={0} onDone={load} />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
