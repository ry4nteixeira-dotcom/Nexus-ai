"""Row-Level Security: cada transação só vê as linhas de app.user_id.

users e sessions ficam de fora: são consultadas antes de se saber quem pede. O dono das
tabelas não é afetado; a proteção vale quando o site conecta com o papel restrito
(scripts/create_app_role.sql).

Revision ID: 0003
"""

from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

# vazio quando ninguém foi definido: a comparação dá nulo e nenhuma linha passa
ME = "nullif(current_setting('app.user_id', true), '')::uuid"

POLICIES = {
    "documents": f"user_id = {ME}",
    "chunks": f"user_id = {ME}",
    "conversations": f"user_id = {ME}",
    "usage_daily": f"user_id = {ME}",
    # a subconsulta também passa pelo RLS da tabela consultada
    "messages": "EXISTS (SELECT 1 FROM conversations c WHERE c.id = conversation_id)",
    "message_sources": "EXISTS (SELECT 1 FROM messages m WHERE m.id = message_id)",
}

# O que precisa olhar todas as contas. Devolvem só totais e identificadores, nunca conteúdo.
FUNCTIONS = {
    "app_total_chunks()": """
        RETURNS bigint LANGUAGE sql STABLE AS $$ SELECT count(*) FROM chunks $$
    """,
    "app_questions_today(today date)": """
        RETURNS bigint LANGUAGE sql STABLE AS $$
          SELECT coalesce(sum(questions), 0) FROM usage_daily WHERE day = today
        $$
    """,
    "app_claim_document(lease interval)": """
        RETURNS TABLE (document_id uuid, owner_id uuid, object_key text, attempt integer)
        LANGUAGE sql AS $$
          UPDATE documents d
             SET attempts = d.attempts + 1, status = 'processing',
                 lease_until = now() + lease, updated_at = now()
           WHERE d.id = (
             SELECT id FROM documents
              WHERE status IN ('queued', 'processing')
                AND (lease_until IS NULL OR lease_until <= now())
              ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
          RETURNING d.id, d.user_id, d.storage_key, d.attempts
        $$
    """,
    "app_next_lease_seconds()": """
        RETURNS double precision LANGUAGE sql STABLE AS $$
          SELECT extract(epoch FROM min(lease_until) - now())::double precision
            FROM documents
           WHERE status IN ('queued', 'processing') AND lease_until > now()
        $$
    """,
    "app_deleting_documents()": """
        RETURNS TABLE (document_id uuid, owner_id uuid) LANGUAGE sql STABLE AS $$
          SELECT id, user_id FROM documents WHERE status = 'deleting'
        $$
    """,
}


def upgrade() -> None:
    for table, rule in POLICIES.items():
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"CREATE POLICY own_rows ON {table} USING ({rule}) WITH CHECK ({rule})")
    for signature, body in FUNCTIONS.items():
        head, rest = body.split(" AS $$", 1)
        # SECURITY DEFINER roda como o dono; o search_path fixo evita objetos plantados
        op.execute(
            f"CREATE FUNCTION {signature} {head} SECURITY DEFINER "
            f"SET search_path = public, pg_temp AS $${rest}"
        )
        op.execute(f"REVOKE ALL ON FUNCTION {signature} FROM PUBLIC")
    # se o papel já existir (migração rodada de novo), mantém o acesso
    op.execute("""
        DO $$ BEGIN
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexus_app') THEN
            GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO nexus_app;
          END IF;
        END $$
    """)


def downgrade() -> None:
    for signature in FUNCTIONS:
        op.execute(f"DROP FUNCTION {signature}")
    for table in POLICIES:
        op.execute(f"DROP POLICY own_rows ON {table}")
        op.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY")
