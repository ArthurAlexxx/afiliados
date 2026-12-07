"use client";

import * as React from "react";
import { AnimatePresence, MotionConfig, motion, useAnimationControls } from "framer-motion";
import { ArrowRight, Check, Eye, EyeOff, Link2, Lock, Megaphone, Sparkles, TriangleAlert } from "lucide-react";
import "./login.css";
import { WindowControls } from "@/components/window-controls";

/** Entrada do painel: senha única do Arthur. O cookie dura 1 ano, então o navegador e o app do Windows lembram.
 *  Visual da família do site da marca (/site): bloco escuro com anéis e lima, formulário em cartão branco. */

const EASE = [0.23, 1, 0.32, 1] as const;

const TITULO: { t: string; lima?: boolean }[] = [
  { t: "Os " },
  { t: "achadinhos " },
  { t: "rodando " },
  { t: "no automático", lima: true },
];

const CHIPS = ["Ofertas do Mercado Livre", "Link de afiliado na hora", "Grupos de WhatsApp", "Instagram no automático", "Fila de posts"];

function IconeZap() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm4.5 12.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.3Z"
      />
    </svg>
  );
}

function Estrela({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path fill="currentColor" d="M12 0c.6 6.4 5.6 11.4 12 12-6.4.6-11.4 5.6-12 12-.6-6.4-5.6-11.4-12-12C6.4 11.4 11.4 6.4 12 0Z" />
    </svg>
  );
}

/** Cartões que flutuam no bloco escuro (só no computador): o caminho de uma oferta no sistema. */
const CARTOES = [
  { ico: <Megaphone className="size-[18px]" />, cls: "", t: "Oferta encontrada", s: "Fonte monitorada", pos: { left: "4%", top: "6%" }, f: "lg-flutua" },
  { ico: <Link2 className="size-[18px]" />, cls: "lg-cartao__ico--lima", t: "Link de afiliado pronto", s: "Mercado Livre", pos: { left: "34%", top: "40%" }, f: "lg-flutua lg-flutua--2" },
  { ico: <IconeZap />, cls: "lg-cartao__ico--zap", t: "Enviado no grupo", s: "Achadinhos 2R · WhatsApp", pos: { left: "10%", top: "74%" }, f: "lg-flutua lg-flutua--3" },
];

function Arte() {
  return (
    <motion.section
      className="lg-arte"
      initial={{ opacity: 0, scale: 0.97, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.7, ease: EASE }}
    >
      <div className="lg-aneis" aria-hidden="true">
        <div className="lg-brilho" />
        <span className="lg-anel" />
        <span className="lg-anel" />
        <span className="lg-anel" />
        <span className="lg-onda" />
        <span className="lg-onda lg-onda--2" />
      </div>

      <motion.span
        className="lg-estrela"
        style={{ right: "9%", top: "14%" }}
        initial={{ opacity: 0, scale: 0, rotate: -90 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ delay: 0.9, duration: 0.8, ease: EASE }}
      >
        <motion.span style={{ display: "block" }} animate={{ rotate: 360 }} transition={{ duration: 18, repeat: Infinity, ease: "linear" }}>
          <Estrela size={26} />
        </motion.span>
      </motion.span>
      <motion.span
        className="lg-estrela"
        style={{ right: "22%", top: "30%", opacity: 0.5 }}
        initial={{ scale: 0 }}
        animate={{ scale: [0, 1, 0.7, 1] }}
        transition={{ delay: 1.2, duration: 1.2, ease: EASE }}
      >
        <Estrela size={12} />
      </motion.span>

      <motion.div
        className="lg-logo"
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25, duration: 0.5, ease: EASE }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/2r-tag.png" alt="" width={1138} height={570} />
        <span>Achadinhos 2R</span>
      </motion.div>

      <div className="lg-palco" aria-hidden="true">
        {CARTOES.map((c, i) => (
          <motion.div
            key={c.t}
            style={{ position: "absolute", ...c.pos }}
            initial={{ opacity: 0, y: 24, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: 0.7 + i * 0.18, duration: 0.7, ease: EASE }}
          >
            <div className={`lg-cartao ${c.f}`} style={{ position: "relative" }}>
              <span className={`lg-cartao__ico ${c.cls}`}>{c.ico}</span>
              <span>
                <b>{c.t}</b>
                <small>{c.s}</small>
              </span>
            </div>
          </motion.div>
        ))}
      </div>

      <h2 className="lg-titulo">
        {TITULO.map((p, i) => (
          <motion.span
            key={p.t}
            className="lg-palavra"
            initial={{ opacity: 0, y: 18, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ delay: 0.35 + i * 0.09, duration: 0.6, ease: EASE }}
          >
            {p.lima ? (
              <motion.span
                className="lg-lima"
                initial={{ "--lima": 0 } as never}
                animate={{ "--lima": 1 } as never}
                transition={{ delay: 0.95, duration: 0.6, ease: EASE }}
              >
                {p.t}
              </motion.span>
            ) : (
              p.t
            )}
          </motion.span>
        ))}
      </h2>
      <motion.p
        className="lg-sub"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.75, duration: 0.6, ease: EASE }}
      >
        Painel da operação: ofertas, grupos, fila de posts e Instagram num lugar só.
      </motion.p>

      <motion.div
        className="lg-chips"
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1, duration: 0.6 }}
      >
        {[0, 1].map((k) => (
          <div key={k} className="lg-chips__trilho">
            {CHIPS.map((c) => (
              <span key={c} className="lg-chip">
                <Sparkles className="size-3.5" />
                {c}
              </span>
            ))}
          </div>
        ))}
      </motion.div>
    </motion.section>
  );
}

