"""Caminhos de falha que os testes por funcionalidade não atravessam."""

import runpy
import subprocess
import threading

import httpx
import pytest

from app import reset_password
from app.core.ratelimit import RateLimiter, client_network
from app.documents import pdf, pdf_child, router, service
from app.processing.worker import Worker
from app.providers.base import ProviderError, post_json
from app.providers.llm import LLMResult
from app.providers.storage import LocalStorage, R2Storage
from tests.conftest import browser, upload
from tests.pdfs import make_pdf
from tests.test_chat import PAYMENT, Scripted, add_document, answer, ask, new_conversation


def code(response):
    return response.json()["error"]["code"]


def count(app, table):
    from sqlalchemy import text

    with app.state.owner_engine.connect() as conn:
        return conn.execute(text(f"select count(*) from {table}")).scalar()  # noqa: S608


def stored_files(app):
    return list(app.state.storage.root.rglob("*.pdf"))


# --- limite de tentativas


def test_ipv6_clients_share_the_limit_of_their_network():
    assert client_network("2001:db8::1") == client_network("2001:db8::ffff") == "2001:db8::/64"
    assert client_network("203.0.113.7") == "203.0.113.7"
    assert client_network("não:é-ip") == "não:é-ip"


def test_expired_keys_are_discarded_when_the_table_grows():
    now = [0.0]
    limiter = RateLimiter(clock=lambda: now[0])
    for number in range(10_001):
        limiter.hit(("x", number), 1, 10)
    now[0] = 11
    limiter.hit(("y",), 1, 10)
    assert list(limiter._hits) == [("y",)]


# --- leitura do PDF (o processo filho, medido aqui dentro)


def test_child_counts_and_reads_pages():
    data = make_pdf("um", "dois")
    assert pdf_child._run("count", data) == {"pages": 2}
    assert [t.strip() for t in pdf_child._run("text", data)["texts"]] == ["um", "dois"]


def test_child_names_protected_and_broken_files():
    assert pdf_child._run("count", make_pdf("x", password="segredo")) == {"error": "PASSWORD"}
    assert pdf_child._run("count", b"%PDF-1.7 lixo") == {"error": "CORRUPTED"}


def test_child_stops_at_the_text_ceiling(monkeypatch):
    monkeypatch.setattr(pdf_child, "MAX_CHARS", 3)
    assert pdf_child._run("text", make_pdf("comprido")) == {"error": "TOO_MUCH_TEXT"}


def test_a_child_that_takes_too_long_is_too_complex(monkeypatch):
    def slow(*args, **kwargs):
        raise subprocess.TimeoutExpired("pdf", 1)

    monkeypatch.setattr(pdf.subprocess, "run", slow)
    with pytest.raises(pdf.TooComplex):
        pdf.page_texts(b"%PDF-")


def test_reading_waits_for_its_turn_and_then_gives_up(monkeypatch):
    monkeypatch.setattr(pdf, "COUNT_SECONDS", 0.01)
    with pdf._ONE_AT_A_TIME, pytest.raises(Exception) as busy:
        pdf.count_pages(b"%PDF-")
    assert busy.value.code == "SERVER_BUSY"


def test_text_of_a_broken_file_is_reported_as_corrupted():
    with pytest.raises(Exception) as broken:
        pdf.page_texts(b"%PDF-1.7 lixo")
    assert broken.value.code == "PDF_CORRUPTED"


# --- envio quando algo falha


def test_upload_without_storage_is_unavailable(app, marina):
    app.state.storage = None
    response = upload(marina)
    assert response.status_code == 503 and code(response) == "STORAGE_UNAVAILABLE"


def test_storage_that_cannot_save_leaves_no_row(app, marina, monkeypatch):
    def broken(*args):
        raise OSError("disco cheio")

    monkeypatch.setattr(app.state.storage, "put", broken)
    response = upload(marina)
    assert response.status_code == 503 and code(response) == "STORAGE_UNAVAILABLE"
    assert count(app, "documents") == 0


@pytest.mark.parametrize("cleanup_fails", [False, True])
def test_limit_reached_during_the_upload_discards_the_file(app, marina, monkeypatch, cleanup_fails):
    original, calls = service._check_limits, []

    def second_time_full(*args):
        calls.append(1)
        if len(calls) == 2:  # outro envio ocupou a última vaga enquanto este gravava
            raise service.AppError(409, "DOCUMENT_LIMIT_REACHED", "cheio")
        original(*args)

    def broken(key):
        raise OSError("fora")

    monkeypatch.setattr(service, "_check_limits", second_time_full)
    if cleanup_fails:
        monkeypatch.setattr(app.state.storage, "delete", broken)
    response = upload(marina)
    assert code(response) == "DOCUMENT_LIMIT_REACHED" and count(app, "documents") == 0
    assert len(stored_files(app)) == (1 if cleanup_fails else 0)


