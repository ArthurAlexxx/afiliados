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
  CalendarClock,
  Users,
  MessagesSquare,
  Radio,
  BadgeDollarSign,
  Ticket,
  Images,
  MessageCircle,
  Settings,
  LogOut,
  Bell,
  Search,
  ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string; icon: React.ElementType; ready?: boolean };

const TABS: Item[] = [
  { href: "/", label: "Dashboard", icon: LayoutGrid, ready: true },
  { href: "/fotos", label: "Fotos", icon: Images, ready: true },
  { href: "/posts", label: "Posts", icon: ListOrdered },
  { href: "/grade", label: "Grade do dia", icon: CalendarClock },
  { href: "/grupos", label: "Grupos", icon: Users },
];

const SIDE: Item[][] = [
  [
    { href: "/", label: "Dashboard", icon: LayoutGrid, ready: true },
    { href: "/aovivo", label: "Ao vivo", icon: Radio },
    { href: "/precos", label: "Preços", icon: BadgeDollarSign },
    { href: "/cupons", label: "Cupons", icon: Ticket },
  ],
  [
    { href: "/fotos", label: "Fotos dos produtos", icon: Images, ready: true },
    { href: "/whatsapp", label: "WhatsApp", icon: MessageCircle },
    { href: "/mensagens", label: "Mensagens do dia", icon: MessagesSquare },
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
    <Link href={item.href} className={cls} aria-label={item.label} aria-current={active ? "page" : undefined}>
      <Icon className="size-[18px]" strokeWidth={1.9} />
      {tip}
    </Link>
  );
}

function Sidebar() {
  const pathname = usePathname();
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    window.location.href = "/login";
  }
  return (
    <aside className="relative z-30 hidden w-[60px] shrink-0 flex-col items-center gap-4 pb-6 lg:flex" aria-label="Navegação">
      {SIDE.map((group, i) => (
        <div key={i} className="flex flex-col items-center gap-1.5 rounded-full bg-card p-2.5 shadow-[0_1px_2px_rgb(16_24_20/0.04)]">
          {group.map((it) => (
            <SideButton key={it.href + it.label} item={it} pathname={pathname} />
          ))}
        </div>
      ))}
      <div className="mt-auto flex flex-col items-center gap-1.5 rounded-full bg-card p-2.5 shadow-[0_1px_2px_rgb(16_24_20/0.04)]">
        <SideButton item={{ href: "/configuracoes", label: "Configurações", icon: Settings }} pathname={pathname} />
        <button onClick={logout} className="group relative flex size-10 items-center justify-center rounded-full text-gray-500 hover:bg-muted hover:text-foreground" aria-label="Sair">
          <LogOut className="size-[18px]" strokeWidth={1.9} />
          <Soon label="Sair" />
        </button>
      </div>
    </aside>
  );
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span className="flex size-9 items-center justify-center rounded-full bg-primary text-[15px] font-extrabold text-white">2R</span>
      <span className="text-[19px] font-extrabold tracking-tight text-primary">2R Promos</span>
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

const ROUND = "flex size-10 items-center justify-center rounded-full border border-border bg-card text-foreground/80 transition-colors hover:bg-muted";

function Header() {
  const pathname = usePathname();
  const waiting = useWaiting();
  const [open, setOpen] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  return (
    <header className="drag-region mx-3 mt-3 flex h-[68px] shrink-0 items-center justify-between gap-4 rounded-[28px] bg-card px-4 sm:mx-4 sm:px-5">
      <div className="no-drag">
        <Logo />
      </div>

      <nav className="no-drag hidden items-center gap-1 rounded-full bg-muted p-1 md:flex" aria-label="Seções">
        {TABS.map((t) => {
          const active = isActive(pathname, t.href);
          const cls = cn(
            "rounded-full px-4 py-2 text-[13.5px] font-medium transition-colors",
            active ? "bg-card text-foreground shadow-[0_1px_3px_rgb(16_24_20/0.08)]" : "text-gray-600 hover:text-foreground",
            !t.ready && "cursor-default text-gray-400 hover:text-gray-400",
          );
          return t.ready ? (
            <Link key={t.href} href={t.href} className={cls} aria-current={active ? "page" : undefined}>
              {t.label}
            </Link>
          ) : (
            <span key={t.href} className={cls} title="Em breve" aria-disabled="true">
              {t.label}
            </span>
          );
        })}
      </nav>

      <div ref={box} className="no-drag flex items-center gap-2">
        <button className={cn(ROUND, "hidden sm:flex")} aria-label="Buscar" title="Busca: em breve">
          <Search className="size-[18px]" strokeWidth={1.9} />
        </button>
        <div className="relative">
          <button onClick={() => setOpen(!open)} className={cn(ROUND, "relative")} aria-label="Posts esperando foto">
            <Bell className="size-[18px]" strokeWidth={1.9} />
            {waiting.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex size-[18px] items-center justify-center rounded-full bg-accent text-[10px] font-bold text-accent-foreground ring-2 ring-card">
                {waiting.length}
              </span>
            )}
          </button>
          {open && (
            <div className="absolute top-full right-0 z-40 mt-2 w-72 rounded-2xl border bg-card p-2 shadow-lg">
              <div className="px-2 pt-1 pb-2 text-[11px] font-semibold text-muted-foreground uppercase">Esperando foto</div>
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
        <div className="ml-1 flex items-center gap-1.5">
          <span className="flex size-10 items-center justify-center rounded-full bg-primary-soft text-[15px] font-bold text-primary">A</span>
          <ChevronDown className="size-4 text-muted-foreground" />
        </div>
      </div>
    </header>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <WaitingWatch />
      <Header />
      <div className="flex min-h-0 flex-1 gap-4 px-3 pt-5 sm:px-4">
        <Sidebar />
        <main className="scroll-thin min-w-0 flex-1 overflow-y-auto pb-6">{children}</main>
      </div>
    </div>
  );
}
