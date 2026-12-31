import { queryOptions } from "@tanstack/react-query";
import { api, ApiError } from "../lib/api/client";
import type { User } from "../lib/api/types";

/** Quem está na sessão; null para ninguém. */
export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: () =>
    api<User>("/auth/me").catch((error) => {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }),
  staleTime: Infinity,
});
