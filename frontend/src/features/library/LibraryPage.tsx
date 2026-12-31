import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, FileUp, UploadCloud } from "lucide-react";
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
import type { Document, Page, User } from "../../lib/api/types";
import { formatDate, formatSize, plural } from "../../lib/format";
import { failureText, isPending, STATUS } from "./status";
import { fileProblem } from "./upload";

export function StatusBadge({ status }: { status: Document["status"] }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS[status].tone}`}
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
    <div className="max-w-6xl space-y-6">
      <div>
        <PageTitle>Biblioteca</PageTitle>
        <p className="mt-1 text-muted">Seus PDFs são privados. Só a sua conta consegue abri-los.</p>
      </div>

      {user.is_demo ? (
        <p className="rounded-xl bg-lavender px-4 py-3">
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
          className="flex flex-col items-center rounded-2xl border-2 border-dashed border-violet/30 bg-tint-violet px-5 py-8 text-center transition-colors data-[over=true]:border-violet data-[over=true]:bg-lavender"
        >
          <span className="mb-3 grid size-12 place-items-center rounded-full bg-surface text-violet shadow-sm">
            <UploadCloud size={22} aria-hidden />
          </span>
          <p className="mb-4 font-semibold">Arraste um PDF até aqui ou escolha um arquivo</p>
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
          <p className="mt-3 max-w-md text-sm text-muted">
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
            className="mt-1.5 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 font-normal"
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
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-tint-coral text-coral">
                  <FileText size={18} aria-hidden />
                </span>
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
                    <p className="mt-1 text-sm text-red-900">{failureText(d)}</p>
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
