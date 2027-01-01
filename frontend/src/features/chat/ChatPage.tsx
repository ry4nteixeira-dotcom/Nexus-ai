import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, History, MessageSquarePlus, Trash2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Alert, Block, buttonClass, ConfirmButton, Disclosure, Loading, PageTitle, Problem } from "../../components/ui";
import { api, errorText } from "../../lib/api/client";
import type { Conversation, Page, Source, User } from "../../lib/api/types";
import { period, plural } from "../../lib/format";
import { openDocument } from "../../lib/openSource";
import { Answer } from "./Answer";
import { DocumentFan, SHOWN } from "./DocumentFan";
import { QuestionBox } from "./QuestionBox";
import { conversationQuery, useAsk, useDocuments } from "./useAsk";
import { bubble, Waiting } from "./Waiting";

function ConversationList({ items, current }: { items: Conversation[]; current?: string }) {
  const groups = new Map<string, Conversation[]>();
  for (const c of items) {
    const when = period(c.updated_at);
    groups.set(when, [...(groups.get(when) ?? []), c]);
  }
  return [...groups].map(([when, group]) => (
    <section key={when} aria-label={when} className="not-first:mt-5">
      <h2 className="px-3 pb-1 text-xs text-muted">{when}</h2>
      <ul className="space-y-0.5">
        {group.map((c) => (
          <li key={c.id}>
            <Link
              to={`/chat/${c.id}`}
              aria-current={c.id === current ? "page" : undefined}
              title={c.title}
              className="flex min-h-11 items-center rounded-xl px-3 text-sm text-muted transition-colors duration-150 hover:bg-tint/50 hover:text-ink aria-[current=page]:bg-tint aria-[current=page]:font-semibold aria-[current=page]:text-ink lg:min-h-10"
            >
              <span className="truncate">{c.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  ));
}

export function ChatPage({ user }: { user?: User }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const client = useQueryClient();
  const [openError, setOpenError] = useState("");
  const latest = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  const documents = useDocuments();
  const conversations = useQuery({
    queryKey: ["conversations"],
    queryFn: () => api<Page<Conversation>>("/conversations?limit=50"),
  });
  const conversation = useQuery({ ...conversationQuery(id), enabled: Boolean(id) });

  const ready = (documents.data?.items ?? []).filter((d) => d.status === "ready");
  // vindo da página de um documento, a pergunta já começa limitada a ele
  const from: string | undefined = location.state?.document;
  const ask = useAsk(id, ready, from ? [from] : []);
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
  const failed = conversation.error ?? (documents.data ? null : documents.error);
  const reload = () => {
    for (const query of [documents, conversations, conversation]) if (query.error) void query.refetch();
  };
  const lostList = conversations.error && !conversations.data && (
    <button
      type="button"
      onClick={() => void conversations.refetch()}
      className="min-h-11 text-left text-sm font-semibold text-accent underline underline-offset-4"
    >
      Carregar conversas anteriores
    </button>
  );
  // o marca-texto só se move na resposta que acabou de chegar
  const fresh = Boolean(id) && (send.data === id || Boolean(location.state?.fresh));

  // com mais de uma pergunta, a mais recente vem para o topo da tela
  // da primeira pergunta em diante, o campo vai para o pé da tela
  const talking = Boolean(id) || pending;
  const several = pending ? messages.length > 0 : lastQuestion > 0;
  useEffect(() => {
    if (several) latest.current?.scrollIntoView?.({ block: "start", behavior: pending && !reduced ? "smooth" : "auto" });
  }, [several, pending, id, messages.length, reduced]);

  return (
    <div className="lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10">
      <aside aria-label="Conversas" className="hidden lg:block">
        <div className="sticky top-6">
          <Link to="/chat" className={`${buttonClass("quiet")} w-full`}>
            <MessageSquarePlus size={18} aria-hidden /> Nova conversa
          </Link>
          <div className="mt-5 max-h-[calc(100dvh-9rem)] overflow-x-hidden overflow-y-auto overscroll-contain">
            {past.length > 0 ? (
              <ConversationList items={past} current={id} />
            ) : (
              lostList ||
              (conversations.data && (
                <p className="text-sm text-muted">Suas conversas ficam guardadas aqui.</p>
              ))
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

        {(past.length > 0 || id || conversations.isLoading || lostList) && (
          <div className="mb-6 flex min-h-11 items-center justify-between gap-3 lg:hidden">
            {lostList}
            {past.length > 0 && (
              <Disclosure
                className="font-semibold"
                panelClass="top-full left-0 mt-1 max-h-80 origin-top-left"
                label={
                  <>
                    <History size={18} aria-hidden className="shrink-0 text-accent" />
                    Conversas anteriores
                    <ChevronDown
                      size={16}
                      aria-hidden
                      className="shrink-0 text-muted transition-transform duration-150 ease-out group-open:rotate-180"
                    />
                  </>
                }
              >
                <ConversationList items={past} current={id} />
              </Disclosure>
            )}
            {id && (
              <Link to="/chat" aria-label="Nova conversa" className={`${buttonClass("quiet")} ml-auto shrink-0`}>
                <MessageSquarePlus size={18} aria-hidden /> Nova
              </Link>
            )}
          </div>
        )}
        {id && <h1 className="sr-only">{conversation.data?.title ?? "Conversa"}</h1>}
        {!talking && (
          <div className="mx-auto mt-auto w-full max-w-2xl text-center">
            <PageTitle>O que você quer conferir?</PageTitle>
            <p className="mx-auto mt-2 max-w-md text-muted">
              {/* no celular só cabe o que ensina a usar as folhas */}
              <span className={documents.isLoading || ready.length > 1 ? "max-md:hidden" : ""}>
                A resposta vem com o trecho e a página de onde saiu.{" "}
              </span>
              {(documents.isLoading || ready.length > 1) && "Toque em uma folha para perguntar só a ela."}
              {ready.length > SHOWN &&
                ` Mais ${plural(ready.length - SHOWN, "documento", "documentos")} no menu.`}
            </p>
            {documents.isLoading && <div className="h-38 md:h-42" />}
            {ready.length > 0 && (
              <DocumentFan documents={ready} chosen={ask.chosen} onChange={ask.setChosen} />
            )}
          </div>
        )}
        <div>
          {conversation.isLoading && (
            <Loading>
              <div className="xl:pr-82">
                <Block className="ml-auto h-12 w-3/5 rounded-xl" />
                <div className="mt-5 max-w-[65ch] space-y-4 rounded-xl border border-line bg-surface p-6">
                  <Block className="h-4" />
                  <Block className="h-4 w-11/12" />
                  <Block className="h-4 w-3/5" />
                </div>
              </div>
            </Loading>
          )}
          {failed && (
            <div className={talking ? "" : "mx-auto mt-6 max-w-2xl"}>
              <Problem
                error={failed}
                busy={documents.isFetching || conversation.isFetching}
                onRetry={reload}
              />
            </div>
          )}
          {messages.map((m, index) =>
            m.role === "user" ? (
              <div
                key={m.id}
                ref={index === lastQuestion && !pending ? latest : undefined}
                className="mb-5 scroll-mt-20 not-first:mt-12 lg:scroll-mt-10 xl:pr-82"
              >
                <h2 className={bubble}>{m.content}</h2>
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
            <div ref={latest} className="scroll-mt-20 pb-8 not-first:mt-12 lg:scroll-mt-10 xl:pr-82">
              <Waiting question={send.variables} />
            </div>
          )}
          <Alert>{openError || (remove.error && errorText(remove.error))}</Alert>
        </div>

        {documents.error && !documents.data ? (
          <div className="mb-auto" />
        ) : documents.data && ready.length === 0 ? (
          <div className="mx-auto mt-6 mb-auto max-w-md text-center">
            <p className="mb-4">
              Para perguntar, é preciso ter pelo menos um documento pronto na biblioteca.
            </p>
            <Link to="/biblioteca" className={buttonClass()}>
              Ir para a biblioteca
            </Link>
          </div>
        ) : (
          <motion.div
            // ao enviar a primeira pergunta, o campo desliza do centro para o pé da tela
            layout={reduced ? false : "position"}
            layoutDependency={talking}
            transition={{ type: "spring", bounce: 0, duration: 0.45 }}
            className={
              talking
                ? "sticky bottom-16 z-10 -mx-4 mt-auto bg-canvas px-4 pb-2 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-10 before:bg-linear-to-t before:from-canvas before:to-transparent md:-mx-2 md:px-2 lg:bottom-0 xl:mr-80 xl:pb-4"
                : // no celular ocupa a mesma largura que no pé da tela: desliza só para baixo
                  "relative z-10 -mx-4 mb-auto px-4 md:mx-auto md:w-full md:max-w-2xl md:px-0"
            }
          >
            <QuestionBox ask={ask} suggest={!talking} centered />
            <div
              className={`mt-1 flex items-center gap-4 px-1 text-xs text-muted md:text-sm ${talking ? "min-h-11 justify-between" : "min-h-8 justify-center"}`}
            >
              <p>Confira sempre a página citada.</p>
              {id && !user?.is_demo && (
                <ConfirmButton
                  className="border-transparent! bg-transparent! px-2! text-muted! hover:text-bad!"
                  aria-label="Excluir conversa"
                  disabled={remove.isPending}
                  title="Excluir esta conversa?"
                  about="As perguntas e as respostas são apagadas, e não dá para desfazer. Seus documentos continuam na biblioteca."
                  action="Excluir conversa"
                  onConfirm={() => remove.mutate(id)}
                >
                  <Trash2 size={16} aria-hidden /> Excluir
                </ConfirmButton>
              )}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
