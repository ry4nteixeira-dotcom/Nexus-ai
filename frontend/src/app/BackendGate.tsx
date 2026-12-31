import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../components/ui";
import { checkHealth, waitForBackend } from "../lib/api/health";

type State = "connecting" | "waking" | "ready" | "unreachable";

type Props = { children: ReactNode; /** já respondeu nesta visita */ awake?: boolean; wrap?: (status: ReactNode) => ReactNode };

export function BackendGate({ children, awake = false, wrap = (status) => status }: Props) {
  const [state, setState] = useState<State>(awake ? "ready" : "connecting");
  const [round, setRound] = useState(0);

  const skip = useRef(awake);
  useEffect(() => {
    if (skip.current) return;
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
          <Button className="mt-4" onClick={() => setRound((n) => n + 1)}>
            Tentar novamente
          </Button>
        </>
      )}
    </div>,
  );
}
