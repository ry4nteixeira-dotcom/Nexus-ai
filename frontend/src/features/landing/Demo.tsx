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
      aria-label="Demonstração com um contrato de exemplo"
      className="grid overflow-hidden rounded-3xl border border-white bg-surface text-left shadow-[0_40px_90px_-30px_rgb(48_34_140/0.45)] md:grid-cols-[15rem_minmax(0,1fr)] lg:grid-cols-[16rem_minmax(0,1fr)_19rem]"
    >
      <div className="night bg-canvas p-4 md:p-5">
        <h2 className="text-sm font-semibold">Escolha uma pergunta</h2>
        <div className="mt-3 flex flex-col gap-2">
          {QUESTIONS.map((q, i) => (
            <button
              key={q.ask}
              type="button"
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
              className="min-h-11 rounded-xl px-3 py-2 text-left text-sm font-medium text-muted transition-colors duration-150 hover:bg-surface hover:text-ink aria-pressed:bg-action aria-pressed:text-action-ink"
            >
              {q.ask}
            </button>
          ))}
        </div>
      </div>

      <div className="flex min-h-56 flex-col gap-4 bg-canvas p-5 md:p-7" aria-live="polite">
        <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-action px-4 py-2.5 font-semibold text-action-ink">
          {ask}
        </p>
        <div className="w-fit max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-surface p-4 leading-relaxed shadow-lift">
          {answer}
          {cited !== null && (
            <span className="ml-1 rounded-sm bg-mark px-1.5 text-xs font-bold text-mark-ink">1</span>
          )}
          <p className="mt-2 text-sm text-muted">
            {cited === null
              ? "Sem trecho que comprove, não há resposta inventada."
              : "Fonte: contrato de exemplo, página 2"}
          </p>
        </div>
      </div>

      <div className="border-line bg-surface p-5 max-lg:border-t md:max-lg:col-span-2 md:p-6 lg:border-l">
        <p className="text-sm text-muted">contrato de exemplo, página 2</p>
        <h3 className="mt-3 font-bold">Cláusula 4. Do pagamento</h3>
        <div className="mt-3 space-y-3 text-sm leading-relaxed">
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
    </section>
  );
}
