from urllib.parse import parse_qs, urlsplit

from botocore.stub import ANY, Stubber

from app.providers.storage import R2Storage


def r2():
    return R2Storage("conta", "chave", "segredo", "nexus")


def test_r2_signed_url_expires_and_is_scoped_to_the_object():
    url = urlsplit(r2().signed_url("users/u/d.pdf", 'no"me ção.pdf', 300))
    query = parse_qs(url.query)
    assert url.hostname == "conta.r2.cloudflarestorage.com"
    assert url.path == "/nexus/users/u/d.pdf"
    assert query["X-Amz-Expires"] == ["300"]
    disposition = query["response-content-disposition"][0]
    assert disposition.startswith("inline; filename*=UTF-8''")
    assert '"' not in disposition


def test_r2_put_sends_pdf_to_the_bucket():
    storage = r2()
    with Stubber(storage.client) as stub:
        stub.add_response("put_object", {}, {
            "Bucket": "nexus", "Key": "k", "Body": ANY, "ContentType": "application/pdf"})
        storage.put("k", b"%PDF-")
        stub.assert_no_pending_responses()
