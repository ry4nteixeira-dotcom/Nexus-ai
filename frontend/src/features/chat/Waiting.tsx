import { useEffect, useState } from "react";

/** A pergunta, do lado de quem perguntou. */
export const bubble =
  "ml-auto w-fit max-w-[46ch] rounded-2xl rounded-br-sm bg-action px-5 py-3 text-lg leading-snug font-semibold text-action-ink wrap-anywhere";

/** A pergunta enviada e, no lugar da resposta, uma folha sendo lida. */
export function Waiting({ question }: { question: string | undefined }) {
  const [long, setLong] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLong(true), 8000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div role="status">
      <p className={`rise-fast ${bubble}`}>{question}</p>
      <div className="rise-fast mt-5 max-w-[65ch] rounded-2xl rounded-tl-sm border border-line bg-surface p-5 shadow-lift [animation-delay:90ms] md:p-6">
        <p className="text-sm font-medium text-muted">
          {long ? "Ainda procurando nos seus documentos…" : "Procurando nos seus documentos…"}
        </p>
        <div aria-hidden className="mt-4 space-y-3">
          {["96%", "88%", "54%"].map((width, index) => (
            <div key={width} className="h-2 overflow-hidden rounded-full bg-line" style={{ width }}>
              <div
                className="reading h-full rounded-full bg-accent/55"
                style={{ animationDelay: `${index * 320}ms` }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
