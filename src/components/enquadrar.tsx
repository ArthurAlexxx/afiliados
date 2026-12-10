"use client";

import * as React from "react";
import { Crosshair, Expand, Maximize, Minus, Plus, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Editor de enquadramento (Arthur, 10/dez: "uma grade para eu conseguir centralizar o item manualmente, do tamanho que o
 * post vai quadrado por WhatsApp"). O quadrado é o post: arrasta para mover, roda do mouse ou pinça para o zoom, com as
 * linhas do centro e dos terços. O que sobrar fica branco. Salva o quadrado 1080 x 1080 já pronto, e o post usa ele como
 * está (sem o corte automático por cima). Recorta direto da foto original e manda o quadrado em PNG (sem perda): o servidor
 * só converte uma vez para JPEG. Avisa quando a foto é pequena e o quadrado está ampliando ela.
 */
export const LADO_DO_POST = 1080;
const IMA = 0.012; // perto assim do centro, gruda no centro

type Vista = { z: number; cx: number; cy: number };

export function Enquadrar({ src, salvando, onCancelar, onSalvar }: { src: string; salvando: boolean; onCancelar: () => void; onSalvar: (base64: string) => void }) {
  const palco = React.useRef<HTMLDivElement>(null);
  const [img, setImg] = React.useState<HTMLImageElement | null>(null);
  const [v, setV] = React.useState<Vista>({ z: 1, cx: 0.5, cy: 0.5 });
  const [mexendo, setMexendo] = React.useState(false);
  const toques = React.useRef(new Map<number, { x: number; y: number }>());

  React.useEffect(() => {
    const i = new Image();
    i.onload = () => {
      setImg(i);
      setV({ z: 1, cx: 0.5, cy: 0.5 });
    };
    i.src = src;
  }, [src]);

  // tamanho da foto no quadrado com zoom 1 (inteira): o lado maior ocupa o quadrado
  const w = img?.naturalWidth || 1,
    h = img?.naturalHeight || 1;
  const fw = w >= h ? 1 : w / h,
    fh = h >= w ? 1 : h / w;
  const zCheio = 1 / Math.min(fw, fh);
  const zMin = 0.4,
    zMax = Math.max(4, zCheio * 3);
  const limitarZ = React.useCallback((z: number) => Math.min(zMax, Math.max(zMin, z)), [zMax]);
  const ima = (c: number) => (Math.abs(c - 0.5) < IMA ? 0.5 : c);
  const noCentroX = v.cx === 0.5,
    noCentroY = v.cy === 0.5;

  // zoom mantendo parado o ponto (px, py) do quadrado
  const zoomEm = React.useCallback(
    (fator: number, px = 0.5, py = 0.5) =>
      setV((a) => {
        const z = limitarZ(a.z * fator);
        const k = z / a.z;
        return {
          z,
          cx: ima(px + (a.cx - px) * k),
          cy: ima(py + (a.cy - py) * k),
        };
      }),
    [limitarZ],
  );

  React.useEffect(() => {
    const el = palco.current;
    if (!el) return;
    const roda = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomEm(Math.exp(-e.deltaY * 0.0015), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    };
    el.addEventListener("wheel", roda, { passive: false });
    return () => el.removeEventListener("wheel", roda);
  }, [zoomEm]);

  function onDown(e: React.PointerEvent) {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setMexendo(true);
  }
  function onMove(e: React.PointerEvent) {
    const t = toques.current;
    const antes = t.get(e.pointerId);
    if (!antes || !palco.current) return;
    const lado = palco.current.getBoundingClientRect().width;
    if (t.size === 1) {
      const dx = (e.clientX - antes.x) / lado,
        dy = (e.clientY - antes.y) / lado;
      t.set(e.pointerId, { x: e.clientX, y: e.clientY });
      setV((a) => ({ ...a, cx: ima(a.cx + dx), cy: ima(a.cy + dy) }));
      return;
    }
    // pinça: dois dedos
    const [p1, p2] = [...t.values()];
    const d0 = Math.hypot(p1.x - p2.x, p1.y - p2.y);
    t.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [q1, q2] = [...t.values()];
    const d1 = Math.hypot(q1.x - q2.x, q1.y - q2.y);
    const r = palco.current.getBoundingClientRect();
    if (d0 > 0) zoomEm(d1 / d0, ((q1.x + q2.x) / 2 - r.left) / r.width, ((q1.y + q2.y) / 2 - r.top) / r.height);
  }
  function onUp(e: React.PointerEvent) {
    toques.current.delete(e.pointerId);
    if (!toques.current.size) setMexendo(false);
  }
  function onKey(e: React.KeyboardEvent) {
    const passo = e.shiftKey ? 0.05 : 0.01;
    const m: Record<string, () => void> = {
      ArrowLeft: () => setV((a) => ({ ...a, cx: a.cx - passo })),
      ArrowRight: () => setV((a) => ({ ...a, cx: a.cx + passo })),
      ArrowUp: () => setV((a) => ({ ...a, cy: a.cy - passo })),
      ArrowDown: () => setV((a) => ({ ...a, cy: a.cy + passo })),
      "+": () => zoomEm(1.1),
      "=": () => zoomEm(1.1),
      "-": () => zoomEm(1 / 1.1),
    };
    if (m[e.key]) {
      e.preventDefault();
      m[e.key]();
    }
  }

  function salvar() {
    if (!img) return;
    const c = document.createElement("canvas");
    c.width = c.height = LADO_DO_POST;
    const g = c.getContext("2d")!;
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, LADO_DO_POST, LADO_DO_POST);
    g.imageSmoothingQuality = "high";
    const dw = fw * v.z * LADO_DO_POST,
      dh = fh * v.z * LADO_DO_POST;
    g.drawImage(img, v.cx * LADO_DO_POST - dw / 2, v.cy * LADO_DO_POST - dh / 2, dw, dh);
    onSalvar(c.toDataURL("image/png"));
  }

  // quantas vezes a foto está sendo ampliada no post (1 = cada pixel do post vem de um pixel da foto)
  const ampliacao = img ? (fw * v.z * LADO_DO_POST) / w : 0;
  const pequena = img ? Math.min(w, h) < 800 : false;

  // slider em escala log (o zoom pequeno precisa de mais precisão)
  const pos = (Math.log(v.z) - Math.log(zMin)) / (Math.log(zMax) - Math.log(zMin));
  const linha = "absolute bg-white/90 shadow-[0_0_0_0.5px_rgba(0,0,0,0.35)]";
  const centro = "absolute bg-primary shadow-[0_0_0_0.5px_rgba(255,255,255,0.8)]";

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <p className="mb-2 flex items-center justify-between text-[12px] font-semibold text-muted-foreground">
          <span>Quadrado do post no WhatsApp</span>
          <span className="tabular-nums">
            {LADO_DO_POST} × {LADO_DO_POST}
          </span>
        </p>
        <div
          ref={palco}
          tabIndex={0}
          role="application"
          aria-label="Enquadramento da foto: arraste para mover, use a roda do mouse ou dois dedos para o zoom"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onKeyDown={onKey}
          className={cn(
            "relative aspect-square w-full touch-none overflow-hidden rounded-[20px] bg-white ring-1 ring-border outline-none select-none focus-visible:ring-2 focus-visible:ring-primary",
            mexendo ? "cursor-grabbing" : "cursor-grab",
          )}
        >
          {img ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt=""
              draggable={false}
              className="pointer-events-none absolute max-w-none"
              style={{
                left: `${(v.cx - (fw * v.z) / 2) * 100}%`,
                top: `${(v.cy - (fh * v.z) / 2) * 100}%`,
                width: `${fw * v.z * 100}%`,
                height: `${fh * v.z * 100}%`,
              }}
            />
          ) : (
            <span className="skel absolute inset-0" />
          )}
          {/* grade: terços sempre; centro destacado quando a foto está centralizada */}
          <span className="pointer-events-none absolute inset-0">
            <span className={cn(linha, "top-0 bottom-0 left-1/3 w-px")} />
            <span className={cn(linha, "top-0 bottom-0 left-2/3 w-px")} />
            <span className={cn(linha, "top-1/3 right-0 left-0 h-px")} />
            <span className={cn(linha, "top-2/3 right-0 left-0 h-px")} />
            <span
              className={cn(
                noCentroX ? centro : linha,
                "top-0 bottom-0 left-1/2 w-px -translate-x-1/2",
                !noCentroX && "opacity-50 [mask-image:repeating-linear-gradient(to_bottom,#000_0_6px,transparent_6px_12px)]",
              )}
            />
            <span
              className={cn(
                noCentroY ? centro : linha,
                "top-1/2 right-0 left-0 h-px -translate-y-1/2",
                !noCentroY && "opacity-50 [mask-image:repeating-linear-gradient(to_right,#000_0_6px,transparent_6px_12px)]",
              )}
            />
          </span>
        </div>
        <p className="mt-2 text-[12px] text-muted-foreground">Arraste para mover. Roda do mouse ou dois dedos para aproximar. O que sobrar fica branco.</p>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <div>
          <p className="mb-2 text-[12px] font-semibold text-muted-foreground">Zoom</p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => zoomEm(1 / 1.1)} aria-label="Afastar" className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border hover:bg-muted">
              <Minus className="size-4" />
            </button>
            <input
              type="range"
              min={0}
              max={1000}
              value={Math.round(pos * 1000)}
              onChange={(e) => {
                const z = Math.exp(Math.log(zMin) + (Number(e.target.value) / 1000) * (Math.log(zMax) - Math.log(zMin)));
                zoomEm(z / v.z, v.cx, v.cy);
              }}
              aria-label="Zoom"
              className="min-w-0 flex-1 accent-[var(--color-primary)]"
            />
            <button type="button" onClick={() => zoomEm(1.1)} aria-label="Aproximar" className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border hover:bg-muted">
              <Plus className="size-4" />
            </button>
            <span className="w-12 shrink-0 text-right text-[12px] text-muted-foreground tabular-nums">{Math.round(v.z * 100)}%</span>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            {
              label: "Centralizar",
              Icon: Crosshair,
              f: () => setV((a) => ({ ...a, cx: 0.5, cy: 0.5 })),
            },
            {
              label: "Foto inteira",
              Icon: Expand,
              f: () => setV({ z: 1, cx: 0.5, cy: 0.5 }),
            },
            {
              label: "Preencher",
              Icon: Maximize,
              f: () => setV({ z: zCheio, cx: 0.5, cy: 0.5 }),
            },
          ].map(({ label, Icon, f }) => (
            <button key={label} type="button" onClick={f} className="flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-full bg-muted px-2 text-[12.5px] font-semibold hover:text-primary">
              <Icon className="size-4 shrink-0" /> <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
        {img && (ampliacao > 1.25 || pequena) && (
          <div role="status" className="flex gap-2.5 rounded-[16px] bg-amber-50 px-3 py-3 text-[12px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <p>
              <b>
                Foto pequena ({w} × {h}){ampliacao > 1.25 ? `, ampliada ${ampliacao.toFixed(1).replace(".", ",")}x no post` : ""}.
              </b>{" "}
              Pode sair borrada. No Google Imagens, clique na foto para abrir a versão grande ao lado e arraste essa (não a miniatura da lista).
            </p>
          </div>
        )}
        <p className="rounded-[16px] bg-muted px-3 py-3 text-[12px] leading-relaxed text-muted-foreground">
          O post sai exatamente com este quadrado, com a marca d&apos;água e o selo de desconto do grupo por cima. Deixe um respiro nos cantos para o selo não cobrir o produto.
        </p>
        <div className="mt-auto flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancelar}
            disabled={salvando}
            className="inline-flex h-10 items-center rounded-full border border-border px-4 text-[13px] font-semibold hover:bg-muted disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={salvar}
            disabled={!img || salvando}
            className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-[13px] font-semibold text-white disabled:opacity-60"
          >
            {salvando ? "Salvando…" : "Salvar enquadramento"}
          </button>
        </div>
      </div>
    </div>
  );
}
