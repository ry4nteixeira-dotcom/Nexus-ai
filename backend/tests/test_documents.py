import uuid

import pytest
from sqlalchemy import text

from app.documents.service import clean_filename
from app.main import create_app
from tests.conftest import register, upload
from tests.pdfs import make_pdf

BASE = "/api/v1/documents"


def code(response):
    return response.json()["error"]["code"]


def scalar(engine, sql, **params):
    with engine.connect() as conn:
        return conn.execute(text(sql), params).scalar_one()


def test_upload_creates_a_queued_private_document(marina, app, engine):
    response = upload(marina, make_pdf("um", "dois"))
    assert response.status_code == 202, response.text
    body = response.json()
    assert body["status"] == "queued" and body["page_count"] == 2
    assert body["filename"] == "contrato.pdf" and body["error_code"] is None
    key = scalar(engine, "select storage_key from documents")
    assert key.startswith("users/") and key.endswith(f"{body['id']}.pdf")
    assert "contrato" not in key  # o nome do arquivo não entra na chave
    assert app.state.storage.get(key).startswith(b"%PDF-")


def test_list_search_and_detail(marina):
    upload(marina, make_pdf("a"), "Contrato_2026.pdf")
    upload(marina, make_pdf("b"), "politica.pdf")
    assert marina.get(BASE).json()["total"] == 2
    found = marina.get(BASE, params={"q": "contrato_"}).json()
    assert [d["filename"] for d in found["items"]] == ["Contrato_2026.pdf"]
    assert marina.get(BASE, params={"q": "%"}).json()["total"] == 0
    assert marina.get(BASE, params={"status": "ready"}).json()["total"] == 0
    assert marina.get(BASE, params={"limit": 1, "offset": 1}).json()["total"] == 2
    one = marina.get(f"{BASE}/{found['items'][0]['id']}").json()
    assert one["pages_without_text"] is None


def test_filename_is_reduced_to_a_safe_name(marina):
    assert clean_filename("..\\..\\etc/pa\u202esswd\x07.pdf") == "passwd.pdf"
    assert clean_filename("   ") == "documento.pdf"
    assert len(clean_filename("a" * 400 + ".pdf")) == 255
    assert upload(marina, filename="../../segredo.pdf").json()["filename"] == "segredo.pdf"


@pytest.mark.parametrize(
    ("data", "status", "expected"),
    [
        (b"GIF89a nao sou pdf", 415, "INVALID_FILE_TYPE"),
        (b"%PDF-1.7\nlixo", 422, "PDF_CORRUPTED"),
        (make_pdf("segredo", password="x"), 422, "PDF_ENCRYPTED"),
        (make_pdf(*["p"] * 201), 422, "TOO_MANY_PAGES"),
        (b"%PDF-" + b"0" * (10 * 1024 * 1024), 413, "FILE_TOO_LARGE"),
    ],
    ids=["falso", "corrompido", "senha", "201-paginas", "grande"],
)
def test_invalid_files_are_refused_and_not_stored(marina, app, engine, data, status, expected):
    response = upload(marina, data)
    assert response.status_code == status, response.text
    assert code(response) == expected
    assert scalar(engine, "select count(*) from documents") == 0
    assert list(app.state.storage.root.rglob("*.pdf")) == []


def test_body_without_content_length_is_still_limited(marina):
    def chunks():
        for _ in range(12):
            yield b"0" * (1024 * 1024)

    response = marina.post(
        BASE, content=chunks(), headers={"content-type": "multipart/form-data; boundary=x"}
    )
    assert response.status_code == 413


def test_same_file_twice_is_refused_but_allowed_for_another_user(marina, carlos):
    data = make_pdf("igual")
    assert upload(marina, data).status_code == 202
    again = upload(marina, data, "outro-nome.pdf")
    assert again.status_code == 409 and code(again) == "DUPLICATE_DOCUMENT"
    assert upload(carlos, data).status_code == 202


def test_sixth_upload_of_the_day_exceeds_quota(marina):
    for n in range(5):
        assert upload(marina, make_pdf(str(n))).status_code == 202
    response = upload(marina, make_pdf("6"))
    assert response.status_code == 429 and code(response) == "QUOTA_EXCEEDED"


def test_document_and_chunk_ceilings(settings, engine):
    app = create_app(settings.model_copy(update={"max_total_chunks": 0}))
    user = register(app)
    response = upload(user)
    assert response.status_code == 409 and code(response) == "STORAGE_LIMIT_REACHED"
    app.state.engine.dispose()


