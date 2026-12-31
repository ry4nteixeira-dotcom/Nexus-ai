import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "./client";

afterEach(() => vi.unstubAllGlobals());

describe("api", () => {
  it("prefixa /api/v1, envia JSON e devolve o corpo", async () => {
    const fetch = vi.fn(async () => Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetch);
    await expect(api("/auth/login", { method: "POST", json: { a: 1 } })).resolves.toEqual({
      ok: true,
    });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/v1/auth/login");
    expect(init.body).toBe('{"a":1}');
    expect(new Headers(init.headers).get("content-type")).toBe("application/json");
  });

  it("transforma o erro da API em ApiError com a mensagem do servidor", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({ error: { code: "EMAIL_TAKEN", message: "Já existe." } }, { status: 409 }),
    );
    const error = await api("/x").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: "EMAIL_TAKEN", status: 409, message: "Já existe." });
  });

  it("dá uma mensagem legível quando não há resposta ou o corpo não é JSON", async () => {
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("offline")));
    await expect(api("/x")).rejects.toMatchObject({ code: "NETWORK", status: 0 });
    vi.stubGlobal("fetch", async () => new Response("<html>", { status: 502 }));
    await expect(api("/x")).rejects.toMatchObject({ status: 502 });
  });

  it("aceita 204 sem corpo", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 204 }));
    await expect(api("/x", { method: "DELETE" })).resolves.toBeUndefined();
  });
});
