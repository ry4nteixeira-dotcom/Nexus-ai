export interface Env {
  BACKEND_URL: string;
  PROXY_SECRET: string;
  ASSETS: { fetch: (request: Request) => Promise<Response> };
}

type Fetch = (request: Request) => Promise<Response>;

export async function handleRequest(
  request: Request,
  env: Env,
  fetchFn: Fetch = (r) => fetch(r),
): Promise<Response> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);

  // O navegador não é confiável: estes cabeçalhos só podem vir daqui.
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.delete("x-client-ip");
  headers.set("x-proxy-secret", env.PROXY_SECRET);
  const clientIp = request.headers.get("cf-connecting-ip");
  if (clientIp) headers.set("x-client-ip", clientIp);

  try {
    return await fetchFn(
      new Request(new URL(url.pathname + url.search, env.BACKEND_URL), {
        method: request.method,
        headers,
        body: request.body,
        redirect: "manual",
        duplex: "half", // exigido para repassar o corpo em streaming
      } as RequestInit),
    );
  } catch (error) {
    // Sem cabeçalhos no log: eles carregam o segredo do proxy.
    console.error("falha ao repassar para o backend:", String(error));
    return Response.json(
      {
        error: {
          code: "BACKEND_UNAVAILABLE",
          message: "Servidor indisponível. Tente novamente em instantes.",
          request_id: crypto.randomUUID().slice(0, 12),
        },
      },
      { status: 503 },
    );
  }
}

export default {
  fetch: (request: Request, env: Env) => handleRequest(request, env),
};
