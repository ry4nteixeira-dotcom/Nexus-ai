import { useQuery } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, FileUp, MessageSquare } from "lucide-react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useId, type ReactNode } from "react";
import { Link } from "react-router";
import { Block, buttonClass, FileName, Loading, PageTitle, Panel, Problem } from "../../components/ui";
import { api } from "../../lib/api/client";
import type { Dashboard, Document, Meter, User } from "../../lib/api/types";
import { formatWhen, plural, quotaReset } from "../../lib/format";
import { QuestionBox } from "../chat/QuestionBox";
import { Waiting } from "../chat/Waiting";
import { useAsk, useDocuments } from "../chat/useAsk";
import { StatusBadge } from "../library/LibraryPage";
import { failureText } from "../library/status";
import { AreaChart } from "./AreaChart";

type StatProps = { title: string; value: string | number; hint: string };

function Stat({ title, value, hint }: StatProps) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="min-w-0">
      <p className="text-3xl font-bold tracking-tight tabular-nums">{value}</p>
      <p id={id} className="mt-1 text-sm font-semibold">
        {title}
      </p>
      <p className="text-sm text-muted">{hint}</p>
    </div>
  );
}

function QuotaBar({ label, meter }: { label: string; meter: Meter }) {
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="font-semibold">
          {meter.used} de {meter.limit}
        </span>
      </div>
      <progress
        aria-label={label}
        value={meter.used}
        max={meter.limit}
        className="mt-2 block h-2 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-accent"
      />
    </div>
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
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-tint text-sm font-bold text-accent">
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
  conversation_updated: { text: "Conversa", icon: MessageSquare, tone: "bg-tint text-accent", to: "/chat/" },
};

function Activity({ items }: { items: Dashboard["recent_activity"] }) {
  return (
    <ul className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-4 md:grid-cols-2">
      {items.slice(0, 6).map((a) => {
        const { text, icon: Icon, tone, to } = ACTIVITY[a.type];
        return (
          <li key={`${a.type}-${a.target_id}-${a.at}`} className="relative flex items-start gap-3">
            <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone}`}>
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
    <Panel title="Pedem atenção">
      <ul className="-mt-2 divide-y divide-line">
        {documents.length === 0 && (
          <li className="py-3">
            <Loading>
              <Block className="h-5 w-3/4" />
              <Block className="mt-2 h-4 w-1/2" />
            </Loading>
          </li>
        )}
        {documents.map((d) => (
          <li key={d.id} className="relative py-3">
            <div className="flex items-baseline justify-between gap-4">
              <Link
                to={`/biblioteca/${d.id}`}
                title={d.filename}
                className="min-w-0 font-medium wrap-anywhere underline-offset-4 after:absolute after:inset-0 hover:underline"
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
    </Panel>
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
            <div className="mt-6 h-62 rounded-3xl bg-tint max-md:h-85" />
            <Panel className="mt-5">
              <Block className="h-5 w-40" />
              <div className="mt-5 grid grid-cols-2 gap-6 lg:grid-cols-4">
                {[0, 1, 2, 3].map((n) => (
                  <div key={n}>
                    <Block className="h-9 w-14" />
                    <Block className="mt-2 h-4 w-28" />
                    <Block className="mt-2 h-4 w-20" />
                  </div>
                ))}
              </div>
            </Panel>
          </Loading>
        )}
      </div>
    );
  }
  const { documents, answers } = data;
  const asked = data.usage.reduce((sum, d) => sum + d.questions, 0);
  const answered = answers.with_source + answers.refused;
  const attention = all.filter((d) => d.status !== "ready").slice(0, 4);
  // a coluna já nasce no lugar enquanto a lista não chega
  const showAttention =
    attention.length > 0 || (list.isLoading && documents.failed + documents.pending > 0);
  // conta nova: os passos bastam, sem quatro zeros e um gráfico vazio
  const started = documents.total > 0 || asked > 0;

  const activity = data.recent_activity ?? [];

  return (
    <div className="space-y-5">
      <div>
        <Greeting>
          <PageTitle>Olá, {user.name}</PageTitle>
          <p className="mt-1 text-muted">
            {documents.ready > 0
              ? `Você tem ${plural(documents.ready, "documento pronto", "documentos prontos")} para perguntas.`
              : "Sua biblioteca ainda não tem documentos prontos."}
          </p>
        </Greeting>
        {documents.ready > 0 && (
          <div className="relative mt-6 rounded-3xl bg-tint p-4 md:p-6">
            <h2 className="mb-3 text-lg font-bold">O que você quer conferir hoje?</h2>
            {ask.send.isPending ? (
              <Waiting question={ask.send.variables} />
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

      {started && (
      <>
      <Panel title="Sua conta em números">
        <div className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4">
          <Stat
            title="Documentos prontos"
            value={documents.ready}
            hint={`${plural(documents.total, "documento", "documentos")} no total`}
          />
          <Stat title="Páginas indexadas" value={data.pages} hint="Disponíveis para busca" />
          <Stat title="Perguntas em 14 dias" value={asked} hint={`${data.quota.questions.used} hoje`} />
          <Stat
            title="Respostas com fonte"
            value={answered ? `${Math.round((answers.with_source / answered) * 100)}%` : "–"}
            hint={
              answered
                ? `${plural(answers.refused, "recusa", "recusas")} por falta de evidência`
                : "Ainda sem respostas"
            }
          />
        </div>
      </Panel>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-3">
        <Panel title="Perguntas por dia" className="lg:col-span-2">
          <AreaChart days={data.usage} />
        </Panel>
        <Panel title="Cota de hoje">
          <div className="space-y-5">
            <QuotaBar label="Perguntas" meter={data.quota.questions} />
            <QuotaBar label="Envios" meter={data.quota.uploads} />
          </div>
          <p className="mt-5 text-sm text-muted">Renova às {quotaReset()}.</p>
        </Panel>

        {showAttention && (
          <div className="min-w-0 lg:col-start-3 lg:row-start-2">
            <Attention documents={attention} />
          </div>
        )}
        <div className={`min-w-0 space-y-5 ${showAttention ? "lg:col-span-2 lg:col-start-1 lg:row-start-2" : "lg:col-span-3"}`}>
          {documents.total > 0 && (
            <Panel
              title="Conversas recentes"
            >
              {data.recent_conversations.length === 0 ? (
                <p className="text-muted">Suas perguntas ficam guardadas aqui para reler depois.</p>
              ) : (
                <ul className="-mx-3 -mb-2">
                  {data.recent_conversations.map((c) => (
                    <li key={c.id}>
                      <Link
                        to={`/chat/${c.id}`}
                        className="flex min-h-12 flex-wrap items-center justify-between gap-x-6 rounded-xl px-3 py-2.5 transition-colors hover:bg-sunken"
                      >
                        <span className="min-w-0 font-semibold wrap-anywhere">{c.title}</span>
                        <span className="text-sm text-muted first-letter:uppercase">{formatWhen(c.updated_at)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
          {activity.length > 0 && (
            <Panel title="Atividade recente">
              <Activity items={activity} />
            </Panel>
          )}
        </div>
      </div>
      </>
      )}
    </div>
  );
}
