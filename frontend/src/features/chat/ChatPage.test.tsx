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

  it("abre a conversa com a última pergunta à vista", async () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function () {
      scrolled.push(this.textContent ?? "");
    };
    const question = (id: string, content: string) => ({ id, role: "user", content, sources: [] });
    vi.stubGlobal(
      "fetch",
      fakeApi({
        "GET /api/v1/documents": documents("ready"),
        "GET /api/v1/conversations": list,
        "GET /api/v1/conversations/c1": () =>
          Response.json({ id: "c1", messages: [question("1", "antiga"), question("2", "recente")] }),
      }),
    );
    renderAt("/chat/c1", "/chat/:id", <ChatPage />);
    await screen.findByRole("heading", { name: "recente" });
    expect(scrolled).toEqual(["recente"]);
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });
});
