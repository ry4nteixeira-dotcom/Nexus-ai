import { useQuery } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, FileUp } from "lucide-react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useId, type ReactNode } from "react";
import { Link } from "react-router";
import { Cover } from "../../components/Poster";
import { Block, buttonClass, FileName, Loading, PageTitle, Panel, Problem } from "../../components/ui";
import { api } from "../../lib/api/client";
import type { Dashboard, Document, User } from "../../lib/api/types";
import { formatWhen, plural, quotaReset } from "../../lib/format";
import { QuestionBox } from "../chat/QuestionBox";
import { Waiting } from "../chat/Waiting";
import { useAsk, useDocuments } from "../chat/useAsk";
import { StatusBadge } from "../library/StatusBadge";
import { failureText } from "../library/status";

/** Um número da conta: grande na serifa, com o nome embaixo. */
function Stat({ title, value }: { title: string; value: string | number }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col-reverse justify-end gap-1">
      <p id={id} className="text-sm text-muted">
        {title}
      </p>
      <p className="display text-3xl tabular-nums md:text-4xl">{value}</p>
    </div>
  );
}

/** Seção com título na serifa; o espaço separa, sem linha. */
function Section({ title, className = "", children }: { title: string; className?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={`min-w-0 ${className}`}>
      <h2 id={id} className="display mb-4 text-2xl md:text-3xl">
        {title}
      </h2>
      {children}
    </section>
  );
}

const STEPS = [
  ["Envie um PDF", "Contrato, política, manual ou proposta, com texto selecionável."],
  ["Espere ficar pronto", "O texto é dividido por página e indexado."],
  ["Pergunte em português", "A resposta vem com o trecho e a página para conferir."],
];

