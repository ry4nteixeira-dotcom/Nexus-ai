import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FileText,
  LayoutDashboard,
  LogOut,
  MessagesSquare,
  Plus,
  Search,
  Settings,
} from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { api } from "../lib/api/client";
import type { Conversation, Document, Page, User } from "../lib/api/types";
import { buttonClass, Logo } from "./ui";

const LINKS = [
  { to: "/", label: "Início", icon: LayoutDashboard },
  { to: "/biblioteca", label: "Biblioteca", icon: FileText },
  { to: "/chat", label: "Perguntar", icon: MessagesSquare },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
];

const item =
  "flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-lavender";
const DOTS = ["#4fd1c5", "#8b7bff", "#ff8a5b", "#6aa8ff"];

function Recent({ title, items }: { title: string; items: { id: string; to: string; label: string }[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-7 hidden md:block">
      <p className="px-3 text-xs text-surface/60">{title}</p>
      <ul className="mt-1">
        {items.map((entry, index) => (
          <li key={entry.id}>
            <Link to={entry.to} className={`${item} text-surface/85 hover:bg-navy-soft`}>
              <span
                aria-hidden
                className="size-2 shrink-0 rounded-full"
                style={{ background: DOTS[index % DOTS.length] }}
              />
              <span className="truncate">{entry.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Shell({ user, children }: { user: User; children: ReactNode }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const logout = useMutation({
    mutationFn: () => api("/auth/logout", { method: "POST" }),
    onSettled: () => {
      client.clear();
      window.location.assign("/entrar");
    },
  });
  const documents = useQuery({
    queryKey: ["documents", "sidebar"],
    queryFn: () => api<Page<Document>>("/documents?limit=4"),
  });
  const conversations = useQuery({
    queryKey: ["conversations", "sidebar"],
    queryFn: () => api<Page<Conversation>>("/conversations?limit=4"),
  });

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    navigate(q ? `/biblioteca?q=${encodeURIComponent(q)}` : "/biblioteca");
  }

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#content"
        className="sr-only z-30 rounded bg-surface px-3 py-2 focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Pular para o conteúdo
      </a>
      <header className="relative bg-navy px-3 py-4 text-surface md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:overflow-y-auto md:py-6">
        <div className="flex items-center gap-3 px-2">
          <Logo />
          <div>
            <p className="font-display text-xl leading-none">NEXUS AI</p>
            <p className="mt-1 text-xs text-surface/65">Knowledge, connected.</p>
          </div>
        </div>
        <nav aria-label="Principal" className="mt-4 md:mt-8">
          <ul className="grid grid-cols-4 gap-1 md:flex md:flex-col">
            {LINKS.map(({ to, label, icon: Icon }) => (
              <li key={to} className="min-w-0">
                <NavLink
                  to={to}
                  end={to === "/"}
                  className={({ isActive }) =>
                    `${item} min-h-11 max-md:flex-col max-md:justify-center max-md:gap-1 max-md:px-0 max-md:py-1.5 max-md:text-[0.7rem] ${isActive ? "bg-navy-soft font-semibold md:shadow-[inset_3px_0_0_#8b7bff]" : "text-surface/80 hover:bg-navy-soft"}`
                  }
                >
                  <Icon size={18} aria-hidden />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <Recent
          title="Documentos recentes"
          items={(documents.data?.items ?? []).map((d) => ({
            id: d.id,
            to: `/biblioteca/${d.id}`,
            label: d.filename,
          }))}
        />
        <Recent
          title="Conversas recentes"
          items={(conversations.data?.items ?? []).map((c) => ({
            id: c.id,
            to: `/chat/${c.id}`,
            label: c.title,
          }))}
        />
        <div className="flex items-center gap-3 border-surface/10 px-2 max-md:absolute max-md:top-4 max-md:right-2 md:mt-auto md:border-t md:pt-4">
          <span
            aria-hidden
            className="hidden size-9 shrink-0 place-items-center rounded-full bg-violet text-sm font-semibold md:grid"
          >
            {user.name.slice(0, 1).toUpperCase()}
          </span>
          <div className="hidden min-w-0 flex-1 md:block">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-surface/60">{user.email}</p>
          </div>
          <button type="button" onClick={() => logout.mutate()} className={`${item} hover:bg-navy-soft`}>
            <LogOut size={18} aria-hidden />
            <span className="md:sr-only">Sair</span>
          </button>
        </div>
      </header>

      <div className="min-w-0">
        <div className="hidden items-center justify-between gap-4 border-b border-line bg-surface px-10 py-3 md:flex">
          <form role="search" onSubmit={search} className="relative w-full max-w-sm">
            <Search size={16} aria-hidden className="absolute top-3.5 left-3 text-muted" />
            <input
              name="q"
              type="search"
              aria-label="Procurar um documento"
              placeholder="Procurar um documento"
              className="min-h-11 w-full rounded-lg border border-line bg-canvas pr-3 pl-9 text-sm focus-visible:outline-2 focus-visible:outline-violet"
            />
          </form>
          <Link to="/chat" className={buttonClass()}>
            <Plus size={18} aria-hidden /> Nova pergunta
          </Link>
        </div>
        <main id="content" className="min-w-0 px-4 py-7 md:px-10 md:py-9">
          {children}
        </main>
      </div>
    </div>
  );
}
