import { Check } from "lucide-react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import type { CSSProperties, PointerEvent } from "react";
import { FileName, Lines } from "../../components/ui";
import type { Document } from "../../lib/api/types";
import { plural } from "../../lib/format";

export const SHOWN = 3;
const calm = { stiffness: 120, damping: 22 };

type Props = { documents: Document[]; chosen: string[]; onChange: (chosen: string[]) => void };

/**
 * Os documentos prontos, em leque atrás do campo: tocar em um limita a pergunta a ele.
 * São botões de verdade, com 3D de CSS: texto nítido, teclado, e nada a baixar no celular.
 */
export function DocumentFan({ documents, chosen, onChange }: Props) {
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotateY = useSpring(x, calm);
  const rotateX = useSpring(y, calm);
  const shown = documents.slice(0, SHOWN);

  function follow(event: PointerEvent<HTMLElement>) {
    if (reduced || event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    x.set(((event.clientX - box.left) / box.width - 0.5) * 16);
    y.set(((event.clientY - box.top) / box.height - 0.5) * -10);
  }

  return (
    <div
      role="group"
      aria-label="Escolher documentos"
      onPointerMove={follow}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
      className="h-38 perspective-[900px] md:h-42"
    >
      <motion.div
        style={{ rotateX, rotateY }}
        className="flex h-full items-start justify-center pt-11 transform-3d"
      >
        {shown.map((d, index) => {
          const side = index - (shown.length - 1) / 2;
          const on = chosen.includes(d.id);
          return (
            <button
              key={d.id}
              type="button"
              aria-pressed={on}
              title={d.filename}
              onClick={() => onChange(on ? chosen.filter((c) => c !== d.id) : [...chosen, d.id])}
              style={
                {
                  "--r": `${side * 5}deg`,
                  "--y": `${side * side * 5}px`,
                  "--z": `${index * 14}px`,
                  animationDelay: `${80 + index * 60}ms`,
                } as CSSProperties
              }
              className="sheet rise relative -mx-3 h-40 w-32 shrink-0 rounded-xl border border-line bg-surface p-3 text-left shadow-float aria-pressed:border-accent md:-mx-1.5 md:h-44 md:w-36 md:p-4"
            >
              <span className="line-clamp-3 text-xs leading-snug font-semibold wrap-anywhere">
                {/* toda folha é um PDF: sem a extensão, o nome não quebra no meio dela */}
                <FileName>{d.filename.replace(/\.pdf$/i, "")}</FileName>
              </span>
              <span className="mt-1 mb-3 block text-xs text-muted">
                {plural(d.page_count, "página", "páginas")}
              </span>
              <Lines widths={["100%", "84%", "94%", "60%"]} />
              {on && (
                <span
                  aria-hidden
                  className="pop absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-action text-action-ink"
                >
                  <Check size={14} strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </motion.div>
    </div>
  );
}