function FirstSteps() {
  return (
    <Panel title="Comece por aqui">
      <ol className="grid gap-5 md:grid-cols-3">
        {STEPS.map(([title, text], index) => (
          <li key={title} className="flex gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-night text-sm font-bold text-white">
              {index + 1}
            </span>
            <div>
              <p className="font-semibold">{title}</p>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <Link to="/biblioteca" className={`${buttonClass()} mt-6`}>
        <FileUp size={18} aria-hidden /> Enviar o primeiro PDF
      </Link>
    </Panel>
  );
}

const ACTIVITY = {
  document_uploaded: { text: "Enviado", icon: FileUp, tone: "bg-info-tint text-info", to: "/biblioteca/" },
  document_ready: { text: "Pronto para perguntas", icon: CircleCheck, tone: "bg-ok-tint text-ok", to: "/biblioteca/" },
  document_failed: { text: "Não foi processado", icon: CircleAlert, tone: "bg-bad-tint text-bad", to: "/biblioteca/" },
};

type DocumentEvent = Dashboard["recent_activity"][number] & { type: keyof typeof ACTIVITY };

function Activity({ items }: { items: DocumentEvent[] }) {
  return (
    <ul className="space-y-4 pt-1">
      {items.map((a) => {
        const { text, icon: Icon, tone, to } = ACTIVITY[a.type];
        return (
          <li key={`${a.type}-${a.target_id}-${a.at}`} className="relative flex items-start gap-3">
            <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-full ${tone}`}>
              <Icon size={17} />
            </span>
            <div className="min-w-0 text-sm">
              <Link to={`${to}${a.target_id}`} className="block truncate font-semibold underline-offset-4 after:absolute after:-inset-y-1.5 after:inset-x-0 hover:underline">
                {a.label}
              </Link>
              <p className="text-muted">
                {text}, {formatWhen(a.at)}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** O que ainda não dá para perguntar, com o motivo. Some quando está tudo pronto. */
function Attention({ documents }: { documents: Document[] }) {
  return (
    <Section title="Pedem atenção">
      <ul className="card divide-y divide-line rounded-2xl px-5 md:px-6">
        {documents.length === 0 && (
          <li className="py-5">
            <Loading>
              <Block className="h-5 w-3/4" />
              <Block className="mt-2 h-4 w-1/2" />
            </Loading>
          </li>
        )}
        {documents.map((d) => (
          <li key={d.id} className="relative py-5">
            <div className="flex items-baseline justify-between gap-4">
              <Link
                to={`/biblioteca/${d.id}`}
                title={d.filename}
                className="min-w-0 font-semibold wrap-anywhere underline-offset-4 after:absolute after:inset-0 hover:underline"
              >
                <span className="line-clamp-3">
                  <FileName>{d.filename}</FileName>
                </span>
              </Link>
              <StatusBadge status={d.status} />
            </div>
            <p className="mt-0.5 text-sm text-muted">
              {d.status === "failed" ? failureText(d) : "Fica disponível assim que terminar."}
            </p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Parallax: ao rolar, a saudação fica para trás e some enquanto a página passa por cima. */
function Greeting({ children }: { children: ReactNode }) {
  const { scrollY } = useScroll();
  const reduce = useReducedMotion();
  const y = useTransform(scrollY, [0, 240], [0, reduce ? 0 : 110]);
  const opacity = useTransform(scrollY, [40, 200], [1, reduce ? 1 : 0]);
  return <motion.div style={{ y, opacity }}>{children}</motion.div>;
}

export function DashboardPage({ user }: { user: User }) {
  const query = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api<Dashboard>("/dashboard"),
    refetchInterval: (q) => (q.state.data?.documents.pending ? 3000 : false),
  });
  const list = useDocuments();
  const all = list.data?.items ?? [];
  const ask = useAsk(
    undefined,
    all.filter((d) => d.status === "ready"),
  );
  const data = query.data;
  if (!data) {
    return (
      <div>
        <PageTitle>Olá, {user.name}</PageTitle>
        {query.error ? (
          <div className="mt-6">
            <Problem error={query.error} busy={query.isFetching} onRetry={() => void query.refetch()} />
          </div>
        ) : (
          <Loading>
            <Block className="mt-2 h-4 w-64 max-w-full" />
            <div className="mt-6 h-64 rounded-2xl bg-cobalt md:h-96 md:rounded-3xl" />
            <Block className="mt-8 h-24" />
          </Loading>
        )}
      </div>
    );
  }
  const { documents, answers } = data;
  const covers = all.filter((d) => d.status === "ready").slice(0, 3);
  const asked = data.usage.reduce((sum, d) => sum + d.questions, 0);
  const answered = answers.with_source + answers.refused;
  const attention = all.filter((d) => d.status !== "ready").slice(0, 4);
  // a seção já nasce no lugar enquanto a lista não chega
  const showAttention =
    attention.length > 0 || (list.isLoading && documents.failed + documents.pending > 0);
  // conta nova: os passos bastam, sem uma fileira de zeros
  const started = documents.total > 0 || asked > 0;
  // conversas já têm seção própria, e o que pede atenção aparece uma vez só
  const shownAbove = new Set(attention.map((d) => d.id));
  const activity = data.recent_activity
    .filter((a): a is DocumentEvent => a.type !== "conversation_updated" && !shownAbove.has(a.target_id))
    .slice(0, 4);
  const { questions, uploads } = data.quota;

  return (
    <div className="stagger space-y-12 md:space-y-16">
      {/* a mesa de leitura: as capas que passam por trás são os documentos da própria conta */}
      <div className="cobalt relative isolate overflow-clip rounded-2xl bg-canvas px-4 pt-7 pb-5 md:rounded-3xl md:p-10">
        <div aria-hidden className="wheel top-4 left-[79%] -z-10 max-xl:hidden">
          {covers.map((d, i) => (
            <div
              key={d.id}
              className="wheel-card"
              style={{ rotate: `${(covers.length - 1 - 2 * i) * 3.5}deg`, animationDelay: `${160 + i * 70}ms` }}
            >
              <Cover document={d} className="h-52 w-40 rounded-xl shadow-[0_24px_40px_-16px_rgb(6_12_60/0.6)]" />
            </div>
          ))}
        </div>
        <Greeting>
          <div className="wrap-anywhere xl:max-w-md">
            <PageTitle>Olá, {user.name}</PageTitle>
          </div>
          <p className="mt-2 text-muted">
            {documents.ready > 0
              ? `Você tem ${plural(documents.ready, "documento pronto", "documentos prontos")} para perguntas.`
              : "Sua biblioteca ainda não tem documentos prontos."}
          </p>
        </Greeting>
        {documents.ready > 0 && (
          <div className="relative mt-8 md:mt-10 xl:mt-28">
            <h2 className="mb-3 font-semibold">O que você quer conferir hoje?</h2>
            {ask.send.isPending ? (
              <div className="day">
                <Waiting question={ask.send.variables} />
              </div>
            ) : (
              <QuestionBox ask={ask} suggest />
            )}
          </div>
        )}
        {documents.ready === 0 && documents.total > 0 && (
          <Link to="/biblioteca" className={`${buttonClass()} mt-6`}>
            Abrir biblioteca
          </Link>
        )}
      </div>

      {documents.total === 0 && <FirstSteps />}

      {showAttention && <Attention documents={attention} />}

      {started && (
        <>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-3 lg:gap-10">
            <Section title="Conversas recentes" className="lg:col-span-2">
              {data.recent_conversations.length === 0 ? (
                <p className="text-muted">Suas perguntas ficam guardadas aqui para reler depois.</p>
              ) : (
                <ul className="card rounded-2xl p-2">
                  {data.recent_conversations.map((c) => (
                    <li key={c.id}>
                      <Link
                        to={`/chat/${c.id}`}
                        className="flex min-h-14 flex-wrap items-center justify-between gap-x-6 rounded-xl px-4 py-3 transition-colors hover:bg-sunken"
                      >
                        <span className="min-w-0 font-semibold wrap-anywhere">{c.title}</span>
                        <span className="text-sm text-muted first-letter:uppercase">{formatWhen(c.updated_at)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
            {activity.length > 0 && (
              <Section title="Atividade recente">
                <Activity items={activity} />
              </Section>
            )}
          </div>

          <footer className="space-y-6">
            <div className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
              <Stat title="Documentos prontos" value={`${documents.ready} de ${documents.total}`} />
              <Stat title="Páginas indexadas" value={data.pages} />
              <Stat title="Perguntas em 14 dias" value={asked} />
              <Stat
                title="Respostas com fonte"
                value={answered ? `${answers.with_source} de ${answered}` : "Ainda sem respostas"}
              />
            </div>
            {/* em telas largas, as perguntas do dia já estão no menu lateral */}
            <p className="text-sm text-muted">
              Hoje: <span className="lg:hidden">{questions.used} de {questions.limit} perguntas, </span>
              {uploads.used} de {uploads.limit} envios. Renova às {quotaReset()}.
            </p>
          </footer>
        </>
      )}
    </div>
  );
}
