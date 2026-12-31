from sqlalchemy import text

from app.main import create_app
from tests.conftest import ORIGIN, PASSWORD, browser, register

NEW = "outra-frase-456"


def code(response):
    return response.json()["error"]["code"]


def login(http, email="marina@example.com", password=PASSWORD):
    return http.post("/api/v1/auth/login", json={"email": email, "password": password})


def test_register_logs_in_and_persists_session(marina):
    me = marina.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["email"] == "marina@example.com"
    assert me.json()["is_demo"] is False


def test_password_and_token_are_not_stored_in_clear(marina, engine):
    with engine.connect() as conn:
        password_hash = conn.execute(text("select password_hash from users")).scalar_one()
        token_hash = conn.execute(text("select token_hash from sessions")).scalar_one()
    assert password_hash.startswith("$argon2id$")
    assert PASSWORD not in password_hash
    assert bytes(token_hash) != marina.cookies["session"].encode()


def test_cookie_flags_in_development(app):
    response = register(app).post("/api/v1/auth/login", json={
        "email": "marina@example.com", "password": PASSWORD})
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "path=/" in cookie


def test_production_cookie_is_host_prefixed_and_secure(settings):
    prod = settings.model_copy(update={"env": "production", "proxy_secret": "s" * 32})
    app = create_app(prod)
    http = browser(app)
    http.headers["x-proxy-secret"] = "s" * 32
    response = http.post("/api/v1/auth/register", json={
        "name": "A", "email": "a@example.com", "password": PASSWORD})
    cookie = response.headers["set-cookie"]
    assert cookie.startswith("__Host-session=")
    assert "Secure" in cookie
    app.state.engine.dispose()


def test_email_is_case_insensitive_and_unique(app, marina):
    response = browser(app).post("/api/v1/auth/register", json={
        "name": "Outra", "email": "  MARINA@example.com ", "password": PASSWORD})
    assert response.status_code == 409
    assert code(response) == "EMAIL_TAKEN"
    assert login(browser(app), "Marina@Example.com").status_code == 200


def test_short_password_and_bad_email_are_rejected(http):
    for body in (
        {"name": "A", "email": "a@example.com", "password": "curta"},
        {"name": "A", "email": "sem-arroba", "password": PASSWORD},
        {"name": "   ", "email": "a@example.com", "password": PASSWORD},
    ):
        response = http.post("/api/v1/auth/register", json=body)
        assert response.status_code == 422, body
        assert code(response) == "VALIDATION_ERROR"


def test_wrong_password_and_unknown_email_look_the_same(app, marina):
    wrong = login(browser(app), password="errada-errada")
    unknown = login(browser(app), email="ninguem@example.com")
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json()["error"]["message"] == unknown.json()["error"]["message"]


def test_logout_revokes_the_session_on_the_server(marina):
    token = marina.cookies["session"]
    assert marina.post("/api/v1/auth/logout").status_code == 204
    marina.cookies.set("session", token)
    assert marina.get("/api/v1/auth/me").status_code == 401


def test_expired_session_is_rejected(marina, engine):
    with engine.begin() as conn:
        conn.execute(text("update sessions set expires_at = now() - interval '1 second'"))
    response = marina.get("/api/v1/auth/me")
    assert response.status_code == 401
    assert code(response) == "UNAUTHENTICATED"


def test_unsafe_method_with_foreign_or_missing_origin_is_refused(marina):
    for origin in ("https://mal.example", ""):
        response = marina.post("/api/v1/auth/logout", headers={"origin": origin})
        assert response.status_code == 403
        assert code(response) == "FORBIDDEN_ORIGIN"
    assert marina.get("/api/v1/auth/me", headers={"origin": ORIGIN}).status_code == 200


def test_sixth_login_attempt_is_limited(app, marina):
    http = browser(app)
    for _ in range(5):
        assert login(http, password="errada-errada").status_code == 401
    response = login(http)
    assert response.status_code == 429
    assert code(response) == "RATE_LIMITED"
    assert int(response.headers["retry-after"]) > 0


def test_fourth_registration_from_same_ip_is_limited(app):
    for n in range(3):
        register(app, f"u{n}@example.com")
    response = browser(app).post("/api/v1/auth/register", json={
        "name": "D", "email": "u3@example.com", "password": PASSWORD})
    assert response.status_code == 429


def test_registration_closes_at_max_users(settings):
    app = create_app(settings.model_copy(update={"max_users": 1}))
    register(app)
    response = browser(app).post("/api/v1/auth/register", json={
        "name": "B", "email": "b@example.com", "password": PASSWORD})
    assert response.status_code == 403
    assert code(response) == "REGISTRATION_CLOSED"
    app.state.engine.dispose()


def test_change_name(marina):
    response = marina.patch("/api/v1/account", json={"name": " Marina Lima "})
    assert response.status_code == 200
    assert response.json()["name"] == "Marina Lima"


def test_password_change_revokes_other_sessions(app, marina):
    other = browser(app)
    assert login(other).status_code == 200
    wrong = marina.post("/api/v1/account/password", json={
        "current_password": "errada-errada", "new_password": NEW})
    assert code(wrong) == "INVALID_CREDENTIALS"
    ok = marina.post("/api/v1/account/password", json={
        "current_password": PASSWORD, "new_password": NEW})
    assert ok.status_code == 204
    assert marina.get("/api/v1/auth/me").status_code == 200
    assert other.get("/api/v1/auth/me").status_code == 401
    assert login(browser(app), password=NEW).status_code == 200


def test_demo_account_cannot_change_password(settings):
    app = create_app(settings.model_copy(update={"demo_user_email": "demo@example.com"}))
    demo = register(app, "demo@example.com", "Demo")
    assert demo.get("/api/v1/auth/me").json()["is_demo"] is True
    response = demo.post("/api/v1/account/password", json={
        "current_password": PASSWORD, "new_password": NEW})
    assert response.status_code == 403
    assert code(response) == "DEMO_READ_ONLY"
    app.state.engine.dispose()


def test_oversized_json_body_is_refused(http):
    response = http.post("/api/v1/auth/login", content=b"x" * 70_000,
                         headers={"content-type": "application/json"})
    assert response.status_code == 413


def test_endpoints_without_database_answer_503(client):
    client.cookies.set("session", "x")
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 503
    assert code(response) == "BACKEND_UNAVAILABLE"
