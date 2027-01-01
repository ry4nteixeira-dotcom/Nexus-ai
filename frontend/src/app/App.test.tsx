// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeApi } from "../test/render";
import { App } from "./App";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("App", () => {
  it("quem chega pela primeira vez vê a apresentação e experimenta o exemplo", async () => {
    vi.stubGlobal("fetch", fakeApi({
      "GET /api/v1/health": () => Response.json({ status: "ok" }),
      "GET /api/v1/auth/me": () => Response.json({}, { status: 401 }),
    }));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/"]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await screen.findByRole("heading", { level: 1 }, { timeout: 5000 });
    fireEvent.click(screen.getByRole("button", { name: "Posso rescindir antes do prazo?" }));
    expect(screen.getByText(/Não encontrei evidências/)).toBeTruthy();
    expect(document.querySelector("mark")).toBeNull();
  });

  it("quem já está logado, mas sem o marcador deste navegador, vai para o início", async () => {
    vi.stubGlobal(
      "fetch",
      fakeApi({
        "GET /api/v1/health": () => Response.json({ status: "ok" }),
        "GET /api/v1/auth/me": () => Response.json({ id: "u", name: "Marina", email: "m@e.com", is_demo: false }),
        "GET /api/v1/documents": () => Response.json({ items: [], total: 0 }),
        "GET /api/v1/dashboard": () =>
          Response.json({
            documents: { total: 0, ready: 0, failed: 0, pending: 0 },
            pages: 0,
            answers: { with_source: 0, refused: 0 },
            usage: [],
            quota: { questions: { used: 0, limit: 20 }, uploads: { used: 0, limit: 5 } },
            recent_conversations: [],
            recent_activity: [],
          }),
      }),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/"]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("heading", { name: "Olá, Marina" }, { timeout: 5000 })).toBeTruthy();
  });

  it("depois de criar a conta, sai do formulário e mostra o início", async () => {
    vi.stubGlobal(
      "fetch",
      fakeApi({
        "GET /api/v1/health": () => Response.json({ status: "ok" }),
        "GET /api/v1/auth/me": () => Response.json({}, { status: 401 }),
        "POST /api/v1/auth/register": () =>
          Response.json({ id: "u", name: "Marina", email: "m@e.com", is_demo: false }),
        "GET /api/v1/documents": () => Response.json({ items: [], total: 0 }),
        "GET /api/v1/conversations": () => Response.json({ items: [], total: 0 }),
        "GET /api/v1/dashboard": () =>
          Response.json({
            documents: { total: 0, ready: 0, failed: 0, pending: 0 },
            pages: 0,
            answers: { with_source: 0, refused: 0 },
            usage: [{ day: "2026-12-31", questions: 0, uploads: 0 }],
            quota: { questions: { used: 0, limit: 20 }, uploads: { used: 0, limit: 5 } },
            recent_conversations: [],
            recent_activity: [],
          }),
      }),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/cadastro"]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const set = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    await screen.findByRole("heading", { name: "Criar conta" });
    set("Nome", "Marina");
    set("E-mail", "m@e.com");
    set("Senha", "frase-longa-123");
    fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    expect(await screen.findByRole("heading", { name: "Olá, Marina" })).toBeTruthy();
    expect(document.title).toBe("Início · Nexus AI");
  });

  it("quando não consegue saber quem é, mostra o erro e tenta de novo", async () => {
    localStorage.setItem("nexus:conta", "1");
    let asked = 0;
    vi.stubGlobal(
      "fetch",
      fakeApi({
        "GET /api/v1/health": () => Response.json({ status: "ok" }),
        "GET /api/v1/auth/me": () => {
          asked += 1;
          return asked === 1
            ? Response.json({ error: { code: "X", message: "Banco fora." } }, { status: 503 })
            : Response.json({}, { status: 401 });
        },
      }),
    );
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={["/"]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByRole("heading", { name: "Entrar" })).toBeTruthy();
  });

  it("com o servidor dormindo, o formulário aparece na hora e o envio espera ele acordar", async () => {
    let wake = (_: Response) => {};
    const health = new Promise<Response>((resolve) => (wake = resolve));
    const login = vi.fn(() => Response.json({ error: { code: "X", message: "Senha incorreta." } }, { status: 401 }));
    vi.stubGlobal(
      "fetch",
      fakeApi({
        "GET /api/v1/health": () => health,
        "GET /api/v1/auth/me": () => Response.json({}, { status: 401 }),
        "POST /api/v1/auth/login": login,
      }),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/entrar"]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "m@e.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "frase-longa-123" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByRole("button", { name: "Conectando ao servidor…" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toMatch(/estava dormindo/);
    expect(login).not.toHaveBeenCalled();

    wake(Response.json({ status: "ok" }));
    expect(await screen.findByText("Senha incorreta.")).toBeTruthy();
    expect(login).toHaveBeenCalledTimes(1);
    expect((screen.getByLabelText("E-mail") as HTMLInputElement).value).toBe("m@e.com");
  });
});