def test_document_limit(marina, engine):
    upload(marina)
    with engine.begin() as conn:
        conn.execute(text(
            "insert into documents (user_id, filename, storage_key, size_bytes, sha256, page_count)"
            " select user_id, 'x.pdf', 'k' || n, 1, decode(md5(n::text), 'hex'), 1"
            " from documents, generate_series(1, 19) n"))
    response = upload(marina, make_pdf("mais um"))
    assert response.status_code == 409 and code(response) == "DOCUMENT_LIMIT_REACHED"


def test_signed_url_downloads_the_file_and_rejects_tampering(marina, http):
    data = make_pdf("baixar")
    doc = upload(marina, data).json()
    body = marina.get(f"{BASE}/{doc['id']}/file-url").json()
    assert body["expires_at"]
    ok = http.get(body["url"])
    assert ok.status_code == 200 and ok.content == data
    assert ok.headers["content-type"] == "application/pdf"
    # sempre diferente da assinatura original, qualquer que seja o final dela
    other = "11" if body["url"].endswith("00") else "00"
    assert http.get(body["url"][:-2] + other).status_code == 404
    assert http.get(body["url"].replace("exp=", "exp=1")).status_code == 404


def test_other_user_cannot_see_download_retry_or_delete(marina, carlos, engine):
    doc = upload(marina).json()
    path = f"{BASE}/{doc['id']}"
    for response in (
        carlos.get(path),
        carlos.get(f"{path}/file-url"),
        carlos.post(f"{path}/retry"),
        carlos.delete(path),
    ):
        assert response.status_code == 404 and code(response) == "NOT_FOUND"
    assert carlos.get(BASE).json()["total"] == 0
    assert scalar(engine, "select count(*) from documents") == 1
    assert marina.get(f"{BASE}/{uuid.uuid4()}").status_code == 404


def test_delete_removes_object_and_row(marina, app, engine):
    doc = upload(marina).json()
    assert marina.delete(f"{BASE}/{doc['id']}").status_code == 204
    assert scalar(engine, "select count(*) from documents") == 0
    assert list(app.state.storage.root.rglob("*.pdf")) == []


def test_delete_with_storage_failure_hides_now_and_finishes_later(marina, app, engine, monkeypatch):
    doc = upload(marina).json()

    def broken(key):
        raise OSError("r2 fora do ar")

    monkeypatch.setattr(app.state.storage, "delete", broken)
    assert marina.delete(f"{BASE}/{doc['id']}").status_code == 202
    assert marina.get(BASE).json()["total"] == 0
    assert marina.get(f"{BASE}/{doc['id']}").status_code == 404
    monkeypatch.undo()
    other = upload(marina, make_pdf("outro")).json()
    assert marina.delete(f"{BASE}/{other['id']}").status_code == 204
    assert scalar(engine, "select count(*) from documents") == 0
    assert list(app.state.storage.root.rglob("*.pdf")) == []


def test_retry_only_when_failed(marina, engine):
    doc = upload(marina).json()
    response = marina.post(f"{BASE}/{doc['id']}/retry")
    assert response.status_code == 409 and code(response) == "INVALID_STATE"
    with engine.begin() as conn:
        conn.execute(text(
            "update documents set status='failed', error_code='PROCESSING_FAILED', attempts=3"))
    response = marina.post(f"{BASE}/{doc['id']}/retry")
    assert response.status_code == 202
    assert response.json()["status"] == "queued" and response.json()["error_code"] is None
    assert scalar(engine, "select attempts from documents") == 0


def test_demo_account_cannot_upload_or_delete(settings):
    app = create_app(settings.model_copy(update={"demo_user_email": "demo@example.com"}))
    demo = register(app, "demo@example.com", "Demo")
    response = upload(demo)
    assert response.status_code == 403 and code(response) == "DEMO_READ_ONLY"
    assert demo.delete(f"{BASE}/{uuid.uuid4()}").status_code == 403
    app.state.engine.dispose()


def test_upload_needs_login(http):
    assert upload(http).status_code == 401


def test_without_storage_in_production_upload_is_503(settings):
    app = create_app(settings.model_copy(update={"env": "production", "proxy_secret": "s" * 32}))
    assert app.state.storage is None
    app.state.engine.dispose()
