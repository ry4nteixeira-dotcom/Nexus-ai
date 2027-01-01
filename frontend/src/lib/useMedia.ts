import { useSyncExternalStore } from "react";

/** Se a consulta de mídia vale agora. Sem `matchMedia`, responde não. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (change) => {
      const media = window.matchMedia?.(query);
      media?.addEventListener?.("change", change);
      return () => media?.removeEventListener?.("change", change);
    },
    () => window.matchMedia?.(query).matches ?? false,
  );
}
