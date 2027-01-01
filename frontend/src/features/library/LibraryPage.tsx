import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, FileUp } from "lucide-react";
import { useState, type DragEvent } from "react";
import { Link, useSearchParams } from "react-router";
import {
  Alert,
  buttonClass,
  Loading,
  PageTitle,
  Panel,
  PRIVACY_NOTICE,
} from "../../components/ui";
import { api, errorText } from "../../lib/api/client";
import type { Dashboard, Document, Page, User } from "../../lib/api/types";
import { formatDate, formatSize, plural } from "../../lib/format";
import { failureText, isPending, STATUS } from "./status";
import { fileProblem } from "./upload";

export function StatusBadge({ status }: { status: Document["status"] }) {
  return (
    <span
      className={`inline-block shrink-0 text-sm font-semibold ${STATUS[status].tone}`}
    >
      {STATUS[status].label}
    </span>
  );
}

export function LibraryPage({ user }: { user: User }) {
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const search = params.get("q") ?? "";
  const setSearch = (q: string) => setParams(q ? { q } : {}, { replace: true });
  const [problem, setProblem] = useState("");
  const [over, setOver] = useState(false);

  const list = useQuery({
    queryKey: ["documents", "list", search],
    queryFn: () => api<Page<Document>>(`/documents?limit=50&q=${encodeURIComponent(search)}`),
    // consulta repetida só enquanto há algo sendo processado
    refetchInterval: (q) => (q.state.data?.items.some(isPending) ? 3000 : false),
  });

  // se a consulta falhar, o envio continua liberado: quem decide é o servidor
  const quota = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api<Dashboard>("/dashboard"),
    enabled: !user.is_demo,
  }).data?.quota.uploads;
  const spent = quota !== undefined && quota.used >= quota.limit;

  const upload = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api<Document>("/documents", { method: "POST", form });
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["documents"] }),
    onSettled: () => client.invalidateQueries({ queryKey: ["dashboard"] }),
  });

  function send(file: File | undefined) {
    if (!file || upload.isPending || spent) return;
    const found = fileProblem(file);
    setProblem(found ?? "");
    upload.reset();
    if (!found) upload.mutate(file);
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    send(event.dataTransfer.files[0]);
  }

  const items = list.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <PageTitle>Biblioteca</PageTitle>
        <p className="mt-1 text-muted">Seus PDFs são privados. Só a sua conta consegue abri-los.</p>
      </div>

      {user.is_demo ? (
        <p className="bg-sunken px-4 py-3">
          Conta de demonstração: os documentos já estão carregados e são somente leitura.
        </p>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={drop}
          data-over={over}
          className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-md border border-dashed border-field bg-surface p-6 transition-[background-color,border-color] data-[over=true]:border-action data-[over=true]:bg-active"
        >
          <p className="flex-1 basis-60 font-semibold">
            {spent
              ? `Você usou os ${quota.limit} envios de hoje. Reinicia às 00h UTC.`
              : "Arraste um PDF até aqui ou escolha um arquivo"}
          </p>
          <label
            className={`${buttonClass()} cursor-pointer focus-within:outline-2 has-disabled:cursor-default has-disabled:opacity-45`}
          >
            <FileUp size={18} aria-hidden />
            {upload.isPending ? "Enviando…" : "Enviar PDF"}
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              disabled={upload.isPending || spent}
              onChange={(e) => {
                send(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <p className="w-full text-sm text-muted">
            Até 10 MB e 200 páginas, com texto selecionável. {PRIVACY_NOTICE}
          </p>
        </div>
      )}
      <Alert>{problem || (upload.error && errorText(upload.error))}</Alert>

      <Panel>
        <label className="block max-w-sm text-sm font-medium">
          Buscar por nome
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-sm border border-field bg-surface px-3 font-normal"
          />
        </label>

        <div className="mt-4">
          {list.isLoading && <Loading />}
          <Alert>{list.error && errorText(list.error)}</Alert>
          {list.data && items.length === 0 && (
            <p className="py-4 text-muted">
              {search
                ? "Nenhum documento com esse nome."
                : "Sua biblioteca está vazia. Envie o primeiro PDF para começar."}
            </p>
          )}
          <ul className="divide-y divide-line">
            {items.map((d) => (
              <li key={d.id} className="flex items-start gap-3 py-4">
                <FileText size={20} aria-hidden className="mt-0.5 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/biblioteca/${d.id}`}
                    className="font-semibold wrap-anywhere underline-offset-4 hover:underline"
                  >
                    {d.filename}
                  </Link>
                  <p className="mt-0.5 text-sm text-muted">
                    {plural(d.page_count, "página", "páginas")}, {formatSize(d.size_bytes)},{" "}
                    {formatDate(d.created_at)}
                  </p>
                  {d.status === "failed" && (
                    <p className="mt-1 text-sm text-bad">{failureText(d)}</p>
                  )}
                </div>
                <StatusBadge status={d.status} />
              </li>
            ))}
          </ul>
        </div>
      </Panel>
    </div>
  );
}
