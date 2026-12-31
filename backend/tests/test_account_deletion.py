"""Excluir a própria conta: nada dela sobra, e o que é dos outros fica."""

from sqlalchemy import text

from app.core import quotas
from app.main import create_app
from tests.conftest import PASSWORD, register, upload

URL = "/api/v1/account/delete"


def count(app, table):
    with app.state.owner_engine.connect() as conn:
        return conn.execute(text(f"select count(*) from {table}")).scalar()  # noqa: S608


def files(app):
    return [p for p in app.state.storage.root.rglob("*.pdf")]


def remove(http, password=PASSWORD):
    return http.post(URL, json={"password": password})


def add_history(app, email):
    """Uma conversa e o uso de hoje, sem depender do modelo."""
    with app.state.owner_engine.begin() as conn:
        user = conn.execute(text("select id from users where email = :e"), {"e": email}).scalar()
        conversation = conn.execute(
            text("insert into conversations (user_id, title) values (:u, 't') returning id"),
            {"u": user},
        ).scalar()
        conn.execute(
            text("insert into messages (conversation_id, role, content) values (:c,'user','oi')"),
            {"c": conversation},
        )
        conn.execute(
            text(
                "insert into usage_daily (user_id, day, questions) values (:u, :d, 7)"
                " on conflict (user_id, day) do update set questions = 7"
            ),
            {"u": user, "d": quotas.today()},
        )


def test_removes_everything_of_the_account_and_nothing_of_others(app, marina, carlos):
    upload(marina)
    upload(carlos)
    add_history(app, "marina@example.com")

    response = remove(marina)

    assert response.status_code == 204, response.text
    assert 'session=""' in response.headers["set-cookie"]
    assert marina.get("/api/v1/auth/me").status_code == 401
    assert count(app, "users") == 1
    assert count(app, "documents") == 1
    assert count(app, "conversations") == 0
    assert count(app, "messages") == 0
    assert len(files(app)) == 1
    assert carlos.get("/api/v1/documents").json()["total"] == 1
    # o e-mail volta a ficar livre
    register(app, "marina@example.com")


def test_wrong_password_removes_nothing(app, marina):
    upload(marina)
    response = remove(marina, "senha-errada-123")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_CREDENTIALS"
    assert count(app, "documents") == 1
    assert len(files(app)) == 1


def test_password_guesses_are_limited(app, marina):
    codes = [remove(marina, "senha-errada-123").status_code for _ in range(6)]
    assert codes == [401] * 5 + [429]


def test_demo_account_cannot_be_deleted(settings):
    app = create_app(settings.model_copy(update={"demo_user_email": "demo@example.com"}))
    demo = register(app, "demo@example.com")
    assert remove(demo).status_code == 403
    assert demo.get("/api/v1/auth/me").status_code == 200


def test_account_stays_while_a_file_cannot_be_removed(app, marina, monkeypatch):
    upload(marina)

    def down(key):
        raise OSError("fora do ar")

    monkeypatch.setattr(app.state.storage, "delete", down)
    response = remove(marina)
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "STORAGE_UNAVAILABLE"
    assert count(app, "users") == 1
    assert marina.get("/api/v1/auth/me").status_code == 200

    monkeypatch.undo()
    assert remove(marina).status_code == 204
    assert count(app, "users") == 0
    assert files(app) == []


def test_upload_that_arrives_midway_is_not_orphaned(app, marina, monkeypatch):
    upload(marina)
    real = app.state.storage.delete

    def delete_and_upload(key):
        real(key)
        with app.state.owner_engine.begin() as conn:
            conn.execute(
                text(
                    "insert into documents (user_id, filename, storage_key, size_bytes,"
                    " sha256, page_count) select id, 'b.pdf', 'users/b.pdf', 1, 'b', 1"
                    " from users"
                )
            )

    monkeypatch.setattr(app.state.storage, "delete", delete_and_upload)
    assert remove(marina).status_code == 503
    assert count(app, "users") == 1
    assert count(app, "documents") == 1


def test_deleting_does_not_free_the_shared_daily_limit(app, marina):
    add_history(app, "marina@example.com")
    assert remove(marina).status_code == 204
    with app.state.owner_engine.connect() as conn:
        total = conn.execute(select_today(), {"d": quotas.today()}).scalar()
    assert total == 7


def select_today():
    return text("select app_questions_today(:d)")
