"use client";

import * as React from "react";
import { toast } from "sonner";
import { Flame, RefreshCw, Rocket, Trophy, Wand2, ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { WaPreview } from "@/components/wa-preview";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { LoteMaisVendidos } from "./lote";

type Categoria = { id: string; nome: string; emoji: string; grupo: string };
type Produto = {
  key: string; titulo: string; marca: string | null; genero: string; conferirGenero: boolean;
  ontem: number; mediaAntes: number; total: number; diasComVenda: number; crescimento: number | null;
  diasCadastro: number | null; precoMin: number | null; precoMax: number | null; vendedores: number; serie: number[];
};
type Tipo = "comecando" | "explodindo" | "campeoes";
type Ranking = {
  categoria: Categoria; dias: string[]; ultimoDia: string | null; linhas: number; geradoEm: string;
  descartados: { masculino: number; infantil: number; suspeito: number };
} & Record<Tipo, Produto[]>;
type Candidato = { id: string; url: string; titulo: string; preco: number | null; patrocinado: boolean; lojaOficial: boolean; nota: number; motivo: string };
type Achado = {
  busca: string; urlBusca: string; candidatos: Candidato[]; escolhido: Candidato | null;
  anuncio: { url: string; titulo: string; preco: number | null; precoAntes: number | null; genero: string | null; cor: string | null; vendidos: string | null; foto: string | null } | null;
  link: string | null; erro: string | null;
};
type Previa = { loading: boolean; achado?: Achado; texto?: string | null; foto?: string | null; erro?: string };

const TIPOS: { id: Tipo; nome: string; desc: string; icon: React.ElementType; tone: "accent" | "danger" | "warning" }[] = [
  { id: "explodindo", nome: "Explodindo", desc: "Último dia com pelo menos o dobro da média dos dias anteriores", icon: Flame, tone: "danger" },
  { id: "comecando", nome: "Começando a vender", desc: "Anúncio com até 45 dias, já vendendo e subindo", icon: Rocket, tone: "accent" },
  { id: "campeoes", nome: "Campeões da semana", desc: "Mais vendidos do período, vendendo todos os dias", icon: Trophy, tone: "warning" },
];

const brl = (v: number | null) => (v == null ? "—" : `R$ ${v.toFixed(2).replace(".", ",")}`);
const dia = (d: string | null) => (d ? d.slice(8, 10) + "/" + d.slice(5, 7) : "—");

function Sparkline({ serie }: { serie: number[] }) {
  const max = Math.max(...serie, 1);
  return (
    <div className="flex h-6 items-end gap-0.5" aria-hidden="true">
      {serie.map((v, i) => (
        <div
          key={i}
          className={cn("w-1.5 rounded-sm", i === serie.length - 1 ? "bg-violet-500" : "bg-gray-300 dark:bg-gray-600")}
          style={{ height: `${Math.max(8, (v / max) * 100)}%` }}
        />
      ))}
    </div>
  );
}

export default function MaisVendidosPage() {
  const [cats, setCats] = React.useState<Categoria[]>([]);
  const [cat, setCat] = React.useState<string>("MLB23332");
  const [tipo, setTipo] = React.useState<Tipo>("explodindo");
  const [rank, setRank] = React.useState<Ranking | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [previas, setPrevias] = React.useState<Record<string, Previa>>({});
  const [aba, setAba] = React.useState<"todos" | "categoria">("todos");

  React.useEffect(() => {
    api<{ categorias: Categoria[] }>("/api/mais-vendidos").then((r) => setCats(r.categorias)).catch((e) => toast.error(e.message));
  }, []);

  const load = React.useCallback(async (fresh = false) => {
    setLoading(true);
    try {
      setRank(await api<Ranking>(`/api/mais-vendidos?cat=${cat}${fresh ? "&fresh=1" : ""}`));
    } catch (e) {
      toast.error((e as Error).message);
      setRank(null);
    } finally {
      setLoading(false);
    }
  }, [cat]);
  React.useEffect(() => {
    if (aba === "categoria") load();
  }, [load, aba]);

  const gerar = async (p: Produto) => {
    const id = `${cat}|${tipo}|${p.key}`;
    setPrevias((s) => ({ ...s, [id]: { loading: true } }));
    try {
      const r = await api<{ achado: Achado; texto: string | null; foto: string | null }>("/api/mais-vendidos", { method: "POST", json: { cat, tipo, key: p.key } });
      setPrevias((s) => ({ ...s, [id]: { loading: false, ...r } }));
    } catch (e) {
      setPrevias((s) => ({ ...s, [id]: { loading: false, erro: (e as Error).message } }));
    }
  };

  const lista = rank?.[tipo] ?? [];
  const info = TIPOS.find((t) => t.id === tipo)!;

  return (
    <>
      <PageHeader
        title="Mais vendidos"
        description="Produtos femininos que mais vendem no Mercado Livre (dados do Radar Hub), prontos para virar post. Nada aqui envia mensagem."
        actions={
          <Button size="sm" variant="outline" onClick={() => load(true)} loading={loading}>
            <RefreshCw className="size-3.5" /> Atualizar dados
          </Button>
        }
      />

      <div className="mb-4 inline-flex rounded-lg border bg-card p-1 text-[13px] font-medium">
        {([["todos", "Todos de uma vez"], ["categoria", "Por categoria"]] as const).map(([id, nome]) => (
          <button
            key={id}
            onClick={() => setAba(id)}
            className={cn("rounded-md px-3 py-1.5 transition", aba === id ? "bg-violet-500 text-white" : "text-muted-foreground hover:text-foreground")}
          >
            {nome}
          </button>
        ))}
      </div>

      {aba === "todos" ? (
        <LoteMaisVendidos cats={cats} />
      ) : (
      <>
      <div className="mb-4 flex flex-wrap gap-2">
        {cats.map((c) => (
          <button
            key={c.id}
            onClick={() => setCat(c.id)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-[13px] font-medium transition",
              c.id === cat ? "border-violet-500 bg-violet-500 text-white" : "border-border bg-card text-foreground hover:border-gray-400",
            )}
          >
            {c.emoji} {c.nome}
          </button>
        ))}
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {TIPOS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTipo(t.id)}
            className={cn(
              "rounded-xl border bg-card p-4 text-left shadow-xs transition",
              t.id === tipo ? "border-violet-500 ring-2 ring-violet-500/30" : "border-transparent hover:border-gray-300",
            )}
          >
            <div className="flex items-center gap-2 font-semibold">
              <t.icon className="size-4" /> {t.nome}
              <Badge tone={t.tone} className="ml-auto">{rank?.[t.id].length ?? "…"}</Badge>
            </div>
            <p className="mt-1 text-[12px] text-muted-foreground">{t.desc}</p>
          </button>
        ))}
      </div>

      {rank && (
        <p className="mb-3 text-[12px] text-muted-foreground">
          {rank.categoria.emoji} {rank.categoria.nome}: {rank.linhas.toLocaleString("pt-BR")} linhas do Radar, dias {rank.dias.map(dia).join(", ")}. Último dia: <b>{dia(rank.ultimoDia)}</b>.
          {" "}Fora da lista: {rank.descartados.masculino} masculinos, {rank.descartados.infantil} infantis, {rank.descartados.suspeito} de marca suspeita.
        </p>
      )}

      {loading && !rank ? (
        <Card className="px-4 py-12 text-center text-[13px] text-muted-foreground">Puxando as vendas do Radar Hub…</Card>
      ) : !lista.length ? (
        <Card className="px-4 py-12 text-center text-[13px] text-muted-foreground">Nenhum produto em “{info.nome}” nessa categoria.</Card>
      ) : (
        <div className="space-y-3">
          {lista.map((p, i) => {
            const id = `${cat}|${tipo}|${p.key}`;
            const pv = previas[id];
            return (
              <Card key={p.key} className="p-4">
                <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
                  <div className="min-w-0">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[13px] font-bold">{i + 1}</span>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold leading-snug">{p.titulo}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px]">
                          {p.marca && <Badge>{p.marca}</Badge>}
                          <Badge tone={p.genero === "feminino" ? "accent" : p.genero === "unissex" ? "info" : "neutral"}>{p.genero}</Badge>
                          {p.conferirGenero && <Badge tone="warning">conferir gênero no anúncio</Badge>}
                          {p.diasCadastro != null && <Badge tone={p.diasCadastro <= 45 ? "success" : "neutral"}>{p.diasCadastro} dias de anúncio</Badge>}
                        </div>
                      </div>
                      <Sparkline serie={p.serie} />
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-[13px] sm:grid-cols-4">
                      <div><dt className="text-muted-foreground">Vendidos no último dia</dt><dd className="font-semibold">{p.ontem}</dd></div>
                      <div><dt className="text-muted-foreground">Média antes</dt><dd className="font-semibold">{p.mediaAntes}/dia</dd></div>
                      <div>
                        <dt className="text-muted-foreground">Crescimento</dt>
                        <dd className={cn("font-semibold", (p.crescimento ?? 0) > 0 ? "text-green-600" : "text-red-600")}>
                          {p.crescimento == null ? "—" : p.mediaAntes < 1 ? "estreou agora" : `${p.crescimento > 0 ? "+" : ""}${Math.round(p.crescimento * 100)}%`}
                        </dd>
                      </div>
                      <div><dt className="text-muted-foreground">Preço no Radar</dt><dd className="font-semibold">{p.precoMin === p.precoMax ? brl(p.precoMin) : `${brl(p.precoMin)} a ${brl(p.precoMax)}`}</dd></div>
                    </dl>

                    {pv?.achado && (
                      <div className="mt-3 rounded-lg bg-muted/60 p-3 text-[12px]">
                        <div className="mb-1 font-semibold">Busca no Mercado Livre: “{pv.achado.busca}”</div>
                        <ul className="space-y-0.5">
                          {pv.achado.candidatos.slice(0, 5).map((c) => (
                            <li key={c.id + c.titulo} className={cn("flex gap-2", pv.achado?.escolhido?.id === c.id && "font-semibold text-violet-700 dark:text-violet-300")}>
                              <span className="w-8 shrink-0 text-right">{c.nota}</span>
                              <span className="min-w-0 flex-1 truncate">{pv.achado?.escolhido?.id === c.id ? "✓ " : ""}{c.titulo}</span>
                              <span className="shrink-0">{brl(c.preco)}</span>
                            </li>
                          ))}
                        </ul>
                        {pv.achado.anuncio && (
                          <div className="mt-2 text-muted-foreground">
                            Anúncio escolhido: gênero <b>{pv.achado.anuncio.genero || "não informado"}</b>
                            {pv.achado.anuncio.cor ? <>, cor <b>{pv.achado.anuncio.cor}</b></> : null}
                            {pv.achado.anuncio.vendidos ? <>, {pv.achado.anuncio.vendidos}</> : null}.{" "}
                            <a className="inline-flex items-center gap-0.5 underline" href={pv.achado.anuncio.url} target="_blank" rel="noreferrer">abrir <ExternalLink className="size-3" /></a>
                          </div>
                        )}
                        {pv.achado.erro && <div className="mt-2 text-red-600">{pv.achado.erro}</div>}
                      </div>
                    )}
                    {pv?.erro && <div className="mt-3 text-[12px] text-red-600">{pv.erro}</div>}
                  </div>

                  <div>
                    {pv?.texto ? (
                      <WaPreview text={pv.texto} image={pv.foto} />
                    ) : (
                      <div className="flex h-full min-h-32 items-center justify-center rounded-xl border border-dashed p-4">
                        <Button size="sm" variant="accent" onClick={() => gerar(p)} loading={pv?.loading}>
                          <Wand2 className="size-3.5" /> {pv?.loading ? "Procurando no Mercado Livre…" : "Gerar prévia do post"}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
      </>
      )}
    </>
  );
}
