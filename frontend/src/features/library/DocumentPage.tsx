import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ChevronLeft } from "lucide-react";
import { Cover } from "../../components/Poster";
import { Alert, Block, Button, buttonClass, ConfirmButton, FileName, Loading, PageTitle, Problem } from "../../components/ui";
import { api, errorText } from "../../lib/api/client";
import type { Document, DocumentDetail, Page, User } from "../../lib/api/types";
import { formatDate, formatSize, plural } from "../../lib/format";
import { openDocument } from "../../lib/openSource";
import { failureText, isPending } from "./status";
import { StatusBadge } from "./StatusBadge";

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
            <Block className="h-8 w-4/5" />
            <Block className="mt-4 h-6 w-16 rounded-full" />
            <Block className="mt-6 h-11 w-64 max-w-full" />
            <Block className="mt-8 h-48" />
          </Loading>
        )}
      </div>
    );
  }

  // só o que o servidor sabe; "páginas com texto" existe depois de processado
  const facts = [
    ["Páginas", String(d.page_count)],
    ...(d.status === "ready" && typeof d.pages_without_text === "number"
      ? [["Páginas com texto", `${d.page_count - d.pages_without_text} de ${d.page_count}`]]
      : []),
    ["Tamanho", formatSize(d.size_bytes)],
    ["Enviado em", formatDate(d.created_at)],
    ...(d.status === "ready" && d.processed_at ? [["Pronto desde", formatDate(d.processed_at)]] : []),
  ];

  return (
    <div>
      {back}
      <div className="mt-4 grid gap-8 md:grid-cols-[14rem_minmax(0,1fr)] md:gap-12 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-16">
      <div className="max-md:w-36 md:pt-3">
        <Cover document={d} className="rise aspect-3/4 -rotate-3 rounded-2xl shadow-float" />
      </div>
      <div className="min-w-0 space-y-2">
      <div className="wrap-anywhere">
        <PageTitle>
          <FileName>{d.filename}</FileName>
        </PageTitle>
      </div>
      <p className="pt-1">
        <StatusBadge status={d.status} />
      </p>
      {d.status === "failed" && <p className="pt-2 text-bad">{failureText(d)}</p>}
      {!!d.pages_without_text && (
        <p className="pt-2">
          {plural(d.pages_without_text, "página ficou", "páginas ficaram")} de fora por não ter
          texto selecionável.
        </p>
      )}

      <div className="flex flex-wrap gap-3 pt-4">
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
      <Alert>
        {openError ||
          (retry.error && errorText(retry.error)) ||
          (remove.error && errorText(remove.error))}
      </Alert>
      <dl className="stagger card mt-8! divide-y divide-line rounded-2xl px-5 md:px-6">
        {facts.map(([name, value]) => (
          <div key={name} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-4">
            <dt className="text-muted">{name}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      </div>
      </div>
    </div>
  );
}
