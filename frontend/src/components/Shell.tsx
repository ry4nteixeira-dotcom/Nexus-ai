import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileText, LayoutDashboard, LogOut, MessagesSquare, Settings } from "lucide-react";
import type { ReactNode } from "react";
import { NavLink } from "react-router";
import { api } from "../lib/api/client";

const LINKS = [
  { to: "/", label: "Início", icon: LayoutDashboard },
  { to: "/biblioteca", label: "Biblioteca", icon: FileText },
  { to: "/chat", label: "Perguntar", icon: MessagesSquare },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
];

const item =
  "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm whitespace-nowrap focus-visible:outline-2 focus-visible:outline-lavender";

export function Shell({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const logout = useMutation({
    mutationFn: () => api("/auth/logout", { method: "POST" }),
    onSettled: () => {
      client.clear();
      window.location.assign("/entrar");
    },
  });

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <a
        href="#content"
        className="sr-only z-30 rounded bg-surface px-3 py-2 focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Pular para o conteúdo
      </a>
      <header className="bg-navy px-3 py-4 text-surface md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:py-8">
        <p className="px-3 font-display text-2xl">NEXUS AI</p>
        <p className="hidden px-3 text-sm text-lavender md:block">Knowledge, connected.</p>
        <nav aria-label="Principal" className="mt-3 md:mt-8 md:flex md:flex-1 md:flex-col">
          <ul className="flex flex-wrap gap-1 md:flex-col md:flex-nowrap">
            {LINKS.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === "/"}
                  className={({ isActive }) =>
                    `${item} ${isActive ? "bg-lavender font-semibold text-navy" : "hover:bg-surface/10"}`
                  }
                >
                  <Icon size={18} aria-hidden className="hidden sm:block" />
                  {label}
                </NavLink>
              </li>
            ))}
            <li className="md:mt-auto">
              <button
                type="button"
                onClick={() => logout.mutate()}
                className={`${item} w-full hover:bg-surface/10`}
              >
                <LogOut size={18} aria-hidden className="hidden sm:block" />
                Sair
              </button>
            </li>
          </ul>
        </nav>
      </header>
      <main id="content" className="min-w-0 px-5 py-8 md:px-12 md:py-12">
        {children}
      </main>
    </div>
  );
}
