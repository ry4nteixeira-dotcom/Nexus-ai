import { ChevronDown, SendHorizontal } from "lucide-react";
import { useRef, type FormEvent, type KeyboardEvent } from "react";
import { Alert, Button, Disclosure, FileName } from "../../components/ui";
import { errorText } from "../../lib/api/client";
import { plural } from "../../lib/format";
import type { Ask } from "./useAsk";

const SUGGESTIONS = [
  "Quais prazos são citados?",
  "Há multas ou penalidades?",
  "Quais são as obrigações de cada parte?",
];

type Props = { ask: Ask; suggest?: boolean; centered?: boolean };

export function QuestionBox({ ask, suggest = false, centered = false }: Props) {
  const { draft, setDraft, chosen, setChosen, send, error, ready } = ask;

  const field = useRef<HTMLTextAreaElement>(null);
  const only = chosen.length === 1 && ready.find((d) => d.id === chosen[0]);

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
      <Alert>{error && errorText(error)}</Alert>
      <form
        onSubmit={submit}
        className="day rounded-2xl border border-control bg-surface p-2.5 shadow-lift transition-[border-color,box-shadow] duration-200 has-[textarea:focus-visible]:border-accent has-[textarea:focus-visible]:shadow-float has-[textarea:focus-visible]:ring-3 has-[textarea:focus-visible]:ring-accent/20"
      >
        <label htmlFor="question" className="sr-only">
          Sua pergunta
        </label>
        <textarea
          ref={field}
          id="question"
          rows={suggest ? 2 : 1}
          maxLength={1000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          placeholder="Ex.: Qual é o prazo de pagamento?"
          className="field-sizing-content block max-h-48 w-full resize-none bg-transparent px-3.5 py-2.5 outline-none! placeholder:text-muted"
        />
        <div className="flex items-center justify-between gap-1 md:gap-3">
          <Disclosure
            className="max-w-full rounded-full px-3 text-muted hover:text-ink md:px-4"
            // na conversa o campo fica no pé da tela, e a lista abre para cima
            panelClass={suggest ? "top-full left-0 mt-1 origin-top-left" : "bottom-full left-0 mb-1 origin-bottom-left"}
            label={
              <>
                <span className="truncate">
                  {only
                    ? `Só ${only.filename}`
                    : chosen.length
                      ? ready.length
                        ? `${chosen.length} de ${ready.length} documentos`
                        : plural(chosen.length, "documento", "documentos")
                      : "Todos os documentos"}
                </span>
                <ChevronDown
                  size={16}
                  aria-hidden
                  className="shrink-0 transition-transform duration-150 ease-out group-open:rotate-180"
                />
              </>
            }
          >
            <fieldset className="max-h-60">
              <legend className="px-3 pt-2 pb-1 text-sm font-semibold">Procurar somente em</legend>
              {ready.length === 0 && <p className="px-3 py-2 text-sm text-muted">Os documentos ainda não carregaram.</p>}
              {ready.map((d) => (
                <label
                  key={d.id}
                  className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm wrap-anywhere transition-colors hover:bg-sunken has-checked:font-semibold"
                >
                  <input
                    type="checkbox"
                    className="size-4.5 shrink-0"
                    checked={chosen.includes(d.id)}
                    disabled={!chosen.includes(d.id) && chosen.length >= 20}
                    onChange={(e) =>
                      setChosen(
                        e.target.checked ? [...chosen, d.id] : chosen.filter((c) => c !== d.id),
                      )
                    }
                  />
                  <span>
                    <FileName>{d.filename}</FileName>
                  </span>
                </label>
              ))}
            </fieldset>
          </Disclosure>
          <Button type="submit" className="shrink-0 max-md:px-3" disabled={send.isPending || !draft.trim()}>
            <SendHorizontal size={16} aria-hidden /> Perguntar
          </Button>
        </div>
      </form>
      {suggest && (
        <ul
          aria-label="Sugestões"
          // no celular, uma fileira que desliza: três botões empilhados empurravam o resto da tela
          className={`flex gap-2 max-md:-mx-4 max-md:overflow-x-auto max-md:px-4 max-md:pb-1 max-md:[scrollbar-width:none] md:flex-wrap ${centered ? "md:justify-center" : ""}`}
        >
          {SUGGESTIONS.map((text) => (
            <li key={text} className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  setDraft(text);
                  field.current?.focus();
                }}
                className="min-h-11 rounded-full bg-surface px-4.5 py-2 text-left text-sm font-medium shadow-[inset_0_0_0_1px_var(--line)] transition-[box-shadow,scale] duration-150 hover:shadow-[inset_0_0_0_1.5px_var(--accent)] active:scale-[0.97]"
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
