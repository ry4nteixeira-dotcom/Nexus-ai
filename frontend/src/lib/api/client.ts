export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

type Options = { method?: string; json?: unknown; form?: FormData };

export async function api<T = void>(path: string, options: Options = {}): Promise<T> {
  const { method = "GET", json, form } = options;
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      body: form ?? (json === undefined ? undefined : JSON.stringify(json)),
      headers: json === undefined ? undefined : { "content-type": "application/json" },
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Sem conexão. Verifique a internet e tente de novo.");
  }
  if (response.status === 204) return undefined as T;
  if (response.status === 202) {
    const accepted: unknown = await response.json().catch(() => undefined);
    return accepted as T; // exclusão que ainda vai terminar responde sem corpo
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    const error = (body as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(
      response.status,
      error?.code ?? "UNEXPECTED",
      error?.message ?? "Algo deu errado. Tente de novo em instantes.",
    );
  }
  return body as T;
}

export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Algo deu errado.";
