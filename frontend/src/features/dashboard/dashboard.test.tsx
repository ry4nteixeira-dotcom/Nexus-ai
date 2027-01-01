// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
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
    vi.stubGlobal("fetch", fakeApi({ "GET /api/v1/dashboard": () => Response.json(data) }));
    renderAt("/", "/", <DashboardPage user={user} />);
    const card = async (name: string) => within(await screen.findByRole("group", { name }));
    expect((await card("Documentos prontos")).getByText("3")).toBeTruthy();
    expect((await card("Páginas indexadas")).getByText("42")).toBeTruthy();
    expect((await card("Perguntas em 14 dias")).getByText("6")).toBeTruthy();
    expect((await card("Respostas com fonte")).getByText("75%")).toBeTruthy();
  });

  it("sem documentos, mostra os três primeiros passos", async () => {
    const empty = {
      ...data,
      documents: { total: 0, ready: 0, failed: 0, pending: 0 },
      pages: 0,
      answers: { with_source: 0, refused: 0 },
    };
    vi.stubGlobal("fetch", fakeApi({ "GET /api/v1/dashboard": () => Response.json(empty) }));
    renderAt("/", "/", <DashboardPage user={user} />);
    expect(await screen.findByRole("heading", { name: "Comece por aqui" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Enviar o primeiro PDF" })).toBeTruthy();
    // sem nenhuma resposta ainda, não há porcentagem a mostrar
    const card = within(screen.getByRole("group", { name: "Respostas com fonte" }));
    expect(card.queryByText("0%")).toBeNull();
    expect(card.getByText("Ainda sem respostas")).toBeTruthy();
  });
});

describe("o que pede atenção", () => {
  it("lista documento com falha e envios esgotados", async () => {
    const full = { ...data, quota: { ...data.quota, uploads: { used: 5, limit: 5 } } };
    vi.stubGlobal("fetch", fakeApi({ "GET /api/v1/dashboard": () => Response.json(full) }));
    renderAt("/", "/", <DashboardPage user={user} />);
    const attention = within(await screen.findByRole("region", { name: "Precisa de atenção" }));
    expect(attention.getByRole("link", { name: "1 documento falhou no processamento" })).toBeTruthy();
    expect(attention.getByText(/envios de hoje acabaram/)).toBeTruthy();
    expect(screen.getByText("Esgotada")).toBeTruthy();
  });
});

describe("SettingsPage", () => {
  it("na conta de demonstração o nome não pode ser alterado", () => {
    renderAt("/", "/", <SettingsPage user={{ ...user, is_demo: true }} />);
    expect((screen.getByLabelText("Nome") as HTMLInputElement).readOnly).toBe(true);
    expect(screen.queryByRole("button", { name: "Salvar nome" })).toBeNull();
  });
});
