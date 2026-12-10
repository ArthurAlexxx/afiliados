"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { CheckCircle2, Eye, Loader2, LogOut, QrCode, RefreshCw, Save, Smartphone, Webhook, Clock } from "lucide-react";
import { api, useApi } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Skel } from "@/components/ui/skeleton";
import { InstagramHealthCard } from "@/components/instagram/health";

type Papel = "principal" | "leitor";
type Numero = {
  papel: Papel;
  instance: string;
  criado: boolean;
  state: string;
  error?: string;
  profile?: { name: string | null; pic: string | null; numero: string | null };
  webhook: boolean;
  grupos: number;
  fontes: number;
};
type EvoStatus = { configured: boolean; managed: boolean; webhookUrl?: string; numeros: Numero[] };
type Connect = { ok: boolean; base64?: string; code?: string; pairingCode?: string; state?: string; error?: string };
type GradeCfg = { minGapSec: number; marginMin: number; repeatDays: number; lateMaxMin: number; peakHours: string[] };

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

/* ---------------- WhatsApp: dois números ---------------- */

const PAPEL: Record<Papel, { title: string; sub: string; help: string }> = {
  principal: {
    title: "Número principal",
    sub: "Posta nos nossos grupos e atende o privado",
    help: "É o número do Achadinhos 2R. Se cair, gere um QR code novo e leia no celular do número dos grupos.",
  },
  leitor: {
    title: "Número leitor",
    sub: "Entra nos grupos de fonte e só lê as ofertas",
    help: "Seu WhatsApp pessoal, conectado como aparelho vinculado. O painel só lê as ofertas dos grupos de fonte em que você está: nunca envia, não marca como lido e não mexe em nome, foto ou grupos.",
  },
};

function fmtNumero(n: string | null | undefined) {
  if (!n) return null;
  const m = n.match(/^55(\d{2})(\d{4,5})(\d{4})$/);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : `+${n}`;
}

function WhatsApp() {
  const { data: st, reload } = useApi<EvoStatus>("/api/evolution", 10000);
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {(["principal", "leitor"] as const).map((p, i) => (
        <NumeroCard key={p} papel={p} configured={st?.configured} numero={st ? st.numeros.find((n) => n.papel === p) || null : undefined} reload={reload} delay={i * 0.04} />
      ))}
    </div>
  );
}

