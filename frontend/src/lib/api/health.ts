type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export async function checkHealth(fetchFn: Fetch = fetch): Promise<boolean> {
  try {
    const response = await fetchFn("/api/v1/health", { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) return false;
    const body: unknown = await response.json();
    return (body as { status?: unknown } | null)?.status === "ok";
  } catch {
    return false;
  }
}

export async function waitForBackend(opts: {
  check: () => Promise<boolean>;
  delayMs: number;
  maxAttempts: number;
}): Promise<boolean> {
  for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
    if (await opts.check()) return true;
    if (attempt < opts.maxAttempts) await new Promise((r) => setTimeout(r, opts.delayMs));
  }
  return false;
}
