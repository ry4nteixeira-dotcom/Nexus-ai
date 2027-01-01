import { SearchX } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { Message, Source } from "../../lib/api/types";
import { useMedia } from "../../lib/useMedia";

type Props = { message: Message; onOpen: (source: Source) => void };

function Note({ source, active, onOpen }: { source: Source; active: boolean } & Pick<Props, "onOpen">) {
  return (
    <li
      data-active={active}
      className="rounded-sm border border-line bg-surface p-3 transition-[border-color,background-color] duration-150 data-[active=true]:border-action data-[active=true]:bg-active"
    >
      {source.deleted ? (
        <p className="text-muted">
          <span className="mr-1 inline-block min-w-5 bg-mark text-center font-semibold text-mark-ink">{source.position}</span> Documento excluído
        </p>
      ) : (
        <>
          <p>
            <span className="mr-1 inline-block min-w-5 bg-mark text-center font-semibold text-mark-ink">{source.position}</span>{" "}
            <span className="font-medium wrap-anywhere">{source.document_name}</span>
          </p>
          <blockquote className="mt-2 text-base leading-relaxed">
            <mark className="box-decoration-clone bg-mark px-0.5 text-mark-ink">
              {source.excerpt}
            </mark>
          </blockquote>
          <button
            type="button"
            onClick={() => onOpen(source)}
            className="mt-1 min-h-11 cursor-pointer font-semibold text-link underline underline-offset-4"
          >
            Abrir na página {source.page_number}
          </button>
        </>
      )}
    </li>
  );
}

/** A resposta é sempre texto: nada do que o modelo escreve vira HTML, imagem ou link. */
export function Answer({ message, onOpen }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const [sheet, setSheet] = useState<number | null>(null);
  const reduced = useReducedMotion();
  const byPosition = new Map(message.sources.map((s) => [s.position, s]));
  const parts = message.content.split(/\[(\d+)\]/);
  // em tela larga a nota já está ao lado: o painel é só para telas estreitas
  const wide = useMedia("(min-width: 64rem)");
  const open = sheet === null || wide ? undefined : byPosition.get(sheet);
  const panel = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLButtonElement>(null);
  const shown = open !== undefined;

  function close() {
    setSheet(null);
    marker.current?.focus();
  }

  // no documento, para Esc e Tab valerem mesmo que o foco tenha escapado
  useEffect(() => {
    if (!shown) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") return close();
      if (event.key !== "Tab" || !panel.current) return;
      const inside = [...panel.current.querySelectorAll<HTMLElement>("button")];
      const first = inside[0];
      const last = inside[inside.length - 1];
      const at = document.activeElement;
      const edge = event.shiftKey ? at === first : at === last;
      if (edge || !panel.current.contains(at)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [shown]);

  if (message.answerable === false) {
    return (
      <div className="max-w-[65ch] rounded-md border border-dashed border-field p-4">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <SearchX size={18} aria-hidden /> Sem evidência nos documentos
        </p>
        <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{message.content}</p>
      </div>
    );
  }

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-10">
      <p className="max-w-[65ch] text-lg leading-8 whitespace-pre-wrap wrap-anywhere">
        {parts.map((part, index) => {
          if (index % 2 === 0) return part;
          const position = Number(part);
          if (!byPosition.has(position)) return `[${part}]`;
          return (
            <button
              key={index}
              type="button"
              aria-label={`Fonte ${position}`}
              onMouseEnter={() => setActive(position)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(position)}
              onBlur={() => setActive(null)}
              onClick={(event) => {
                marker.current = event.currentTarget;
                setSheet(position);
              }}
              className="mx-0.5 inline-flex h-6 min-w-6 cursor-pointer items-center justify-center bg-mark px-1 align-super text-xs font-semibold text-mark-ink"
            >
              {position}
            </button>
          );
        })}
      </p>

      {message.sources.length > 0 && (
        <aside aria-label="Fontes" className="mt-4 text-sm lg:mt-0">
          <ul className="space-y-4">
            {message.sources.map((source) => (
              <Note
                key={source.position}
                source={source}
                active={active === source.position}
                onOpen={onOpen}
              />
            ))}
          </ul>
        </aside>
      )}

      {/* No celular, tocar no número traz a nota para perto do dedo. */}
      <AnimatePresence>
        {open && (
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={`Fonte ${open.position}`}
            initial={{ y: reduced ? 0 : 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: reduced ? 0 : 80, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-x-0 bottom-0 z-30 max-h-[70dvh] overflow-auto rounded-t-xl border-t border-line bg-surface p-5 text-sm shadow-2xl lg:hidden"
          >
            <ul>
              <Note source={open} active onOpen={onOpen} />
            </ul>
            <button
              type="button"
              autoFocus
              onClick={close}
              className="mt-4 min-h-11 w-full cursor-pointer rounded-sm border border-field"
            >
              Fechar
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
