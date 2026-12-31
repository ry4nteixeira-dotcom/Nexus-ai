import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp, Search } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { Link, useSearchParams } from "react-router";
import {
  Alert,
  Button,
  Loading,
  PageTitle,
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
  const file = useRef<HTMLInputElement>(null);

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
  const empty = Boolean(list.data) && items.length === 0 && !search;
  const canSend = !user.is_demo;

  const picker = (
    <Button className="shrink-0" disabled={upload.isPending} onClick={() => file.current?.click()}>
      <FileUp size={18} aria-hidden />
      {upload.isPending ? "Enviando…" : "Enviar PDF"}
    </Button>
  );
  const limits = (
    <p className="text-sm text-muted">
      Até 10 MB e 200 páginas, com texto selecionável. {PRIVACY_NOTICE}
    </p>
  );
  // a página inteira aceita o arquivo solto
  const dropZone = canSend && {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
    },
    onDrop: drop,
  };

  return (
    <div
      {...dropZone}
      className={`min-h-[60dvh] space-y-6 outline-offset-8 ${over ? "outline-2 outline-ink outline-dashed" : ""}`}
    >
      {/* um campo só, sempre montado: trocar de lugar durante a escolha perderia o arquivo */}
      {canSend && (
        <input
          ref={file}
          type="file"
          accept="application/pdf,.pdf"
          hidden
          onChange={(e) => {
            send(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <PageTitle>Biblioteca</PageTitle>
          <p className="mt-1 text-muted">
            {over ? "Solte o PDF para enviar." : "Seus PDFs são privados. Só a sua conta consegue abri-los."}
          </p>
        </div>
        {canSend && !empty && picker}
      </div>

      {!canSend && (
        <p className="rounded-sm bg-sunken px-4 py-3">
          Conta de demonstração: os documentos já estão carregados e são somente leitura.
        </p>
      )}
      <Alert>{problem || (upload.error && errorText(upload.error))}</Alert>
      <Alert>{list.error && errorText(list.error)}</Alert>

      {empty ? (
        <div className="flex flex-col items-start gap-4 rounded-xl border border-dashed border-muted p-6 md:p-10">
          <p className="text-xl font-semibold tracking-tight">Sua biblioteca está vazia</p>
          {canSend && (
            <>
              <p>Arraste um PDF até aqui ou escolha um arquivo para começar.</p>
              {picker}
              {limits}
            </>
          )}
        </div>
      ) : (
        <>
          <div className="relative max-w-md">
            <Search size={16} aria-hidden className="absolute top-3.5 left-3 text-muted" />
            <input
              type="search"
              aria-label="Procurar um documento"
              placeholder="Procurar um documento"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="min-h-11 w-full rounded-sm bg-sunken pr-3 pl-9 placeholder:text-muted"
            />
          </div>

          {list.isLoading && <Loading />}
          {list.data && items.length === 0 && (
            <p className="text-muted">Nenhum documento com esse nome.</p>
          )}
          {items.length > 0 && (
            <ul className="divide-y divide-line border-y border-line">
              {items.map((d) => (
                <li
                  key={d.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 py-3 md:grid-cols-[minmax(0,1fr)_16rem_12rem_7rem]"
                >
                  <div>
                    <Link
                      to={`/biblioteca/${d.id}`}
                      className="font-medium wrap-anywhere underline-offset-4 hover:underline"
                    >
                      {d.filename}
                    </Link>
                    {d.status === "failed" && (
                      <p className="mt-0.5 text-sm text-bad">{failureText(d)}</p>
                    )}
                  </div>
                  <p className="text-sm text-muted max-md:col-start-1">
                    {plural(d.page_count, "página", "páginas")}, {formatSize(d.size_bytes)}
                  </p>
                  <p className="text-sm text-muted max-md:col-start-1">
                    {formatDate(d.created_at)}
                  </p>
                  <span className="max-md:col-start-2 max-md:row-start-1 md:text-right">
                    <StatusBadge status={d.status} />
                  </span>
                </li>
              ))}
            </ul>
          )}
          {canSend && limits}
        </>
      )}
    </div>
  );
}
