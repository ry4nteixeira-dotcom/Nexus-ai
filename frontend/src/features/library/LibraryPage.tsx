import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp } from "lucide-react";
import { useState, type DragEvent } from "react";
import { Link } from "react-router";
import { Alert, buttonClass, Loading, PageTitle, PRIVACY_NOTICE } from "../../components/ui";
import { api, errorText } from "../../lib/api/client";
import type { Document, Page, User } from "../../lib/api/types";
import { formatDate, formatSize, plural } from "../../lib/format";
import { failureText, isPending, STATUS } from "./status";
import { fileProblem } from "./upload";

export function StatusBadge({ status }: { status: Document["status"] }) {
  return (
    <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS[status].tone}`}>
      {STATUS[status].label}
    </span>
  );
}

export function LibraryPage({ user }: { user: User }) {
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [problem, setProblem] = useState("");
  const [over, setOver] = useState(false);

  const list = useQuery({
    queryKey: ["documents", "list", search],
    queryFn: () => api<Page<Document>>(`/documents?limit=50&q=${encodeURIComponent(search)}`),
    // consulta repetida só enquanto há algo sendo processado
    refetchInterval: (q) => (q.state.data?.items.some(isPending) ? 3000 : false),
  });

  const upload = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api<Document>("/documents", { method: "POST", form });
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["documents"] }),
  });

  function send(file: File | undefined) {
    if (!file || upload.isPending) return;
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
    <div className="max-w-4xl">
      <PageTitle>Biblioteca</PageTitle>

      {user.is_demo ? (
        <p className="mt-6 rounded-md bg-lavender px-4 py-3">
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
          className="mt-6 rounded-lg border border-dashed border-graphite/35 bg-surface p-6 data-[over=true]:border-violet data-[over=true]:bg-lavender"
        >
          <label className={`${buttonClass()} cursor-pointer focus-within:outline-2`}>
            <FileUp size={18} aria-hidden />
            {upload.isPending ? "Enviando…" : "Enviar PDF"}
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              disabled={upload.isPending}
              onChange={(e) => {
                send(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <p className="mt-3 text-sm">
            Até 10 MB e 200 páginas, com texto selecionável. {PRIVACY_NOTICE}
          </p>
        </div>
      )}
      <div className="mt-3">
        <Alert>{problem || (upload.error && errorText(upload.error))}</Alert>
      </div>

      <label className="mt-8 block max-w-sm text-sm font-medium">
        Buscar por nome
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="mt-1 min-h-11 w-full rounded-md border border-graphite/25 bg-surface px-3 font-normal"
        />
      </label>

      <div className="mt-6">
        {list.isLoading && <Loading />}
        <Alert>{list.error && errorText(list.error)}</Alert>
        {list.data && items.length === 0 && (
          <p>
            {search
              ? "Nenhum documento com esse nome."
              : "Sua biblioteca está vazia. Envie o primeiro PDF para começar."}
          </p>
        )}
        <ul className="divide-y divide-graphite/15">
          {items.map((d) => (
            <li key={d.id} className="py-4">
              <div className="flex items-start justify-between gap-4">
                <Link
                  to={`/biblioteca/${d.id}`}
                  className="font-medium wrap-anywhere underline-offset-4 hover:underline"
                >
                  {d.filename}
                </Link>
                <StatusBadge status={d.status} />
              </div>
              <p className="mt-1 text-sm text-graphite/75">
                {plural(d.page_count, "página", "páginas")}, {formatSize(d.size_bytes)},{" "}
                {formatDate(d.created_at)}
              </p>
              {d.status === "failed" && (
                <p className="mt-1 text-sm text-red-900">{failureText(d)}</p>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
