import os
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import make_url, text

from app.core.config import Settings
from app.core.db import make_engine, sqlalchemy_url
from app.main import create_app
from tests.pdfs import make_pdf

BACKEND = Path(__file__).resolve().parents[1]
ORIGIN = "http://testserver"
APP_PASSWORD = "senha-local-de-teste"
PASSWORD = "frase-longa-123"


def make_settings(**overrides) -> Settings:
    values = {"env": "development", "app_origin": ORIGIN, "run_worker": False}
    return Settings(_env_file=None, **{**values, **overrides})


@pytest.fixture
def client():
    return TestClient(create_app(make_settings(database_url="")))


@pytest.fixture(scope="session")
def owner_url():
    """Dono do banco: cria o esquema e confere as tabelas por fora do RLS."""
    url = os.environ.get("TEST_DATABASE_URL")
    if not url:
        if os.environ.get("CI"):
            raise RuntimeError("TEST_DATABASE_URL é obrigatória no CI")
        pytest.skip("defina TEST_DATABASE_URL (Postgres com pgvector)")
    engine = make_engine(url)
    with engine.begin() as conn:  # o banco de teste é descartável
        conn.execute(text("DROP SCHEMA public CASCADE"))
        conn.execute(text("CREATE SCHEMA public"))
    env = {**os.environ, "DATABASE_URL_DIRECT": url}
    subprocess.run(["alembic", "upgrade", "head"], check=True, env=env, cwd=BACKEND)
    create_app_role(engine)
    engine.dispose()
    return url


def create_app_role(engine):
    """O mesmo script que se roda no editor SQL do Neon."""
    script = (BACKEND / "scripts" / "create_app_role.sql").read_text(encoding="utf-8")
    with engine.connect() as conn:
        conn.exec_driver_sql(script.replace("TROQUE_ESTA_SENHA", APP_PASSWORD))
        conn.commit()


@pytest.fixture(scope="session")
def database_url(owner_url):
    """Como o site conecta: com o papel restrito, sujeito ao RLS."""
    url = make_url(sqlalchemy_url(owner_url)).set(username="nexus_app", password=APP_PASSWORD)
    return url.render_as_string(hide_password=False)


@pytest.fixture
def engine(owner_url):
    engine = make_engine(owner_url)
    with engine.begin() as conn:
        conn.execute(text("TRUNCATE users, closed_usage CASCADE"))
    yield engine
    engine.dispose()


@pytest.fixture
def settings(database_url, engine, tmp_path):
    return make_settings(database_url=database_url, local_storage_dir=str(tmp_path / "storage"))


@pytest.fixture
def app(settings, engine):
    app = create_app(settings)
    app.state.owner_engine = engine
    yield app
    app.state.engine.dispose()


def browser(app) -> TestClient:
    return TestClient(app, headers={"origin": ORIGIN})


def register(app, email="marina@example.com", name="Marina") -> TestClient:
    http = browser(app)
    response = http.post(
        "/api/v1/auth/register", json={"name": name, "email": email, "password": PASSWORD}
    )
    assert response.status_code == 201, response.text
    return http


@pytest.fixture
def http(app):
    return browser(app)


@pytest.fixture
def marina(app):
    return register(app)


@pytest.fixture
def carlos(app):
    return register(app, "carlos@example.com", "Carlos")


def upload(http, data: bytes | None = None, filename="contrato.pdf"):
    data = make_pdf("Contrato de teste") if data is None else data
    return http.post("/api/v1/documents", files={"file": (filename, data, "application/pdf")})
