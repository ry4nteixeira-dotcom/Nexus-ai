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
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="text-sm text-muted">Perguntas hoje</p>
      <p className="mt-1 text-xl font-bold tabular-nums">
        {left} <span className="text-sm text-muted">de {limit} restantes</span>
      </p>
      <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-line">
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
      className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-sm text-muted transition-colors hover:text-ink"
    >
      <LogOut size={17} aria-hidden />
      <span className="lg:sr-only">Sair</span>
    </button>
  );

  return (
    <div className="min-h-dvh lg:pl-64">
      <a
        href="#content"
        className="sr-only z-40 rounded-lg bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Pular para o conteúdo
      </a>

      <aside className="night fixed inset-y-0 left-0 z-20 hidden w-64 flex-col bg-canvas p-4 lg:flex">
        <div className="px-2 pt-3 pb-8">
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
                    `flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm transition-[color,background-color,scale] duration-150 active:scale-[0.98] ${
                      isActive
                        ? "bg-action font-semibold text-action-ink"
                        : "text-muted hover:bg-surface hover:text-ink"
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
        <div className="mt-auto space-y-3">
          <Quota />
          <div className="flex items-center gap-3 pl-2">
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-items-center rounded-full bg-tint text-sm font-bold"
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

      <header className="night sticky top-0 z-20 flex h-14 items-center justify-between bg-canvas px-4 lg:hidden">
        <Wordmark />
        {leave}
      </header>

      <main
        id="content"
        className="mx-auto max-w-6xl min-w-0 px-4 pt-6 pb-24 md:px-8 lg:pt-10 lg:pb-6"
      >
        {/* por seção: abrir uma conversa dentro de Perguntar não repete a chegada */}
        <div key={section} className="rise-fast">
          {children}
        </div>
      </main>

      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface/85 backdrop-blur-xl backdrop-saturate-150 lg:hidden [@media(prefers-reduced-transparency:reduce)]:bg-surface"
      >
        <ul className="mx-auto grid h-16 max-w-lg grid-cols-4">
          {LINKS.map(({ to, label, icon: Icon }) => (
            <li key={to} className="min-w-0">
              <NavLink
                to={to}
                end={to === "/"}
                className={({ isActive }) =>
                  `flex h-full flex-col items-center justify-center gap-1 text-xs max-[359px]:text-[0.6875rem] transition-[color,scale] duration-150 active:scale-95 ${
                    isActive ? "font-bold text-accent" : "text-muted"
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
