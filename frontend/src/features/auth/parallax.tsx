import { motion, useSpring, useTransform, type MotionValue } from "motion/react";
import { useEffect, type ReactNode } from "react";

type Pointer = { x: MotionValue<number>; y: MotionValue<number> };

/** Posição do mouse na janela, de -1 a 1, suavizada. Parada no toque e com movimento reduzido. */
export function usePointer(): Pointer {
  const x = useSpring(0, { stiffness: 90, damping: 20 });
  const y = useSpring(0, { stiffness: 90, damping: 20 });
  useEffect(() => {
    if (!window.matchMedia?.("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    const move = (e: PointerEvent) => {
      x.set((e.clientX / window.innerWidth) * 2 - 1);
      y.set((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [x, y]);
  return { x, y };
}

/** Camada que se desloca até `depth` px. Sinais opostos parecem estar em distâncias diferentes. */
export function Layer({ pointer, depth, children }: { pointer: Pointer; depth: number; children: ReactNode }) {
  const x = useTransform(pointer.x, (v) => v * depth);
  const y = useTransform(pointer.y, (v) => v * depth * 0.6);
  return <motion.div style={{ x, y }}>{children}</motion.div>;
}
