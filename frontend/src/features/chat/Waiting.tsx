import { useEffect, useState } from "react";

/** A pergunta abre a resposta como um título abre uma página. */
export const bubble =
  "display max-w-[24ch] text-3xl text-balance text-ink wrap-anywhere md:text-[2.6rem]";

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
      <div className="rise-fast mt-6 max-w-[65ch] card rounded-2xl p-6 [animation-delay:90ms] md:p-7">
        <p className="text-sm text-muted">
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
