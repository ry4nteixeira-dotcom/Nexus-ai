import { useQuery } from "@tanstack/react-query";
import { FileUp } from "lucide-react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useId, type ReactNode } from "react";
import { Link } from "react-router";
import { Alert, buttonClass, Loading, PageTitle, Panel } from "../../components/ui";
import { api, errorText } from "../../lib/api/client";
import type { Dashboard, Document, Meter, User } from "../../lib/api/types";
import { formatDate, plural } from "../../lib/format";
import { QuestionBox, Waiting } from "../chat/QuestionBox";
import { useAsk, useDocuments } from "../chat/useAsk";
import { StatusBadge } from "../library/LibraryPage";
import { failureText } from "../library/status";
import { AreaChart } from "./AreaChart";

type StatProps = { title: string; value: string | number; hint: string };

function Stat({ title, value, hint }: StatProps) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="min-w-0">
      <p className="text-2xl font-semibold tracking-tight">{value}</p>
      <p id={id} className="text-sm">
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
        className="mt-1.5 block h-1.5 w-full overflow-hidden [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-accent"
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
            <span className="grid size-8 shrink-0 place-items-center bg-mark text-sm font-semibold text-mark-ink">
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

/** O que ainda não dá para perguntar, com o motivo. Some quando está tudo pronto. */
function Attention({ documents }: { documents: Document[] }) {
  return (
    <Panel title="Pedem atenção">
      <ul className="-mt-2 divide-y divide-line">
        {documents.map((d) => (
          <li key={d.id} className="py-3">
            <div className="flex items-baseline justify-between gap-4">
              <Link
                to={`/biblioteca/${d.id}`}
                className="min-w-0 font-medium wrap-anywhere underline-offset-4 hover:underline"
              >
                {d.filename}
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
  if (query.isLoading) return <Loading />;
  const data = query.data;
  if (!data) return <Alert>{errorText(query.error)}</Alert>;
  const { documents, answers } = data;
  const asked = data.usage.reduce((sum, d) => sum + d.questions, 0);
  const answered = answers.with_source + answers.refused;
  const attention = all.filter((d) => d.status !== "ready").slice(0, 4);

  return (
    <div className="space-y-12">
      <div className="max-w-3xl">
        <Greeting>
          <PageTitle>Olá, {user.name}</PageTitle>
          <p className="mt-1 text-muted">
            {documents.ready > 0
              ? `Você tem ${plural(documents.ready, "documento pronto", "documentos prontos")} para perguntas.`
              : "Sua biblioteca ainda não tem documentos prontos."}
          </p>
        </Greeting>
        {documents.ready > 0 && (
          <div className="relative mt-6 bg-canvas">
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

      {documents.total > 0 && (
        <div className="grid gap-x-12 gap-y-10 lg:grid-cols-3">
          <Panel
            title="Conversas recentes"
            className={attention.length > 0 ? "lg:col-span-2" : "lg:col-span-3"}
          >
            {data.recent_conversations.length === 0 ? (
              <p className="text-muted">Suas perguntas ficam guardadas aqui para reler depois.</p>
            ) : (
              <ul className="-mt-2 divide-y divide-line">
                {data.recent_conversations.map((c) => (
                  <li key={c.id}>
                    <Link
                      to={`/chat/${c.id}`}
                      className="group flex flex-wrap items-baseline justify-between gap-x-6 py-3"
                    >
                      <span className="min-w-0 font-medium wrap-anywhere underline-offset-4 group-hover:underline">
                        {c.title}
                      </span>
                      <span className="text-sm text-muted">{formatDate(c.updated_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {attention.length > 0 && <Attention documents={attention} />}
        </div>
      )}

      <Panel title="Uso">
        <div className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4">
          <Stat
            title="Documentos prontos"
            value={documents.ready}
            hint={`${plural(documents.total, "documento", "documentos")} no total`}
          />
          <Stat title="Páginas indexadas" value={data.pages} hint="Disponíveis para busca" />
          <Stat
            title="Perguntas em 14 dias"
            value={asked}
            hint={`${data.quota.questions.used} hoje`}
          />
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
        <div className="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <h3 className="mb-4 text-sm font-semibold">Perguntas por dia</h3>
            <AreaChart days={data.usage} />
          </div>
          <div>
            <h3 className="mb-4 text-sm font-semibold">Cota de hoje</h3>
            <div className="space-y-4">
              <QuotaBar label="Perguntas" meter={data.quota.questions} />
              <QuotaBar label="Envios" meter={data.quota.uploads} />
            </div>
            <p className="mt-4 text-xs text-muted">Reinicia às 00h UTC.</p>
          </div>
        </div>
      </Panel>
    </div>
  );
}
