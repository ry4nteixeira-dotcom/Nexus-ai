import { motion, useDragControls, useReducedMotion } from "motion/react";
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** No celular, a nota sobe para perto do dedo. Fecha arrastando, tocando fora, com Esc ou no botão. */
export function SourceSheet({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const drag = useDragControls();
  const box = useRef<HTMLDivElement>(null);
  const away = reduced ? { opacity: 0 } : { y: "100%" };

  // o foco entra na folha e volta para o número tocado
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    return () => before?.focus({ preventScroll: true });
  }, []);

  function onKey(event: KeyboardEvent) {
    if (event.key === "Escape") onClose();
    if (event.key !== "Tab" || !box.current) return;
    const stops = [...box.current.querySelectorAll("button")];
    const edge = event.shiftKey ? stops[0] : stops.at(-1);
    if (document.activeElement !== edge && document.activeElement !== box.current) return;
    event.preventDefault();
    (event.shiftKey ? stops.at(-1) : stops[0])?.focus();
  }

  return createPortal(
    <div className="fixed inset-0 z-30 xl:hidden">
      <motion.div
        aria-hidden
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="absolute inset-0 bg-night/50"
      />
      <motion.div
        ref={box}
        role="dialog"
        aria-modal
        aria-label={label}
        tabIndex={-1}
        onKeyDown={onKey}
        initial={away}
        animate={{ y: 0, opacity: 1 }}
        exit={away}
        transition={{ type: "spring", bounce: 0, duration: 0.38 }}
        drag="y"
        dragListener={false}
        dragControls={drag}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.06, bottom: 1 }}
        onDragEnd={(_, { offset, velocity }) => {
          // vale para onde o gesto ia, não só onde o dedo soltou
          if (offset.y + velocity.y * 0.2 > 120) onClose();
        }}
        className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[80dvh] max-w-xl flex-col rounded-t-3xl bg-surface text-sm shadow-float outline-none!"
      >
        <div
          aria-hidden
          onPointerDown={(event) => drag.start(event)}
          className="grid h-8 shrink-0 cursor-grab touch-none place-items-center"
        >
          <span className="h-1 w-10 rounded-full bg-muted/40" />
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 pb-2">{children}</div>
        <div className="shrink-0 px-5 pt-2 pb-5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-12 w-full rounded-full bg-sunken font-semibold transition-[scale] duration-150 active:scale-[0.98]"
          >
            Fechar
          </button>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
