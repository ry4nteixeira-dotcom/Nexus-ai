import { describe, expect, it, vi } from "vitest";
import { handleRequest } from "./index";

const assets = vi.fn(async () => new Response("<!doctype html>"));
const env = {
  BACKEND_URL: "https://api.example.com/",
  PROXY_SECRET: "segredo-real",
  ASSETS: { fetch: assets },
};

async function forward(request: Request, upstream = new Response("ok")) {
  let sent!: Request;
  const response = await handleRequest(request, env, async (r: Request) => {
    sent = r;
    return upstream;
  });
  return { sent, response };
}

describe("proxy /api", () => {
  it("preserva método, caminho, query, corpo e Origin", async () => {
    const { sent } = await forward(
      new Request("https://app.example.com/api/v1/documents?limit=5", {
        method: "POST",
        headers: { Origin: "https://app.example.com" },
        body: "conteudo",
      }),
    );
    expect(sent.url).toBe("https://api.example.com/api/v1/documents?limit=5");
    expect(sent.method).toBe("POST");
    expect(sent.headers.get("Origin")).toBe("https://app.example.com");
    expect(await sent.text()).toBe("conteudo");
    expect(sent.redirect).toBe("manual");
  });

  it("sobrescreve cabeçalhos forjados pelo navegador", async () => {
    const { sent } = await forward(
      new Request("https://app.example.com/api/v1/x", {
        headers: {
          "X-Proxy-Secret": "forjado",
          "X-Client-IP": "1.1.1.1",
          "CF-Connecting-IP": "203.0.113.7",
        },
      }),
    );
    expect(sent.headers.get("X-Proxy-Secret")).toBe("segredo-real");
    expect(sent.headers.get("X-Client-IP")).toBe("203.0.113.7");
  });

  it("remove X-Client-IP forjado quando não há IP da Cloudflare", async () => {
    const { sent } = await forward(
      new Request("https://app.example.com/api/v1/x", { headers: { "X-Client-IP": "1.1.1.1" } }),
    );
    expect(sent.headers.get("X-Client-IP")).toBeNull();
  });

  it("repassa status e Set-Cookie", async () => {
    const upstream = new Response("{}", { status: 201, headers: { "Set-Cookie": "session=a" } });
    const { response } = await forward(new Request("https://app.example.com/api/v1/x"), upstream);
    expect(response.status).toBe(201);
    expect(response.headers.get("Set-Cookie")).toBe("session=a");
  });

  it("transforma falha de rede em 503 no formato da API", async () => {
    const response = await handleRequest(
      new Request("https://app.example.com/api/v1/x"),
      env,
      async () => Promise.reject(new TypeError("offline")),
    );
    expect(response.status).toBe(503);
    const body = (await response.json()) as { error: Record<string, string> };
    expect(body.error.code).toBe("BACKEND_UNAVAILABLE");
    expect(body.error.request_id).toBeTruthy();
  });

  it.each([
    ["ausente", ""],
    ["sem https://", "api.example.com"],
  ])("registra no log BACKEND_URL %s, sem vazar o segredo", async (_name, url) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await handleRequest(
      new Request("https://app.example.com/api/v1/x"),
      { ...env, BACKEND_URL: url },
      vi.fn(),
    );
    expect(response.status).toBe(503);
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0])).not.toContain("segredo-real");
    log.mockRestore();
  });

  it.each(["/", "/biblioteca", "/apix"])("entrega %s pelos arquivos estáticos", async (path) => {
    assets.mockClear();
    const upstream = vi.fn();
    await handleRequest(new Request(`https://app.example.com${path}`), env, upstream);
    expect(assets).toHaveBeenCalledTimes(1);
    expect(upstream).not.toHaveBeenCalled();
  });
});

describe("cabeçalhos das respostas da API", () => {
  it("protege a resposta repassada e não deixa guardar em cache", async () => {
    const env = {
      BACKEND_URL: "https://api.example",
      PROXY_SECRET: "s",
      ASSETS: { fetch: async () => new Response() },
    };
    const response = await handleRequest(
      new Request("https://app.example/api/v1/auth/me"),
      env,
      async () => new Response("{}", { status: 200, headers: { "set-cookie": "a=1" } }),
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("strict-transport-security")).toContain("max-age=");
    expect(response.headers.get("set-cookie")).toBe("a=1");
  });
});
