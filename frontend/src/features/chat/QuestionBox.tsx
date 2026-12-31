import { ChevronDown, SendHorizontal } from "lucide-react";
import type { FormEvent, KeyboardEvent } from "react";
import { Alert, Button } from "../../components/ui";
import { errorText } from "../../lib/api/client";
import type { Ask } from "./useAsk";

const SUGGESTIONS = [
  "Quais prazos são citados?",
  "Há multas ou penalidades?",
  "Quais são as obrigações de cada parte?",
];

export function QuestionBox({ ask, suggest = false }: { ask: Ask; suggest?: boolean }) {
  const { draft, setDraft, chosen, setChosen, send, ready } = ask;

  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (draft.trim() && !send.isPending) send.mutate(draft.trim());
  }

  function onKey(event: KeyboardEvent) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <div className="space-y-3">
      <Alert>{send.error && errorText(send.error)}</Alert>
      <form
        onSubmit={submit}
        className="rounded-xl bg-sunken p-2 outline-accent has-[textarea:focus-visible]:outline-2"
      >
        <label htmlFor="question" className="sr-only">
          Sua pergunta
        </label>
        <textarea
          id="question"
          rows={suggest ? 2 : 1}
          maxLength={1000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          placeholder="Ex.: Qual é o prazo de pagamento?"
          className="field-sizing-content block max-h-48 w-full resize-none bg-transparent px-3 py-2.5 text-lg outline-none placeholder:text-muted"
        />
        <div className="flex flex-wrap items-end justify-end gap-x-3 gap-y-2">
          <details className="group min-w-0 flex-1 basis-0 pl-3 text-sm open:basis-full sm:open:basis-0">
            <summary className="flex min-h-11 cursor-pointer items-center gap-1.5 text-muted hover:text-ink">
              {chosen.length
                ? `Em ${chosen.length} de ${ready.length} documentos`
                : "Em todos os documentos"}
              <ChevronDown
                size={16}
                aria-hidden
                className="shrink-0 transition-transform duration-150 ease-out group-open:rotate-180"
              />
            </summary>
            <fieldset className="max-h-40 overflow-auto pb-2">
              <legend className="sr-only">Limitar a estes documentos</legend>
              {ready.map((d) => (
                <label key={d.id} className="flex min-h-9 items-center gap-2 wrap-anywhere">
                  <input
                    type="checkbox"
                    checked={chosen.includes(d.id)}
                    disabled={!chosen.includes(d.id) && chosen.length >= 20}
                    onChange={(e) =>
                      setChosen(
                        e.target.checked ? [...chosen, d.id] : chosen.filter((c) => c !== d.id),
                      )
                    }
                  />
                  {d.filename}
                </label>
              ))}
            </fieldset>
          </details>
          <Button type="submit" disabled={send.isPending || !draft.trim()}>
            <SendHorizontal size={16} aria-hidden /> Perguntar
          </Button>
        </div>
      </form>
      {suggest && (
        <ul aria-label="Sugestões" className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((text) => (
            <li key={text}>
              <button
                type="button"
                onClick={() => setDraft(text)}
                className="min-h-11 rounded-sm border border-line px-3 text-left text-sm transition-[border-color] hover:border-ink md:min-h-9"
              >
                {text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A pergunta enviada, enquanto a resposta não chega. */
export function Waiting({ question }: { question: string | undefined }) {
  return (
    <div role="status">
      <p className="w-fit text-2xl font-semibold tracking-tight wrap-anywhere">{question}</p>
      <p className="mt-3 animate-pulse text-muted">Procurando nos seus documentos…</p>
    </div>
  );
}
