"use client";

import * as React from "react";
import { toast } from "sonner";
import { Save, Plus, Trash2, Send, RotateCcw, Sun, Moon, MessageCircleQuestion } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea, Field } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { WaPreview } from "@/components/wa-preview";
import { api, useApi } from "@/lib/client";
import { renderTemplate } from "@/lib/parser";

type Kind = "morning" | "lead" | "night";
type Msg = { id: string; kind: Kind; time: string; text: string; enabled: boolean; mentionAll?: boolean };
type Group = { jid: string; name: string; role: string };
type Data = { privateNumber: string; groups: Record<string, Msg[]>; list: Group[] };

const KIND: Record<Kind, { label: string; hint: string; icon: React.ElementType; color: string }> = {
  morning: { label: "Bom dia", hint: "Abre o dia. Antes dele a fila não posta neste grupo.", icon: Sun, color: "text-amber-500" },
  lead: { label: "Chamada para o privado", hint: "Convida quem procura algum produto a chamar no privado.", icon: MessageCircleQuestion, color: "text-violet-500" },
  night: { label: "Boa noite", hint: "Fecha os posts do dia. Depois dele a fila para neste grupo.", icon: Moon, color: "text-indigo-500" },
};
const ORDER: Kind[] = ["morning", "lead", "night"];

const render = (text: string, num: string) => renderTemplate(text, { privado: num ? `👉 wa.me/${num.replace(/\D/g, "")}` : "" } as never);

export default function MensagensPage() {
  const { data, setData } = useApi<Data>("/api/daily");
  const [saving, setSaving] = React.useState(false);
  const [sending, setSending] = React.useState<string | null>(null);

  const patchGroup = (jid: string, fn: (l: Msg[]) => Msg[]) =>
    setData((d) => (d ? { ...d, groups: { ...d.groups, [jid]: fn(d.groups[jid] || []) } } : d));
  const patchMsg = (jid: string, id: string, p: Partial<Msg>) => patchGroup(jid, (l) => l.map((m) => (m.id === id ? { ...m, ...p } : m)));

  const save = async () => {
    if (!data) return;
    setSaving(true);
    try {
      const r = await api<Data>("/api/daily", { method: "PUT", json: { privateNumber: data.privateNumber, groups: data.groups } });
      setData(r);
      toast.success("Mensagens salvas");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const test = async (g: Group, m: Msg) => {
    setSending(m.id + g.jid);
    try {
      await api("/api/daily", { method: "POST", json: { action: "test", jid: g.jid, message: m, privateNumber: data?.privateNumber } });
      toast.success(`Enviada agora em ${g.name}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSending(null);
    }
  };

  const restore = async (g: Group) => {
    try {
      const r = await api<{ messages: Msg[] }>("/api/daily", { method: "POST", json: { action: "defaults", jid: g.jid } });
      patchGroup(g.jid, () => r.messages);
      toast.success("Textos padrão carregados. Salve para valer.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <>
      <PageHeader
        title="Mensagens do dia"
        description="Bom dia, chamadas para o privado e boa noite de cada grupo. O bom dia e o boa noite também marcam o horário em que o grupo recebe posts."
        actions={
          <Button size="sm" onClick={save} loading={saving}>
            {!saving && <Save className="size-3.5" />} Salvar
          </Button>
        }
      />

      {!data ? (
        <div className="text-sm text-muted-foreground">Carregando…</div>
      ) : (
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader title="Nosso WhatsApp para o privado" description="Vira o link {privado} nas chamadas. Sem número, a linha do link some." />
            <CardContent>
              <Field label="Número com DDD (só números)" className="max-w-sm">
                <Input value={data.privateNumber} placeholder="5511999999999" onChange={(e) => setData({ ...data, privateNumber: e.target.value })} />
              </Field>
            </CardContent>
          </Card>

          {data.list.length === 0 && <div className="text-sm text-muted-foreground">Nenhum grupo nosso marcado em Grupos.</div>}

          {data.list.map((g) => {
            const list = [...(data.groups[g.jid] || [])].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.time.localeCompare(b.time));
            const morning = list.find((m) => m.kind === "morning" && m.enabled)?.time;
            const night = list.find((m) => m.kind === "night" && m.enabled)?.time;
            return (
              <Card key={g.jid}>
                <CardHeader
                  title={g.name}
                  description={morning || night ? `Recebe posts das ${morning || "abertura do painel"} às ${night || "hora de fechar do painel"}.` : "Sem bom dia e boa noite: vale o horário geral do painel."}
                  action={
                    <>
                      <Button size="sm" variant="ghost" onClick={() => restore(g)}>
                        <RotateCcw className="size-3.5" /> Padrão
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => patchGroup(g.jid, (l) => [...l, { id: Math.random().toString(36).slice(2, 10), kind: "lead", time: "14:00", text: "", enabled: true, mentionAll: true }])}
                      >
                        <Plus className="size-3.5" /> Chamada
                      </Button>
                    </>
                  }
                />
                <CardContent className="flex flex-col gap-4">
                  {list.map((m) => {
                    const K = KIND[m.kind];
                    return (
                      <div key={m.id} className="grid gap-4 rounded-xl border p-4 lg:grid-cols-[1fr_340px]">
                        <div className="flex min-w-0 flex-col gap-3">
                          <div className="flex flex-wrap items-center gap-3">
                            <K.icon className={`size-4 ${K.color}`} />
                            <span className="text-[14px] font-semibold">{K.label}</span>
                            <Input type="time" value={m.time} onChange={(e) => patchMsg(g.jid, m.id, { time: e.target.value })} className="w-28" />
                            <div className="ml-auto flex items-center gap-2">
                              <Switch checked={m.enabled} onChange={(v) => patchMsg(g.jid, m.id, { enabled: v })} />
                              {m.kind === "lead" && (
                                <Button size="sm" variant="ghost" onClick={() => patchGroup(g.jid, (l) => l.filter((x) => x.id !== m.id))} aria-label="Apagar chamada">
                                  <Trash2 className="size-3.5" />
                                </Button>
                              )}
                            </div>
                          </div>
                          <div className="text-[12px] text-muted-foreground">{K.hint}</div>
                          <Switch
                            checked={Boolean(m.mentionAll)}
                            onChange={(v) => patchMsg(g.jid, m.id, { mentionAll: v })}
                            label="Marcar todos do grupo"
                            description={m.mentionAll ? "Marca todo mundo: chega notificação no celular, até para quem silenciou o grupo." : "Sem marcar ninguém: chega quieta, sem notificar quem silenciou o grupo."}
                          />
                          <Textarea value={m.text} onChange={(e) => patchMsg(g.jid, m.id, { text: e.target.value })} className="min-h-36 text-[13px]" />
                          <div className="flex flex-wrap items-center gap-2">
                            <Button size="sm" variant="outline" onClick={() => test(g, m)} loading={sending === m.id + g.jid}>
                              {sending !== m.id + g.jid && <Send className="size-3.5" />} Enviar agora no grupo
                            </Button>
                            <span className="text-[12px] text-muted-foreground">
                              *negrito*, _itálico_ e <code className="rounded bg-muted px-1">{"{privado}"}</code> para o link do nosso WhatsApp.
                            </span>
                          </div>
                        </div>
                        <WaPreview text={render(m.text, data.privateNumber)} time={m.time} />
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
