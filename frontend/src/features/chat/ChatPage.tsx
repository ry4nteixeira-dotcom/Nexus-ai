import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquarePlus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Alert, Button, buttonClass, Loading, PageTitle } from "../../components/ui";
import { api, errorText } from "../../lib/api/client";
import type { Conversation, Page, Source, User } from "../../lib/api/types";
import { openDocument } from "../../lib/openSource";
import { Answer } from "./Answer";
import { QuestionBox, Waiting } from "./QuestionBox";
import { conversationQuery, useAsk, useDocuments } from "./useAsk";

function ConversationList({ items, current }: { items: Conversation[]; current?: string }) {
  return (
    <ul className="-mx-2">
      {items.map((c) => (
        <li key={c.id}>
          <Link
            to={`/chat/${c.id}`}
            aria-current={c.id === current ? "page" : undefined}
            title={c.title}
            className="flex min-h-11 items-center rounded-lg px-3 text-sm text-muted transition-colors hover:text-ink aria-[current=page]:bg-tint aria-[current=page]:font-semibold aria-[current=page]:text-ink"
          >
            <span className="truncate">{c.title}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ChatPage({ user }: { user?: User }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const client = useQueryClient();
  const [openError, setOpenError] = useState("");
  const latest = useRef<HTMLDivElement>(null);

  const documents = useDocuments();
  const conversations = useQuery({
    queryKey: ["conversations"],
    queryFn: () => api<Page<Conversation>>("/conversations?limit=50"),
  });
  const conversation = useQuery({ ...conversationQuery(id), enabled: Boolean(id) });

  const ready = (documents.data?.items ?? []).filter((d) => d.status === "ready");
  const ask = useAsk(id, ready);
  const { send, pending } = ask;

  const remove = useMutation({
    mutationFn: (target: string) => api(`/conversations/${target}`, { method: "DELETE" }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["conversations"] });
      navigate("/chat");
    },
  });

  // avisos de uma conversa não acompanham para a outra
  const { reset } = remove;
  useEffect(() => {
    reset();
    setOpenError("");
  }, [id, reset]);

  async function open(source: Source) {
    setOpenError("");
    try {
      await openDocument(source.document_id!, source.page_number!);
    } catch (error) {
      setOpenError(errorText(error));
    }
  }

  const messages = id ? (conversation.data?.messages ?? []) : [];
  const lastQuestion = messages.findLastIndex((m) => m.role === "user");
  const past = conversations.data?.items ?? [];
  // o marca-texto só se move na resposta que acabou de chegar
  const fresh = Boolean(id) && (send.data === id || Boolean(location.state?.fresh));

  // com mais de uma pergunta, a mais recente vem para o topo da tela
  const several = pending ? messages.length > 0 : lastQuestion > 0;
  useEffect(() => {
    if (several) latest.current?.scrollIntoView?.({ block: "start" });
  }, [several, pending, id, messages.length]);

  return (
    <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
      <aside aria-label="Conversas" className="hidden lg:block">
        <div className="sticky top-6">
          <Link to="/chat" className={`${buttonClass("quiet")} w-full`}>
            <MessageSquarePlus size={18} aria-hidden /> Nova conversa
          </Link>
          <div className="mt-4 max-h-[calc(100dvh-8rem)] overflow-x-hidden overflow-y-auto px-2">
            {past.length > 0 ? (
              <ConversationList items={past} current={id} />
            ) : (
              conversations.data && (
                <p className="text-sm text-muted">Suas conversas ficam guardadas aqui.</p>
              )
            )}
          </div>
        </div>
      </aside>

      <div className="flex min-h-[calc(100dvh-11.5rem)] min-w-0 flex-col lg:min-h-[calc(100dvh-4rem)]">
        {user?.is_demo && (
          <p className="mb-4 rounded-xl bg-tint px-4 py-3 text-sm">
            Conta compartilhada: outras pessoas veem as conversas feitas aqui.
          </p>
        )}

        <div className="mb-6 flex flex-wrap items-start gap-x-4 lg:hidden">
          {past.length > 0 && (
            <details className="min-w-0 flex-1 basis-36 text-sm">
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">
                Conversas anteriores
              </summary>
              <div className="max-h-64 overflow-x-hidden overflow-y-auto px-2">
                <ConversationList items={past} current={id} />
              </div>
            </details>
          )}
          {id && (
            <Link to="/chat" className={buttonClass("quiet")}>
              <MessageSquarePlus size={18} aria-hidden /> Nova conversa
            </Link>
          )}
        </div>

        {id ? (
          <h1 className="sr-only">{conversation.data?.title ?? "Conversa"}</h1>
        ) : (
          !pending && (
            <div className="mb-6">
              <PageTitle>O que você quer conferir?</PageTitle>
              <p className="mt-2 text-muted">
                A resposta vem com o trecho e a página de onde saiu.
              </p>
            </div>
          )
        )}

        <div>
          {conversation.isLoading && <Loading />}
          <Alert>{conversation.error && errorText(conversation.error)}</Alert>
          {messages.map((m, index) =>
            m.role === "user" ? (
              <div
                key={m.id}
                ref={index === lastQuestion && !pending ? latest : undefined}
                className="mb-5 scroll-mt-20 not-first:mt-10 lg:scroll-mt-6"
              >
                <h2 className="ml-auto w-fit max-w-[46ch] rounded-2xl rounded-br-sm bg-action px-5 py-3 text-lg leading-snug font-semibold text-action-ink wrap-anywhere">
                  {m.content}
                </h2>
              </div>
            ) : (
              <Answer
                key={m.id}
                message={m}
                onOpen={open}
                fresh={fresh && index === messages.length - 1}
              />
            ),
          )}
          {pending && (
            <div ref={latest} className="min-h-40 scroll-mt-20 not-first:mt-10 lg:scroll-mt-6">
              <Waiting question={send.variables} />
            </div>
          )}
          <Alert>{openError || (remove.error && errorText(remove.error))}</Alert>
        </div>

        {documents.isLoading ? (
          <Loading />
        ) : ready.length === 0 ? (
          <div className="mt-6 max-w-md">
            <p className="mb-4">
              Para perguntar, é preciso ter pelo menos um documento pronto na biblioteca.
            </p>
            <Link to="/biblioteca" className={buttonClass()}>
              Ir para a biblioteca
            </Link>
          </div>
        ) : (
          <div className={id ? "sticky bottom-16 z-10 -mx-4 mt-auto bg-canvas px-4 pt-4 pb-2 md:-mx-2 md:px-2 lg:bottom-0" : ""}>
            <QuestionBox ask={ask} suggest={!id} />
            <div className="mt-2 flex min-h-6 items-center justify-between gap-4 px-1 text-sm text-muted">
              <p>Confira sempre a página citada.</p>
              {id && !user?.is_demo && (
                <Button
                  variant="danger"
                  className="border-transparent! bg-transparent! px-2! text-muted! hover:text-bad!"
                  aria-label="Excluir conversa"
                  disabled={remove.isPending}
                  onClick={() => confirm("Excluir esta conversa?") && remove.mutate(id)}
                >
                  <Trash2 size={16} aria-hidden /> Excluir
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
