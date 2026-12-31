import subprocess
import uuid

import pytest
from sqlalchemy import text

from app.documents import pdf
from app.main import create_app
from app.reset_password import reset
from tests.conftest import PASSWORD, browser, register, upload
from tests.pdfs import make_pdf


def code(response):
    return response.json()["error"]["code"]


def sign_up(app, password, email="a@example.com"):
    return browser(app).post(
        "/api/v1/auth/register", json={"name": "A", "email": email, "password": password}
    )


def login(app, password, email="marina@example.com", ip_http=None):
    http = ip_http or browser(app)
    return http.post("/api/v1/auth/login", json={"email": email, "password": password})


@pytest.mark.parametrize(
    "password", ["1234567890", "aaaaaaaaaaaa", "abababababab", "QWERTYUIOP", "senha12345"]
)
def test_common_password_is_refused_on_register(app, password):
    response = sign_up(app, password)
    assert response.status_code == 422 and code(response) == "WEAK_PASSWORD"


def test_common_password_is_refused_on_change(marina):
    response = marina.post(
        "/api/v1/account/password",
        json={"current_password": PASSWORD, "new_password": "1234567890"},
    )
    assert response.status_code == 422 and code(response) == "WEAK_PASSWORD"


def test_guessing_the_current_password_is_limited(marina):
    body = {"current_password": "errada-errada", "new_password": "outra-frase-456"}
    for _ in range(5):
        assert marina.post("/api/v1/account/password", json=body).status_code == 401
    assert marina.post("/api/v1/account/password", json=body).status_code == 429


def test_one_account_is_limited_across_many_addresses(app, marina):
    def attempt(number):
        # cada tentativa como se viesse de um endereço diferente
        http = browser(app)
        app.state.limiter.reset(("login-ip", "testclient"))
        app.state.limiter.reset(("login", "testclient", "marina@example.com"))
        return login(app, f"errada-errada-{number}", ip_http=http)

    for number in range(20):
        assert attempt(number).status_code == 401
    assert attempt(21).status_code == 429


@pytest.fixture
def demo_app(settings):
    app = create_app(settings.model_copy(update={"demo_user_email": "demo@example.com"}))
    yield app
    app.state.engine.dispose()


def test_demo_account_cannot_delete_a_shared_conversation(demo_app):
    demo = register(demo_app, "demo@example.com", "Demo")
    conversation = demo.post("/api/v1/conversations").json()["id"]
    response = demo.delete(f"/api/v1/conversations/{conversation}")
    assert response.status_code == 403 and code(response) == "DEMO_READ_ONLY"


def test_demo_account_cannot_retry_processing(demo_app):
    demo = register(demo_app, "demo@example.com", "Demo")
    response = demo.post(f"/api/v1/documents/{uuid.uuid4()}/retry")
    assert response.status_code == 403 and code(response) == "DEMO_READ_ONLY"


def test_pdf_reader_process_does_not_receive_secrets(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "segredo-de-teste")
    seen = {}
    real = subprocess.run

    def spy(*args, **kwargs):
        seen.update(kwargs)
        return real(*args, **kwargs)

    monkeypatch.setattr(pdf.subprocess, "run", spy)
    assert pdf.count_pages(make_pdf("x")) == 1
    assert seen["env"] is not None and "GEMINI_API_KEY" not in seen["env"]


# rotas que respondem sem login; qualquer rota nova precisa de login ou entrar aqui
PUBLIC = {
    ("get", "/api/v1/health"),
    ("post", "/api/v1/auth/register"),
    ("post", "/api/v1/auth/login"),
}


def operations(app):
    for path, methods in app.openapi()["paths"].items():
        for method in methods:
            yield method, path


def test_every_private_route_needs_a_login(app):
    http = browser(app)
    checked = 0
    for method, path in operations(app):
        if (method, path) in PUBLIC:
            continue
        url = path.replace("{document_id}", str(uuid.uuid4()))
        url = url.replace("{conversation_id}", str(uuid.uuid4()))
        response = http.request(method, url)
        assert response.status_code == 401, f"{method} {path}: {response.status_code}"
        checked += 1
    assert checked >= 10


def test_no_route_with_an_id_reaches_another_user(app, marina, carlos, engine):
    ids = {
        "{document_id}": upload(marina).json()["id"],
        "{conversation_id}": marina.post("/api/v1/conversations").json()["id"],
    }
    checked = 0
    for method, path in operations(app):
        if "{" not in path:
            continue
        url = path
        for name, value in ids.items():
            url = url.replace(name, value)
        assert "{" not in url, f"sem id de exemplo para {path}"
        body = {"content": "oi"} if path.endswith("/messages") else None
        response = carlos.request(method, url, json=body)
        assert response.status_code == 404, f"{method} {path}: {response.status_code}"
        checked += 1
    assert checked >= 6
    with engine.connect() as conn:
        assert conn.execute(text("select count(*) from documents")).scalar() == 1
        assert conn.execute(text("select count(*) from conversations")).scalar() == 1


def test_reset_script_refuses_a_common_password(settings, marina):
    with pytest.raises(SystemExit):
        reset(settings, "marina@example.com", "1234567890")


def test_rejected_passwords_do_not_use_up_the_sign_ups(app):
    for _ in range(3):
        assert sign_up(app, "1234567890").status_code == 422
    assert sign_up(app, PASSWORD).status_code == 201


def test_rejected_passwords_do_not_use_up_the_password_changes(marina):
    weak = {"current_password": PASSWORD, "new_password": "1234567890"}
    for _ in range(5):
        assert marina.post("/api/v1/account/password", json=weak).status_code == 422
    good = {"current_password": PASSWORD, "new_password": "outra-frase-456"}
    assert marina.post("/api/v1/account/password", json=good).status_code == 204
