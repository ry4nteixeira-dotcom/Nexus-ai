import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import type { Message, Source } from "../../lib/api/types";

type Props = { message: Message; onOpen: (source: Source) => void };

function Note({ source, active, onOpen }: { source: Source; active: boolean } & Pick<Props, "onOpen">) {
  return (
    <li
      data-active={active}
      className="rounded-r-lg border-l-3 border-blue/40 bg-canvas py-2 pr-2 pl-3 transition-colors data-[active=true]:border-violet data-[active=true]:bg-lavender"
    >
      {source.deleted ? (
        <p className="text-graphite/75">
          <span className="font-semibold text-violet">{source.position}</span> Documento excluído
        </p>
      ) : (
        <>
          <p>
            <span className="font-semibold text-violet">{source.position}</span>{" "}
            <span className="font-medium wrap-anywhere">{source.document_name}</span>
          </p>
          <blockquote className="mt-1 font-display text-base italic">{source.excerpt}</blockquote>
          <button
            type="button"
            onClick={() => onOpen(source)}
            className="mt-1 min-h-9 text-blue-text underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-violet"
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
  const open = sheet === null ? undefined : byPosition.get(sheet);

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-8">
      <p className="font-display text-lg leading-relaxed whitespace-pre-wrap wrap-anywhere">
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
              onClick={() => setSheet(position)}
              className="mx-0.5 inline-flex min-w-6 justify-center rounded bg-lavender px-1 align-super font-sans text-xs font-semibold text-violet focus-visible:outline-2 focus-visible:outline-violet"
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
            role="dialog"
            aria-label={`Fonte ${open.position}`}
            initial={{ y: reduced ? 0 : 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: reduced ? 0 : 80, opacity: 0 }}
            transition={{ duration: 0.2 }}
            onKeyDown={(event) => event.key === "Escape" && setSheet(null)}
            className="fixed inset-x-0 bottom-0 z-20 max-h-[70dvh] overflow-auto rounded-t-xl border-t border-graphite/15 bg-surface p-5 text-sm shadow-2xl lg:hidden"
          >
            <ul>
              <Note source={open} active onOpen={onOpen} />
            </ul>
            <button
              type="button"
              autoFocus
              onClick={() => setSheet(null)}
              className="mt-4 min-h-11 w-full rounded-md border border-graphite/25"
            >
              Fechar
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
