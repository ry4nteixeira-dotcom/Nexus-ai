// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeApi, renderAt } from "../../test/render";
import { ChatPage } from "./ChatPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const documents = (status: string) => () =>
  Response.json({
    total: 1,
    items: [{ id: "d1", filename: "a.pdf", status, page_count: 1, size_bytes: 1 }],
  });
const conversation = () =>
  Response.json({ id: "c1", title: "Nova conversa", messages: [], updated_at: "" });
const list = () => Response.json({ total: 0, items: [] });

describe("ChatPage", () => {
  it("mantém a pergunta digitada quando o envio falha", async () => {
    vi.stubGlobal(
      "fetch",
      fakeApi({
        "GET /api/v1/documents": documents("ready"),
        "GET /api/v1/conversations": list,
        "GET /api/v1/conversations/c1": conversation,
        "POST /api/v1/conversations/c1/messages": () =>
          Response.json(
            { error: { code: "AI_UNAVAILABLE", message: "A IA está indisponível." } },
            { status: 503 },
          ),
      }),
    );
    renderAt("/chat/c1", "/chat/:id", <ChatPage />);
    const box = (await screen.findByLabelText("Sua pergunta")) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "Qual o prazo?" } });
    fireEvent.click(screen.getByRole("button", { name: "Perguntar" }));
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "A IA está indisponível.",
    );
    expect(box.value).toBe("Qual o prazo?");
  });

  it("sem documento pronto, explica e leva à biblioteca", async () => {
    vi.stubGlobal(
      "fetch",
      fakeApi({
        "GET /api/v1/documents": () => Response.json({ total: 0, items: [] }),
        "GET /api/v1/conversations": list,
      }),
    );
    renderAt("/chat", "/chat", <ChatPage />);
    expect(await screen.findByRole("link", { name: "Ir para a biblioteca" })).toBeTruthy();
    expect(screen.queryByLabelText("Sua pergunta")).toBeNull();
  });

  it("na conta de demonstração não oferece excluir a conversa", async () => {
    vi.stubGlobal(
      "fetch",
      fakeApi({
        "GET /api/v1/documents": documents("ready"),
        "GET /api/v1/conversations": list,
        "GET /api/v1/conversations/c1": conversation,
      }),
    );
    const demo = { id: "u", name: "Demo", email: "d@e.com", is_demo: true };
    renderAt("/chat/c1", "/chat/:id", <ChatPage user={demo} />);
    await screen.findByLabelText("Sua pergunta");
    expect(screen.queryByRole("button", { name: "Excluir conversa" })).toBeNull();
  });

  it("escolhe o documento pela folha e envia a pergunta só a ele", async () => {
    let body = "";
    const reply = fakeApi({
      "GET /api/v1/documents": documents("ready"),
      "GET /api/v1/conversations": list,
      "POST /api/v1/conversations": () => Response.json({ id: "c1" }),
      "POST /api/v1/conversations/c1/messages": () => new Promise<Response>(() => {}),
    });
    vi.stubGlobal("fetch", (input: string, init?: RequestInit) => {
      if (input.endsWith("/messages")) body = init!.body as string;
      return reply(input, init);
    });
    renderAt("/chat", "/chat", <ChatPage />);
    const sheet = await screen.findByRole("button", { name: "Escolher a.pdf" });
    fireEvent.click(sheet);
    expect(sheet.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Só a.pdf")).toBeTruthy();
    const box = screen.getByLabelText("Sua pergunta") as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "Qual o prazo?" } });
    fireEvent.keyDown(box, { key: "Enter" });
    // a pergunta vai para a conversa e o campo fica livre
    expect(await screen.findByText("Procurando nos seus documentos…")).toBeTruthy();
    expect(screen.getByText("Qual o prazo?").tagName).toBe("P");
    expect(box.value).toBe("");
    await vi.waitFor(() => expect(JSON.parse(body).document_ids).toEqual(["d1"]));
  });
});
