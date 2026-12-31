from types import SimpleNamespace
from urllib.parse import parse_qs, urlsplit

import pytest
from botocore.stub import ANY, Stubber

from app.providers.storage import R2Storage, make_storage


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
        stub.add_response(
            "put_object",
            {},
            {"Bucket": "nexus", "Key": "k", "Body": ANY, "ContentType": "application/pdf"},
        )
        storage.put("k", b"%PDF-")
        stub.assert_no_pending_responses()


B2 = "s3.us-east-005.backblazeb2.com"


def b2_settings(**extra):
    values = dict(
        env="production",
        storage_endpoint_url=B2,
        r2_account_id="",
        r2_access_key_id="chave",
        r2_secret_access_key="segredo",
        r2_bucket="nexus",
        local_storage_dir="",
    )
    return SimpleNamespace(**(values | extra))


def test_custom_endpoint_needs_no_account_id_and_signs_for_its_region():
    storage = make_storage(b2_settings())

    url = storage.signed_url("u/d.pdf", "a.pdf", 300)

    assert url.startswith(f"https://{B2}/nexus/u/d.pdf?")
    assert "us-east-005%2Fs3%2Faws4_request" in url


def test_custom_endpoint_must_be_https():
    with pytest.raises(ValueError):
        make_storage(b2_settings(storage_endpoint_url="http://s3.example.com"))


def test_delete_on_custom_endpoint_removes_every_version_of_that_key_only():
    storage = make_storage(b2_settings())
    with Stubber(storage.client) as stub:
        stub.add_response(
            "list_object_versions",
            {
                "IsTruncated": False,
                "Versions": [
                    {"Key": "u/d.pdf", "VersionId": "1"},
                    {"Key": "u/d.pdf2", "VersionId": "9"},
                ],
                "DeleteMarkers": [{"Key": "u/d.pdf", "VersionId": "2"}],
            },
            {"Bucket": "nexus", "Prefix": "u/d.pdf"},
        )
        for version in ("1", "2"):
            stub.add_response(
                "delete_object", {}, {"Bucket": "nexus", "Key": "u/d.pdf", "VersionId": version}
            )

        storage.delete("u/d.pdf")

        stub.assert_no_pending_responses()
