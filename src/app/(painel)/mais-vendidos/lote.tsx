"use client";

import * as React from "react";
import { toast } from "sonner";
import { ExternalLink, Flame, Rocket, Send, Trophy, Zap } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { WaPreview } from "@/components/wa-preview";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";

type Categoria = { id: string; nome: string; emoji: string };
type Tipo = "comecando" | "explodindo" | "campeoes";
type Post = {
  id: number; lote: string; cat: string; tipo: Tipo; posicao: number; tituloRadar: string; marca: string | null;
  anuncioUrl: string | null; preco: number | null; link: string | null; texto: string | null; foto: string | null;
  erro: string | null; ms: number | null; postId: number | null;
  produto: { ontem: number; total: number };
  achado: { busca: string; anuncio: { titulo: string; genero: string | null; vendidos: string | null } | null };
};
type Lote = { lote: string | null; posts: Post[]; ms?: number; total?: number; comPost?: number; comLink?: number };

const TIPOS: { id: Tipo; nome: string; icon: React.ElementType }[] = [
  { id: "explodindo", nome: "Explodindo", icon: Flame },
  { id: "comecando", nome: "Começando a vender", icon: Rocket },
  { id: "campeoes", nome: "Campeões da semana", icon: Trophy },
];

const hora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";

/** Todas as categorias de uma vez: um clique gera as prévias dos primeiros de cada lista. */
export function LoteMaisVendidos({ cats }: { cats: Categoria[] }) {
  const [lote, setLote] = React.useState<Lote | null>(null);
  const [gerando, setGerando] = React.useState(false);
  const [porLista, setPorLista] = React.useState(3);
  const [enviando, setEnviando] = React.useState<number | null>(null);
  const [inicio, setInicio] = React.useState<number | null>(null);
  const [agora, setAgora] = React.useState(Date.now());

  React.useEffect(() => {
    api<Lote>("/api/mais-vendidos/lote").then(setLote).catch(() => setLote({ lote: null, posts: [] }));
  }, []);
  React.useEffect(() => {
    if (!gerando) return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [gerando]);

  const gerar = async () => {
    setGerando(true);
    setInicio(Date.now());
    try {
      const r = await api<Lote>("/api/mais-vendidos/lote", { method: "POST", json: { porLista } });
      setLote(r);
      toast.success(`${r.comPost} prévias prontas (${r.comLink} com link) em ${Math.round((r.ms ?? 0) / 1000)}s`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGerando(false);
    }
  };

  const fila = async (p: Post) => {
    setEnviando(p.id);
    try {
      const r = await api<{ postId: number; jaEstava: boolean }>("/api/mais-vendidos/lote", { method: "POST", json: { fila: p.id } });
      setLote((l) => l && { ...l, posts: l.posts.map((x) => (x.id === p.id ? { ...x, postId: r.postId } : x)) });
      toast.success(r.jaEstava ? `Já estava na fila (post #${r.postId})` : `Na fila como post #${r.postId}, esperando sua aprovação`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEnviando(null);
    }
  };

  const posts = lote?.posts ?? [];
  const prontos = posts.filter((p) => p.texto).length;
  const comLink = posts.filter((p) => p.link).length;
  const porCat = cats.map((c) => ({ c, posts: posts.filter((p) => p.cat === c.id) })).filter((g) => g.posts.length);

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">Gerar todos de uma vez</div>
          <p className="text-[12px] text-muted-foreground">
            As {cats.length || 8} categorias × Explodindo, Começando e Campeões: acha cada anúncio no Mercado Livre, gera o link e monta o post.
            Nada é enviado: você escolhe o que vai para a fila.
          </p>
        </div>
        <label className="flex items-center gap-2 text-[13px]">
          Por lista
          <select
            value={porLista}
            onChange={(e) => setPorLista(Number(e.target.value))}
            className="rounded-md border bg-card px-2 py-1"
            disabled={gerando}
          >
            {[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <Button variant="accent" onClick={gerar} loading={gerando}>
          <Zap className="size-4" /> {gerando ? `Gerando… ${inicio ? Math.round((agora - inicio) / 1000) : 0}s` : "Gerar todos"}
        </Button>
      </Card>

      {lote?.lote && (
        <p className="text-[12px] text-muted-foreground">
          Último lote: <b>{hora(lote.lote)}</b> · {posts.length} produtos · <b>{prontos}</b> prévias · <b>{comLink}</b> com link
          {lote.ms ? <> · {Math.round(lote.ms / 1000)}s</> : null}
        </p>
      )}

      {!posts.length && !gerando && (
        <Card className="px-4 py-12 text-center text-[13px] text-muted-foreground">Nenhum lote ainda. Clique em “Gerar todos”.</Card>
      )}

      {porCat.map(({ c, posts }) => (
        <section key={c.id} className="space-y-2">
          <h2 className="text-[15px] font-semibold">{c.emoji} {c.nome}</h2>
          {TIPOS.map((t) => {
            const lista = posts.filter((p) => p.tipo === t.id).sort((a, b) => a.posicao - b.posicao);
            if (!lista.length) return null;
            return (
              <div key={t.id}>
                <div className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground">
                  <t.icon className="size-3.5" /> {t.nome}
                </div>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {lista.map((p) => (
                    <Card key={p.id} className="flex flex-col gap-3 p-3">
                      <div className="flex items-start gap-2">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[12px] font-bold">{p.posicao}</span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-semibold" title={p.tituloRadar}>{p.tituloRadar}</div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {p.marca && p.marca.length <= 25 && <Badge>{p.marca}</Badge>}
                            {p.postId ? (
                              <Badge tone="info">Na fila #{p.postId}</Badge>
                            ) : p.texto && p.link ? (
                              <Badge tone="success">pronto</Badge>
                            ) : p.texto ? (
                              <Badge tone="warning">sem link</Badge>
                            ) : (
                              <Badge tone="danger">não achei</Badge>
                            )}
                            {p.achado.anuncio?.genero && <Badge tone="accent">{p.achado.anuncio.genero}</Badge>}
                          </div>
                        </div>
                      </div>
                      {p.texto ? (
                        <WaPreview text={p.texto} image={p.foto} />
                      ) : (
                        <div className="rounded-lg bg-muted/60 p-3 text-[12px] text-muted-foreground">Busca: “{p.achado.busca}”</div>
                      )}
                      {p.erro && <div className={cn("text-[12px]", p.texto ? "text-yellow-700 dark:text-yellow-400" : "text-red-600")}>{p.erro}</div>}
                      <div className="mt-auto flex items-center gap-2">
                        {p.anuncioUrl && (
                          <a className="inline-flex items-center gap-1 text-[12px] underline" href={p.anuncioUrl} target="_blank" rel="noreferrer">
                            anúncio <ExternalLink className="size-3" />
                          </a>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="ml-auto"
                          disabled={!p.texto || !p.link || !!p.postId}
                          loading={enviando === p.id}
                          onClick={() => fila(p)}
                          title={!p.link ? "Precisa do link de afiliado (cookie do ML em Configurações)" : undefined}
                        >
                          <Send className="size-3.5" /> {p.postId ? "Na fila" : "Mandar para a fila"}
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
