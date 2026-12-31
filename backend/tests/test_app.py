import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.main import create_app


def settings(**kwargs):
    return Settings(_env_file=None, **kwargs)


def test_health(client):
    r = client.get("/api/v1/health")
    assert (r.status_code, r.json()) == (200, {"status": "ok"})
    assert r.headers["X-Request-ID"]


def test_unknown_route_uses_error_format(client):
    r = client.get("/api/v1/nada")
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "NOT_FOUND"
    assert r.json()["error"]["request_id"] == r.headers["X-Request-ID"]


def test_validation_error_uses_error_format():
    app = create_app(settings(env="development"))

    @app.get("/api/v1/num")
    def num(n: int):
        return n

    r = TestClient(app).get("/api/v1/num?n=abc")
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "VALIDATION_ERROR"


def test_unhandled_exception_hides_details():
    app = create_app(settings(env="development"))

    @app.get("/api/v1/boom")
    def boom():
        raise RuntimeError("segredo-interno")

    r = TestClient(app, raise_server_exceptions=False).get("/api/v1/boom")
    assert r.status_code == 500
    assert r.json()["error"]["code"] == "INTERNAL_ERROR"
    assert r.json()["error"]["request_id"] == r.headers["X-Request-ID"]
    assert "segredo-interno" not in r.text


@pytest.mark.parametrize("secret", ["", "curto"])
def test_production_requires_strong_proxy_secret(secret):
    with pytest.raises(ValidationError):
        settings(env="production", proxy_secret=secret)


def test_docs_disabled_in_production():
    app = create_app(settings(env="production", proxy_secret="x" * 32, app_origin="https://a.example"))
    assert app.docs_url is None and app.openapi_url is None


def test_env_defaults_to_production(monkeypatch):
    monkeypatch.delenv("ENV", raising=False)
    monkeypatch.delenv("PROXY_SECRET", raising=False)
    with pytest.raises(ValidationError):
        settings()


def test_trailing_slash_does_not_redirect_to_backend_host(client):
    r = client.get("/api/v1/health/", follow_redirects=False)
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "NOT_FOUND"


def test_startup_error_does_not_print_secrets():
    with pytest.raises(ValidationError) as error:
        settings(env="production", database_url="postgresql://u:SENHA@h/db")
    assert "SENHA" not in str(error.value)


def test_production_requires_app_origin():
    with pytest.raises(ValueError, match="APP_ORIGIN"):
        settings(env="production", proxy_secret="x" * 32)
