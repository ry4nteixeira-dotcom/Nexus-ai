import type { Document } from "../../lib/api/types";

export const STATUS = {
  queued: { label: "Na fila", tone: "bg-sunken text-muted" },
  processing: { label: "Processando", tone: "bg-info-tint text-info" },
  ready: { label: "Pronto", tone: "bg-ok-tint text-ok" },
  failed: { label: "Falhou", tone: "bg-bad-tint text-bad" },
} as const;

const FAILURES: Record<string, string> = {
  NO_EXTRACTABLE_TEXT: "Este PDF não tem texto selecionável. OCR não é suportado nesta versão.",
  TEXT_TOO_LARGE: "O texto deste PDF é grande demais para esta demonstração.",
  EMBEDDING_FAILED: "A IA não conseguiu indexar o texto. Tente novamente mais tarde.",
  PROCESSING_FAILED: "Não foi possível processar este PDF.",
};

export const failureText = (d: Document) =>
  FAILURES[d.error_code ?? ""] ?? FAILURES.PROCESSING_FAILED;

export const isPending = (d: Pick<Document, "status">) => d.status === "queued" || d.status === "processing";
