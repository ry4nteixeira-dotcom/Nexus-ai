// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeApi } from "../test/render";
import { App } from "./App";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("App", () => {
  it("depois de criar a conta, sai do formulário e mostra o início", async () => {
    vi.stubGlobal(
      "fetch",
      fakeApi({
        "GET /api/v1/health": () => Response.json({ status: "ok" }),
        "GET /api/v1/auth/me": () => Response.json({}, { status: 401 }),
        "POST /api/v1/auth/register": () =>
          Response.json({ id: "u", name: "Marina", email: "m@e.com", is_demo: false }),
        "GET /api/v1/dashboard": () =>
          Response.json({
            documents: { total: 0, ready: 0, failed: 0, pending: 0 },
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
  });
});
