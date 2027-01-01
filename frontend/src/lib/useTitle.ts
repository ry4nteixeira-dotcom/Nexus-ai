import { useEffect } from "react";

/** O título da aba diz em que tela a pessoa está; ao sair, volta ao nome do produto. */
export function useTitle(page: string) {
  useEffect(() => {
    document.title = `${page} · Nexus AI`;
    return () => {
      document.title = "Nexus AI";
    };
  }, [page]);
}
