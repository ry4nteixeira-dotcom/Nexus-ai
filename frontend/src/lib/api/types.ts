// Espelha docs/API_SPECIFICATION.md.
export type User = { id: string; name: string; email: string; is_demo: boolean };

export type DocumentStatus = "queued" | "processing" | "ready" | "failed";

export type Document = {
  id: string;
  filename: string;
  size_bytes: number;
  page_count: number;
  status: DocumentStatus;
  error_code: string | null;
  created_at: string;
  processed_at: string | null;
};

export type DocumentDetail = Document & { pages_without_text: number | null };

export type Page<T> = { items: T[]; total: number };

export type Source = {
  position: number;
  deleted: boolean;
  document_id: string | null;
  document_name: string | null;
  page_number: number | null;
  excerpt: string | null;
};

export type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  answerable: boolean | null;
  created_at: string;
  sources: Source[];
};

export type Conversation = { id: string; title: string; created_at: string; updated_at: string };
export type ConversationDetail = Conversation & { messages: Message[] };

export type Meter = { used: number; limit: number };

export type Dashboard = {
  documents: { total: number; ready: number; failed: number; pending: number };
  pages: number;
  answers: { with_source: number; refused: number };
  usage: { day: string; questions: number; uploads: number }[];
  quota: { questions: Meter; uploads: Meter };
  recent_conversations: { id: string; title: string; updated_at: string }[];
  recent_activity: {
    type: "document_uploaded" | "document_ready" | "document_failed" | "conversation_updated";
    label: string;
    target_id: string;
    at: string;
  }[];
};
