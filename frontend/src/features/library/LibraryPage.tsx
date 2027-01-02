import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp, Search } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import AgentGate, { type Decision, type Scope } from "../../components/AgentGate";
import {
  Alert,
  Block,
  Button,
  FileName,
  Loading,
  PageTitle,
  Problem,
  PRIVACY_NOTICE,
} from "../../components/ui";
import { api, errorText } from "../../lib/api/client";
import type { Dashboard, Document, Page, User } from "../../lib/api/types";
import { formatSize, formatWhen, plural, quotaReset } from "../../lib/format";
import { Cover } from "../../components/Poster";
import { Shelf } from "./Shelf";
import { failureText, isPending } from "./status";
import { StatusBadge } from "./StatusBadge";
import { fileProblem } from "./upload";

/** Quem já permitiu "nesta sessão". Vive só na memória: sair ou recarregar pede de novo. */
let trusted: string | null = null;

/** Quantos documentos cabem na estante; a lista mostra todos. */
const ON_SHELF = 7;
const EASE = [0.23, 1, 0.32, 1] as const;

export function LibraryPage({ user }: { user: User }) {
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const search = params.get("q") ?? "";
  const setSearch = (q: string) => setParams(q ? { q } : {}, { replace: true });
  const [problem, setProblem] = useState("");
  const [over, setOver] = useState(false);
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const [wide] = useState(() => window.matchMedia?.("(min-width: 48rem)").matches ?? false);
  // a linha e a folha da estante acendem juntas
  const [focus, setFocus] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  // o PDF escolhido só sai do navegador depois da permissão
  const [asked, setAsked] = useState<{ file: File; decision: Decision } | null>(null);
  const waiting = asked?.file;
  const gate = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!waiting) return;
    gate.current?.scrollIntoView?.({ block: "nearest" });
    gate.current?.querySelector<HTMLElement>('[role="group"]')?.focus({ preventScroll: true });
  }, [waiting]);

  const list = useQuery({
    queryKey: ["documents", "list", search],
    queryFn: () => api<Page<Document>>(`/documents?limit=50&q=${encodeURIComponent(search)}`),
    // enquanto a busca não volta, a lista anterior fica no lugar
    placeholderData: keepPreviousData,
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
    if (!found && trusted === user.id) {
      setAsked(null);
      upload.mutate(file);
    } else setAsked(found ? null : { file, decision: null });
  }

  function decide(decision: Decision, scope: Scope) {
    if (!asked) return;
    setAsked({ ...asked, decision });
    if (decision !== "allow") return;
    if (scope === "session") trusted = user.id;
    upload.mutate(asked.file, {
      // o recibo fica até o arquivo aparecer na lista
      onSettled: () => setAsked((now) => (now?.file === asked.file ? null : now)),
    });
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
    <Button className="shrink-0" disabled={upload.isPending || spent} onClick={() => file.current?.click()}>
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
      className={`min-h-[60dvh] space-y-6 rounded-2xl outline-offset-8 ${over ? "outline-2 outline-accent outline-dashed" : ""}`}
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
      <div
        className={
          empty
            ? ""
            : "relative md:grid md:h-80 md:grid-cols-[18rem_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]"
        }
      >
        <div className={empty ? "" : "flex flex-col items-start md:pb-6"}>
          <PageTitle>Biblioteca</PageTitle>
          <p className="mt-3 text-muted">
            {over ? "Solte o PDF para enviar." : "Seus PDFs são privados. Só a sua conta consegue abri-los."}
          </p>
          {canSend && !empty && <div className="mt-5 md:mt-7">{picker}</div>}
        </div>
        {/* no celular a estante empurrava a lista, e a lista já faz tudo */}
        {!empty && wide && (
          <div className="relative md:h-full">
            <Shelf
              documents={items.slice(0, ON_SHELF)}
              focus={focus}
              parted={over}
              onFocus={setFocus}
              onOpen={(id) => navigate(`/biblioteca/${id}`)}
            />
          </div>
        )}
      </div>

      {!canSend && (
        <p className="rounded-xl bg-tint px-4 py-3">
          Conta de demonstração: os documentos já estão carregados e são somente leitura.
        </p>
      )}
      {spent && canSend && (
        <p role="status" className="rounded-xl bg-tint px-4 py-3">
          Você usou os {quota.limit} envios de hoje. Renova às {quotaReset()}.
        </p>
      )}
      <Alert>{problem || (upload.error && errorText(upload.error))}</Alert>
      {list.error && (
        <Problem error={list.error} busy={list.isFetching} onRetry={() => void list.refetch()} />
      )}
      {asked && (
        <div ref={gate}>
          <AgentGate
            key={`${asked.file.name}-${asked.file.lastModified}-${asked.file.size}`}
            title="Ler este PDF?"
            description={`O Nexus vai enviar o texto de “${asked.file.name}” à IA para responder às suas perguntas.`}
            decision={asked.decision}
            onDecision={decide}
            // depois de permitido o envio já começou: não há o que desfazer aqui
            reversible={asked.decision === "deny"}
            width={400}
            folderColor="#5f74ff"
            surfaceColor="var(--surface)"
            color="var(--ink)"
          />
        </div>
      )}

      {empty ? (
        <div className="flex flex-col items-start gap-4 rounded-2xl border-2 border-dashed border-accent/35 bg-surface p-7 md:p-14">
          <p className="display text-3xl md:text-4xl">Sua biblioteca está vazia</p>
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
            <Search size={16} aria-hidden className="absolute top-4 left-4.5 text-muted" />
            <input
              type="search"
              aria-label="Procurar um documento"
              placeholder="Procurar um documento"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="min-h-12 w-full rounded-full border border-control bg-surface pr-4 pl-11 transition-[border-color,box-shadow] duration-150 outline-none! placeholder:text-muted hover:border-ink focus:border-accent focus:ring-3 focus:ring-accent/20"
            />
          </div>

          {list.isLoading && (
            <Loading>
              <div className="card divide-y divide-line rounded-2xl">
                {["w-1/2", "w-2/5", "w-3/5", "w-1/3"].map((width) => (
                  <div key={width} className="flex h-29 items-center gap-4 px-5 md:h-24">
                    <Block className="h-16 w-12 shrink-0" />
                    <Block className={`h-4 ${width}`} />
                  </div>
                ))}
              </div>
            </Loading>
          )}
          {list.data && items.length === 0 && (
            <p className="text-muted">Nenhum documento com esse nome.</p>
          )}
          {items.length > 0 && (
            <ul className="stagger card divide-y divide-line overflow-hidden rounded-2xl">
              {items.map((d, index) => (
                <motion.li
                  key={d.id}
                  layout={reduced ? false : "position"}
                  initial={{ opacity: 0, y: reduced ? 0 : 14 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.32, ease: EASE, delay: Math.min(index, 8) * 0.04 } }}
                  transition={{ layout: { duration: 0.26, ease: EASE } }}
                  data-lit={focus === d.id}
                  onPointerEnter={(e) => e.pointerType === "mouse" && setFocus(d.id)}
                  onPointerLeave={(e) => e.pointerType === "mouse" && setFocus(null)}
                  onFocus={() => setFocus(d.id)}
                  onBlur={() => setFocus(null)}
                  className="group relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 px-5 py-4 bg-surface transition-colors duration-150 data-[lit=true]:bg-sunken has-[a:active]:bg-tint/60 xl:grid-cols-[minmax(0,1fr)_12rem_11rem_7rem]"
                >
                  <div className="max-xl:col-span-2">
                    <Link
                      to={`/biblioteca/${d.id}`}
                      // a linha inteira abre o documento
                      className={`flex gap-4 font-semibold wrap-anywhere -outline-offset-2 after:absolute after:inset-0 ${d.status === "failed" ? "items-start" : "items-start xl:items-center"}`}
                    >
                      <Cover
                        document={d}
                        mini
                        className={`h-16 w-12 shrink-0 rounded-md shadow-lift transition-[rotate,scale] duration-200 ease-out group-data-[lit=true]:-rotate-6 group-data-[lit=true]:scale-110 motion-reduce:rotate-0! motion-reduce:scale-100! ${d.status === "failed" ? "-mb-10" : "max-xl:-mb-10"}`}
                      />
                      <span title={d.filename} className="line-clamp-3">
                        <FileName>{d.filename}</FileName>
                      </span>
                    </Link>
                    {d.status === "failed" && (
                      <p className="mt-1 pl-16 text-sm text-bad">{failureText(d)}</p>
                    )}
                  </div>
                  <p className="text-sm text-muted max-xl:col-start-1 max-xl:pl-16">
                    {plural(d.page_count, "página", "páginas")}, {formatSize(d.size_bytes)}
                  </p>
                  <p className="text-sm text-muted first-letter:uppercase max-xl:col-start-1 max-xl:pl-16">
                    {formatWhen(d.created_at)}
                  </p>
                  <span className="max-xl:col-start-2 max-xl:row-span-2 max-xl:row-start-2 xl:text-right">
                    <StatusBadge status={d.status} />
                  </span>
                </motion.li>
              ))}
            </ul>
          )}
          {canSend && limits}
        </>
      )}
    </div>
  );
}