function NumeroCard({ papel, numero: n, configured, reload, delay }: { papel: Papel; numero: Numero | null | undefined; configured?: boolean; reload: () => void; delay: number }) {
  const info = PAPEL[papel];
  const [qr, setQr] = React.useState<Connect | null>(null);
  const [number, setNumber] = React.useState("");
  const [busy, setBusy] = React.useState<null | "qr" | "code" | "logout" | "sync">(null);
  const [confirm, setConfirm] = React.useState(false);
  // o link da foto do WhatsApp vence: sem foto, mostra o "Tudo certo"
  const [semFoto, setSemFoto] = React.useState(false);
  const loading = n === undefined;
  const open = n?.state === "open";

  // QR na tela: confere a conexão a cada 3 s e some quando conectar; o QR do WhatsApp vence em ~40 s
  React.useEffect(() => {
    if (!qr) return;
    const t = setInterval(reload, 3000);
    return () => clearInterval(t);
  }, [qr, reload]);
  React.useEffect(() => {
    if (open && qr) {
      setQr(null);
      toast.success(`${info.title} conectado`);
    }
  }, [open, qr, info.title]);

  async function post<T>(json: Record<string, unknown>) {
    return api<T>("/api/evolution", { method: "POST", json: { papel, ...json } });
  }
  async function connect(mode: "qr" | "code") {
    setBusy(mode);
    try {
      const r = await post<Connect>({ action: "connect", number: mode === "code" ? number.replace(/\D/g, "") : undefined });
      if (r.state === "open") toast.success("Já está conectado");
      else setQr(r);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function logout() {
    setBusy("logout");
    try {
      await post({ action: "logout" });
      toast.success(`${info.title} desconectado`);
      setConfirm(false);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function sync() {
    setBusy("sync");
    try {
      const r = await post<{ count: number }>({ action: "syncGroups" });
      toast.success(`${r.count} grupos sincronizados`);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const chip = loading ? (
    <Skel w={96} h={26} />
  ) : open ? (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-[12px] font-bold text-accent-foreground">
      <span className="size-2 rounded-full bg-primary" /> Conectado
    </span>
  ) : papel === "leitor" && n && !n.criado ? (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-[12px] font-bold text-muted-foreground">
      <span className="size-2 rounded-full bg-muted-foreground/50" /> Não conectado
    </span>
  ) : (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-[12px] font-bold text-danger">
      <span className="size-2 rounded-full bg-danger" /> {configured === false ? "Sem Evolution" : n?.error ? "Erro" : "Desconectado"}
    </span>
  );

  const qrSrc = qr?.base64 ? (qr.base64.startsWith("data:") ? qr.base64 : `data:image/png;base64,${qr.base64}`) : null;
  const pode = Boolean(configured) && !open;

  return (
    <Card delay={delay} className="flex h-full flex-col">
      <Head icon={papel === "principal" ? Smartphone : Eye} title={info.title} sub={info.sub} right={chip} />

      <div className="mt-5 grid flex-1 gap-5 sm:grid-cols-[200px_minmax(0,1fr)]">
        <div className="mx-auto flex aspect-square w-full max-w-[240px] items-center justify-center overflow-hidden rounded-[22px] border border-dashed border-border bg-muted sm:max-w-none">
          {loading ? (
            <Skel w="100%" h="100%" round="xl" className="!block" />
          ) : qrSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qrSrc} alt={`QR code do ${info.title.toLowerCase()}`} className="size-full bg-white object-contain p-3" />
          ) : qr?.pairingCode ? (
            <div className="px-3 text-center">
              <div className="text-[11px] text-muted-foreground uppercase">Código de pareamento</div>
              <div className="mt-2 font-mono text-[22px] font-extrabold tracking-[0.12em] break-all text-primary">{qr.pairingCode}</div>
            </div>
          ) : open && n?.profile?.pic && !semFoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={n.profile.pic} alt="" onError={() => setSemFoto(true)} className="size-full object-cover" />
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

        <div className="flex min-w-0 flex-col justify-between gap-4">
          {loading ? (
            <div className="flex flex-col gap-2">
              <Skel w="90%" h={12} />
              <Skel w="70%" h={12} />
              <Skel w="50%" h={12} />
            </div>
          ) : open ? (
            <div className="min-w-0">
              <div className="truncate text-[15px] font-bold">{n?.profile?.name || "Sem nome no perfil"}</div>
              <div className="text-[12.5px] text-muted-foreground">{fmtNumero(n?.profile?.numero) || n?.instance}</div>
              <div className="mt-2 text-[12.5px] text-foreground/80">
                Em <b>{n?.grupos ?? 0}</b> grupos{papel === "leitor" ? <>, <b>{n?.fontes ?? 0}</b> de fonte</> : null}
              </div>
              {papel === "leitor" ? (
                <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">
                  Nos grupos de fonte em que este número está, as ofertas chegam por ele e o principal deixa de ler esses grupos. O painel só lê: nada é enviado nem marcado como lido por este número.
                </p>
              ) : null}
            </div>
          ) : qr ? (
            <div className="rounded-[18px] bg-primary-soft p-4 text-[12.5px] leading-relaxed text-primary-strong">
              No celular {papel === "leitor" ? "do seu número pessoal" : "do número dos grupos"}: WhatsApp → <b>Dispositivos conectados</b> → <b>Conectar dispositivo</b>
              {qr.pairingCode ? " → Conectar com número de telefone, e digite o código." : " e aponte para o QR."} A tela atualiza sozinha quando conectar.
            </div>
          ) : (
            <p className="text-[12.5px] leading-relaxed text-muted-foreground">{info.help}</p>
          )}

          {!open && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-2">
                <PrimaryBtn onClick={() => connect("qr")} busy={busy === "qr"} disabled={!pode}>
                  {busy !== "qr" && <QrCode className="size-4" />} {qrSrc ? "Gerar outro QR" : "Conectar com QR code"}
                </PrimaryBtn>
                <GhostBtn onClick={reload} disabled={loading}>
                  <RefreshCw className="size-4" /> Atualizar
                </GhostBtn>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="Ou com código: 55 15 99999-9999" inputMode="numeric" className={INPUT} disabled={!pode} />
                <GhostBtn onClick={() => connect("code")} disabled={!pode || number.replace(/\D/g, "").length < 12} className="shrink-0">
                  Gerar código
                </GhostBtn>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-[12px] text-muted-foreground">
            <span className="flex min-w-0 items-center gap-1.5">
              <Webhook className="size-3.5 shrink-0" />
              {loading ? (
                <Skel w={180} h={10} />
              ) : n?.webhook ? (
                <span className="truncate">Recebendo mensagens</span>
              ) : papel === "leitor" && !n?.criado ? (
                <span className="truncate">Liga sozinho ao conectar</span>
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
                <span className="flex items-center gap-4">
                  <button onClick={sync} disabled={busy === "sync"} className="inline-flex items-center gap-1.5 font-semibold hover:text-foreground disabled:opacity-60">
                    <RefreshCw className={cn("size-3.5", busy === "sync" && "animate-spin")} /> Sincronizar grupos
                  </button>
                  <button onClick={() => setConfirm(true)} className="inline-flex items-center gap-1.5 font-semibold hover:text-danger">
                    <LogOut className="size-3.5" /> Desconectar
                  </button>
                </span>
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


export default function ConfiguracoesPage() {
  return (
    <div className="pr-1">
      <div className="mb-6">
        <h1 className="text-[34px] font-semibold tracking-tight">
          Configu<span className="text-muted-foreground">rações</span>
        </h1>
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-12">
          <WhatsApp />
        </div>
        <div className="xl:col-span-12">
          <GradeRules />
        </div>
        <div className="xl:col-span-12">
          <InstagramHealthCard />
        </div>
      </div>
    </div>
  );
}
