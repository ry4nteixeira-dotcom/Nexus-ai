import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  FileText,
  LayoutDashboard,
  LogOut,
  MessagesSquare,
  Settings,
} from "lucide-react";
import type { ReactNode } from "react";
import { NavLink } from "react-router";
import { api } from "../lib/api/client";
import type { User } from "../lib/api/types";
import { Wordmark } from "./ui";

const LINKS = [
  { to: "/", label: "Início", icon: LayoutDashboard },
  { to: "/biblioteca", label: "Biblioteca", icon: FileText },
  { to: "/chat", label: "Perguntar", icon: MessagesSquare },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
];

const item =
  "flex min-h-11 items-center gap-2 px-3 text-sm whitespace-nowrap transition-colors duration-150";

export function Shell({ user, children }: { user: User; children: ReactNode }) {
  const client = useQueryClient();
  const logout = useMutation({
    mutationFn: () => api("/auth/logout", { method: "POST" }),
    onSettled: () => {
      client.clear();
      window.location.assign("/entrar");
    },
  });

  return (
    <div className="min-h-dvh">
      <a
        href="#content"
        className="sr-only z-30 bg-surface px-3 py-2 focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Pular para o conteúdo
      </a>
      <header className="border-b border-ink">
        <div className="relative mx-auto max-w-7xl px-3 py-3 md:flex md:items-center md:gap-8 md:px-10">
        <div className="px-1 md:px-0">
          <Wordmark />
        </div>
        <nav aria-label="Principal" className="mt-3 md:mt-0">
          <ul className="grid grid-cols-[repeat(4,auto)] justify-between gap-1 md:flex">
            {LINKS.map(({ to, label, icon: Icon }) => (
              <li key={to} className="min-w-0">
                <NavLink
                  to={to}
                  end={to === "/"}
                  className={({ isActive }) =>
                    `${item} max-md:flex-col max-md:justify-center max-md:gap-1 max-md:px-0 max-md:py-1.5 max-md:text-xs ${
                      isActive
                        ? "font-semibold underline decoration-mark decoration-4 underline-offset-8"
                        : "text-muted hover:text-ink"
                    }`
                  }
                >
                  <Icon size={17} aria-hidden className="md:hidden" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-3 max-md:absolute max-md:top-2 max-md:right-2 md:ml-auto">
          <div className="hidden min-w-0 flex-1 px-3 md:block text-right">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <button type="button" onClick={() => logout.mutate()} className={`${item} text-muted hover:text-ink md:-mr-3`}>
            <LogOut size={17} aria-hidden />
            <span className="md:sr-only">Sair</span>
          </button>
        </div>
        </div>
      </header>

      <main id="content" className="mx-auto max-w-7xl min-w-0 px-4 pt-7 pb-6 md:px-10 md:pt-10">
        {children}
      </main>
    </div>
  );
}
