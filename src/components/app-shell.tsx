"use client";

/**
 * Shell do painel (app do PC): cabeçalho branco com logo, abas em pílula no centro e
 * botões redondos; barra lateral flutuante de ícones em grupos. Branco e verde (70/20/10).
 * Por enquanto só o Dashboard existe: os outros itens aparecem como "em breve".
 */
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { WaitingWatch } from "./waiting-watch";
import {
  LayoutGrid,
  ListOrdered,
  Camera,
  UsersRound,
  CalendarRange,
  MessagesSquare,
  Ticket,
  Images,
  MessageCircle,
  Settings,
  Bell,
  Wallet,
  Clapperboard,
  Flame,
  BellRing,
  ChartColumnIncreasing,
  Menu,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { WindowControls } from "@/components/window-controls";
import { CountBadge, UnreadProvider, useUnread } from "@/components/inbox/unread";

type Item = { href: string; label: string; icon: React.ElementType; ready?: boolean; badge?: "msgs" };


const SIDE: Item[][] = [
  [
    { href: "/", label: "Dashboard", icon: LayoutGrid, ready: true },
    { href: "/custos", label: "Custos", icon: Wallet, ready: true },
    { href: "/analise", label: "Análise grupo x anúncios", icon: ChartColumnIncreasing, ready: true },
    { href: "/fila", label: "Fila de posts", icon: ListOrdered, ready: true },
    { href: "/grade", label: "Grade do dia", icon: CalendarRange, ready: true },
    { href: "/mensagens", label: "Mensagens do dia", icon: MessagesSquare, ready: true },
    { href: "/cupons", label: "Cupons", icon: Ticket, ready: true },
    { href: "/grupos", label: "Grupos", icon: UsersRound, ready: true },
    { href: "/atendimento", label: "Mensagens no privado", icon: MessageCircle, ready: true, badge: "msgs" },
    { href: "/videos", label: "Vídeos", icon: Clapperboard, ready: true },
    { href: "/instagram", label: "Instagram", icon: Camera, ready: true },
    { href: "/fotos", label: "Fotos dos produtos", icon: Images, ready: true },
  ],
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

function Soon({ label }: { label: string }) {
  return (
    <span className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 hidden -translate-y-1/2 rounded-full bg-foreground px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-white group-hover:block">
      {label}
    </span>
  );
}

function SideButton({ item, pathname }: { item: Item; pathname: string }) {
  const { total } = useUnread();
  const active = isActive(pathname, item.href);
  const Icon = item.icon;
  const cls = cn(
    "group relative flex size-10 items-center justify-center rounded-full transition-colors",
    active ? "bg-primary text-white shadow-[0_6px_16px_-6px_rgb(23_128_74/0.7)]" : "text-gray-500 hover:bg-muted hover:text-foreground",
    !item.ready && !active && "cursor-default opacity-60 hover:bg-transparent hover:text-gray-500",
  );
  const tip = <Soon label={item.ready ? item.label : `${item.label} · em breve`} />;
  if (!item.ready) {
    return (
      <span className={cls} aria-disabled="true" aria-label={`${item.label} (em breve)`}>
        <Icon className="size-[18px]" strokeWidth={1.9} />
        {tip}
      </span>
    );
  }
  return (
    <Link href={item.href} className={cls} aria-label={item.badge && total ? `${item.label} (${total} novas)` : item.label} aria-current={active ? "page" : undefined}>
      <Icon className="size-[18px]" strokeWidth={1.9} />
      {item.badge ? <CountBadge n={total} /> : null}
      {tip}
    </Link>
  );
}

function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="relative z-30 hidden w-[60px] shrink-0 flex-col items-center gap-4 pb-6 lg:flex" aria-label="Navegação">
      {SIDE.map((group, i) => (
        <div key={i} className="my-auto flex flex-col items-center gap-1.5 rounded-full bg-card p-2.5 shadow-[0_1px_2px_rgb(16_24_20/0.04)]">
          {group.map((it) => (
            <SideButton key={it.href + it.label} item={it} pathname={pathname} />
          ))}
        </div>
      ))}
      <div className="flex flex-col items-center gap-1.5 rounded-full bg-card p-2.5 shadow-[0_1px_2px_rgb(16_24_20/0.04)]">
        <SideButton item={{ href: "/configuracoes", label: "Configurações", icon: Settings, ready: true }} pathname={pathname} />
      </div>
    </aside>
  );
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/2r-tag.png" alt="" className="h-7 w-auto" />
      <span className="text-[19px] font-extrabold tracking-tight text-primary">Achadinhos 2R</span>
    </Link>
  );
}

