import { useEffect, useRef } from "react";
import type { Document } from "../../lib/api/types";
import type { mountShelf } from "./shelfScene";

type Props = {
  documents: Document[];
  focus: string | null;
  parted: boolean;
  onFocus: (id: string | null) => void;
  onOpen: (id: string) => void;
};

/**
 * Baixa o Three.js só depois que a lista já está na tela. A lista faz tudo o que a estante faz,
 * então ela fica fora do leitor de tela e, sem WebGL, some sem fazer falta.
 */
export function Shelf(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const shelf = useRef<ReturnType<typeof mountShelf>>(undefined);
  const latest = useRef(props);

  useEffect(() => {
    latest.current = props;
    shelf.current?.show(props);
  });

  useEffect(() => {
    let gone = false;
    import("./shelfScene")
      .then(({ mountShelf }) => document.fonts.ready.then(() => mountShelf))
      .then((mountShelf) => {
        if (gone || !host.current) return;
        shelf.current = mountShelf(host.current, {
          focus: (id) => latest.current.onFocus(id),
          open: (id) => latest.current.onOpen(id),
        });
        shelf.current.show(latest.current);
      })
      .catch(() => {});
    return () => {
      gone = true;
      shelf.current?.dispose();
      shelf.current = undefined;
    };
  }, []);

  return <div ref={host} aria-hidden className="absolute inset-0 touch-pan-y select-none mask-[linear-gradient(transparent,black_2rem)]" />;
}
