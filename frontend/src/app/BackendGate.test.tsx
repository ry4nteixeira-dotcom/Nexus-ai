// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BackendGate } from "./BackendGate";

const ok = () => Promise.resolve(Response.json({ status: "ok" }));
const down = () => Promise.resolve(new Response("", { status: 503 }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const gate = () => render(<BackendGate>pronto</BackendGate>);
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("BackendGate", () => {
  it("mostra o conteúdo quando o servidor responde", async () => {
    vi.stubGlobal("fetch", ok);
    gate();
    await wait(0);
    expect(screen.queryByText("pronto")).not.toBeNull();
  });

  it("avisa que está acordando e desiste com opção de tentar de novo", async () => {
    vi.stubGlobal("fetch", down);
    gate();
    await wait(0);
    expect(screen.getByRole("status").textContent).toContain("Acordando");
    await wait(40 * 3000);
    expect(screen.getByRole("status").textContent).toContain("não respondeu");

    vi.stubGlobal("fetch", ok);
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    await wait(0);
    expect(screen.queryByText("pronto")).not.toBeNull();
  });
});
