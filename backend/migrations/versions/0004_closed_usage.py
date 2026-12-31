"""Total de perguntas de contas excluídas, para o limite diário do site não zerar junto.

Sem dado pessoal: só o dia e um número.

Revision ID: 0004
"""

from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

# CREATE OR REPLACE mantém as permissões dadas à função na 0003
TODAY = """
CREATE OR REPLACE FUNCTION app_questions_today(today date)
RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  {body}
$$
"""
OPEN = "(SELECT coalesce(sum(questions), 0) FROM usage_daily WHERE day = today)"
CLOSED = "(SELECT coalesce(sum(questions), 0) FROM closed_usage WHERE day = today)"


def upgrade() -> None:
    op.execute(
        "CREATE TABLE closed_usage ("
        "day date PRIMARY KEY, questions integer NOT NULL DEFAULT 0)"
    )
    op.execute(TODAY.format(body=f"SELECT {OPEN} + {CLOSED}"))
    op.execute("""
        DO $$ BEGIN
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexus_app') THEN
            GRANT SELECT, INSERT, UPDATE, DELETE ON closed_usage TO nexus_app;
          END IF;
        END $$
    """)


def downgrade() -> None:
    op.execute(TODAY.format(body=f"SELECT {OPEN}"))
    op.execute("DROP TABLE closed_usage")
