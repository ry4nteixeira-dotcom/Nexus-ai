import pytest
from fastapi import Request
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app

SECRET = "s" * 32


def make(env="production"):
    app = create_app(Settings(_env_file=None, env=env, proxy_secret=SECRET, app_origin="https://app.example"))

    @app.get("/api/v1/ip")
    def ip(request: Request):
        return {"ip": request.state.client_ip}

    return TestClient(app)


@pytest.mark.parametrize("headers", [{}, {"X-Proxy-Secret": "errado"}])
def test_bad_secret_is_403(headers):
    r = make().get("/api/v1/ip", headers=headers)
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "FORBIDDEN_ORIGIN"
    assert r.headers["X-Request-ID"] == r.json()["error"]["request_id"]


def test_non_ascii_secret_is_403_not_500():
    r = make().get("/api/v1/ip", headers={"X-Proxy-Secret": "é".encode("latin-1")})
    assert r.status_code == 403


def test_right_secret_passes():
    r = make().get("/api/v1/nada", headers={"X-Proxy-Secret": SECRET})
    assert r.status_code == 404


def test_health_needs_no_secret():
    assert make().get("/api/v1/health").status_code == 200


def test_development_needs_no_secret():
    assert make("development").get("/api/v1/ip").status_code == 200


def test_client_ip_from_header_with_valid_secret():
    r = make().get("/api/v1/ip", headers={"X-Proxy-Secret": SECRET, "X-Client-IP": "203.0.113.7"})
    assert r.json() == {"ip": "203.0.113.7"}


def test_client_ip_header_ignored_without_secret():
    r = make("development").get("/api/v1/ip", headers={"X-Client-IP": "203.0.113.7"})
    assert r.json() == {"ip": "testclient"}
