import { describe, expect, it, vi } from "vitest";
import { checkHealth, waitForBackend } from "./health";

const reply = (body: string, status = 200) => async () => new Response(body, { status });

describe("checkHealth", () => {
  it("é verdadeiro para 200 com status ok", async () => {
    expect(await checkHealth(reply('{"status":"ok"}'))).toBe(true);
  });

  it.each([
    ["502", reply("", 502)],
    ["503", reply('{"error":{}}', 503)],
    ["HTML da SPA com 200", reply("<!doctype html><html></html>")],
    ["JSON inesperado", reply("null")],
    ["falha de rede", async () => Promise.reject(new TypeError("offline"))],
  ])("é falso para %s", async (_name, fetchFn) => {
    expect(await checkHealth(fetchFn)).toBe(false);
  });

  it("consulta o caminho da API com limite de tempo", async () => {
    const fetchFn = vi.fn(reply('{"status":"ok"}'));
    await checkHealth(fetchFn);
    expect(fetchFn).toHaveBeenCalledWith("/api/v1/health", { signal: expect.any(AbortSignal) });
  });
});

describe("waitForBackend", () => {
  it("tenta até o servidor responder", async () => {
    const check = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(false).mockResolvedValue(true);
    expect(await waitForBackend({ check, delayMs: 0, maxAttempts: 5 })).toBe(true);
    expect(check).toHaveBeenCalledTimes(3);
  });

  it("desiste após o número máximo de tentativas", async () => {
    const check = vi.fn().mockResolvedValue(false);
    expect(await waitForBackend({ check, delayMs: 0, maxAttempts: 3 })).toBe(false);
    expect(check).toHaveBeenCalledTimes(3);
  });
});
