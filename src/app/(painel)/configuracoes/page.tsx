"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { CheckCircle2, KeyRound, Link2, Loader2, LogOut, QrCode, RefreshCw, Save, Smartphone, Webhook, Clock, AlertTriangle } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";
import { InstagramHealthCard } from "@/components/instagram/health";

type EvoStatus = {
  configured: boolean;
  managed: boolean;
  instance?: string;
  state?: string;
  error?: string;
  webhookUrl?: string;
  webhook?: { url?: string; enabled?: boolean } | null;
};
type Connect = { ok: boolean; base64?: string; code?: string; pairingCode?: string; state?: string; error?: string };
type GradeCfg = { minGapSec: number; marginMin: number; repeatDays: number; lateMaxMin: number; peakHours: string[] };
type Settings = {
  evolutionUrl: string;
  evolutionInstance: string;
  evolutionApiKey: string;
  meliStrategy: "generator" | "params";
  meliTag: string;
  meliCookie: string;
  anthropicApiKey: string;
  aiModel: string;
  timezone: string;
};

const EASE = [0.23, 1, 0.32, 1] as const;

function Card({ className, children, delay = 0 }: { className?: string; children: React.ReactNode; delay?: number }) {
  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.35, ease: EASE }} className={cn("rounded-[26px] bg-card p-5", className)}>
      {children}
    </motion.section>
  );
}

function Head({ icon: Icon, title, sub, right }: { icon: React.ElementType; title: string; sub: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border text-foreground/70">
          <Icon className="size-[17px]" strokeWidth={1.9} />
        </span>
        <div>
          <h2 className="text-[15px] font-bold">{title}</h2>
          <p className="text-[12px] text-muted-foreground">{sub}</p>
        </div>
      </div>
      {right}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12px] font-semibold text-foreground/80">{label}</span>
      {children}
      {hint ? <span className="text-[11px] text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

const INPUT =
  "h-10 w-full rounded-full border border-border bg-muted px-4 text-[13px] outline-none transition-colors placeholder:text-muted-foreground focus:border-primary focus:bg-card disabled:cursor-not-allowed disabled:opacity-60";

function PrimaryBtn({ children, onClick, disabled, busy, className }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean; busy?: boolean; className?: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled || busy}
      className={cn("inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold text-white transition-colors hover:bg-primary-strong disabled:opacity-60", className)}
    >
      {busy ? <Loader2 className="size-4 animate-spin" /> : null}
      {children}
    </button>
  );
}

function GhostBtn({ children, onClick, disabled, className }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean; className?: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn("inline-flex h-10 items-center justify-center gap-2 rounded-full border border-border bg-card px-4 text-[13px] font-semibold text-foreground/80 transition-colors hover:bg-muted disabled:opacity-60", className)}
    >
      {children}
    </button>
  );
}

/* ---------------- WhatsApp ---------------- */

