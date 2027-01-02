import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, LayoutDashboard, LogOut, MessagesSquare, Settings } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { NavLink, useLocation, useNavigationType } from "react-router";
import { api } from "../lib/api/client";
import type { Dashboard, User } from "../lib/api/types";
import { forgetAccount } from "../lib/known";
import { useTitle } from "../lib/useTitle";
import { Wordmark } from "./ui";

const LINKS = [
  { to: "/", label: "Início", icon: LayoutDashboard },
  { to: "/biblioteca", label: "Biblioteca", icon: FileText },
  { to: "/chat", label: "Perguntar", icon: MessagesSquare },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
];

/** Quantas perguntas ainda cabem hoje: aparece em qualquer tela. */
function Quota() {
  const { data } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api<Dashboard>("/dashboard"),
  });
  if (!data) return null;
  const { used, limit } = data.quota.questions;
  const left = Math.max(0, limit - used);
  return (
    <div className="cobalt rounded-xl bg-canvas p-4">
      <p className="text-sm text-muted">Perguntas hoje</p>
      <p className="display mt-1 text-4xl tabular-nums">
        {left} <span className="font-sans text-sm tracking-normal text-muted">de {limit} restantes</span>
      </p>
      <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface">
        <div
          className="h-full origin-left rounded-full bg-accent transition-transform duration-500 ease-out"
          style={{ transform: `scaleX(${limit ? left / limit : 0})` }}
        />
      </div>
    </div>
  );
}

export function Shell({ user, children }: { user: User; children: ReactNode }) {
  const client = useQueryClient();
  const { pathname } = useLocation();
  const section = pathname.split("/")[1];
  useTitle(
    pathname.startsWith("/biblioteca/")
      ? "Documento"
      : (LINKS.find((l) => l.to === `/${section}`)?.label ?? "Início"),
  );
  // seção nova começa do topo; ao voltar, o navegador recupera onde a pessoa estava
  const back = useNavigationType() === "POP";
  const shown = useRef(section);
  useLayoutEffect(() => {
    if (shown.current !== section && !back) window.scrollTo(0, 0);
    shown.current = section;
  }, [section, back]);
  const logout = useMutation({
    mutationFn: () => api("/auth/logout", { method: "POST" }),
    onSettled: () => {
      client.clear();
      forgetAccount();
      window.location.assign("/entrar");
    },
  });
  const leave = (
    <button
      type="button"
      onClick={() => logout.mutate()}
      className="flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3 text-sm text-muted transition-colors hover:text-ink"
    >
      <LogOut size={17} aria-hidden />
      <span className="lg:sr-only">Sair</span>
    </button>
  );

  return (
    <div className="min-h-dvh lg:pl-72">
      <a
        href="#content"
        className="sr-only z-40 rounded-lg bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Pular para o conteúdo
      </a>

      <aside className="card fixed inset-y-4 left-4 z-20 hidden w-64 flex-col overflow-y-auto rounded-2xl p-3 lg:flex">
        <div className="px-3 pt-4 pb-9">
          <Wordmark />
        </div>
        <nav aria-label="Principal">
          <ul className="space-y-1">
            {LINKS.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === "/"}
                  className={({ isActive }) =>
                    `flex min-h-12 items-center gap-3 rounded-full px-4 text-sm font-semibold transition-[color,background-color,scale] duration-150 active:scale-[0.98] ${
                      isActive
                        ? "bg-night text-white"
                        : "text-muted hover:bg-sunken hover:text-ink"
                    }`
                  }
                >
                  <Icon size={18} aria-hidden />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-auto space-y-3 pt-4">
          <Quota />
          <div className="flex items-center gap-3 pb-1 pl-2">
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-items-center rounded-full bg-tint text-sm font-bold text-accent"
            >
              {user.name.trim().charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p title={user.name} className="truncate text-sm font-semibold">{user.name}</p>
              <p title={user.email} className="truncate text-xs text-muted">{user.email}</p>
            </div>
            {leave}
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex h-16 items-center justify-between bg-canvas/85 px-4 backdrop-blur-xl lg:hidden [@media(prefers-reduced-transparency:reduce)]:bg-canvas">
        <Wordmark />
        {leave}
      </header>

      <main
        id="content"
        className="mx-auto max-w-6xl min-w-0 px-4 pt-3 pb-32 md:px-8 lg:pt-10 lg:pb-8"
      >
        {/* por seção: abrir uma conversa dentro de Perguntar não repete a chegada */}
        <div key={section} className="rise-fast">
          {children}
        </div>
      </main>

      <nav
        aria-label="Principal"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-10 bg-linear-to-t from-canvas from-55% to-transparent px-3 pt-8 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        <ul className="night pointer-events-auto mx-auto grid h-16 max-w-lg grid-cols-4 rounded-full bg-canvas p-1.5 shadow-float">
          {LINKS.map(({ to, label, icon: Icon }) => (
            <li key={to} className="min-w-0">
              <NavLink
                to={to}
                end={to === "/"}
                className={({ isActive }) =>
                  `flex h-full flex-col items-center justify-center gap-0.5 rounded-full text-[0.6875rem] max-[359px]:text-[0.625rem] max-[359px]:tracking-tighter transition-[color,background-color,scale] duration-150 active:scale-95 ${
                    isActive ? "bg-cobalt font-bold text-white" : "font-medium text-muted"
                  }`
                }
              >
                <Icon size={20} aria-hidden />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
