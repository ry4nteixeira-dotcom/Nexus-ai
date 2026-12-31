import { useQuery } from "@tanstack/react-query";
import {
  BookOpenCheck,
  CircleAlert,
  CircleCheck,
  FileUp,
  Files,
  MessageSquare,
  MessagesSquare,
  Quote,
  type LucideIcon,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useId } from "react";
import { Link } from "react-router";
import { Alert, buttonClass, Loading, PageTitle, Panel } from "../../components/ui";
import { api, errorText } from "../../lib/api/client";
import type { Dashboard, Meter, User } from "../../lib/api/types";
import { formatDate, plural } from "../../lib/format";
import { AreaChart } from "./AreaChart";
import { Ring } from "./Ring";

const ACTIVITY = {
  document_uploaded: { label: "Enviado", icon: FileUp, tone: "text-blue" },
  document_ready: { label: "Pronto para perguntas", icon: CircleCheck, tone: "text-teal" },
  document_failed: { label: "Falhou no processamento", icon: CircleAlert, tone: "text-coral" },
  conversation_updated: { label: "Conversa", icon: MessageSquare, tone: "text-violet" },
};

type CardProps = {
  title: string;
  value: string | number;
  hint: string;
  icon: LucideIcon;
  tint: string;
  chip: string;
};

function StatCard({ title, value, hint, icon: Icon, tint, chip }: CardProps) {
  const id = useId();
  const reduced = useReducedMotion();
  return (
    <motion.div
      role="group"
      aria-labelledby={id}
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={`rounded-2xl border border-line p-4 ${tint}`}
    >
      <div className="flex items-center gap-2">
        <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${chip}`}>
          <Icon size={16} aria-hidden />
        </span>
        <p id={id} className="text-sm font-semibold">
          {title}
        </p>
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </motion.div>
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
        className="mt-1.5 block h-2 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-violet [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-violet"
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
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-lavender text-sm font-bold text-violet">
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
    { label: "Prontos", value: documents.ready, color: "#008a7e" },
    { label: "Em processamento", value: documents.pending, color: "#3d7be0" },
    { label: "Com falha", value: documents.failed, color: "#c24f1c" },
  ];

  return (
    <div className="max-w-6xl space-y-6">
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

      <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Documentos prontos"
          value={documents.ready}
          hint={`${plural(documents.total, "documento", "documentos")} no total`}
          icon={Files}
          tint="bg-tint-violet"
          chip="bg-lavender text-violet"
        />
        <StatCard
          title="Páginas indexadas"
          value={data.pages}
          hint="Disponíveis para busca"
          icon={BookOpenCheck}
          tint="bg-tint-blue"
          chip="bg-blue/15 text-blue-text"
        />
        <StatCard
          title="Perguntas em 14 dias"
          value={asked}
          hint={`${data.quota.questions.used} hoje`}
          icon={MessagesSquare}
          tint="bg-tint-teal"
          chip="bg-teal/15 text-teal"
        />
        <StatCard
          title="Respostas com fonte"
          value={answered ? `${Math.round((answers.with_source / answered) * 100)}%` : "–"}
          hint={
            answered
              ? `${plural(answers.refused, "recusa", "recusas")} por falta de evidência`
              : "Ainda sem respostas"
          }
          icon={Quote}
          tint="bg-tint-coral"
          chip="bg-coral/15 text-coral"
        />
      </div>

      {documents.total === 0 && <FirstSteps />}

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Perguntas por dia" className="lg:col-span-2">
          <AreaChart days={data.usage} />
        </Panel>
        <Panel title="Situação dos documentos">
          <ul className="space-y-3">
            {statuses.map((s) => (
              <li key={s.label} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
                <span aria-hidden className="size-3 rounded-sm" style={{ background: s.color }} />
                <span className="flex-1 text-sm">
                  <span className="font-semibold">{s.label}</span>{" "}
                  <span className="text-muted">{s.value}</span>
                </span>
                <Ring value={s.value} total={documents.total} color={s.color} />
              </li>
            ))}
          </ul>
        </Panel>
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
      </div>
    </div>
  );
}
