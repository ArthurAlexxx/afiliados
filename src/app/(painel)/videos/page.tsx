"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { Upload, X } from "lucide-react";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";
import { PostCard, TestMode, UploadCard, ST, type Account, type Post } from "@/components/videos/posts";
import { Showcase, when, type Tile } from "@/components/videos/showcase";
import { Kanban, type Fila, type PlanItem } from "@/components/videos/kanban";
import { ParaAceitar } from "@/components/videos/aceitar";

const TZ = "America/Sao_Paulo";
const spDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);

/**
 * Vídeos do Instagram numa página só (Arthur, 08/12):
 * no topo o carrossel dos vídeos prontos para aceitar (Arthur, 09/12), depois o que vai sair e o que já saiu; embaixo o kanban do que o agente está fazendo.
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
      setPlan((r.items || []).filter((i) => !["recusado", "pulado", "publicado"].includes(i.status)));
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
  const busy = (plan || []).some((i) => ["ideia", "aprovado", "gerando"].includes(i.status));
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
        action === "accept"
          ? "Postagem aceita: sai no horário"
          : action === "redo"
            ? "O vídeo vai ser refeito com o seu pedido"
            : action === "regenerate"
              ? "O agente vai escrever outro roteiro"
              : action === "approve"
                ? "O vídeo voltou para a fila"
                : action === "reject"
                  ? "Vídeo recusado: não vai ser refeito"
                  : "Feito",
      );
      await load();
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    }
  }

  // "Vão ser postados": posts aceitos/agendados e erros. O vídeo da pauta esperando aceite fica em "Para aceitar".
  const waitingPosts = new Set((plan || []).filter((i) => i.status === "renderizado" && i.post_id).map((i) => i.post_id));
  const upcoming: Tile[] | null =
    posts && plan
      ? posts
          .filter((p) => ["scheduled", "publishing", "draft", "failed", "held"].includes(p.status) && !waitingPosts.has(p.id))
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
          }))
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
    <div className="flex flex-col gap-4 pr-1 sm:gap-5">
      {/* celular: tudo numa linha só (título, conexão, modo teste e envio), para o carrossel caber inteiro na tela */}
      <div className="flex items-center justify-between gap-2 sm:flex-wrap sm:gap-3">
        <h1 className="min-w-0 truncate text-[24px] font-semibold tracking-tight sm:text-[30px]">
          Vídeos <span className="hidden text-muted-foreground sm:inline">do Instagram</span>
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          {acc === undefined ? (
            <Skel w={40} h={40} className="sm:!w-[170px]" />
          ) : (
            <span
              title={acc?.connected ? `Instagram ${acc.username ? `@${acc.username} ` : ""}conectado` : "Instagram desconectado"}
              className={cn("inline-flex h-10 items-center justify-center gap-2 rounded-full bg-card text-[13px] font-semibold max-sm:w-10 sm:px-4", !acc?.connected && "text-danger")}
            >
              <span className={cn("size-2.5 shrink-0 rounded-full sm:size-2", acc?.connected ? "bg-primary" : "bg-danger")} />
              <span className="hidden sm:inline">{acc?.connected ? `${acc.username ? `@${acc.username}` : "Instagram"} conectado` : "Instagram desconectado"}</span>
            </span>
          )}
          <TestMode on={dry} onChange={setDryRun} />
          <button onClick={() => setUploading((v) => !v)} aria-label="Enviar vídeo" className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary text-[13px] font-semibold text-white hover:bg-primary-strong max-sm:w-10 sm:px-4">
            <Upload className="size-4" /> <span className="hidden sm:inline">Enviar vídeo</span>
          </button>
        </div>
      </div>

      {uploading ? <UploadCard onDone={load} onClose={() => setUploading(false)} /> : null}

      <ParaAceitar items={plan} onAct={act} onOpen={setOpenPlan} />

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
