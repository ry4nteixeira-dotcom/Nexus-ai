import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileText, LayoutDashboard, LogOut, MessagesSquare, Settings } from "lucide-react";
import type { ReactNode } from "react";
import { NavLink, useLocation } from "react-router";
import { api } from "../lib/api/client";
import type { User } from "../lib/api/types";
import { useTitle } from "../lib/useTitle";
import { Wordmark } from "./ui";

const LINKS = [
  { to: "/", label: "Início", icon: LayoutDashboard },
  { to: "/biblioteca", label: "Biblioteca", icon: FileText },
  { to: "/chat", label: "Perguntar", icon: MessagesSquare },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
];

const item =
  "flex min-h-11 items-center gap-3 rounded-sm text-sm whitespace-nowrap transition-colors duration-150";

function title(path: string) {
  if (path.startsWith("/biblioteca/")) return "Documento";
  return LINKS.findLast((l) => path === l.to || path.startsWith(`${l.to}/`))?.label ?? "Início";
}

export function Shell({ user, children }: { user: User; children: ReactNode }) {
  const client = useQueryClient();
  useTitle(title(useLocation().pathname));
  const logout = useMutation({
    mutationFn: () => api("/auth/logout", { method: "POST" }),
    onSettled: () => {
      client.clear();
      window.location.assign("/entrar");
    },
  });

  return (
    <div className="min-h-dvh md:pl-18 lg:pl-60">
      <a
        href="#content"
        className="sr-only z-40 bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Pular para o conteúdo
      </a>
      {/* no celular é um cabeçalho e uma barra inferior; a partir de 768, a coluna marinho */}
      <header className="on-side flex items-center justify-between bg-side px-4 py-2 text-side-ink md:fixed md:inset-y-0 md:left-0 md:z-10 md:w-18 md:flex-col md:items-stretch md:justify-start md:gap-6 md:px-3 md:py-6 lg:w-60">
        <div className="md:text-center lg:px-3 lg:text-left">
          <Wordmark tone="text-side-muted" className="text-xl md:hidden lg:block" />
          <p aria-hidden className="hidden text-xl font-semibold md:block lg:hidden">
            N
          </p>
        </div>
        <nav
          aria-label="Principal"
          className="fixed inset-x-0 bottom-0 z-10 bg-side px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] md:static md:p-0"
        >
          <ul className="grid grid-cols-4 md:grid-cols-1 md:gap-1">
            {LINKS.map(({ to, label, icon: Icon }) => (
              <li key={to} className="min-w-0">
                <NavLink
                  to={to}
                  end={to === "/"}
                  title={label}
                  className={({ isActive }) =>
                    `${item} justify-center px-0 max-md:flex-col max-md:gap-0.5 max-md:py-1 max-md:text-xs lg:justify-start lg:px-3 ${
                      isActive
                        ? "bg-active font-semibold text-side"
                        : "text-side-muted hover:bg-white/10 hover:text-side-ink"
                    }`
                  }
                >
                  <Icon size={18} aria-hidden />
                  <span className="md:sr-only lg:not-sr-only">{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="md:mt-auto">
          <div className="hidden min-w-0 px-3 pb-2 lg:block">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-side-muted">{user.email}</p>
          </div>
          <button
            type="button"
            title="Sair"
            onClick={() => logout.mutate()}
            className={`${item} w-full cursor-pointer justify-center px-3 text-side-muted hover:bg-white/10 hover:text-side-ink lg:justify-start`}
          >
            <LogOut size={18} aria-hidden />
            <span className="md:sr-only lg:not-sr-only">Sair</span>
          </button>
        </div>
      </header>

      <main id="content" className="mx-auto max-w-6xl min-w-0 px-4 py-6 max-md:pb-24 md:p-8">
        {children}
      </main>
    </div>
  );
}
