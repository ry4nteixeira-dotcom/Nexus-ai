"""O banco recusa o que o filtro da consulta deixaria passar."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.core.db import check_role, make_engine
from app.main import create_app
from tests.conftest import upload
from tests.pdfs import make_pdf
from tests.test_chat import add_document, ask, new_conversation

PRIVATE = ["documents", "chunks", "conversations", "messages", "message_sources", "usage_daily"]
# consultadas antes de se saber quem pede
WITHOUT_RLS = {"users", "sessions", "closed_usage", "alembic_version"}


@pytest.fixture
def filled(app, marina, carlos):
    add_document(app, marina, "O pagamento deve ser feito em trinta dias corridos.")
    conversation = new_conversation(marina)
    assert ask(marina, conversation, "Qual o prazo de pagamento em dias?").status_code == 201
    add_document(app, carlos, "Outro texto qualquer do Carlos sobre ferias anuais.")


def as_user(conn, email):
    conn.execute(
        text(
            "select set_config('app.user_id', id::text, true) from users where email = :e"
        ),
        {"e": email},
    )


def count(conn, table):
    return conn.execute(text(f"select count(*) from {table}")).scalar()  # noqa: S608


def test_without_a_user_nothing_is_visible(filled, database_url):
    engine = make_engine(database_url)
    with engine.connect() as conn:
        assert {table: count(conn, table) for table in PRIVATE} == dict.fromkeys(PRIVATE, 0)
    engine.dispose()


def test_a_query_with_no_owner_filter_only_sees_its_own_rows(filled, database_url, engine):
    app_engine = make_engine(database_url)
    with app_engine.connect() as conn:
        as_user(conn, "carlos@example.com")
        assert count(conn, "documents") == 1
        assert count(conn, "messages") == count(conn, "message_sources") == 0
        assert conn.execute(text("delete from conversations")).rowcount == 0
        conn.commit()
    with engine.connect() as conn:
        assert count(conn, "documents") == 2 and count(conn, "conversations") == 1
    app_engine.dispose()


def test_a_row_cannot_be_written_for_another_user(filled, database_url, engine):
    app_engine = make_engine(database_url)
    with engine.connect() as conn:
        marina_id = conn.execute(
            text("select id from users where email = 'marina@example.com'")
        ).scalar()
    with app_engine.connect() as conn, pytest.raises(DBAPIError, match="row-level security"):
        as_user(conn, "carlos@example.com")
        conn.execute(
            text("insert into conversations (user_id, title) values (:u, 'x')"), {"u": marina_id}
        )
    app_engine.dispose()


def test_every_table_with_user_data_has_a_policy(engine):
    with engine.connect() as conn:
        rows = conn.execute(text("""
            select c.relname, c.relrowsecurity,
                   exists (select 1 from pg_policy p where p.polrelid = c.oid)
            from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind in ('r', 'p')
        """)).all()
    unprotected = {name for name, enabled, policy in rows if not (enabled and policy)}
    assert unprotected == WITHOUT_RLS


def test_limits_that_count_every_account_still_do(app, marina, carlos, settings):
    add_document(app, marina, "O pagamento deve ser feito em trinta dias corridos.")
    app.state.settings = settings.model_copy(update={"max_total_chunks": 1})
    response = upload(carlos, make_pdf("Outro arquivo do Carlos"))
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "STORAGE_LIMIT_REACHED"


def test_global_question_limit_counts_every_account(app, marina, carlos, engine):
    add_document(app, carlos, "Outro texto qualquer do Carlos sobre ferias anuais.")
    with engine.begin() as conn:
        conn.execute(text("""
            insert into usage_daily (user_id, day, questions)
            select id, (now() at time zone 'utc')::date, 200 from users
            where email = 'marina@example.com'
        """))
    response = ask(carlos, new_conversation(carlos), "Quando sao as ferias?")
    assert response.status_code == 429


def test_role_check_tells_owner_and_app_apart(owner_url, database_url):
    owner, restricted = make_engine(owner_url), make_engine(database_url)
    assert check_role(owner) is False
    assert check_role(restricted) is True
    owner.dispose()
    restricted.dispose()


def start(settings, url, env):
    changed = {"database_url": url, "env": env, "proxy_secret": "s" * 32}
    app = create_app(settings.model_copy(update=changed))
    with TestClient(app):  # o "with" executa a subida
        pass


def test_production_refuses_to_start_with_a_role_that_skips_rls(settings, owner_url):
    with pytest.raises(RuntimeError, match="RLS"):
        start(settings, owner_url, "production")


def test_restricted_role_in_production_and_owner_in_development_start(
    settings, owner_url, database_url
):
    start(settings, database_url, "production")
    start(settings, owner_url, "development")