export default function LoginPage() {
  const [password, setPassword] = React.useState("");
  const [ver, setVer] = React.useState(false);
  const [error, setError] = React.useState("");
  const [caps, setCaps] = React.useState(false);
  const [estado, setEstado] = React.useState<"livre" | "enviando" | "ok">("livre");
  const input = React.useRef<HTMLInputElement>(null);
  const tremor = useAnimationControls();

  // Foco automático só com mouse: no celular abriria o teclado por cima da tela.
  React.useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) input.current?.focus();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || estado !== "livre") return;
    setEstado("enviando");
    setError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    }).catch(() => null);
    if (res?.ok) {
      setEstado("ok");
      const destino = new URLSearchParams(window.location.search).get("de");
      setTimeout(() => {
        window.location.href = destino && destino.startsWith("/") && !destino.startsWith("//") ? destino : "/";
      }, 900);
      return;
    }
    setEstado("livre");
    setError(res ? "Senha incorreta. Tente de novo." : "Sem conexão com o painel.");
    tremor.start({ x: [0, -10, 10, -7, 7, -3, 0], transition: { duration: 0.45 } });
    input.current?.select();
  };

  const capsLock = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.("CapsLock") ?? false);

  return (
    <MotionConfig reducedMotion="user">
      <main className="lg">
        {/* app do Windows: faixa de arrastar a janela e os botões dela (no navegador não aparece) */}
        <div className="drag-region fixed inset-x-0 top-0 z-50 flex h-12 justify-end px-3 pt-2 [html:not(.app-desktop)_&]:hidden">
          <WindowControls />
        </div>
        <Arte />

        <div className="lg-lado">
          <motion.form
            onSubmit={submit}
            animate={tremor}
            className="lg-form"
            aria-labelledby="lg-titulo"
          >
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.6, ease: EASE }}
            >
              <motion.div
                className="lg-cadeado"
                initial={{ scale: 0.6, rotate: -12 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: 0.45, type: "spring", stiffness: 380, damping: 18 }}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={estado === "ok" ? "ok" : "lock"}
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.4, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    style={{ display: "grid" }}
                  >
                    {estado === "ok" ? <Check className="size-6" strokeWidth={3} /> : <Lock className="size-[22px]" />}
                  </motion.span>
                </AnimatePresence>
              </motion.div>
              <h1 id="lg-titulo" className="mt-5 text-[26px] font-bold leading-tight tracking-tight">
                Entrar no painel
              </h1>
              <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">Digite a senha de administrador para continuar.</p>
            </motion.div>

            <motion.div
              className="mt-6"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.42, duration: 0.6, ease: EASE }}
            >
              <label htmlFor="lg-senha" className="mb-2 block px-1 text-[13px] font-medium text-foreground">
                Senha
              </label>
              <div className="lg-campo" data-erro={error ? "" : undefined}>
                <Lock className="size-4 flex-none text-muted-foreground" aria-hidden="true" />
                <input
                  id="lg-senha"
                  ref={input}
                  type={ver ? "text" : "password"}
                  autoComplete="current-password"
                  inputMode={ver ? "text" : undefined}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError("");
                  }}
                  onKeyUp={capsLock}
                  onKeyDown={capsLock}
                  placeholder="Digite a senha"
                  aria-invalid={Boolean(error)}
                  aria-describedby="lg-aviso"
                  disabled={estado === "ok"}
                />
                <button
                  type="button"
                  className="lg-olho"
                  onClick={() => {
                    setVer((v) => !v);
                    input.current?.focus();
                  }}
                  aria-label={ver ? "Esconder senha" : "Mostrar senha"}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={ver ? "e" : "o"}
                      initial={{ rotate: -30, opacity: 0 }}
                      animate={{ rotate: 0, opacity: 1 }}
                      exit={{ rotate: 30, opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      style={{ display: "grid" }}
                    >
                      {ver ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
                    </motion.span>
                  </AnimatePresence>
                </button>
              </div>
              <div id="lg-aviso" aria-live="polite" className="min-h-[26px] px-1 pt-2 text-[12.5px]">
                <AnimatePresence mode="wait">
                  {error ? (
                    <motion.p
                      key="erro"
                      className="flex items-center gap-1.5 text-danger"
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                    >
                      <TriangleAlert className="size-3.5" /> {error}
                    </motion.p>
                  ) : caps ? (
                    <motion.p
                      key="caps"
                      className="flex items-center gap-1.5 text-warning"
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                    >
                      <TriangleAlert className="size-3.5" /> Caps Lock está ligado
                    </motion.p>
                  ) : null}
                </AnimatePresence>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.54, duration: 0.6, ease: EASE }}
            >
              <button
                className="lg-botao"
                disabled={estado !== "livre" || !password}
                data-vazio={!password && estado === "livre" ? "" : undefined}
                data-pronto={password && estado === "livre" ? "" : undefined}
                data-ok={estado === "ok" ? "" : undefined}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {estado === "enviando" ? (
                    <motion.span key="g" className="flex items-center gap-2" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                      <span className="lg-giro" /> Conferindo…
                    </motion.span>
                  ) : estado === "ok" ? (
                    <motion.span key="ok" className="flex items-center gap-2" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}>
                      <Check className="size-[18px]" strokeWidth={3} /> Tudo certo
                    </motion.span>
                  ) : (
                    <motion.span key="e" className="flex items-center gap-2" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                      Entrar <ArrowRight className="size-[18px]" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>
              <p className="mt-4 text-center text-[12.5px] text-muted-foreground">Este aparelho fica conectado por 1 ano.</p>
            </motion.div>
          </motion.form>
        </div>

        <AnimatePresence>
          {estado === "ok" ? (
            <motion.div
              className="lg-cortina"
              initial={{ clipPath: "circle(0% at 50% 50%)" }}
              animate={{ clipPath: "circle(150% at 50% 50%)" }}
              transition={{ delay: 0.35, duration: 0.6, ease: [0.65, 0, 0.35, 1] }}
            >
              <motion.span
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.6, duration: 0.3 }}
                className="flex items-center gap-2.5 text-white"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/2r-tag.png" alt="" width={1138} height={570} className="h-9 w-auto rounded-md bg-white px-1 py-0.5" />
                <span className="font-[family-name:var(--font-heading)] text-[20px] font-extrabold tracking-tight">Achadinhos 2R</span>
              </motion.span>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </main>
    </MotionConfig>
  );
}
