import json

import httpx
import pytest

from app.providers.base import ProviderError
from app.providers.llm import GeminiLLM

SCHEMA = {"type": "object", "properties": {"answer": {"type": "string"}}}


def gemini(handler):
    return GeminiLLM("chave", "gemini-x", httpx.MockTransport(handler), pause=0)


def reply(text):
    return httpx.Response(200, json={
        "candidates": [{"content": {"parts": [{"thought": True, "text": "hm"}, {"text": text}]}}],
        "usageMetadata": {"promptTokenCount": 10, "candidatesTokenCount": 3},
    })


def test_gemini_keeps_key_in_header_and_parses_json_and_usage():
    seen = []

    def handler(request):
        seen.append(request)
        return reply('{"answer": "oi"}')

    result = gemini(handler).generate_json("sistema", "usuario", SCHEMA)
    assert result.data == {"answer": "oi"}
    assert (result.input_tokens, result.output_tokens) == (10, 3)
    assert "chave" not in str(seen[0].url)
    assert seen[0].headers["x-goog-api-key"] == "chave"
    body = json.loads(seen[0].content)
    assert body["generationConfig"]["responseMimeType"] == "application/json"


def test_rejected_option_is_retried_without_optional_fields():
    bodies = []

    def handler(request):
        bodies.append(json.loads(request.content))
        return httpx.Response(400) if len(bodies) == 1 else reply('{"answer": "oi"}')

    assert gemini(handler).generate_json("s", "u", SCHEMA).data == {"answer": "oi"}
    assert "responseJsonSchema" not in bodies[1]["generationConfig"]
    assert "thinkingConfig" not in bodies[1]["generationConfig"]


@pytest.mark.parametrize("response", [
    httpx.Response(200, json={}), httpx.Response(429), reply("não é json"), reply("[1]")])
def test_bad_answers_are_provider_errors(response):
    with pytest.raises(ProviderError):
        gemini(lambda r: response).generate_json("s", "u", SCHEMA)