def test_delete_without_storage_stays_pending(app, marina):
    doc = upload(marina).json()
    app.state.storage = None
    assert marina.delete(f"/api/v1/documents/{doc['id']}").status_code == 202
    assert count(app, "documents") == 1
    assert marina.get(f"/api/v1/documents/{doc['id']}").status_code == 404


def test_busy_server_refuses_another_upload(marina, monkeypatch):
    monkeypatch.setattr(router, "UPLOAD_SLOTS", threading.BoundedSemaphore(1))
    monkeypatch.setattr(router, "UPLOAD_WAIT_SECONDS", 0.01)
    router.UPLOAD_SLOTS.acquire()
    response = upload(marina)
    assert response.status_code == 503 and code(response) == "SERVER_BUSY"


def test_file_link_without_storage_is_unavailable(app, marina):
    doc = upload(marina).json()
    app.state.storage = None
    response = marina.get(f"/api/v1/documents/{doc['id']}/file-url")
    assert response.status_code == 503 and code(response) == "STORAGE_UNAVAILABLE"


def test_valid_link_to_a_missing_file_is_404(app, marina):
    doc = upload(marina).json()
    url = marina.get(f"/api/v1/documents/{doc['id']}/file-url").json()["url"]
    stored_files(app)[0].unlink()
    assert marina.get(url).status_code == 404


def test_local_storage_refuses_to_leave_its_folder(tmp_path):
    with pytest.raises(ValueError):
        LocalStorage(str(tmp_path / "s")).get("../fora.pdf")


def test_endpoint_without_scheme_must_still_have_a_host():
    with pytest.raises(ValueError):
        R2Storage("", "a", "b", "balde", endpoint="https://")


# --- provedores de IA


def post(handler):
    client = httpx.Client(transport=httpx.MockTransport(handler))
    return post_json(client, "https://ia.test", {}, {}, pause=0)


def test_network_failure_is_retried_once_and_named():
    calls = []

    def down(request):
        calls.append(1)
        raise httpx.ConnectError("fora")

    with pytest.raises(ProviderError, match="ConnectError"):
        post(down)
    assert len(calls) == 2


def test_reply_that_is_not_json_is_a_provider_error():
    with pytest.raises(ProviderError, match="JSON"):
        post(lambda request: httpx.Response(200, text="<html>"))


# --- perguntas


def test_history_rewrite_that_fails_uses_the_original_question(app, marina):
    add_document(app, marina, PAYMENT)
    conversation = new_conversation(marina)
    app.state.llm = Scripted(answer(), ProviderError("fora"), answer())
    assert ask(marina, conversation, "pagamento da fatura?").status_code == 201
    second = ask(marina, conversation, "em quantos dias o pagamento?")
    assert second.status_code == 201 and second.json()["assistant_message"]["answerable"]
    assert "em quantos dias o pagamento?" in app.state.llm.prompts[-1]


def test_history_rewrite_replaces_the_question_sent_to_the_model(app, marina):
    add_document(app, marina, PAYMENT)
    conversation = new_conversation(marina)

    class Rewrites(Scripted):
        def generate_json(self, system, user, schema):
            if "question" in schema["properties"]:
                return LLMResult({"question": "Qual o prazo do pagamento da fatura?"})
            return super().generate_json(system, user, schema)

    app.state.llm = Rewrites(answer(), answer())
    ask(marina, conversation, "pagamento da fatura?")
    ask(marina, conversation, "e o prazo dele?")
    assert "Qual o prazo do pagamento da fatura?" in app.state.llm.prompts[-1]


def test_question_without_ai_providers_is_unavailable(app, marina):
    add_document(app, marina, PAYMENT)
    app.state.llm = None
    response = ask(marina, new_conversation(marina), "pagamento?")
    assert response.status_code == 503 and code(response) == "AI_UNAVAILABLE"


# --- worker e scripts


def test_worker_thread_survives_a_failure(app, caplog):
    stop, wake = threading.Event(), threading.Event()

    class Flaky(Worker):
        def run_once(self):
            stop.set()
            raise RuntimeError("banco fora")

    Flaky(app.state.sessions, app.state.storage, app.state.embeddings).run(wake, stop)
    assert "falha no worker" in caplog.text


def test_reset_script_changes_the_password_from_the_command_line(
    app, marina, owner_url, monkeypatch, capsys
):
    monkeypatch.setenv("ENV", "development")
    monkeypatch.setenv("DATABASE_URL", owner_url)
    monkeypatch.setattr("getpass.getpass", lambda prompt: "frase-nova-bem-longa")
    monkeypatch.setattr("sys.argv", ["reset_password", "marina@example.com"])
    runpy.run_path(reset_password.__file__, run_name="__main__")
    assert "Senha alterada" in capsys.readouterr().out
    body = {"email": "marina@example.com", "password": "frase-nova-bem-longa"}
    assert browser(app).post("/api/v1/auth/login", json=body).status_code == 200


def test_reset_script_needs_exactly_one_email(monkeypatch):
    monkeypatch.setattr("sys.argv", ["reset_password"])
    with pytest.raises(SystemExit):
        runpy.run_path(reset_password.__file__, run_name="__main__")
