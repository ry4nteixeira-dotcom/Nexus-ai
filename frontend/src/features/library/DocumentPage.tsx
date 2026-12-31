import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ChevronLeft } from "lucide-react";
import { Alert, Block, Button, buttonClass, ConfirmButton, FileName, Lines, Loading, PageTitle, Panel, Problem } from "../../components/ui";
import { api, errorText } from "../../lib/api/client";
import type { Document, DocumentDetail, Page, User } from "../../lib/api/types";
import { formatDate, formatSize, plural } from "../../lib/format";
import { openDocument } from "../../lib/openSource";
import { StatusBadge } from "./LibraryPage";
import { failureText, isPending } from "./status";

export function DocumentPage({ user }: { user: User }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [openError, setOpenError] = useState("");
  const remove = useMutation({
    mutationFn: () => api(`/documents/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      client.removeQueries({ queryKey: ["documents"] });
      client.removeQueries({ queryKey: ["conversation"] });
      navigate("/biblioteca");
    },
  });
  const query = useQuery({
    queryKey: ["documents", "one", id],
    queryFn: () => api<DocumentDetail>(`/documents/${id}`),
    // depois de excluído, não volta a buscar enquanto a tela troca
    enabled: remove.isIdle || remove.isError,
    // vindo da lista, a tela já abre preenchida; o detalhe completa em seguida
    placeholderData: () =>
      client
        .getQueriesData<Page<Document>>({ queryKey: ["documents"] })
        .flatMap(([, page]) => page?.items ?? [])
        .find((d) => d.id === id) as DocumentDetail | undefined,
    refetchInterval: (q) => (q.state.data && isPending(q.state.data) ? 3000 : false),
  });
  const retry = useMutation({
    mutationFn: () => api(`/documents/${id}/retry`, { method: "POST" }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["documents"] }),
  });
  const back = (
    <Link
      to="/biblioteca"
      className="-ml-1 inline-flex min-h-11 items-center gap-1 pr-2 text-sm font-semibold text-accent underline-offset-4 hover:underline"
    >
      <ChevronLeft size={18} aria-hidden /> Voltar à biblioteca
    </Link>
  );
  const d = query.data;
  if (!d) {
    return (
      <div className="max-w-3xl space-y-2">
        {back}
        {query.error ? (
          <Problem error={query.error} busy={query.isFetching} onRetry={() => void query.refetch()} />
        ) : (
          <Loading>
            <Panel className="grid gap-8 md:grid-cols-[10rem_minmax(0,1fr)] md:p-8!">
              <Block className="hidden aspect-[1/1.35] md:block" />
              <div>
                <Block className="h-8 w-4/5" />
                <Block className="mt-4 h-6 w-16 rounded-full" />
                <Block className="mt-4 h-4 w-3/5" />
                <Block className="mt-10 h-11 w-64 max-w-full" />
              </div>
            </Panel>
          </Loading>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-2">
      {back}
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
        <PageTitle>
          <FileName>{d.filename}</FileName>
        </PageTitle>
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
        {d.status === "ready" && (
          <Link to="/chat" state={{ document: d.id }} className={buttonClass()}>
            Perguntar sobre este documento
          </Link>
        )}
        <Button
          variant={d.status === "ready" ? "quiet" : "primary"}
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
          <ConfirmButton
            disabled={remove.isPending}
            title={
              <>
                Excluir <FileName>{d.filename}</FileName>?
              </>
            }
            about="O arquivo e os trechos citados são apagados, e não dá para desfazer. O texto das respostas já dadas continua no histórico."
            action="Excluir documento"
            onConfirm={() => remove.mutate()}
          >
            {remove.isPending ? "Excluindo…" : "Excluir"}
          </ConfirmButton>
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
