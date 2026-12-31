// @vitest-environment jsdom
import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatPage } from "../features/chat/ChatPage";
import { api } from "../lib/api/client";
import { rememberAccount } from "../lib/known";
import { fakeApi, renderAt } from "../test/render";
import { App } from "./App";
import { createQueryClient } from "./queryClient";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("achados da revisão", () => {
  it("202 sem corpo é sucesso", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response(null, { status: 202 })));
    await expect(api("/documents/x", { method: "DELETE" })).resolves.toBeUndefined();
  });

  it("sessão expirada leva de volta à tela de entrada", async () => {
    rememberAccount();
    vi.stubGlobal(
      "fetch",
      fakeApi({
        "GET /api/v1/health": () => Response.json({ status: "ok" }),
        "GET /api/v1/auth/me": () =>
          Response.json({ id: "u", name: "Marina", email: "m@e.com", is_demo: false }),
        "GET /api/v1/dashboard": () =>
          Response.json({ error: { code: "UNAUTHENTICATED", message: "x" } }, { status: 401 }),
      }),
    );
    render(
      <QueryClientProvider client={createQueryClient()}>
        <MemoryRouter initialEntries={["/"]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("heading", { name: "Entrar" })).toBeTruthy();
  });

  it("não apaga a próxima pergunta digitada durante a espera", async () => {
    let answer: (response: Response) => void = () => {};
    const table = fakeApi({
      "GET /api/v1/documents": () =>
        Response.json({ items: [{ id: "d", filename: "a.pdf", status: "ready" }], total: 1 }),
      "GET /api/v1/conversations": () => Response.json({ items: [], total: 0 }),
      "GET /api/v1/conversations/c": () => Response.json({ id: "c", messages: [] }),
    });
    vi.stubGlobal("fetch", (input: string, init?: RequestInit) =>
      init?.method === "POST"
        ? new Promise<Response>((resolve) => (answer = resolve))
        : table(input, init),
    );
    renderAt("/chat/c", "/chat/:id", <ChatPage />);
    const box = (await screen.findByLabelText("Sua pergunta")) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "primeira" } });
    fireEvent.click(screen.getByRole("button", { name: "Perguntar" }));
    await screen.findByText("Procurando nos seus documentos…");
    fireEvent.change(box, { target: { value: "segunda" } });
    answer(Response.json({}));
    await waitFor(() => expect(screen.queryByText("Procurando nos seus documentos…")).toBeNull());
    expect(box.value).toBe("segunda");
  });
});
