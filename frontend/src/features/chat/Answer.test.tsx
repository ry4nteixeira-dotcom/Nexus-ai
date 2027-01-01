// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Message } from "../../lib/api/types";
import { Answer } from "./Answer";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const message: Message = {
  id: "m1",
  role: "assistant",
  content: "Paga-se em 30 dias [1]. <img src=x onerror=alert(1)> [2][9]",
  answerable: true,
  created_at: "2026-12-31T00:00:00Z",
  sources: [
    {
      position: 1,
      deleted: false,
      document_id: "d1",
      document_name: "contrato.pdf",
      page_number: 4,
      excerpt: "em até 30 dias",
    },
    {
      position: 2,
      deleted: true,
      document_id: null,
      document_name: null,
      page_number: null,
      excerpt: null,
    },
  ],
};

const notes = () => screen.getByRole("complementary", { name: "Fontes" });

describe("Answer", () => {
  it("mostra documento, página e trecho ao lado da resposta", () => {
    render(<Answer message={message} onOpen={vi.fn()} />);
    expect(within(notes()).getByText("contrato.pdf")).toBeTruthy();
    expect(within(notes()).getByText("em até 30 dias")).toBeTruthy();
    expect(within(notes()).getByRole("button", { name: "Abrir na página 4" })).toBeTruthy();
    expect(within(notes()).getByText("Documento excluído")).toBeTruthy();
  });

  it("trata a resposta como texto e só transforma marcadores que têm fonte", () => {
    const { container } = render(<Answer message={message} onOpen={vi.fn()} />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText(/<img src=x/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Fonte 9" })).toBeNull();
    expect(screen.getByRole("button", { name: "Fonte 2" })).toBeTruthy();
  });

  it("destaca a nota do marcador focado e abre a fonte", () => {
    const onOpen = vi.fn();
    render(<Answer message={message} onOpen={onOpen} />);
    const note = within(notes()).getByText("contrato.pdf").closest("li")!;
    expect(note.getAttribute("data-active")).toBe("false");
    fireEvent.focus(screen.getByRole("button", { name: "Fonte 1" }));
    expect(note.getAttribute("data-active")).toBe("true");
    fireEvent.click(within(notes()).getByRole("button", { name: "Abrir na página 4" }));
    expect(onOpen).toHaveBeenCalledWith(message.sources[0]);
  });

  it("o painel prende o foco, fecha com Esc e devolve o foco ao marcador", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false })); // tela estreita
    render(<Answer message={message} onOpen={vi.fn()} />);
    const marker = screen.getByRole("button", { name: "Fonte 1" });
    marker.focus();
    fireEvent.click(marker);
    const sheet = screen.getByRole("dialog", { name: "Fonte 1" });
    const close = within(sheet).getByRole("button", { name: "Fechar" });
    close.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(sheet.contains(document.activeElement)).toBe(true);
    marker.focus(); // o foco escapou
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(marker);
  });

  it("em tela larga não abre painel, porque a nota já está ao lado", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    render(<Answer message={message} onOpen={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Fonte 1" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a recusa tem aparência própria", () => {
    const refusal = { ...message, answerable: false, sources: [], content: "Não encontrei." };
    render(<Answer message={refusal} onOpen={vi.fn()} />);
    expect(screen.getByText("Sem evidência nos documentos")).toBeTruthy();
    expect(screen.getByText("Não encontrei.")).toBeTruthy();
  });
});
