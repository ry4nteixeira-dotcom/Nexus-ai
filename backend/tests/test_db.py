import os
import subprocess
from pathlib import Path

import pytest

from app.core.db import make_engine, sqlalchemy_url

BACKEND = Path(__file__).resolve().parents[1]


@pytest.mark.parametrize(
    "raw",
    ["postgresql://u:p@h/db?sslmode=require", "postgres://u:p@h/db?sslmode=require"],
)
def test_neon_url_uses_psycopg(raw):
    assert sqlalchemy_url(raw) == "postgresql+psycopg://u:p@h/db?sslmode=require"


def test_engine_does_not_connect_on_creation():
    engine = make_engine("postgresql://u:p@host-inexistente/db")
    assert engine.pool.checkedin() == 0


def test_migration_sql_creates_vector():
    env = {**os.environ, "DATABASE_URL_DIRECT": "postgresql://u:p@h/db"}
    env.pop("PROXY_SECRET", None)
    env.pop("ENV", None)
    out = subprocess.run(
        ["alembic", "upgrade", "head", "--sql"],
        capture_output=True, text=True, env=env, cwd=BACKEND,
    )
    assert out.returncode == 0, out.stderr
    assert "CREATE EXTENSION IF NOT EXISTS vector" in out.stdout
