export interface Env {
  BACKEND_URL: string;
  PROXY_SECRET: string;
  ASSETS: { fetch: (request: Request) => Promise<Response> };
}

type Fetch = (request: Request) => Promise<Response>;

// O arquivo _headers só vale para os arquivos estáticos; a API precisa dos seus.
const API_HEADERS = {
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
};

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
    const upstream = await fetchFn(
      new Request(new URL(url.pathname + url.search, env.BACKEND_URL), {
        method: request.method,
        headers,
        body: request.body,
        redirect: "manual",
        duplex: "half", // exigido para repassar o corpo em streaming
      } as RequestInit),
    );
    const response = new Response(upstream.body, upstream);
    for (const [name, value] of Object.entries(API_HEADERS)) response.headers.set(name, value);
    return response;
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
      { status: 503, headers: API_HEADERS },
    );
  }
}

export default {
  fetch: (request: Request, env: Env) => handleRequest(request, env),
};
