import json

import httpx
import pytest

from app.providers.base import ProviderError
from app.providers.embeddings import FakeEmbeddings, WorkersAIEmbeddings


def workers(handler):
    return WorkersAIEmbeddings("conta", "token", httpx.MockTransport(handler), pause=0)


@pytest.mark.parametrize("field", ["data", "response"])
def test_workers_ai_sends_texts_and_reads_either_vector_field(field):
    seen = []

    def handler(request):
        seen.append(request)
        return httpx.Response(200, json={"result": {field: [[0.5] * 1024]}, "success": True})

    assert workers(handler).embed(["oi"]) == [[0.5] * 1024]
    assert seen[0].url.path == "/client/v4/accounts/conta/ai/run/@cf/baai/bge-m3"
    assert seen[0].headers["authorization"] == "Bearer token"
    assert json.loads(seen[0].content) == {"text": ["oi"]}


def test_retries_once_on_429_then_gives_up():
    calls = []

    def handler(request):
        calls.append(1)
        return httpx.Response(429)

    with pytest.raises(ProviderError):
        workers(handler).embed(["oi"])
    assert len(calls) == 2


@pytest.mark.parametrize("body", [{}, {"result": {"data": []}}, {"result": {"data": [[1.0]]}}])
def test_unexpected_answer_is_an_error_not_a_bad_vector(body):
    with pytest.raises(ProviderError):
        workers(lambda r: httpx.Response(200, json=body)).embed(["oi"])


def test_fake_embeddings_place_similar_texts_closer():
    a, b, c = FakeEmbeddings().embed(
        ["prazo de pagamento", "o pagamento tem prazo", "férias anuais"]
    )
    dot = lambda x, y: sum(i * j for i, j in zip(x, y, strict=True))  # noqa: E731
    assert len(a) == 1024
    assert dot(a, b) > dot(a, c)
