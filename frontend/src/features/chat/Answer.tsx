import { ArrowUpRight, ChevronDown, SearchX } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useId, useState } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router";
import { FileName, Lines } from "../../components/ui";
import { plural } from "../../lib/format";
import type { Message, Source } from "../../lib/api/types";
import { SourceSheet } from "./SourceSheet";

type Props = { message: Message; onOpen: (source: Source) => void; fresh?: boolean };

const Mark = ({ children }: { children: number }) => (
  <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-md bg-mark px-1 text-xs font-bold text-mark-ink">
    {children}
  </span>
);

/** O trecho citado, como um pedaço da página. */
function Excerpt({ source, sweep, onOpen }: { source: Source; sweep?: number } & Pick<Props, "onOpen">) {
  if (source.deleted) {
    return (
      <p className="flex items-center gap-2.5 p-4 text-muted">
        <Mark>{source.position}</Mark>
        Documento excluído
      </p>
    );
  }
  return (
    <>
      <p className="flex items-start gap-2.5 px-4 pt-4 pb-3">
        <Mark>{source.position}</Mark>
        <span className="min-w-0 pt-0.5 font-semibold wrap-anywhere"><FileName>{source.document_name ?? ""}</FileName></span>
      </p>
      <div className="px-4">
        <Lines widths={["100%", "64%"]} />
        <blockquote className="my-3 text-base leading-relaxed">
          <mark
            className={`mark ${sweep === undefined ? "" : "mark-sweep"}`}
            style={{ animationDelay: `${sweep ?? 0}ms` }}
          >
            {source.excerpt}
          </mark>
        </blockquote>
        <Lines widths={["92%", "38%"]} />
      </div>
      <button
        type="button"
        onClick={() => onOpen(source)}
        className="mt-3 flex min-h-11 w-full items-center justify-between gap-3 border-t border-line px-4 font-semibold text-accent transition-colors hover:bg-tint/60 active:bg-tint"
      >
        Abrir na página {source.page_number}
        <ArrowUpRight size={16} aria-hidden className="shrink-0" />
      </button>
    </>
  );
}

/** Quantas fontes aparecem antes de pedir as outras. */
const SHOWN = 2;

/** Em telas largas as fontes já estão ao lado; nas outras, a fonte sobe em uma folha. */
const beside = () => window.matchMedia?.("(min-width: 80rem)").matches ?? false;

/** A resposta é sempre texto: nada do que o modelo escreve vira HTML, imagem ou link. */
export function Answer({ message, onOpen, fresh }: Props) {
  const id = useId();
  const [active, setActive] = useState<number | null>(null);
  const [sheet, setSheet] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const shown = all ? message.sources : message.sources.slice(0, SHOWN);
  const hidden = message.sources.length - shown.length;
  const lit = shown.some((s) => s.position === active);
  const byPosition = new Map(message.sources.map((s) => [s.position, s]));
  const open = sheet === null ? undefined : byPosition.get(sheet);

  function show(position: number) {
    if (!beside()) return setSheet(position);
    // a fonte pode estar entre as recolhidas: aparece antes de rolar até ela
    flushSync(() => setAll(true));
    document.getElementById(`${id}-${position}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  const marker = (position: number) => (
    <button
      type="button"
      aria-label={`Fonte ${position}`}
      onMouseEnter={() => setActive(position)}
      onMouseLeave={() => setActive(null)}
      onFocus={() => setActive(position)}
      onBlur={() => setActive(null)}
      onClick={() => show(position)}
      // a área de toque é maior do que o número desenhado
      className="relative mr-0.5 ml-1 inline-grid h-5 min-w-5 place-items-center rounded-md bg-mark px-1 align-[0.08em] text-xs leading-none font-bold text-mark-ink transition-[scale] duration-150 after:absolute after:-inset-2.5 active:scale-90"
    >
      {position}
    </button>
  );

  // o número fica preso à palavra que ele prova e à pontuação que vem depois
  const pieces = message.content.split(/\[(\d+)\]/);
  const text = pieces.map((piece, index) => {
    const before = index > 0 && byPosition.has(Number(pieces[index - 1]));
    if (index % 2 === 1) {
      const position = Number(piece);
      if (!byPosition.has(position)) return `[${piece}]`;
      const word = /(\S{1,24})[ \u00a0]*$/.exec(pieces[index - 1])?.[1] ?? "";
      const stop = /^[.,;:!?)]+/.exec(pieces[index + 1])?.[0] ?? "";
      return (
        <span key={index} className="whitespace-nowrap">
          {word}
          {marker(position)}
          {stop}
        </span>
      );
    }
    const after = index + 1 < pieces.length && byPosition.has(Number(pieces[index + 1]));
    const rest = before ? piece.replace(/^[.,;:!?)]+/, "") : piece;
    return after ? rest.replace(/\S{1,24}[ \u00a0]*$/, "") : rest;
  });

  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_18rem] xl:gap-10">
      <div
        className={`max-w-[65ch] self-start rounded-xl rounded-tl-sm border border-line p-5 md:p-6 ${message.answerable === false ? "bg-sunken" : "bg-surface shadow-lift"} ${fresh ? "rise-fast" : ""}`}
      >
        {message.answerable === false && (
          <SearchX size={20} aria-hidden className="mb-3 text-muted" />
        )}
        <p className="text-base leading-7 whitespace-pre-wrap wrap-anywhere">
          {text}
        </p>
        {message.answerable === false && (
          <p className="mt-3 text-sm text-muted">
            Tente usar um termo que apareça no texto, ou confira se o documento certo está escolhido.{" "}
            <Link to="/biblioteca" className="font-semibold text-accent underline underline-offset-4">
              Ver documentos
            </Link>
          </p>
        )}
      </div>
      {message.sources.length > 0 && (
        <aside aria-label="Fontes" className="mt-4 max-w-[65ch] text-sm xl:mt-0">
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-1">
            {shown.map((source, index) => (
              <li
                key={source.position}
                id={`${id}-${source.position}`}
                data-active={active === source.position}
                style={{ animationDelay: `${120 + index * 80}ms` }}
                className={`scroll-my-6 self-start overflow-hidden rounded-xl border border-line bg-surface shadow-lift transition-[border-color,opacity,translate] duration-200 ease-out data-[active=true]:border-accent xl:data-[active=true]:-translate-x-1.5 ${lit && active !== source.position ? "opacity-60" : ""} ${fresh ? "rise-fast" : ""}`}
              >
                <Excerpt source={source} sweep={fresh ? 320 + index * 160 : undefined} onOpen={onOpen} />
              </li>
            ))}
          </ul>
          {hidden > 0 && (
            <button
              type="button"
              onClick={() => setAll(true)}
              className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl font-semibold text-accent transition-[background-color,scale] duration-150 hover:bg-tint active:scale-[0.98]"
            >
              Ver mais {plural(hidden, "fonte", "fontes")}
              <ChevronDown size={16} aria-hidden />
            </button>
          )}
        </aside>
      )}
      <AnimatePresence>
        {open && (
          <SourceSheet label={`Fonte ${open.position}`} onClose={() => setSheet(null)}>
            <div className="overflow-hidden rounded-xl border border-line">
              <Excerpt source={open} onOpen={onOpen} />
            </div>
          </SourceSheet>
        )}
      </AnimatePresence>
    </div>
  );
}
