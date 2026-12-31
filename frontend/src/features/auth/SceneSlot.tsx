import { useEffect, useRef } from "react";

/**
 * Carrega a cena 3D só em telas largas: o celular não baixa o Three.js.
 * É enfeite; se o WebGL falhar, a tela continua igual sem ela.
 */
export function SceneSlot() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = host.current;
    if (!element || !window.matchMedia?.("(min-width: 48rem)").matches) return;
    let dispose: (() => void) | undefined;
    let gone = false;
    import("./scene")
      .then(({ mountScene }) => {
        if (!gone) dispose = mountScene(element);
      })
      .catch(() => {});
    return () => {
      gone = true;
      dispose?.();
    };
  }, []);

  return <div ref={host} aria-hidden className="pointer-events-none absolute inset-0 -z-10" />;
}
