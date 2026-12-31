import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { ApiError } from "../lib/api/client";

/** Uma resposta 401 em qualquer tela significa sessão encerrada: volta para a entrada. */
export function createQueryClient() {
  const expired = (error: unknown) => {
    if (error instanceof ApiError && error.status === 401 && error.code === "UNAUTHENTICATED") {
      client.setQueryData(["me"], null);
    }
  };
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: expired }),
    mutationCache: new MutationCache({ onError: expired }),
    defaultOptions: {
      queries: {
        retry: (count, error) => count < 1 && !(error instanceof ApiError && error.status === 401),
        refetchOnWindowFocus: false,
      },
    },
  });
  return client;
}