function useWaiting() {
  const [rows, setRows] = React.useState<{ id: number; name: string }[]>([]);
  React.useEffect(() => {
    const on = (e: Event) => setRows(((e as CustomEvent).detail || []) as { id: number; name: string }[]);
    window.addEventListener("waiting-photos", on);
    return () => window.removeEventListener("waiting-photos", on);
  }, []);
  return rows;
}

/** Robô de Ofertas da VPS parado ou deslogado (vai para o sininho). */
type AlertaColeta = { chave: string; titulo: string; motivo: string };
function useSaudeRobo() {
  const [alertas, setAlertas] = React.useState<AlertaColeta[]>([]);
  React.useEffect(() => {
    const ver = () =>
      fetch("/api/ofertas?saude=1", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { alertas?: AlertaColeta[] } | null) => setAlertas(j?.alertas || []))
        .catch(() => {});
    ver();
    const t = setInterval(ver, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, []);
  return alertas;
}

/** Avisos no celular/navegador (Web Push): coleta parada, verificação do ML etc. */
function useAvisos() {
  const [estado, setEstado] = React.useState<"carregando" | "off" | "on" | "negado" | "sem">("carregando");
  const [ocupado, setOcupado] = React.useState(false);
  React.useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setEstado("sem");
      if (Notification.permission === "denied") return setEstado("negado");
      const reg = await navigator.serviceWorker.ready;
      setEstado((await reg.pushManager.getSubscription()) ? "on" : "off");
    })().catch(() => setEstado("sem"));
  }, []);
  async function ligar() {
    setOcupado(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setEstado(perm === "denied" ? "negado" : "off");
      const { publicKey } = await fetch("/api/push").then((r) => r.json());
      const pad = "=".repeat((4 - (publicKey.length % 4)) % 4);
      const raw = atob((publicKey + pad).replace(/-/g, "+").replace(/_/g, "/"));
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) }));
      await fetch("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON(), test: true }) });
      setEstado("on");
    } catch {
      setEstado("off");
    } finally {
      setOcupado(false);
    }
  }
  return { estado, ocupado, ligar };
}

const ROUND = "flex size-10 items-center justify-center rounded-full border border-border bg-card text-foreground/80 transition-colors hover:bg-muted";

