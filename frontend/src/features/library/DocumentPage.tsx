import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Alert, Button, Lines, Loading, PageTitle, Panel } from "../../components/ui";
import { api, errorText } from "../../lib/api/client";
import type { DocumentDetail, User } from "../../lib/api/types";
import { formatDate, formatSize, plural } from "../../lib/format";
import { openDocument } from "../../lib/openSource";
import { StatusBadge } from "./LibraryPage";
import { failureText, isPending } from "./status";

export function DocumentPage({ user }: { user: User }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [openError, setOpenError] = useState("");
  const query = useQuery({
    queryKey: ["documents", "one", id],
    queryFn: () => api<DocumentDetail>(`/documents/${id}`),
    refetchInterval: (q) => (q.state.data && isPending(q.state.data) ? 3000 : false),
  });
  const retry = useMutation({
    mutationFn: () => api(`/documents/${id}/retry`, { method: "POST" }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["documents"] }),
  });
  const remove = useMutation({
    mutationFn: () => api(`/documents/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      client.removeQueries({ queryKey: ["documents"] });
      client.removeQueries({ queryKey: ["conversation"] });
      navigate("/biblioteca");
    },
  });

  if (query.isLoading) return <Loading />;
  const d = query.data;
  if (!d) return <Alert>{errorText(query.error)}</Alert>;

  return (
    <div className="max-w-3xl space-y-4">
      <Link to="/biblioteca" className="mb-4 inline-block text-sm font-semibold text-accent underline underline-offset-4">
        Voltar à biblioteca
      </Link>
      <Panel className="grid gap-8 md:grid-cols-[10rem_minmax(0,1fr)] md:p-8!">
      {/* a primeira página, em desenho */}
      <div
        aria-hidden
        className="hidden aspect-[1/1.35] self-start rounded-lg border border-line bg-surface p-5 shadow-float md:block"
      >
        <Lines widths={["70%", "100%", "92%", "100%", "58%", "96%", "84%", "40%"]} />
      </div>
      <div>
      <div className="wrap-anywhere">
        <PageTitle>{d.filename}</PageTitle>
      </div>
      <p className="mt-3">
        <StatusBadge status={d.status} />
      </p>
      <p className="mt-3 text-muted">
        {plural(d.page_count, "página", "páginas")}, {formatSize(d.size_bytes)}, enviado em{" "}
        {formatDate(d.created_at)}
      </p>
      {d.status === "failed" && <p className="mt-4 text-bad">{failureText(d)}</p>}
      {!!d.pages_without_text && (
        <p className="mt-4">
          {plural(d.pages_without_text, "página ficou", "páginas ficaram")} de fora por não ter
          texto selecionável.
        </p>
      )}

      <div className="mt-8 flex flex-wrap gap-3">
        <Button
          onClick={() => {
            setOpenError("");
            openDocument(d.id).catch((e) => setOpenError(errorText(e)));
          }}
        >
          Abrir o PDF
        </Button>
        {d.status === "failed" && !user.is_demo && (
          <Button variant="quiet" disabled={retry.isPending} onClick={() => retry.mutate()}>
            Tentar novamente
          </Button>
        )}
        {!user.is_demo && (
          <Button
            variant="danger"
            disabled={remove.isPending}
            onClick={() =>
              confirm(
                "Excluir este documento? O arquivo e os trechos citados são apagados. " +
                  "O texto das respostas já dadas continua no histórico.",
              ) && remove.mutate()
            }
          >
            Excluir documento
          </Button>
        )}
      </div>
      </div>
      </Panel>
      <div>
        <Alert>
          {openError ||
            (retry.error && errorText(retry.error)) ||
            (remove.error && errorText(remove.error))}
        </Alert>
      </div>
    </div>
  );
}
