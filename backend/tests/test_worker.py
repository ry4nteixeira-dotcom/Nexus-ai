import time

import pytest
from sqlalchemy import text

from app.main import create_app
from app.processing.worker import Worker
from app.providers.base import ProviderError
from app.providers.embeddings import FakeEmbeddings
from tests.conftest import register, upload
from tests.pdfs import make_pdf

PAGE_1 = "O contrato tem prazo de vigência de doze meses a partir da assinatura pelas partes."
PAGE_3 = "A multa por rescisão antecipada corresponde a vinte por cento do saldo remanescente."
BASE = "/api/v1/documents"


def worker(app, embeddings=None):
    return Worker(app.state.sessions, app.state.storage, embeddings or FakeEmbeddings())


def row(engine, sql):
    with engine.connect() as conn:
        return conn.execute(text(sql)).one()


def status(engine):
    return tuple(row(engine, "select status, error_code, attempts from documents"))


def test_document_is_extracted_chunked_and_indexed(marina, app, engine):
    doc = upload(marina, make_pdf(PAGE_1, "", PAGE_3)).json()
    assert worker(app).run_once() is True
    detail = marina.get(f"{BASE}/{doc['id']}").json()
    assert detail["status"] == "ready" and detail["processed_at"]
    assert detail["pages_without_text"] == 1
    with engine.connect() as conn:
        chunks = conn.execute(text(
            "select page_number, chunk_index, content, vector_dims(embedding), user_id"
            " from chunks order by chunk_index")).all()
    assert [(c[0], c[1], c[3]) for c in chunks] == [(1, 0, 1024), (3, 1, 1024)]
    assert chunks[0][2] == PAGE_1 and chunks[1][2] == PAGE_3
    assert row(engine, "select embedding_model from documents")[0] == "fake-bow"
    assert worker(app).run_once() is False


def test_scanned_pdf_fails_with_a_clear_code(marina, app, engine):
    upload(marina, make_pdf("", ""))
    worker(app).run_once()
    assert status(engine) == ("failed", "NO_EXTRACTABLE_TEXT", 1)


def test_too_much_text_fails(marina, app, engine, monkeypatch):
    monkeypatch.setattr("app.processing.worker.MAX_CHUNKS_PER_DOCUMENT", 1)
    upload(marina, make_pdf(PAGE_1, PAGE_3))
    worker(app).run_once()
    assert status(engine) == ("failed", "TEXT_TOO_LARGE", 1)


class Broken(FakeEmbeddings):
    def embed(self, texts):
        raise ProviderError("fora do ar")


def test_provider_failure_waits_and_gives_up_after_three_attempts(marina, app, engine):
    upload(marina, make_pdf(PAGE_1))
    broken = worker(app, Broken())
    broken.run_once()
    assert status(engine) == ("queued", None, 1)
    assert broken.run_once() is False  # espera antes de repetir
    assert 0 < broken.next_wait() <= 60
    for _ in range(2):
        with engine.begin() as conn:
            conn.execute(text("update documents set lease_until = now() - interval '1 second'"))
        broken.run_once()
    assert status(engine) == ("failed", "EMBEDDING_FAILED", 3)
    assert broken.next_wait() is None


def test_restart_in_the_middle_is_recovered(marina, app, engine):
    upload(marina, make_pdf(PAGE_1))
    with engine.begin() as conn:  # o processo morreu com a reserva ainda válida
        conn.execute(text(
            "update documents set status='processing', attempts=1,"
            " lease_until = now() + interval '5 minutes'"))
    assert worker(app).run_once() is False
    assert 0 < worker(app).next_wait() <= 300
    with engine.begin() as conn:
        conn.execute(text("update documents set lease_until = now() - interval '1 second'"))
    assert worker(app).run_once() is True
    assert status(engine) == ("ready", None, 2)


def test_a_file_that_keeps_killing_the_process_stops_being_retried(marina, app, engine):
    upload(marina, make_pdf(PAGE_1))
    with engine.begin() as conn:
        conn.execute(text(
            "update documents set status='processing', attempts=3,"
            " lease_until = now() - interval '1 second'"))
    worker(app).run_once()
    assert status(engine) == ("failed", "PROCESSING_FAILED", 4)


def test_delete_during_processing_leaves_nothing_behind(marina, app, engine):
    doc = upload(marina, make_pdf(PAGE_1)).json()

    class DeletesMidway(FakeEmbeddings):
        def embed(self, texts):
            assert marina.delete(f"{BASE}/{doc['id']}").status_code == 204
            return super().embed(texts)

    worker(app, DeletesMidway()).run_once()
    assert row(engine, "select count(*) from documents")[0] == 0
    assert row(engine, "select count(*) from chunks")[0] == 0


def test_delete_removes_chunks(marina, app, engine):
    doc = upload(marina, make_pdf(PAGE_1)).json()
    worker(app).run_once()
    marina.delete(f"{BASE}/{doc['id']}")
    assert row(engine, "select count(*) from chunks")[0] == 0


def test_upload_wakes_the_background_thread(settings):
    app = create_app(settings.model_copy(update={"run_worker": True}))
    with register(app) as user:
        doc = upload(user, make_pdf(PAGE_1)).json()
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            if user.get(f"{BASE}/{doc['id']}").json()["status"] == "ready":
                break
            time.sleep(0.05)
        else:
            pytest.fail("o worker não processou o documento")
    app.state.engine.dispose()
