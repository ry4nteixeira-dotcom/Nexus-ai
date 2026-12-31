"""Esquema do MVP (docs/DATABASE_SCHEMA.md)."""

from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  email         text NOT NULL UNIQUE CHECK (email = lower(email) AND char_length(email) <= 254),
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
)
""")
    op.execute("""
CREATE TABLE sessions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
)
""")
    op.execute("""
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
)
""")
    op.execute("""
CREATE INDEX documents_user_created ON documents (user_id, created_at DESC)
""")
    op.execute("""
CREATE INDEX documents_pending ON documents (created_at) WHERE status IN ('queued','processing')
""")
    op.execute("""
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
)
""")
    op.execute("""
CREATE INDEX chunks_user_document ON chunks (user_id, document_id)
""")
    op.execute("""
CREATE TABLE conversations (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
)
""")
    op.execute("""
CREATE INDEX conversations_user_updated ON conversations (user_id, updated_at DESC)
""")
    op.execute("""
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
)
""")
    op.execute("""
CREATE INDEX messages_conversation_created ON messages (conversation_id, created_at)
""")
    op.execute("""
CREATE TABLE message_sources (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id    uuid NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  document_id   uuid REFERENCES documents(id) ON DELETE SET NULL,
  document_name text,
  page_number   integer,
  excerpt       text,
  position      integer NOT NULL,
  UNIQUE (message_id, position)
)
""")
    op.execute("""
CREATE INDEX message_sources_document ON message_sources (document_id)
""")
    op.execute("""
CREATE TABLE usage_daily (
  user_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day       date NOT NULL,
  questions integer NOT NULL DEFAULT 0,
  uploads   integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
)
""")


def downgrade() -> None:
    op.execute(
        "DROP TABLE message_sources, messages, conversations, chunks, "
        "documents, sessions, usage_daily, users"
    )
