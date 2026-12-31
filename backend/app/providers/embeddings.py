import hashlib
import math
import re
import unicodedata
from typing import Protocol

import httpx

from app.models import EMBEDDING_DIM
from app.providers.base import ProviderError, post_json


class EmbeddingProvider(Protocol):
    model: str

    def embed(self, texts: list[str]) -> list[list[float]]: ...


class WorkersAIEmbeddings:
    model = "@cf/baai/bge-m3"

    def __init__(self, account_id: str, token: str, transport=None, pause: float = 2.0):
        self._url = (
            f"https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/{self.model}"
        )
        self._headers = {"Authorization": f"Bearer {token}"}
        self._client = httpx.Client(timeout=20, transport=transport)
        self._pause = pause

    def embed(self, texts: list[str]) -> list[list[float]]:
        body = post_json(self._client, self._url, self._headers, {"text": texts}, self._pause)
        result = body.get("result") or {}
        vectors = result.get("data") or result.get("response")
        if (
            not isinstance(vectors, list)
            or len(vectors) != len(texts)
            or any(not isinstance(v, list) or len(v) != EMBEDDING_DIM for v in vectors)
        ):
            raise ProviderError("formato de embedding inesperado")
        return vectors


def words(text: str) -> list[str]:
    folded = unicodedata.normalize("NFKD", text.lower())
    return re.findall(r"[a-z0-9]{3,}", "".join(c for c in folded if not unicodedata.combining(c)))


class FakeEmbeddings:
    """Saco de palavras por hash. Serve para testes e desenvolvimento sem chave."""

    model = "fake-bow"

    def embed(self, texts: list[str]) -> list[list[float]]:
        return [self._vector(t) for t in texts]

    def _vector(self, text: str) -> list[float]:
        vector = [0.0] * EMBEDDING_DIM
        for word in words(text) or ["vazio"]:
            digest = hashlib.sha256(word.encode()).digest()
            vector[int.from_bytes(digest[:4]) % EMBEDDING_DIM] += 1.0
        norm = math.sqrt(sum(v * v for v in vector))
        return [v / norm for v in vector]


def make_embeddings(settings) -> EmbeddingProvider | None:
    if settings.cloudflare_account_id and settings.workers_ai_token:
        return WorkersAIEmbeddings(settings.cloudflare_account_id, settings.workers_ai_token)
    if settings.env == "development":
        return FakeEmbeddings()
    return None