function Header() {
  const waiting = useWaiting();
  const { chats } = useUnread();
  const alertas = useSaudeRobo();
  const avisos = useAvisos();
  const bellN = waiting.length + chats.length + alertas.length;
  const [open, setOpen] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  return (
    <header className="drag-region mx-3 mt-[calc(0.75rem+env(safe-area-inset-top))] flex h-[68px] shrink-0 items-center justify-between gap-4 rounded-[28px] bg-card px-4 sm:mx-4 sm:px-5">
      <div className="no-drag">
        <Logo />
      </div>


      <div ref={box} className="no-drag flex items-center gap-2">
        <div className="relative">
          <button
            onClick={() => {
              setOpen(!open);
            }}
            className={cn(ROUND, "relative")}
            aria-label="Notificações"
          >
            <Bell className="size-[18px]" strokeWidth={1.9} />
            <CountBadge n={bellN} className="!-top-0.5 !-right-0.5" />
          </button>
          {open && (
            <div className="absolute top-full right-0 z-40 mt-2 w-80 max-w-[calc(100vw-24px)] rounded-2xl border bg-card p-2 shadow-lg">
              {alertas.map((a) => (
                <div key={a.chave} className="mb-2 flex items-start gap-2.5 rounded-xl bg-danger/10 px-2.5 py-2.5">
                  <Flame className="mt-0.5 size-4 shrink-0 text-danger" />
                  <span className="min-w-0 text-[12.5px] leading-snug">
                    <span className="block font-semibold text-danger">{a.titulo}</span>
                    <span className="block text-muted-foreground">{a.motivo}</span>
                  </span>
                </div>
              ))}
              {avisos.estado === "off" ? (
                <button
                  disabled={avisos.ocupado}
                  onClick={() => void avisos.ligar()}
                  className="mb-2 flex w-full items-center gap-2.5 rounded-xl border border-border px-2.5 py-2.5 text-left text-[12.5px] leading-snug hover:bg-muted"
                >
                  <BellRing className="size-4 shrink-0 text-violet-500" />
                  <span className="min-w-0">
                    <span className="block font-semibold">{avisos.ocupado ? "Ligando…" : "Ligar avisos neste aparelho"}</span>
                    <span className="block text-muted-foreground">Aviso no celular quando uma coleta travar ou o ML pedir verificação</span>
                  </span>
                </button>
              ) : avisos.estado === "negado" ? (
                <div className="mb-2 rounded-xl px-2.5 py-2 text-[12px] text-muted-foreground">Avisos bloqueados neste aparelho: libere as notificações do site nas configurações do navegador.</div>
              ) : null}
              <div className="px-2 pt-1 pb-2 text-[11px] font-semibold text-muted-foreground uppercase">Mensagens no privado</div>
              {chats.length ? (
                <ul className="mb-2">
                  {chats.slice(0, 8).map((c) => (
                    <li key={c.key}>
                      <Link href={`/atendimento?aba=${c.app}`} onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-xl px-2 py-2 hover:bg-muted">
                        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-white", c.app === "whatsapp" ? "bg-[#25d366]" : "bg-gradient-to-tr from-[#feda75] via-[#d62976] to-[#4f5bd5]")}>
                          {c.app === "whatsapp" ? <MessageCircle className="size-4" /> : <Camera className="size-4" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-semibold">{c.name}</span>
                          <span className="block truncate text-[12px] text-muted-foreground">{c.text || "Nova mensagem"}</span>
                        </span>
                        {c.count > 1 ? <span className="rounded-full bg-[#25d366] px-1.5 text-[10.5px] font-bold text-white">{c.count}</span> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-2 pb-3 text-[13px] text-muted-foreground">Nenhuma mensagem esperando.</p>
              )}
              <div className="border-t border-border px-2 pt-2.5 pb-2 text-[11px] font-semibold text-muted-foreground uppercase">Esperando foto</div>
              {waiting.length ? (
                <ul>
                  {waiting.map((w) => (
                    <li key={w.id} className="truncate rounded-xl px-2 py-2 text-[13px] hover:bg-muted">
                      {w.name}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-2 pb-2 text-[13px] text-muted-foreground">Nenhum post esperando foto.</p>
              )}
            </div>
          )}
        </div>
        <WindowControls className="ml-1 border-l border-border pl-2" />
      </div>
    </header>
  );
}

/** Celular e janela estreita: barra fixa embaixo com os atalhos principais e um "Menu" que abre a gaveta com o resto. */
const MAIN_HREFS = ["/", "/custos", "/fila", "/videos"];
const ALL_PAGES: Item[] = [...SIDE.flat().filter((i) => i.ready), { href: "/configuracoes", label: "Configurações", icon: Settings, ready: true }];
const MAIN_PAGES = MAIN_HREFS.map((h) => ALL_PAGES.find((i) => i.href === h)!).map((i) => (i.href === "/fila" ? { ...i, label: "Fila" } : i));
const MENU_PAGES = ALL_PAGES.filter((i) => !MAIN_HREFS.includes(i.href));

const TAB = "flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-semibold [touch-action:manipulation] [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function TabIcon({ icon: Icon, active, badge }: { icon: React.ElementType; active: boolean; badge?: number }) {
  return (
    <span className={cn("relative flex h-7 w-12 items-center justify-center rounded-full transition-colors", active ? "bg-primary-soft text-primary" : "text-gray-500")}>
      <Icon className="size-[20px]" strokeWidth={active ? 2.2 : 1.9} aria-hidden="true" />
      {badge ? <CountBadge n={badge} className="!-top-1 !right-0.5" /> : null}
    </span>
  );
}

function MobileNav() {
  const pathname = usePathname();
  const { total } = useUnread();
  const [open, setOpen] = React.useState(false);
  const reduce = useReducedMotion();
  const menuActive = MENU_PAGES.some((i) => isActive(pathname, i.href));

  // Fecha a gaveta ao trocar de página e com Esc; trava a rolagem do fundo enquanto aberta.
  React.useEffect(() => setOpen(false), [pathname]);
  React.useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open]);

  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 px-[calc(0.75rem+env(safe-area-inset-left))] pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden"
        aria-label="Navegação principal"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1 rounded-[24px] border border-border bg-card/95 p-1.5 shadow-[0_10px_30px_-12px_rgb(16_24_20/0.3)] backdrop-blur">
          {MAIN_PAGES.map((it) => {
            const active = isActive(pathname, it.href);
            return (
              <Link key={it.href} href={it.href} aria-current={active ? "page" : undefined} className={cn(TAB, active ? "text-primary" : "text-gray-500")}>
                <TabIcon icon={it.icon} active={active} />
                <span className="max-w-full truncate">{it.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={total ? `Menu (${total} mensagens novas)` : "Menu"}
            className={cn(TAB, menuActive || open ? "text-primary" : "text-gray-500")}
          >
            <TabIcon icon={Menu} active={menuActive || open} badge={total} />
            <span>Menu</span>
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Todas as páginas">
            <motion.div
              className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.2 }}
              onClick={() => setOpen(false)}
            />
            <motion.div
              className="absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-[28px] bg-card shadow-[0_-12px_40px_-12px_rgb(16_24_20/0.35)]"
              initial={reduce ? { opacity: 0 } : { y: "100%" }}
              animate={reduce ? { opacity: 1 } : { y: 0 }}
              exit={reduce ? { opacity: 0 } : { y: "100%" }}
              transition={{ type: "tween", ease: [0.32, 0.72, 0, 1], duration: reduce ? 0 : 0.32 }}
            >
              <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-border" aria-hidden="true" />
              <div className="flex shrink-0 items-center justify-between px-5 pt-3 pb-2">
                <h2 className="text-[17px] font-bold tracking-tight">Todas as páginas</h2>
                <button type="button" onClick={() => setOpen(false)} className={cn(ROUND, "size-9")} aria-label="Fechar menu" autoFocus>
                  <X className="size-[18px]" strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              <ul className="grid grid-cols-2 gap-2 overflow-y-auto overscroll-contain px-4 pt-1 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                {MENU_PAGES.map((it) => {
                  const active = isActive(pathname, it.href);
                  const Icon = it.icon;
                  return (
                    <li key={it.href} className="min-w-0">
                      <Link
                        href={it.href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "relative flex min-h-[64px] items-center gap-3 rounded-2xl border px-3 py-2.5 text-[13.5px] leading-tight font-semibold transition-colors [touch-action:manipulation] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                          active ? "border-primary bg-primary-soft text-primary" : "border-border bg-card text-foreground active:bg-muted",
                        )}
                      >
                        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", active ? "bg-primary text-white" : "bg-muted text-foreground/70")}>
                          <Icon className="size-[18px]" strokeWidth={1.9} aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{it.label}</span>
                        {it.badge ? <CountBadge n={total} className="!top-2 !right-2" /> : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <UnreadProvider>
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <WaitingWatch />
      <Header />
      <div className="flex min-h-0 flex-1 gap-4 pt-5 pr-[calc(0.75rem+env(safe-area-inset-right))] pl-[calc(0.75rem+env(safe-area-inset-left))] sm:pr-[calc(1rem+env(safe-area-inset-right))] sm:pl-[calc(1rem+env(safe-area-inset-left))]">
        <Sidebar />
        <main className="scroll-thin min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-x-none pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-6">{children}</main>
      </div>
      <MobileNav />
    </div>
    </UnreadProvider>
  );
}

/** Cabeçalho das páginas antigas que ainda não ganharam o visual novo. */
export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[34px] font-semibold tracking-tight">{title}</h1>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
