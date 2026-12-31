// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "../../lib/api/types";
import { fakeApi, renderAt } from "../../test/render";
import { SettingsPage } from "../settings/SettingsPage";
import { AreaChart } from "./AreaChart";
import { DashboardPage } from "./DashboardPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const user = { id: "u", name: "Marina", email: "m@e.com", is_demo: false };
const usage = [
  { day: "2026-12-29", questions: 1, uploads: 0 },
  { day: "2026-12-30", questions: 0, uploads: 0 },
  { day: "2026-12-31", questions: 5, uploads: 1 },
];
const data: Dashboard = {
  documents: { total: 4, ready: 3, failed: 1, pending: 0 },
  pages: 42,
  answers: { with_source: 3, refused: 1 },
  usage,
  quota: { questions: { used: 5, limit: 20 }, uploads: { used: 1, limit: 5 } },
  recent_conversations: [],
  recent_activity: [],
};

const doc = (id: string, status: string, error_code: string | null = null) => ({
  id,
  filename: `${id}.pdf`,
  status,
  error_code,
  page_count: 1,
  size_bytes: 1,
});
const replies = (
  dashboard: Dashboard,
  items: object[] = [doc("contrato", "ready"), doc("digitalizado", "failed", "NO_EXTRACTABLE_TEXT")],
) => ({
  "GET /api/v1/dashboard": () => Response.json(dashboard),
  "GET /api/v1/documents": () => Response.json({ items, total: items.length }),
});

describe("AreaChart", () => {
  it("mostra o valor do dia escolhido pelo teclado e oferece os mesmos dados em tabela", () => {
    render();
    const chart = screen.getByRole("img", { name: /Perguntas por dia/ });
    fireEvent.focus(chart);
    expect(screen.getByRole("status").textContent).toBe("31/12: 5 perguntas");
    fireEvent.keyDown(chart, { key: "ArrowLeft" });
    fireEvent.keyDown(chart, { key: "ArrowLeft" });
    expect(screen.getByRole("status").textContent).toBe("29/12: 1 pergunta");
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(4);
  });

  function render() {
    renderAt("/", "/", <AreaChart days={usage} />);
  }
});

describe("DashboardPage", () => {
  it("mostra os números reais da conta nos cartões", async () => {
    vi.stubGlobal("fetch", fakeApi(replies(data)));
    renderAt("/", "/", <DashboardPage user={user} />);
    const card = async (name: string) => within(await screen.findByRole("group", { name }));
    expect((await card("Documentos prontos")).getByText("3")).toBeTruthy();
    expect((await card("Páginas indexadas")).getByText("42")).toBeTruthy();
    expect((await card("Perguntas em 14 dias")).getByText("6")).toBeTruthy();
    expect((await card("Respostas com fonte")).getByText("75%")).toBeTruthy();
  });

  it("abre com a pergunta e lista só o documento que pede atenção", async () => {
    vi.stubGlobal("fetch", fakeApi(replies(data)));
    renderAt("/", "/", <DashboardPage user={user} />);
    expect(await screen.findByLabelText("Sua pergunta")).toBeTruthy();
    const attention = within(await screen.findByRole("region", { name: "Pedem atenção" }));
    expect(attention.getByRole("link", { name: "digitalizado.pdf" })).toBeTruthy();
    expect(attention.queryByRole("link", { name: "contrato.pdf" })).toBeNull();
  });

  it("pergunta pelo início e leva à conversa criada", async () => {
    const post = vi.fn(() => Response.json({}));
    vi.stubGlobal(
      "fetch",
      fakeApi({
        ...replies(data),
        "POST /api/v1/conversations": () => Response.json({ id: "c9" }),
        "POST /api/v1/conversations/c9/messages": post,
        "GET /api/v1/conversations/c9": () => Response.json({ id: "c9", messages: [] }),
      }),
    );
    renderAt("/", "/", <DashboardPage user={user} />);
    fireEvent.change(await screen.findByLabelText("Sua pergunta"), { target: { value: "Prazo?" } });
    fireEvent.click(screen.getByRole("button", { name: "Perguntar" }));
    // sair da rota "/" esvazia a tela deste teste
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Olá, Marina" })).toBeNull());
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("sem documentos, mostra os três primeiros passos", async () => {
    const empty = {
      ...data,
      documents: { total: 0, ready: 0, failed: 0, pending: 0 },
      pages: 0,
      answers: { with_source: 0, refused: 0 },
    };
    vi.stubGlobal("fetch", fakeApi(replies(empty, [])));
    renderAt("/", "/", <DashboardPage user={user} />);
    expect(await screen.findByRole("heading", { name: "Comece por aqui" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Enviar o primeiro PDF" })).toBeTruthy();
    // sem nenhuma resposta ainda, não há porcentagem a mostrar
    const card = within(screen.getByRole("group", { name: "Respostas com fonte" }));
    expect(card.queryByText("0%")).toBeNull();
    expect(card.getByText("Ainda sem respostas")).toBeTruthy();
  });
});

describe("SettingsPage", () => {
  it("na conta de demonstração o nome não pode ser alterado", () => {
    renderAt("/", "/", <SettingsPage user={{ ...user, is_demo: true }} />);
    expect((screen.getByLabelText("Nome") as HTMLInputElement).readOnly).toBe(true);
    expect(screen.queryByRole("button", { name: "Salvar nome" })).toBeNull();
  });
});
