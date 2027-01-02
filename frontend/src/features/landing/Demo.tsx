import { useState } from "react";

/** Contrato inventado para a demonstração; as respostas são fixas e nada é enviado. */
const CLAUSES = [
  "4.1 A contratante receberá a fatura no primeiro dia útil de cada mês.",
  "4.2 O pagamento da fatura mensal será efetuado em até trinta dias após a sua emissão.",
  "4.3 O atraso sujeita a contratante a multa de 2% e juros de mora de 1% ao mês.",
  "4.4 Os valores são reajustados a cada doze meses.",
];
const QUESTIONS = [
  {
    ask: "Qual é o prazo de pagamento?",
    answer: "A fatura mensal deve ser paga em até trinta dias após a emissão.",
    cited: 1,
  },
  {
    ask: "O que acontece se atrasar?",
    answer: "Há multa de 2% e juros de mora de 1% ao mês.",
    cited: 2,
  },
  {
    ask: "Posso rescindir antes do prazo?",
    answer: "Não encontrei evidências suficientes nos seus documentos.",
    cited: null,
  },
];

export function Demo() {
  const [index, setIndex] = useState(0);
  const { ask, answer, cited } = QUESTIONS[index];
  return (
    <section
      id="experimente"
      aria-label="Demonstração com um contrato de exemplo"
      className="mx-auto grid max-w-6xl scroll-mt-24 gap-10 text-left lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16"
    >
      <div className="flex min-w-0 flex-col">
        <h2 data-reveal className="display text-4xl md:text-6xl">
          Experimente com um contrato
        </h2>
        <div className="mt-8 flex flex-col gap-2">
          {QUESTIONS.map((q, i) => (
            <button
              key={q.ask}
              type="button"
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
              className="card min-h-14 rounded-full px-6 py-3 text-left font-semibold transition-[background-color,color,scale] duration-150 hover:bg-tint active:scale-[0.98] aria-pressed:bg-night aria-pressed:text-white"
            >
              {q.ask}
            </button>
          ))}
        </div>
        <div aria-live="polite" className="mt-10 lg:mt-auto lg:min-h-48 lg:pt-10">
          <p className="display text-3xl text-balance md:text-4xl">
            {answer}
            {cited !== null && (
              <span className="ml-2 inline-grid size-7 place-items-center rounded-full bg-mark align-[0.18em] font-sans text-sm font-bold tracking-normal text-mark-ink">
                1
              </span>
            )}
          </p>
          <p className="mt-3 text-muted">
            {cited === null
              ? "Sem trecho que comprove, não há resposta inventada."
              : "Fonte: contrato de exemplo, página 2"}
          </p>
        </div>
      </div>

      <div className="cobalt relative min-w-0 overflow-clip rounded-3xl bg-canvas px-4 pt-10 md:px-12 md:pt-16">
        {/* a folha de trás e a da frente: a página sai da mesa, cortada pela borda do painel */}
        <div aria-hidden className="absolute inset-x-10 top-6 bottom-0 rotate-3 rounded-t-xl bg-[#c5d0ff] md:inset-x-20 md:top-10" />
        <div className="day relative -mx-1 -mb-6 -rotate-2 rounded-t-xl bg-surface px-6 pt-8 pb-16 shadow-float md:px-10 md:pt-12 md:pb-20">
          <p className="text-sm text-muted">contrato de exemplo, página 2</p>
          <h3 className="display mt-5 text-2xl md:text-3xl">Cláusula 4. Do pagamento</h3>
          <div className="mt-5 space-y-4 leading-relaxed">
            {CLAUSES.map((text, i) => (
              <p key={text}>
                {i === cited ? (
                  <mark key={index} className="mark mark-sweep">
                    {text}
                  </mark>
                ) : (
                  text
                )}
              </p>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
