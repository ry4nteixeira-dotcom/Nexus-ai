import type { CSSProperties, ReactNode } from "react";
import { coverOf, coverTitle, TONES } from "../features/library/cover";
import type { Document } from "../lib/api/types";

type Look = { tone: (typeof TONES)[number]; sign: string };

/** Um cartaz: cor chapada e um sinal de texto enorme, cortado pela borda. */
export function Poster({ tone, sign, className = "", style, children }: Look & {
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  return (
    <div
      data-sign={sign}
      style={{ background: tone.paper, color: tone.type, "--sign": tone.sign, ...style } as CSSProperties}
      className={`poster ${className}`}
    >
      {children}
    </div>
  );
}

/** A capa de um documento da pessoa. É desenho: o nome de verdade está sempre ao lado, em texto. */
export function Cover({ document: d, mini = false, className = "", style }: {
  document: Pick<Document, "id" | "filename">;
  mini?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div aria-hidden className={className} style={style}>
      <Poster {...coverOf(d.id)} className="h-full w-full">
        {!mini && (
          // por atributo: quem lê ou busca texto na página não encontra o nome duas vezes
          <span
            data-title={coverTitle(d).replace(/([_-])(?=[^_-])/g, "$1\u200b")}
            className="poster-title before:content-[attr(data-title)]"
          />
        )}
      </Poster>
    </div>
  );
}
