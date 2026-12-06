"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { ArrowRight, Lock } from "lucide-react";

/** Entrada do painel: senha única do Arthur. O cookie dura 1 ano, então o navegador e o app do Windows lembram. */
export default function LoginPage() {
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || loading) return;
    setLoading(true);
    setError("");
    const res = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) }).catch(() => null);
    setLoading(false);
    if (res?.ok) window.location.href = "/";
    else setError(res ? "Senha incorreta" : "Sem conexão com o painel");
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4">
      <motion.form
        onSubmit={submit}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
        className="w-full max-w-[380px] rounded-[28px] bg-card p-7 shadow-[0_8px_30px_-12px_rgb(16_24_20/0.18)]"
      >
        <div className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/2r-tag.png" alt="" className="h-8 w-auto" />
          <span className="text-[19px] font-extrabold tracking-tight text-primary">Achadinhos 2R</span>
        </div>
        <h1 className="mt-7 text-[26px] font-semibold tracking-tight">Entrar no painel</h1>
        <label className="mt-5 flex h-12 items-center gap-3 rounded-full border border-border bg-card px-4 focus-within:border-primary">
          <Lock className="size-4 text-muted-foreground" />
          <input
            type="password"
            autoFocus
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Senha"
            className="h-full w-full bg-transparent text-[14px] outline-none"
          />
        </label>
        {error ? <p className="mt-2 px-1 text-[12.5px] text-danger">{error}</p> : null}
        <button
          disabled={loading || !password}
          className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-[14px] font-semibold text-white hover:bg-primary-strong disabled:opacity-60"
        >
          {loading ? "Entrando…" : "Entrar"} {!loading && <ArrowRight className="size-4" />}
        </button>
        <p className="mt-4 text-center text-[12px] text-muted-foreground">Este aparelho fica conectado por 1 ano.</p>
      </motion.form>
    </main>
  );
}
