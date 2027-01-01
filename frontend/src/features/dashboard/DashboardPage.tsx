import { useQuery } from "@tanstack/react-query";
import {
  CircleAlert,
  CircleCheck,
  FileUp,
  MessageSquare,
} from "lucide-react";
import { useId } from "react";
import { Link } from "react-router";
import { Alert, buttonClass, Loading, PageTitle, Panel } from "../../components/ui";
import { api, errorText } from "../../lib/api/client";
import type { Dashboard, Meter, User } from "../../lib/api/types";
import { formatDate, plural } from "../../lib/format";
import { AreaChart } from "./AreaChart";

const ACTIVITY = {
  document_uploaded: { label: "Enviado", icon: FileUp, tone: "text-info" },
  document_ready: { label: "Pronto para perguntas", icon: CircleCheck, tone: "text-ok" },
  document_failed: { label: "Falhou no processamento", icon: CircleAlert, tone: "text-bad" },
  conversation_updated: { label: "Conversa", icon: MessageSquare, tone: "text-muted" },
};

type StatProps = { title: string; value: string | number; hint: string };

function Stat({ title, value, hint }: StatProps) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="min-w-0 py-3">
      <p id={id} className="text-sm text-muted">
        {title}
      </p>
      <p className="text-2xl font-semibold tracking-tight">{value}</p>
      <p className="text-xs text-muted">{hint}</p>
    </div>
  );
}

function QuotaBar({ label, meter }: { label: string; meter: Meter }) {
  const spent = meter.used >= meter.limit;
  return (
    <div>
      <div className="flex justify-between gap-2 text-sm">
        <span>
          {label}
          {spent && <span className="ml-2 font-semibold text-bad">Esgotada</span>}
        </span>
        <span className="font-semibold">
          {meter.used} de {meter.limit}
        </span>
      </div>
      <progress
        aria-label={label}
        value={meter.used}
        max={meter.limit}
        data-spent={spent}
        className="mt-1.5 block h-2 w-full overflow-hidden rounded-sm [&::-moz-progress-bar]:bg-action [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-action data-[spent=true]:[&::-moz-progress-bar]:bg-bad data-[spent=true]:[&::-webkit-progress-value]:bg-bad"
      />
    </div>
  );
}

function Attention({ data }: { data: Dashboard }) {
  const { failed } = data.documents;
  const { uploads, questions } = data.quota;
  const out = [
    uploads.used >= uploads.limit && "Os envios de hoje acabaram. Reiniciam às 00h UTC.",
    questions.used >= questions.limit && "As perguntas de hoje acabaram. Reiniciam às 00h UTC.",
  ].filter(Boolean);
  if (!failed && !out.length) return null;
  return (
    <section aria-labelledby="atencao" className="rounded-md border border-bad bg-surface p-4">
      <h2 id="atencao" className="flex items-center gap-2 font-semibold">
        <CircleAlert size={18} aria-hidden className="text-bad" /> Precisa de atenção
      </h2>
      <ul className="mt-1 text-sm">
        {failed > 0 && (
          <li>
            <Link
              to="/biblioteca"
              className="inline-flex min-h-11 items-center font-semibold text-link underline underline-offset-4"
            >
              {plural(failed, "documento falhou", "documentos falharam")} no processamento
            </Link>
          </li>
        )}
        {out.map((text) => (
          <li key={String(text)} className="py-2">
            {text}
          </li>
        ))}
      </ul>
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
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-active text-sm font-semibold text-action">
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

export function DashboardPage({ user }: { user: User }) {
  const query = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api<Dashboard>("/dashboard"),
    refetchInterval: (q) => (q.state.data?.documents.pending ? 3000 : false),
  });
  if (query.isLoading) return <Loading />;
  const data = query.data;
  if (!data) return <Alert>{errorText(query.error)}</Alert>;
  const { documents, answers } = data;
  const asked = data.usage.reduce((sum, d) => sum + d.questions, 0);
  const answered = answers.with_source + answers.refused;

  const statuses = [
    { label: "Prontos", value: documents.ready, color: "var(--ok)" },
    { label: "Em processamento", value: documents.pending, color: "var(--info)" },
    { label: "Com falha", value: documents.failed, color: "var(--bad)" },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <PageTitle>Olá, {user.name}</PageTitle>
          <p className="mt-1 text-muted">
            {documents.ready > 0
              ? `Você tem ${plural(documents.ready, "documento pronto", "documentos prontos")} para perguntas.`
              : "Sua biblioteca ainda não tem documentos prontos."}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to="/biblioteca" className={buttonClass("quiet")}>
            Abrir biblioteca
          </Link>
          {documents.ready > 0 && (
            <Link to="/chat" className={buttonClass()}>
              Fazer uma pergunta
            </Link>
          )}
        </div>
      </div>

      <Attention data={data} />

      <div className="grid grid-cols-2 gap-x-6 border-y border-line lg:grid-cols-4">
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

      {documents.total === 0 && <FirstSteps />}

      <div className="grid gap-8 lg:grid-cols-3">
        <Panel title="Atividade recente" className="lg:col-span-2">
          {data.recent_activity.length === 0 ? (
            <p className="text-muted">Nada por aqui ainda. O primeiro passo é enviar um PDF.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.recent_activity.map((a) => {
                const { label, icon: Icon, tone } = ACTIVITY[a.type];
                const base = a.type === "conversation_updated" ? "/chat" : "/biblioteca";
                return (
                  <li key={`${a.type}-${a.target_id}`} className="flex gap-3 py-3">
                    <Icon size={18} aria-hidden className={`mt-0.5 shrink-0 ${tone}`} />
                    <div className="min-w-0">
                      <Link
                        to={`${base}/${a.target_id}`}
                        className="font-medium wrap-anywhere underline-offset-4 hover:underline"
                      >
                        {a.label}
                      </Link>
                      <p className="text-sm text-muted">
                        {label}, {formatDate(a.at)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
        <Panel title="Cota de hoje">
          <div className="space-y-4">
            <QuotaBar label="Perguntas" meter={data.quota.questions} />
            <QuotaBar label="Envios" meter={data.quota.uploads} />
          </div>
          <p className="mt-4 text-xs text-muted">Reinicia às 00h UTC.</p>
        </Panel>
        <Panel title="Perguntas por dia" className="lg:col-span-2">
          <AreaChart days={data.usage} />
        </Panel>
        <Panel title="Situação dos documentos">
          <div aria-hidden className="flex h-3 gap-0.5 bg-sunken">
            {statuses.map((s) =>
              s.value ? <span key={s.label} style={{ flex: s.value, background: s.color }} /> : null,
            )}
          </div>
          <ul className="mt-3 divide-y divide-line">
            {statuses.map((s) => (
              <li key={s.label} className="flex items-center gap-3 py-2.5 text-sm">
                <span aria-hidden className="size-2.5" style={{ background: s.color }} />
                <span className="flex-1">{s.label}</span>
                <span className="font-semibold">{s.value}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
