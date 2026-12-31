import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import type { Message, Source } from "../../lib/api/types";

type Props = { message: Message; onOpen: (source: Source) => void; fresh?: boolean };

const Mark = ({ children }: { children: number }) => (
  <span className="mr-2 inline-block min-w-5 rounded-sm bg-mark text-center font-bold text-mark-ink">
    {children}
  </span>
);

/** Linhas de texto em volta do trecho: a nota se lê como um pedaço da página. */
const Lines = ({ widths }: { widths: string[] }) => (
  <div aria-hidden className="space-y-2">
    {widths.map((width) => (
      <div key={width} className="h-1 bg-line" style={{ width }} />
    ))}
  </div>
);

type NoteProps = { source: Source; active: boolean; dimmed?: boolean; fresh?: boolean };

function Note({ source, active, dimmed, fresh, onOpen }: NoteProps & Pick<Props, "onOpen">) {
  return (
    <li
      data-active={active}
      className={`rounded-xl border border-line bg-surface shadow-lift transition-[border-color,opacity] duration-150 data-[active=true]:border-accent ${dimmed ? "opacity-45" : ""}`}
    >
      {source.deleted ? (
        <p className="p-4 text-muted">
          <Mark>{source.position}</Mark>
          Documento excluído
        </p>
      ) : (
        <>
          <p className="px-4 pt-3 pb-4">
            <Mark>{source.position}</Mark>
            <span className="font-medium wrap-anywhere">{source.document_name}</span>
          </p>
          <div className="px-4">
            <Lines widths={["100%", "64%"]} />
            <blockquote className="my-3 text-base leading-relaxed">
              <mark
                className={`mark ${fresh ? "mark-sweep" : ""}`}
                style={{ animationDelay: `${(source.position - 1) * 120}ms` }}
              >
                {source.excerpt}
              </mark>
            </blockquote>
            <Lines widths={["92%", "38%"]} />
          </div>
          <button
            type="button"
            onClick={() => onOpen(source)}
            className="mt-2 min-h-11 px-4 font-semibold text-accent underline underline-offset-4"
          >
            Abrir na página {source.page_number}
          </button>
        </>
      )}
    </li>
  );
}

/** A resposta é sempre texto: nada do que o modelo escreve vira HTML, imagem ou link. */
export function Answer({ message, onOpen, fresh }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const [sheet, setSheet] = useState<number | null>(null);
  const reduced = useReducedMotion();
  const byPosition = new Map(message.sources.map((s) => [s.position, s]));
  const parts = message.content.split(/\[(\d+)\]/);
  const open = sheet === null ? undefined : byPosition.get(sheet);

  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-10">
      <p className="max-w-[65ch] self-start rounded-2xl rounded-tl-sm border border-line bg-surface p-5 text-base leading-7 whitespace-pre-wrap shadow-lift wrap-anywhere md:p-6 md:text-lg md:leading-8">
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
              className="mx-0.5 inline-flex min-w-6 justify-center rounded-sm bg-mark px-1 align-super text-xs leading-5 font-semibold text-mark-ink"
            >
              {position}
            </button>
          );
        })}
      </p>

      {message.sources.length > 0 && (
        <aside aria-label="Fontes" className="mt-6 max-w-xl text-sm xl:mt-0">
          <ul className="space-y-4">
            {message.sources.map((source) => (
              <Note
                key={source.position}
                source={source}
                active={active === source.position}
                dimmed={active !== null && active !== source.position}
                fresh={fresh}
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
            className="fixed inset-x-0 bottom-0 z-20 max-h-[70dvh] overflow-auto rounded-t-2xl border-t border-line bg-surface p-5 text-sm shadow-2xl xl:hidden"
          >
            <ul>
              <Note source={open} active onOpen={onOpen} />
            </ul>
            <button
              type="button"
              autoFocus
              onClick={() => setSheet(null)}
              className="mt-4 min-h-11 w-full rounded-lg border border-line"
            >
              Fechar
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
