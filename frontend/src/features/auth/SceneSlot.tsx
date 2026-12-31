import { useEffect, useRef } from "react";

/**
 * Carrega a cena 3D só em telas largas: o celular não baixa o Three.js.
 * Se o WebGL falhar, o exemplo em texto logo abaixo continua contando a mesma coisa.
 */
export function SceneSlot() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = host.current;
    if (!element || !window.matchMedia?.("(min-width: 48rem)").matches) return;
    let dispose: (() => void) | undefined;
    let gone = false;
    import("./scene")
      .then(({ mountScene }) => document.fonts.ready.then(() => mountScene))
      .then((mountScene) => {
        if (!gone) dispose = mountScene(element);
      })
      .catch(() => {});
    return () => {
      gone = true;
      dispose?.();
    };
  }, []);

  return <div ref={host} aria-hidden className="pointer-events-none hidden min-h-64 flex-1 md:block" />;
}
