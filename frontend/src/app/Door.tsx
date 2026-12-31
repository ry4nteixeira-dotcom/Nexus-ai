import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate } from "react-router";
import { AuthPage } from "../features/auth/AuthPage";
import { ApiError } from "../lib/api/client";
import { checkHealth, waitForBackend } from "../lib/api/health";
import { meQuery } from "./me";

/** Acorda o servidor por trás do formulário. `ready` espera por ele e falha se não vier resposta. */
function useWake() {
  const [awake, setAwake] = useState(false);
  const attempt = useRef<Promise<boolean> | null>(null);
  const gone = useRef(false);

  const start = useCallback(() => {
    attempt.current ??= waitForBackend({
      check: async () => gone.current || (await checkHealth()),
      delayMs: 3000,
      maxAttempts: 40,
    }).then((ok) => {
      if (ok && !gone.current) setAwake(true);
      if (!ok) attempt.current = null; // o próximo envio tenta de novo
      return ok;
    });
    return attempt.current;
  }, []);

  useEffect(() => {
    gone.current = false;
    void start();
    return () => {
      gone.current = true;
      attempt.current = null;
    };
  }, [start]);

  const ready = useCallback(async () => {
    if (!(await start())) {
      throw new ApiError(0, "BACKEND_UNAVAILABLE", "O servidor não respondeu. Tente novamente em instantes.");
    }
  }, [start]);
  return { awake, ready };
}

/** Entrar e criar conta aparecem na hora, sem esperar o servidor gratuito acordar. */
export function Door({ mode }: { mode: "login" | "register" }) {
  const { awake, ready } = useWake();
  const me = useQuery({ ...meQuery, enabled: awake });
  if (me.data) return <Navigate to="/" replace />;
  return <AuthPage mode={mode} awake={awake} ready={ready} />;
}
