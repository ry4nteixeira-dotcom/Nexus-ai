import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquarePlus, SendHorizontal, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Alert, Button, buttonClass, Loading, PageTitle } from "../../components/ui";
import { api, errorText } from "../../lib/api/client";
import type {
  Conversation,
  ConversationDetail,
  Document,
  Page,
  Source,
  User,
} from "../../lib/api/types";
import { openDocument } from "../../lib/openSource";
import { useMedia } from "../../lib/useMedia";
import { isPending } from "../library/status";
import { Answer } from "./Answer";

const SUGGESTIONS = [
  "Quais prazos são citados?",
  "Há multas ou penalidades?",
  "Quais são as obrigações de cada parte?",
];

export function ChatPage({ user }: { user?: User }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [draft, setDraft] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [openError, setOpenError] = useState("");

  const documents = useQuery({
    queryKey: ["documents", "chat"],
    queryFn: () => api<Page<Document>>("/documents?limit=50"),
    // enquanto houver documento na fila, a tela descobre sozinha quando ficar pronto
    refetchInterval: (q) => (q.state.data?.items.some(isPending) ? 3000 : false),
  });
  const conversations = useQuery({
    queryKey: ["conversations"],
    queryFn: () => api<Page<Conversation>>("/conversations?limit=50"),
  });
  const conversation = useQuery({
    queryKey: ["conversation", id],
    queryFn: () => api<ConversationDetail>(`/conversations/${id}`),
    enabled: Boolean(id),
  });

  const ready = (documents.data?.items ?? []).filter((d) => d.status === "ready");

  const send = useMutation({
    mutationFn: async (content: string) => {
      const target =
        id ?? (await api<Conversation>("/conversations", { method: "POST" })).id;
      const picked = chosen.filter((c) => ready.some((d) => d.id === c));
      await api(`/conversations/${target}/messages`, {
        method: "POST",
        json: { content, document_ids: picked.length ? picked : null },
      });
      return target;
    },
    onSuccess: async (target, content) => {
      await client.invalidateQueries({ queryKey: ["conversation", target] });
      await client.invalidateQueries({ queryKey: ["conversations"] });
      // só limpa quando a resposta chegou, e não apaga o que foi digitado depois
      setDraft((current) => (current.trim() === content ? "" : current));
      if (!id) navigate(`/chat/${target}`);
    },
  });

  const remove = useMutation({
    mutationFn: (target: string) => api(`/conversations/${target}`, { method: "DELETE" }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["conversations"] });
      navigate("/chat");
    },
  });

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

  async function open(source: Source) {
    setOpenError("");
    try {
      await openDocument(source.document_id!, source.page_number!);
    } catch (error) {
      setOpenError(errorText(error));
    }
  }

  const messages = id ? (conversation.data?.messages ?? []) : [];

  // a conversa abre, e avança, com a última pergunta à vista
  const asked = messages.findLast((m) => m.role === "user")?.id;
  const latest = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    latest.current?.scrollIntoView?.({ block: "start" });
  }, [asked]);

  const wide = useMedia("(min-width: 80rem)");
  const past = conversations.data?.items ?? [];
  const history = (
    <ul className="space-y-1">
      {past.map((c) => (
        <li key={c.id}>
          <Link
            to={`/chat/${c.id}`}
            aria-current={c.id === id ? "page" : undefined}
            className="flex min-h-11 items-center rounded-sm px-2 wrap-anywhere hover:bg-sunken aria-[current=page]:bg-active aria-[current=page]:font-semibold"
          >
            {c.title}
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <div className={wide && past.length ? "grid grid-cols-[15rem_minmax(0,1fr)] gap-8" : ""}>
      {wide && past.length > 0 && (
        <aside className="sticky top-8 max-h-[calc(100dvh-4rem)] self-start overflow-auto text-sm">
          <h2 className="mb-2 px-2 font-semibold">Conversas anteriores</h2>
          {history}
        </aside>
      )}
      <div className="min-w-0">
      {user?.is_demo && (
        <p className="mb-4 rounded-sm bg-sunken px-4 py-3 text-sm">
          Conta compartilhada: outras pessoas veem as conversas feitas aqui.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>Perguntar</PageTitle>
        <div className="flex gap-2">
          <Link to="/chat" className={buttonClass("quiet")}>
            <MessageSquarePlus size={18} aria-hidden /> Nova conversa
          </Link>
          {id && (
            <Button
              variant="quiet"
              aria-label="Excluir conversa"
              disabled={remove.isPending}
              onClick={() => confirm("Excluir esta conversa?") && remove.mutate(id)}
            >
              <Trash2 size={18} aria-hidden />
            </Button>
          )}
        </div>
      </div>

      {!wide && past.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center text-link">
            Conversas anteriores
          </summary>
          {history}
        </details>
      )}

      <div className="mt-6 space-y-5">
        {conversation.isLoading && <Loading />}
        <Alert>{conversation.error && errorText(conversation.error)}</Alert>
        {messages.map((m) =>
          m.role === "user" ? (
            <h2
              key={m.id}
              ref={m.id === asked ? latest : undefined}
              className="w-fit max-w-[85%] scroll-mt-4 text-2xl font-semibold tracking-tight wrap-anywhere"
            >
              {m.content}
            </h2>
          ) : (
            <Answer key={m.id} message={m} onOpen={open} />
          ),
        )}
        {send.isPending && (
          <div role="status">
            <p className="w-fit max-w-[85%] text-2xl font-semibold wrap-anywhere">
              {send.variables}
            </p>
            <p className="mt-3 animate-pulse text-muted">Procurando nos seus documentos…</p>
          </div>
        )}
        <Alert>{openError}</Alert>
      </div>

      {documents.isLoading ? (
        <Loading />
      ) : ready.length === 0 ? (
        <div className="mt-10 max-w-md">
          <p className="mb-4">
            Para perguntar, é preciso ter pelo menos um documento pronto na biblioteca.
          </p>
          <Link to="/biblioteca" className={buttonClass()}>
            Ir para a biblioteca
          </Link>
        </div>
      ) : (
        <form
          onSubmit={submit}
          // numa conversa, o campo fica à mão; no celular, acima da barra inferior
          className={`mt-8 rounded-md border border-line bg-surface ${
            id ? "sticky bottom-[4.5rem] space-y-1 p-2 shadow-lg md:bottom-4 md:space-y-2 md:p-3" : "space-y-3 p-4"
          }`}
        >
          {!id && (
            <ul aria-label="Sugestões" className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((text) => (
                <li key={text}>
                  <button
                    type="button"
                    onClick={() => setDraft(text)}
                    className="min-h-11 cursor-pointer rounded-sm border border-field px-3 text-sm transition-[border-color] hover:border-ink"
                  >
                    {text}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <details className="text-sm">
            <summary className="flex min-h-11 cursor-pointer items-center">
              {chosen.length
                ? `Perguntando em ${chosen.length} de ${ready.length} documentos`
                : "Perguntando em todos os documentos"}
            </summary>
            <fieldset className="mt-2 max-h-40 space-y-1 overflow-auto">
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
          <label htmlFor="question" className="sr-only">
            Sua pergunta
          </label>
          {/* numa conversa o campo é compacto, para não cobrir a resposta */}
          <div className={id ? "flex items-end gap-2" : "space-y-3"}>
            <textarea
              id="question"
              rows={id ? 1 : 3}
              maxLength={1000}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKey}
              placeholder="Ex.: Qual é o prazo de pagamento?"
              className={`min-h-11 w-full min-w-0 rounded-sm border border-field bg-surface ${
                id ? "resize-none p-2.5 field-sizing-content max-h-32" : "resize-y p-3"
              }`}
            />
            <div className="flex flex-wrap items-center gap-4">
              <Button type="submit" disabled={send.isPending || !draft.trim()}>
                <SendHorizontal size={16} aria-hidden /> <span className={id ? "max-sm:sr-only" : ""}>Perguntar</span>
              </Button>
              {!id && <p className="text-sm text-muted">Confira sempre a página citada.</p>}
            </div>
          </div>
          <Alert>{send.error && errorText(send.error)}</Alert>
          {id && <p className="text-xs text-muted max-md:hidden">Confira sempre a página citada.</p>}
        </form>
      )}
      </div>
    </div>
  );
}
