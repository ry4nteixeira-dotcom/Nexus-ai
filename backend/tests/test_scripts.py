import pytest
from sqlalchemy import text

from app import reset_password, seed_demo
from tests.conftest import ORIGIN, browser

DEMO = "demo@example.com"


def scalar(engine, sql):
    with engine.connect() as conn:
        return conn.execute(text(sql)).scalar()


def test_seed_creates_the_demo_account_with_ready_documents_and_can_run_twice(settings, engine):
    demo = settings.model_copy(update={"demo_user_email": DEMO})
    for password in ("senha-publica-1", "senha-publica-2"):
        seed_demo.seed(demo, password, allow_local=True)
    assert scalar(engine, "select count(*) from users") == 1
    assert scalar(engine, "select count(*) from documents where status = 'ready'") == 4
    assert scalar(engine, "select count(*) from documents") == 4


def test_seed_refuses_to_fill_a_real_database_with_test_providers(settings):
    demo = settings.model_copy(update={"demo_user_email": DEMO})
    with pytest.raises(SystemExit):
        seed_demo.seed(demo, "senha-publica-1", allow_local=False)


def test_reset_password_changes_it_and_ends_sessions(app, marina, settings):
    reset_password.reset(settings, "Marina@example.com", "nova-senha-longa")
    assert marina.get("/api/v1/auth/me").status_code == 401
    response = browser(app).post("/api/v1/auth/login", headers={"origin": ORIGIN}, json={
        "email": "marina@example.com", "password": "nova-senha-longa"})
    assert response.status_code == 200
    with pytest.raises(SystemExit):
        reset_password.reset(settings, "ninguem@example.com", "nova-senha-longa")
    with pytest.raises(SystemExit):
        reset_password.reset(settings, "marina@example.com", "curta")
