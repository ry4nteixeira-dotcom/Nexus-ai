// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthPage } from "../features/auth/AuthPage";
import { ChatPage } from "../features/chat/ChatPage";
import { DocumentPage } from "../features/library/DocumentPage";
import { fakeApi, renderAt } from "../test/render";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const WAITING = "Procurando nos seus documentos…";
const unavailable = () =>
  Response.json({ error: { code: "X", message: "A IA está indisponível." } }, { status: 503 });

const table = fakeApi({
  "GET /api/v1/documents": () =>
    Response.json({ items: [{ id: "d", filename: "a.pdf", status: "ready" }], total: 1 }),
  "GET /api/v1/conversations": () => Response.json({ items: [], total: 0 }),
  "GET /api/v1/conversations/a": () => Response.json({ id: "a", messages: [] }),
  "GET /api/v1/conversations/b": () => Response.json({ id: "b", messages: [] }),
  "GET /api/v1/conversations/novo": () => Response.json({ id: "novo", messages: [] }),
});

/** A pergunta fica sem resposta até o teste chamar o que volta daqui. */
function holdAnswer() {
  const held = { answer: (() => {}) as (response: Response) => void };
  vi.stubGlobal("fetch", (input: string, init?: RequestInit) => {
    if (init?.method !== "POST") return table(input, init);
    if (input.endsWith("/conversations")) return Promise.resolve(Response.json({ id: "novo" }));
    return new Promise<Response>((resolve) => (held.answer = resolve));
  });
  return held;
}

const Where = () => <p data-testid="where">{useLocation().pathname}</p>;

function renderChat(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Link to="/chat">nova</Link>
        <Link to="/chat/b">outra conversa</Link>
        <Link to="/biblioteca">sair da tela</Link>
        <Where />
        <Routes>
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/chat/:id" element={<ChatPage />} />
          <Route path="/biblioteca" element={<p>biblioteca</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function ask(question: string) {
  const box = await screen.findByLabelText("Sua pergunta");
  fireEvent.change(box, { target: { value: question } });
  fireEvent.click(screen.getByRole("button", { name: "Perguntar" }));
}

const where = () => screen.getByTestId("where").textContent;
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

describe("pergunta em andamento", () => {
  it("não aparece na conversa para a qual a pessoa foi", async () => {
    holdAnswer();
    renderChat("/chat/a");
    await ask("qual o prazo?");
    await screen.findByText(WAITING);
    fireEvent.click(screen.getByText("outra conversa"));
    await waitFor(() => expect(screen.queryByText(WAITING)).toBeNull());
  });

  it("o erro não aparece em outra conversa", async () => {
    const held = holdAnswer();
    renderChat("/chat/a");
    await ask("qual o prazo?");
    await screen.findByText(WAITING);
    fireEvent.click(screen.getByText("outra conversa"));
    held.answer(unavailable());
    await settle();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a resposta não puxa de volta quem foi para outra tela", async () => {
    const held = holdAnswer();
    renderChat("/chat");
    await ask("qual o prazo?");
    await screen.findByText(WAITING);
    fireEvent.click(screen.getByText("sair da tela"));
    held.answer(Response.json({}));
    await settle();
    expect(where()).toBe("/biblioteca");
  });

  it("quem começou outra conversa nova não é puxado para a anterior", async () => {
    const held = holdAnswer();
    renderChat("/chat/a");
    await ask("qual o prazo?");
    await screen.findByText(WAITING);
    fireEvent.click(screen.getByText("nova"));
    held.answer(Response.json({}));
    await settle();
    expect(where()).toBe("/chat");
  });

  it("quem ficou na tela vai para a conversa criada", async () => {
    const held = holdAnswer();
    renderChat("/chat");
    await ask("qual o prazo?");
    await screen.findByText(WAITING);
    held.answer(Response.json({}));
    await waitFor(() => expect(where()).toBe("/chat/novo"));
  });
});

describe("outros avisos", () => {
  it("mostra quando excluir a conversa falha", async () => {
    vi.stubGlobal("fetch", (input: string, init?: RequestInit) =>
      init?.method === "DELETE" ? Promise.resolve(unavailable()) : table(input, init),
    );
    renderChat("/chat/a");
    fireEvent.click(await screen.findByRole("button", { name: "Excluir conversa" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Excluir conversa" }));
    expect((await screen.findByRole("alert")).textContent).toBe("A IA está indisponível.");
  });

  it("na demonstração não oferece tentar de novo um documento que falhou", async () => {
    vi.stubGlobal(
      "fetch",
      fakeApi({
        "GET /api/v1/documents/d": () =>
          Response.json({
            id: "d", filename: "a.pdf", status: "failed", error_code: "PROCESSING_FAILED",
            page_count: 1, size_bytes: 1, created_at: "2026-01-01T00:00:00Z",
          }),
      }),
    );
    const demo = { id: "u", name: "Demo", email: "d@e.com", is_demo: true };
    renderAt("/biblioteca/d", "/biblioteca/:id", <DocumentPage user={demo} />);
    await screen.findByRole("button", { name: "Abrir o PDF" });
    expect(screen.queryByRole("button", { name: "Tentar novamente" })).toBeNull();
  });

  it("o erro de entrada não acompanha até o cadastro", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(unavailable()));
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/entrar"]}>
          <Routes>
            <Route path="/entrar" element={<AuthPage mode="login" />} />
            <Route path="/cadastro" element={<AuthPage mode="register" />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "m@e.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("link", { name: "Criar conta" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect((screen.getByLabelText("E-mail") as HTMLInputElement).value).toBe("m@e.com");
  });
});
