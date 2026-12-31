"""Achados da revisão final: cada teste reproduz um deles."""

import asyncio
import time

import httpx
import pytest
from sqlalchemy import text

from app.core.db import make_engine
from app.core.ratelimit import client_network
from app.providers.base import ProviderError
from app.providers.llm import AnswerTooLong, GeminiLLM
from tests.conftest import ORIGIN, make_settings, upload
from tests.hostile import flate_bomb
from tests.pdfs import make_pdf
from tests.test_chat import (
    CONVERSATIONS,
    PAYMENT,
    Scripted,
    add_document,
    answer,
    ask,
    new_conversation,
    scalar,
)


def test_a_small_hostile_pdf_is_refused_without_taking_the_server_down(marina):
    data = flate_bomb()
    assert len(data) < 500_000
    started = time.monotonic()
    response = upload(marina, data)
    assert response.status_code == 422, response.text
    assert response.json()["error"]["code"] in ("PDF_TOO_COMPLEX", "PDF_CORRUPTED")
    assert time.monotonic() - started < 40


def test_upload_attempts_are_limited_even_when_refused(marina):
    for _ in range(30):
        upload(marina, b"nada")
    assert upload(marina, b"nada").status_code == 429


def test_retry_is_limited(marina, engine):
    doc = upload(marina).json()
    codes = []
    for _ in range(6):
        with engine.begin() as conn:
            conn.execute(text("update documents set status = 'failed'"))
        codes.append(marina.post(f"/api/v1/documents/{doc['id']}/retry").status_code)
    assert codes == [202] * 5 + [429]


def test_many_simultaneous_requests_do_not_freeze_the_api(app, marina):
    async def run():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url=ORIGIN, cookies=dict(marina.cookies)
        ) as client:
            calls = [client.get("/api/v1/documents") for _ in range(100)]
            return await asyncio.gather(*calls, client.get("/api/v1/health"))

    started = time.monotonic()
    responses = asyncio.run(run())
    assert [r.status_code for r in responses] == [200] * 101
    assert time.monotonic() - started < 15


def test_question_with_nul_is_refused_before_calling_the_ai(app, marina):
    add_document(app, marina, PAYMENT)
    app.state.llm = Scripted()
    response = ask(marina, new_conversation(marina), "pagamento\u0000?")
    assert response.status_code == 422
    assert app.state.llm.prompts == []


@pytest.mark.parametrize("url", [
    "/api/v1/documents?q=%00", "/api/v1/documents?offset=" + "9" * 30,
    "/api/v1/conversations?offset=" + "9" * 30])
def test_absurd_query_values_are_422(marina, url):
    assert marina.get(url).status_code == 422


def test_question_is_still_counted_when_the_conversation_disappears(app, marina):
    add_document(app, marina, PAYMENT)
    conversation = new_conversation(marina)

    class DeletesConversation(Scripted):
        def generate_json(self, *args):
            marina.delete(f"{CONVERSATIONS}/{conversation}")
            return super().generate_json(*args)

    app.state.llm = DeletesConversation(answer())
    assert ask(marina, conversation, "pagamento?").status_code == 404
    assert scalar(app, "select questions from usage_daily where uploads > 0") == 1


def test_failed_questions_still_have_a_hard_ceiling(app, marina):
    add_document(app, marina, PAYMENT)
    conversation = new_conversation(marina)
    app.state.llm = Scripted(*[ProviderError("fora")] * 80)
    codes = [ask(marina, conversation, "pagamento?").status_code for _ in range(41)]
    assert codes == [503] * 40 + [429]


def test_answer_too_long_has_its_own_message_and_is_not_retried(app, marina):
    add_document(app, marina, PAYMENT)
    app.state.llm = Scripted(AnswerTooLong("longa"))
    response = ask(marina, new_conversation(marina), "liste tudo")
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "ANSWER_TOO_LONG"
    assert len(app.state.llm.prompts) == 1


def test_gemini_reports_a_truncated_answer():
    body = {"candidates": [{"finishReason": "MAX_TOKENS",
                            "content": {"parts": [{"text": '{"answer": "a'}]}}]}
    llm = GeminiLLM("k", "m", httpx.MockTransport(lambda r: httpx.Response(200, json=body)), 0)
    with pytest.raises(AnswerTooLong):
        llm.generate_json("s", "u", {"type": "object", "properties": {}})


def test_database_errors_do_not_carry_user_content(database_url):
    engine = make_engine(database_url)
    with pytest.raises(Exception) as error, engine.connect() as conn:
        conn.execute(text("select 1/0 where :q <> ''"), {"q": "pergunta-secreta"})
    assert "pergunta-secreta" not in str(error.value)
    engine.dispose()


def test_demo_account_cannot_be_renamed(settings):
    from app.main import create_app
    from tests.conftest import register

    demo = make_settings(**{**settings.model_dump(), "demo_user_email": "demo@example.com"})
    app = create_app(demo)
    visitor = register(app, "demo@example.com", "Demonstração")
    response = visitor.patch("/api/v1/account", json={"name": "Invasor"})
    assert response.status_code == 403
    app.state.engine.dispose()


def test_ipv6_addresses_of_one_network_share_the_limit():
    assert client_network("2001:db8:1:2::a") == client_network("2001:db8:1:2:ffff::b")
    assert client_network("2001:db8:1:3::a") != client_network("2001:db8:1:2::a")
    assert client_network("203.0.113.7") == "203.0.113.7"
    assert client_network("testclient") == "testclient"


def test_concurrent_uploads_never_read_more_than_two_at_once(app, marina, monkeypatch):
    from app.documents import service

    active, peak = [0], [0]

    def slow_create(*args):
        active[0] += 1
        peak[0] = max(peak[0], active[0])
        time.sleep(0.2)
        active[0] -= 1
        raise service.storage_unavailable()

    monkeypatch.setattr(service, "create", slow_create)

    async def run():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url=ORIGIN, cookies=dict(marina.cookies),
            headers={"origin": ORIGIN},
        ) as client:
            file = {"file": ("a.pdf", make_pdf("x"), "application/pdf")}
            await asyncio.gather(
                *[client.post("/api/v1/documents", files=file) for _ in range(8)])

    asyncio.run(run())
    assert peak[0] <= 2


def test_a_bomb_on_a_later_page_fails_the_document_not_the_server(app, marina, monkeypatch):
    from app.documents import pdf
    from app.processing.worker import Worker

    upload(marina, make_pdf(PAYMENT))

    def explode(data):
        raise pdf.TooComplex

    monkeypatch.setattr(pdf, "page_texts", explode)
    assert Worker(app.state.sessions, app.state.storage, app.state.embeddings).run_once()
    with app.state.owner_engine.connect() as conn:
        row = conn.execute(text("select status, error_code, attempts from documents")).one()
    assert tuple(row) == ("failed", "PROCESSING_FAILED", 1)


def test_the_reader_process_stops_a_bomb_during_extraction():
    from app.documents import pdf

    with pytest.raises((pdf.TooComplex, pdf.TooMuchText)):
        pdf.page_texts(flate_bomb())