function WhatsApp() {
  const { data: st, reload } = useApi<EvoStatus>("/api/evolution", 10000);
  const [qr, setQr] = React.useState<Connect | null>(null);
  const [number, setNumber] = React.useState("");
  const [busy, setBusy] = React.useState<null | "qr" | "code" | "logout">(null);
  const [confirm, setConfirm] = React.useState(false);
  const open = st?.state === "open";

  // QR na tela: confere a conexão a cada 3 s e some quando conectar
  React.useEffect(() => {
    if (!qr) return;
    const t = setInterval(reload, 3000);
    return () => clearInterval(t);
  }, [qr, reload]);
  React.useEffect(() => {
    if (open && qr) {
      setQr(null);
      toast.success("WhatsApp conectado");
    }
  }, [open, qr]);

  async function connect(mode: "qr" | "code") {
    setBusy(mode);
    try {
      const r = await api<Connect>("/api/evolution", { method: "POST", json: { action: "connect", number: mode === "code" ? number.replace(/\D/g, "") : undefined } });
      if (r.state === "open") toast.success("Já está conectado");
      else setQr(r);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function logout() {
    setBusy("logout");
    try {
      await api("/api/evolution", { method: "POST", json: { action: "logout" } });
      toast.success("WhatsApp desconectado");
      setConfirm(false);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const stateChip = !st ? (
    <Skel w={96} h={26} />
  ) : open ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-[12px] font-bold text-accent-foreground">
      <span className="size-2 rounded-full bg-primary" /> Conectado
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-[12px] font-bold text-danger">
      <span className="size-2 rounded-full bg-danger" /> {st.configured ? "Desconectado" : "Sem Evolution"}
    </span>
  );

  return (
    <Card className="flex h-full flex-col">
      <Head icon={Smartphone} title="WhatsApp" sub={st ? `Instância ${st.instance || "—"} na Evolution API` : <Skel w={150} h={10} />} right={stateChip} />

      <div className="mt-5 grid flex-1 gap-5 md:grid-cols-[220px_1fr]">
        <div className="flex aspect-square w-full max-w-[220px] items-center justify-center overflow-hidden rounded-[22px] border border-dashed border-border bg-muted">
          {!st ? (
            <Skel w="100%" h="100%" round="xl" className="!block" />
          ) : qr?.base64 ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr.base64} alt="QR code do WhatsApp" className="size-full bg-white object-contain p-3" />
          ) : qr?.pairingCode ? (
            <div className="px-4 text-center">
              <div className="text-[11px] text-muted-foreground uppercase">Código de pareamento</div>
              <div className="mt-2 font-mono text-[26px] font-extrabold tracking-[0.15em] text-primary">{qr.pairingCode}</div>
            </div>
          ) : open ? (
            <div className="flex flex-col items-center gap-2 text-primary">
              <CheckCircle2 className="size-10" strokeWidth={1.6} />
              <span className="text-[12.5px] font-semibold">Tudo certo</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 px-4 text-center text-muted-foreground">
              <QrCode className="size-10" strokeWidth={1.4} />
              <span className="text-[12px]">Gere o QR code para conectar</span>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4">
          {qr ? (
            <div className="rounded-[18px] bg-primary-soft p-4 text-[12.5px] leading-relaxed text-primary-strong">
              No celular: WhatsApp → <b>Dispositivos conectados</b> → <b>Conectar dispositivo</b>
              {qr.pairingCode ? " → Conectar com número de telefone, e digite o código." : " e aponte para o QR."} A tela atualiza sozinha quando conectar.
            </div>
          ) : (
            <p className="text-[12.5px] leading-relaxed text-muted-foreground">
              O robô posta pelo WhatsApp conectado aqui. Se cair, gere um QR code novo e leia no celular do número dos grupos.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <PrimaryBtn onClick={() => connect("qr")} busy={busy === "qr"} disabled={!st?.configured || open}>
              <QrCode className="size-4" /> {qr?.base64 ? "Gerar outro QR" : "Conectar com QR code"}
            </PrimaryBtn>
            <GhostBtn onClick={reload} disabled={!st}>
              <RefreshCw className="size-4" /> Atualizar
            </GhostBtn>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="Ou com código: 55 11 99999-9999" className={INPUT} disabled={!st?.configured || open} />
            <GhostBtn onClick={() => connect("code")} disabled={!st?.configured || open || number.replace(/\D/g, "").length < 12} className="shrink-0">
              Gerar código
            </GhostBtn>
          </div>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-[12px] text-muted-foreground">
            <span className="flex min-w-0 items-center gap-1.5">
              <Webhook className="size-3.5 shrink-0" />
              {!st ? (
                <Skel w={200} h={10} />
              ) : st.webhook?.url ? (
                <span className="truncate">Recebendo mensagens (webhook ativo)</span>
              ) : (
                <span className="text-warning">Webhook não configurado</span>
              )}
            </span>
            {open &&
              (confirm ? (
                <span className="flex items-center gap-2">
                  <span className="text-danger">Desconectar mesmo?</span>
                  <button onClick={logout} className="rounded-full bg-danger px-3 py-1.5 text-[12px] font-semibold text-white">
                    {busy === "logout" ? "Saindo…" : "Sim"}
                  </button>
                  <button onClick={() => setConfirm(false)} className="rounded-full border border-border px-3 py-1.5 text-[12px] font-semibold">
                    Não
                  </button>
                </span>
              ) : (
                <button onClick={() => setConfirm(true)} className="inline-flex items-center gap-1.5 font-semibold hover:text-danger">
                  <LogOut className="size-3.5" /> Desconectar
                </button>
              ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

/* ---------------- horários da grade ---------------- */

function GradeRules() {
  const { data } = useApi<{ config: GradeCfg }>("/api/grade");
  const [f, setF] = React.useState<GradeCfg | null>(null);
  const [peaks, setPeaks] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (data?.config && !f) {
      setF(data.config);
      setPeaks(data.config.peakHours.join(", "));
    }
  }, [data, f]);
  async function save() {
    if (!f) return;
    setBusy(true);
    try {
      const peakHours = peaks
        .split(/[,\s]+/)
        .map((h) => h.trim())
        .filter(Boolean)
        .map((h) => (/^\d{1,2}$/.test(h) ? `${h.padStart(2, "0")}:00` : h.padStart(5, "0")));
      const r = await api<{ config: GradeCfg }>("/api/grade", { method: "POST", json: { action: "config", config: { ...f, peakHours } } });
      setF(r.config);
      setPeaks(r.config.peakHours.join(", "));
      toast.success("Horários salvos");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const num = (k: keyof Omit<GradeCfg, "peakHours">) => ({
    value: f ? String(f[k]) : "",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => f && setF({ ...f, [k]: Number(e.target.value) || 0 }),
    type: "number" as const,
    min: 0,
    className: INPUT,
    disabled: !f,
  });
  return (
    <Card delay={0.06} className="flex h-full flex-col">
      <Head icon={Clock} title="Horários da grade" sub="Como o robô espalha os posts no dia" />
      <div className="mt-5 grid flex-1 grid-cols-2 gap-4">
        <div className="col-span-2">
          <Field label="Horários de pico" hint="Mais posts perto desses horários. Ex.: 12:00, 17:00">
            {f ? <input value={peaks} onChange={(e) => setPeaks(e.target.value)} className={INPUT} /> : <Skel w="100%" h={40} className="!block" />}
          </Field>
        </div>
        <Field label="Respiro entre posts (s)">{f ? <input {...num("minGapSec")} /> : <Skel w="100%" h={40} className="!block" />}</Field>
        <Field label="Dias sem repetir produto">{f ? <input {...num("repeatDays")} /> : <Skel w="100%" h={40} className="!block" />}</Field>
        <Field label="Distância do bom dia/boa noite (min)">{f ? <input {...num("marginMin")} /> : <Skel w="100%" h={40} className="!block" />}</Field>
        <Field label="Atraso máximo (min)" hint="Passou disso, o post é pulado">
          {f ? <input {...num("lateMaxMin")} /> : <Skel w="100%" h={40} className="!block" />}
        </Field>
      </div>
      <div className="mt-5 flex justify-end">
        <PrimaryBtn onClick={save} busy={busy} disabled={!f}>
          <Save className="size-4" /> Salvar horários
        </PrimaryBtn>
      </div>
    </Card>
  );
}

/* ---------------- integrações ---------------- */

function SecretInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return <input type="password" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={INPUT} autoComplete="off" />;
}

function Integrations() {
  const { data: s, setData } = useApi<Settings>("/api/settings");
  const { data: evo } = useApi<EvoStatus>("/api/evolution");
  const [patch, setPatch] = React.useState<Partial<Settings>>({});
  const [busy, setBusy] = React.useState(false);
  const v = <K extends keyof Settings>(k: K) => (patch[k] ?? s?.[k] ?? "") as Settings[K];
  const set = <K extends keyof Settings>(k: K, val: Settings[K]) => setPatch((p) => ({ ...p, [k]: val }));
  const dirty = Object.keys(patch).length > 0;
  async function save() {
    setBusy(true);
    try {
      const out = await api<Settings>("/api/settings", { method: "PUT", json: patch });
      setData(out);
      setPatch({});
      toast.success("Integrações salvas");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const sk = <Skel w="100%" h={40} className="!block" />;
  const managed = !!evo?.managed;
  const secretHint = (cur?: string) => (cur ? `Salva (termina em ${cur.slice(-4)}). Deixe vazio para manter.` : "Ainda não configurada.");

  return (
    <Card delay={0.12} className="col-span-full">
      <Head
        icon={KeyRound}
        title="Integrações"
        sub="Chaves e contas que o robô usa"
        right={
          <PrimaryBtn onClick={save} busy={busy} disabled={!dirty}>
            <Save className="size-4" /> Salvar
          </PrimaryBtn>
        }
      />
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <div className="flex flex-col gap-4 rounded-[22px] bg-muted/70 p-4">
          <div className="flex items-center gap-2 text-[13px] font-bold">
            <Smartphone className="size-4 text-primary" /> Evolution API
          </div>
          <Field label="Endereço" hint={managed ? "Definido nas variáveis da Railway" : undefined}>
            {s ? <input value={v("evolutionUrl")} onChange={(e) => set("evolutionUrl", e.target.value)} disabled={managed} className={INPUT} /> : sk}
          </Field>
          <Field label="Instância">{s ? <input value={v("evolutionInstance")} onChange={(e) => set("evolutionInstance", e.target.value)} disabled={managed} className={INPUT} /> : sk}</Field>
          <Field label="API key" hint={s ? (managed ? "Definida nas variáveis da Railway" : secretHint(s.evolutionApiKey)) : undefined}>
            {s ? (managed ? <input value={s.evolutionApiKey} disabled className={INPUT} /> : <SecretInput value={patch.evolutionApiKey || ""} onChange={(x) => set("evolutionApiKey", x)} placeholder="Nova chave" />) : sk}
          </Field>
        </div>

        <div className="flex flex-col gap-4 rounded-[22px] bg-muted/70 p-4">
          <div className="flex items-center gap-2 text-[13px] font-bold">
            <Link2 className="size-4 text-primary" /> Afiliado Mercado Livre
          </div>
          <Field label="Como gerar o link">
            {s ? (
              <div className="flex rounded-full bg-card p-1">
                {(
                  [
                    ["generator", "Gerador oficial"],
                    ["params", "Etiqueta + encurtador"],
                  ] as const
                ).map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => set("meliStrategy", k)}
                    className={cn("h-8 flex-1 rounded-full text-[12px] font-semibold transition-colors", v("meliStrategy") === k ? "bg-primary text-white" : "text-gray-600")}
                  >
                    {l}
                  </button>
                ))}
              </div>
            ) : (
              sk
            )}
          </Field>
          <Field label="Etiqueta (matt_word)">{s ? <input value={v("meliTag")} onChange={(e) => set("meliTag", e.target.value)} className={INPUT} /> : sk}</Field>
          <Field label="Cookie da sessão do portal" hint={s ? secretHint(s.meliCookie) : undefined}>
            {s ? <SecretInput value={patch.meliCookie || ""} onChange={(x) => set("meliCookie", x)} placeholder="Cole o cookie novo" /> : sk}
          </Field>
        </div>

        <div className="flex flex-col gap-4 rounded-[22px] bg-muted/70 p-4">
          <div className="flex items-center gap-2 text-[13px] font-bold">
            <KeyRound className="size-4 text-primary" /> Agente (Claude)
          </div>
          <Field label="Chave da API" hint={s ? secretHint(s.anthropicApiKey) : undefined}>
            {s ? <SecretInput value={patch.anthropicApiKey || ""} onChange={(x) => set("anthropicApiKey", x)} placeholder="sk-ant-..." /> : sk}
          </Field>
          <Field label="Modelo">{s ? <input value={v("aiModel")} onChange={(e) => set("aiModel", e.target.value)} className={INPUT} /> : sk}</Field>
          <Field label="Fuso horário">{s ? <input value={v("timezone")} onChange={(e) => set("timezone", e.target.value)} className={INPUT} /> : sk}</Field>
        </div>
      </div>
      {evo?.error ? (
        <p className="mt-4 flex items-center gap-1.5 text-[12px] text-warning">
          <AlertTriangle className="size-3.5" /> Evolution respondeu com erro: {evo.error}
        </p>
      ) : null}
    </Card>
  );
}

export default function ConfiguracoesPage() {
  return (
    <div className="pr-1">
      <div className="mb-6">
        <h1 className="text-[34px] font-semibold tracking-tight">
          Configu<span className="text-muted-foreground">rações</span>
        </h1>
        <p className="mt-1 text-[13px] text-muted-foreground">Conexão do WhatsApp e do Instagram, horários da grade e integrações.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <WhatsApp />
        </div>
        <div className="xl:col-span-5">
          <GradeRules />
        </div>
        <div className="xl:col-span-12">
          <InstagramHealthCard />
        </div>
        <Integrations />
      </div>
    </div>
  );
}
