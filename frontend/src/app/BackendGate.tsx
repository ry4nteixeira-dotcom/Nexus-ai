import { useEffect, useState, type ReactNode } from "react";
import { checkHealth, waitForBackend } from "../lib/api/health";

type State = "connecting" | "waking" | "ready" | "unreachable";

type Props = { children: ReactNode; wrap?: (status: ReactNode) => ReactNode };

export function BackendGate({ children, wrap = (status) => status }: Props) {
  const [state, setState] = useState<State>("connecting");
  const [round, setRound] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState("connecting");
    // Um servidor acordado responde logo; o aviso só aparece se demorar ou falhar.
    const slow = setTimeout(() => !cancelled && setState("waking"), 2000);
    const check = async () => {
      if (cancelled) return true;
      const ok = await checkHealth();
      if (!ok && !cancelled) setState("waking");
      return ok;
    };
    void waitForBackend({ check, delayMs: 3000, maxAttempts: 40 }).then((ok) => {
      clearTimeout(slow);
      if (!cancelled) setState(ok ? "ready" : "unreachable");
    });
    return () => {
      cancelled = true;
      clearTimeout(slow);
    };
  }, [round]);

  if (state === "ready") return children;

  return wrap(
    <div role="status" className="max-w-md">
      {state === "connecting" && <p>Conectando ao servidor…</p>}
      {state === "waking" && (
        <p>Acordando o servidor gratuito, isso leva cerca de 1 minuto.</p>
      )}
      {state === "unreachable" && (
        <>
          <p>O servidor não respondeu. Tente novamente em instantes.</p>
          <button
            type="button"
            onClick={() => setRound((n) => n + 1)}
            className="mt-4 rounded-md bg-violet px-4 py-2 text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet"
          >
            Tentar novamente
          </button>
        </>
      )}
    </div>,
  );
}
