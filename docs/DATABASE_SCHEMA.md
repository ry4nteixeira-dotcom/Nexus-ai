# Esquema do Banco de Dados

Neon PostgreSQL com [pgvector](https://neon.com/docs/extensions/pgvector). Esquema criado por migrações Alembic. Datas em `timestamptz` (UTC).

## 1. Diagrama ER

```mermaid
erDiagram
  users ||--o{ sessions : possui
  users ||--o{ documents : envia
  users ||--o{ conversations : cria
  users ||--o{ usage_daily : consome
  documents ||--o{ chunks : contem
  conversations ||--o{ messages : contem
  messages ||--o{ message_sources : cita
  documents |o--o{ message_sources : origina
  users {
    uuid id PK
    text email UK
    text name
    text password_hash
  }
  sessions {
    uuid id PK
    uuid user_id FK
    bytea token_hash UK
    timestamptz expires_at
  }
  documents {
    uuid id PK
    uuid user_id FK
    text filename
    text status
    bytea sha256
    int page_count
  }
  chunks {
    uuid id PK
    uuid document_id FK
    uuid user_id FK
    int page_number
    int chunk_index
    text content
    vector embedding
  }
  conversations {
    uuid id PK
    uuid user_id FK
    text title
  }
  messages {
    uuid id PK
    uuid conversation_id FK
    text role
    text content
    boolean answerable
  }
  message_sources {
    uuid id PK
    uuid message_id FK
    uuid document_id FK
    int page_number
    text excerpt
  }
  usage_daily {
    uuid user_id PK
    date day PK
    int questions
    int uploads
  }
```

## 2. DDL de referência

Especificação para a migração inicial, não um arquivo a executar.

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  email         text NOT NULL UNIQUE CHECK (email = lower(email) AND char_length(email) <= 254),
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE TABLE documents (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  filename        text NOT NULL CHECK (char_length(filename) BETWEEN 1 AND 255),
  storage_key     text NOT NULL UNIQUE,
  size_bytes      integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 10485760),
  sha256          bytea NOT NULL,
  page_count      integer NOT NULL CHECK (page_count BETWEEN 1 AND 200),
  status          text NOT NULL DEFAULT 'queued'
                  CHECK (status IN ('queued','processing','ready','failed','deleting')),
  error_code      text,
  attempts        integer NOT NULL DEFAULT 0,
  lease_until     timestamptz,
  embedding_model text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  processed_at    timestamptz,
  UNIQUE (user_id, sha256),
  UNIQUE (id, user_id)
);
CREATE INDEX documents_user_created ON documents (user_id, created_at DESC);
CREATE INDEX documents_pending ON documents (created_at) WHERE status IN ('queued','processing');

CREATE TABLE chunks (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL,
  user_id     uuid NOT NULL,
  page_number integer NOT NULL CHECK (page_number >= 1),
  chunk_index integer NOT NULL CHECK (chunk_index >= 0),
  content     text NOT NULL,
  embedding   vector(1024) NOT NULL,
  FOREIGN KEY (document_id, user_id) REFERENCES documents (id, user_id) ON DELETE CASCADE,
  UNIQUE (document_id, chunk_index)
);
CREATE INDEX chunks_user_document ON chunks (user_id, document_id);

CREATE TABLE conversations (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX conversations_user_updated ON conversations (user_id, updated_at DESC);

CREATE TABLE messages (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role            text NOT NULL CHECK (role IN ('user','assistant')),
  content         text NOT NULL,
  answerable      boolean,
  model           text,
  input_tokens    integer,
  output_tokens   integer,
  created_at      timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX messages_conversation_created ON messages (conversation_id, created_at);

CREATE TABLE message_sources (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id    uuid NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  document_id   uuid REFERENCES documents(id) ON DELETE SET NULL,
  document_name text,
  page_number   integer,
  excerpt       text,
  position      integer NOT NULL,
  UNIQUE (message_id, position)
);
CREATE INDEX message_sources_document ON message_sources (document_id);

CREATE TABLE usage_daily (
  user_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day       date NOT NULL,
  questions integer NOT NULL DEFAULT 0,
  uploads   integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

-- perguntas do dia de contas excluídas: só o total, sem dado pessoal (migração 0004)
CREATE TABLE closed_usage (
  day       date PRIMARY KEY,
  questions integer NOT NULL DEFAULT 0
);
```

`clock_timestamp()` em `messages` garante ordem entre pergunta e resposta gravadas na mesma transação (`now()` seria igual para as duas).

## 3. Decisões de modelagem

| Decisão | Motivo |
|---|---|
| `user_id` repetido em `chunks` | Filtra na busca sem depender de join |
| FK composta `(document_id, user_id)` | O banco impede chunk atribuído ao dono errado |
| `text` + `CHECK` em vez de `ENUM` | Mais fácil de alterar em migração |
| `document_name` copiado em `message_sources` | O histórico não depende de join |
| Fontes anulam campos na exclusão | Nenhum trecho do documento excluído permanece |

Antes de apagar o documento:

```sql
UPDATE message_sources
SET document_name = NULL, page_number = NULL, excerpt = NULL
WHERE document_id = :document_id;
```

## 4. pgvector

- **Dimensão:** 1024 (bge-m3). Trocar para outro modelo de 1024 dimensões não muda o schema, mas **exige reindexar**: vetores de modelos diferentes não são comparáveis. `documents.embedding_model` registra o usado.
- **Distância:** cosseno, operador `<=>`.
- **Índice:** nenhum. O pgvector faz busca exata por padrão, com recall perfeito ([README](https://github.com/pgvector/pgvector)). O filtro por `user_id` usa o B-tree.
- **Quando criar HNSW:** se a busca passar de ~200 ms com volume real. Atenção: índice aproximado com filtro seletivo pode devolver menos resultados, e o README recomenda avaliar iterative scans.

```sql
SELECT c.id, c.document_id, d.filename, c.page_number, c.content,
       1 - (c.embedding <=> :query) AS similarity
FROM chunks c
JOIN documents d ON d.id = c.document_id AND d.user_id = c.user_id
WHERE c.user_id = :user_id
  AND d.status = 'ready'
  AND d.embedding_model = :model
  AND (:document_ids IS NULL OR c.document_id = ANY(:document_ids))
ORDER BY c.embedding <=> :query
LIMIT 8;
```

## 5. Capacidade

Estimativa (hipótese a medir): ~8 KB por chunk, entre texto, vetor de 4 KB e índices. O plano gratuito oferece 1 GB por projeto ([Neon](https://neon.com/docs/introduction/plans), consultado em 31/12/2026).

Limites por usuário sozinhos não bastam (20 documentos × 1.000 chunks × 50 usuários passariam de 1 GB). Por isso há tetos globais: `MAX_USERS = 50` e `MAX_TOTAL_CHUNKS = 80000` (~640 MB).

## 6. Conexão

- Aplicação usa a string **com pool** (`DATABASE_URL`). Alembic usa a **direta** (`DATABASE_URL_DIRECT`).
- psycopg 3 com `prepare_threshold=None`, para evitar conflito com o pooler em modo transação.
- `pool_pre_ping=True`, porque o Neon suspende após 5 minutos ociosos.
- O token de sessão nunca é gravado, só o SHA-256.
