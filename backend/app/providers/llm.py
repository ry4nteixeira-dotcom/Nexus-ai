import json
import re
from dataclasses import dataclass
from typing import Protocol

import httpx

from app.providers.base import ProviderError, post_json
from app.providers.embeddings import words


class AnswerTooLong(ProviderError):
    """A resposta passou do limite de saída; repetir daria o mesmo resultado."""


@dataclass(frozen=True)
class LLMResult:
    data: dict
    input_tokens: int | None = None
    output_tokens: int | None = None


class LLMProvider(Protocol):
    model: str

    def generate_json(self, system: str, user: str, schema: dict) -> LLMResult: ...


class GeminiLLM:
    def __init__(self, api_key: str, model: str, transport=None, pause: float = 2.0):
        self.model = model
        self._url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        )
        self._headers = {"x-goog-api-key": api_key}  # nunca na URL, que aparece em log
        self._client = httpx.Client(timeout=30, transport=transport)
        self._pause = pause

    def generate_json(self, system: str, user: str, schema: dict) -> LLMResult:
        basic = {"temperature": 0.1, "maxOutputTokens": 4000,
                 "responseMimeType": "application/json"}
        payload = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": [{"text": user}]}],
            "generationConfig": {
                **basic,
                "responseJsonSchema": schema,
                "thinkingConfig": {"thinkingLevel": "MINIMAL"},
            },
        }
        try:
            body = self._post(payload)
        except ProviderError as error:
            if str(error) != "HTTP 400":
                raise
            # nomes de campos opcionais mudam entre versões; o prompt já descreve o formato
            body = self._post({**payload, "generationConfig": basic})
        candidates = body.get("candidates") or [{}]
        if candidates[0].get("finishReason") == "MAX_TOKENS":
            raise AnswerTooLong("resposta cortada pelo limite de saída")
        try:
            parts = body["candidates"][0]["content"]["parts"]
            data = json.loads("".join(p.get("text", "") for p in parts if not p.get("thought")))
        except (KeyError, IndexError, TypeError, ValueError) as error:
            raise ProviderError("resposta inesperada do modelo") from error
        if not isinstance(data, dict):
            raise ProviderError("resposta inesperada do modelo")
        usage = body.get("usageMetadata") or {}
        return LLMResult(data, usage.get("promptTokenCount"), usage.get("candidatesTokenCount"))

    def _post(self, payload: dict) -> dict:
        return post_json(self._client, self._url, self._headers, payload, self._pause)


_STOP = {"qual", "quais", "que", "como", "quando", "onde", "para", "com", "dos", "das", "uma",
         "sobre", "quantos", "quantas", "sao", "seu", "sua", "por", "dia", "dias", "documento"}


class FakeLLM:
    """Responde com a frase da fonte que mais repete a pergunta. Sem chave e sem rede."""

    model = "fake-llm"

    def generate_json(self, system: str, user: str, schema: dict) -> LLMResult:
        question = re.search(r"<pergunta>(.*?)</pergunta>", user, re.S).group(1)
        if "question" in schema["properties"]:
            return LLMResult({"question": question})
        wanted = set(words(question)) - _STOP
        best, score = None, 0
        for source_id, content in re.findall(r'<fonte id="(S\d+)">(.*?)</fonte>', user, re.S):
            for sentence in re.split(r"(?<=[.!?])\s+", content.strip()):
                shared = len(wanted & set(words(sentence)))
                if shared > score:
                    best, score = (source_id, sentence), shared
        if best is None or score < min(2, len(wanted)):
            return LLMResult({"answerable": False, "answer": "", "citations": []})
        source_id, sentence = best
        quote = sentence.replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&")
        return LLMResult({
            "answerable": True,
            "answer": f"(Modo de teste) {quote} [{source_id}]",
            "citations": [{"source_id": source_id, "quote": quote}],
        })


def make_llm(settings) -> LLMProvider | None:
    if settings.gemini_api_key:
        return GeminiLLM(settings.gemini_api_key, settings.gemini_model)
    if settings.env == "development":
        return FakeLLM()
    return None
