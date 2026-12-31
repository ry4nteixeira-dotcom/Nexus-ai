"""A tabela documents é a fila. Uma thread só; sem consulta periódica ao banco."""

import logging
import threading
import uuid
from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.orm import sessionmaker

from app.documents import pdf, service
from app.models import Chunk, Document
from app.processing.chunking import chunk_page, clean_text
from app.providers.base import ProviderError
from app.providers.embeddings import EmbeddingProvider
from app.providers.storage import Storage

logger = logging.getLogger("nexus")

LEASE = timedelta(minutes=5)
BACKOFF = timedelta(seconds=60)
MAX_ATTEMPTS = 3
MIN_CHARS_PER_PAGE = 50  # abaixo disso o PDF é tratado como digitalizado (hipótese)
MAX_CHUNKS_PER_DOCUMENT = 1000
BATCH = 32
PENDING = ("queued", "processing")


@dataclass(frozen=True)
class Claim:
    document_id: uuid.UUID
    user_id: uuid.UUID
    storage_key: str
    attempt: int


class Failed(Exception):
    """Erro definitivo: repetir não adianta."""

    def __init__(self, code: str):
        self.code = code


class Abandoned(Exception):
    """O documento foi excluído ou retomado enquanto era processado."""


class Worker:
    def __init__(self, sessions: sessionmaker, storage: Storage, embeddings: EmbeddingProvider):
        self.sessions, self.storage, self.embeddings = sessions, storage, embeddings

    def run(self, wake: threading.Event, stop: threading.Event) -> None:
        started = False
        while not stop.is_set():
            wake.clear()  # um sinal durante o trabalho não se perde
            try:
                if not started:
                    service.purge_pending(self.sessions, self.storage)
                    started = True
                while not stop.is_set() and self.run_once():
                    pass
                timeout = self.next_wait()
            except Exception:
                logger.exception("falha no worker")
                timeout = 30
            if not stop.is_set():
                wake.wait(timeout)

    def next_wait(self) -> float | None:
        """Segundos até a próxima reserva vencer; None quando não há nada a esperar."""
        with self.sessions() as db:
            seconds = db.scalar(
                select(func.extract("epoch", func.min(Document.lease_until) - func.now()))
                .where(Document.status.in_(PENDING), Document.lease_until > func.now())
            )
        return None if seconds is None else max(float(seconds), 1.0)

    def run_once(self) -> bool:
        claim = self._claim()
        if claim is None:
            return False
        if claim.attempt > MAX_ATTEMPTS:
            self._finish_with_error(claim, "PROCESSING_FAILED")
            return True
        try:
            self._process(claim)
        except Abandoned:
            pass
        except Failed as failure:
            self._finish_with_error(claim, failure.code)
        except Exception as error:
            # o tipo basta: a mensagem poderia carregar conteúdo do documento
            logger.error("processamento %s: %s", claim.document_id, type(error).__name__)
            code = "EMBEDDING_FAILED" if isinstance(error, ProviderError) else "PROCESSING_FAILED"
            if claim.attempt >= MAX_ATTEMPTS:
                self._finish_with_error(claim, code)
            else:
                self._update(claim, status="queued", lease_until=func.now() + BACKOFF)
        return True

    def _claim(self) -> Claim | None:
        with self.sessions.begin() as db:
            document = db.scalar(
                select(Document)
                .where(
                    Document.status.in_(PENDING),
                    or_(Document.lease_until.is_(None), Document.lease_until <= func.now()),
                )
                .order_by(Document.created_at)
                .limit(1)
                .with_for_update(skip_locked=True)
            )
            if document is None:
                return None
            document.attempts += 1
            document.status = "processing"
            document.lease_until = func.now() + LEASE
            return Claim(document.id, document.user_id, document.storage_key, document.attempts)

    def _update(self, claim: Claim, **values) -> None:
        """Só altera o documento se esta ainda for a tentativa em andamento."""
        with self.sessions.begin() as db:
            result = db.execute(
                update(Document)
                .where(
                    Document.id == claim.document_id,
                    Document.status == "processing",
                    Document.attempts == claim.attempt,
                )
                .values(**values)
            )
        if result.rowcount == 0:
            raise Abandoned

    def _finish_with_error(self, claim: Claim, code: str) -> None:
        try:
            self._update(claim, status="failed", error_code=code, lease_until=None)
        except Abandoned:
            pass

    def _extract(self, claim: Claim) -> list[tuple[int, str]]:
        data = self.storage.get(claim.storage_key)
        chunks: list[tuple[int, str]] = []
        characters = pages = 0
        try:
            raws = pdf.page_texts(data)
        except pdf.TooMuchText as error:
            raise Failed("TEXT_TOO_LARGE") from error
        except pdf.TooComplex as error:  # repetir só gastaria a mesma memória
            raise Failed("PROCESSING_FAILED") from error
        for number, raw in enumerate(raws, start=1):
            text = clean_text(raw)
            pages, characters = number, characters + len(text)
            chunks += [(number, chunk) for chunk in chunk_page(text)]
            if len(chunks) > MAX_CHUNKS_PER_DOCUMENT:
                raise Failed("TEXT_TOO_LARGE")
        if not chunks or characters / pages < MIN_CHARS_PER_PAGE:
            raise Failed("NO_EXTRACTABLE_TEXT")
        return chunks

    def _process(self, claim: Claim) -> None:
        chunks = self._extract(claim)
        vectors: list[list[float]] = []
        for start in range(0, len(chunks), BATCH):
            self._update(claim, lease_until=func.now() + LEASE)
            vectors += self.embeddings.embed([text for _, text in chunks[start : start + BATCH]])

        with self.sessions.begin() as db:
            document = db.scalar(
                select(Document).where(Document.id == claim.document_id).with_for_update()
            )
            if (
                document is None
                or document.status != "processing"
                or document.attempts != claim.attempt
            ):
                raise Abandoned
            db.execute(delete(Chunk).where(Chunk.document_id == claim.document_id))
            db.add_all(
                Chunk(
                    document_id=claim.document_id,
                    user_id=claim.user_id,
                    page_number=page,
                    chunk_index=index,
                    content=text,
                    embedding=vector,
                )
                for index, ((page, text), vector) in enumerate(zip(chunks, vectors, strict=True))
            )
            document.status = "ready"
            document.error_code = None
            document.lease_until = None
            document.embedding_model = self.embeddings.model
            document.processed_at = func.now()
