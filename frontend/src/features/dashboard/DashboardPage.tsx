import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { Alert, buttonClass, Loading, PageTitle } from "../../components/ui";
import { api, errorText } from "../../lib/api/client";
import type { Dashboard, User } from "../../lib/api/types";
import { formatDate, plural } from "../../lib/format";

const ACTIVITY = {
  document_uploaded: "Enviado",
  document_ready: "Pronto para perguntas",
  document_failed: "Falhou no processamento",
  conversation_updated: "Conversa",
};

export function DashboardPage({ user }: { user: User }) {
  const query = useQuery({ queryKey: ["dashboard"], queryFn: () => api<Dashboard>("/dashboard") });
  if (query.isLoading) return <Loading />;
  const data = query.data;
  if (!data) return <Alert>{errorText(query.error)}</Alert>;
  const { documents } = data;

  return (
    <div className="max-w-5xl">
      <PageTitle>Olá, {user.name}</PageTitle>

      <div className="mt-10 grid gap-12 lg:grid-cols-[2fr_3fr]">
        <section aria-label="Sua biblioteca">
          <p className="font-display text-7xl leading-none text-violet">{documents.ready}</p>
          <p className="mt-2 text-lg">
            {documents.ready === 1 ? "documento pronto" : "documentos prontos"} para perguntas
          </p>
          <p className="mt-2 text-sm text-graphite/75">
            {plural(documents.total, "documento", "documentos")} no total
            {documents.pending > 0 && `, ${documents.pending} em processamento`}
            {documents.failed > 0 && `, ${documents.failed} com falha`}.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            {documents.ready > 0 && (
              <Link to="/chat" className={buttonClass()}>
                Fazer uma pergunta
              </Link>
            )}
            <Link
              to="/biblioteca"
              className={buttonClass(documents.ready > 0 ? "quiet" : "primary")}
            >
              Abrir biblioteca
            </Link>
          </div>
        </section>

        <section aria-labelledby="activity">
          <h2 id="activity" className="font-display text-2xl">
            Atividade recente
          </h2>
          {data.recent_activity.length === 0 ? (
            <p className="mt-4">Nada por aqui ainda. O primeiro passo é enviar um PDF.</p>
          ) : (
            <ul className="mt-4 divide-y divide-graphite/15">
              {data.recent_activity.map((a) => (
                <li key={`${a.type}-${a.target_id}`} className="py-3">
                  <Link
                    to={
                      a.type === "conversation_updated"
                        ? `/chat/${a.target_id}`
                        : `/biblioteca/${a.target_id}`
                    }
                    className="font-medium wrap-anywhere underline-offset-4 hover:underline"
                  >
                    {a.label}
                  </Link>
                  <p className="text-sm text-graphite/75">
                    {ACTIVITY[a.type]}, {formatDate(a.at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
