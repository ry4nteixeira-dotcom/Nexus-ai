import hashlib
import logging
import re
import unicodedata
import uuid

from sqlalchemy import delete, func, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.core import quotas
from app.core.body_limit import MAX_FILE_BYTES
from app.core.db import for_user
from app.core.errors import HTTP_ERRORS, AppError, not_found
from app.documents import pdf
from app.models import Chunk, Document, MessageSource
from app.providers.storage import Storage

logger = logging.getLogger("nexus")

MAX_DOCUMENTS = 20


def storage_unavailable() -> AppError:
    return AppError(503, "STORAGE_UNAVAILABLE", "Armazenamento indisponível. Tente mais tarde.")


def clean_filename(name: str | None) -> str:
    """O nome é só texto para exibir: sem caminho e sem caracteres de controle."""
    name = re.split(r"[\\/]", unicodedata.normalize("NFC", name or ""))[-1]
    # categorias C: controle, formatação (inclusive inversão de texto) e não atribuídos
    name = "".join(c for c in name if not unicodedata.category(c).startswith("C")).strip()
    if len(name) > 255:
        name = name[:251] + ".pdf"
    return name or "documento.pdf"


def get_owned(db: Session, user_id: uuid.UUID, document_id: uuid.UUID, lock=False) -> Document:
    query = select(Document).where(Document.id == document_id, Document.user_id == user_id)
    document = db.scalar(query.with_for_update() if lock else query)
    if document is None or document.status == "deleting":
        raise not_found()
    return document


def _check_limits(db: Session, user_id: uuid.UUID, digest: bytes, max_total_chunks: int) -> None:
    mine = select(func.count()).select_from(Document).where(Document.user_id == user_id)
    if db.scalar(select(Document.id).where(Document.user_id == user_id, Document.sha256 == digest)):
        raise AppError(409, "DUPLICATE_DOCUMENT", "Este arquivo já está na sua biblioteca.")
    if db.scalar(mine) >= MAX_DOCUMENTS:
        raise AppError(
            409, "DOCUMENT_LIMIT_REACHED", f"Limite de {MAX_DOCUMENTS} documentos atingido."
        )
    if db.scalar(select(func.app_total_chunks())) >= max_total_chunks:  # de todas as contas
        raise AppError(409, "STORAGE_LIMIT_REACHED", "A demonstração está sem espaço no momento.")
    if quotas.used(db, user_id, "uploads") >= quotas.LIMITS["uploads"]:
        raise quotas.exceeded()


def create(
    sessions: sessionmaker,
    storage: Storage | None,
    user_id: uuid.UUID,
    filename: str | None,
    data: bytes,
    max_total_chunks: int,
) -> Document:
    if len(data) > MAX_FILE_BYTES:
        raise AppError(413, *HTTP_ERRORS[413])
    if not data.startswith(b"%PDF-"):
        raise AppError(415, "INVALID_FILE_TYPE", "Envie um arquivo PDF.")
    pages = pdf.count_pages(data)
    if storage is None:
        raise storage_unavailable()

    digest = hashlib.sha256(data).digest()
    purge_pending(sessions, storage)  # libera o mesmo arquivo excluído há pouco
    with sessions() as db:
        _check_limits(db, user_id, digest, max_total_chunks)

    document_id = uuid.uuid4()
    key = f"users/{user_id}/{document_id}.pdf"
    try:
        storage.put(key, data)
    except Exception as error:
        logger.exception("falha ao gravar no armazenamento")
        raise storage_unavailable() from error

    try:
        with sessions.begin() as db:
            # serializa uploads do mesmo usuário para os limites valerem
            db.execute(
                text("SELECT pg_advisory_xact_lock(hashtext(:key))"), {"key": str(user_id)}
            )
            _check_limits(db, user_id, digest, max_total_chunks)
            quotas.reserve(db, user_id, "uploads")
            document = Document(
                id=document_id,
                user_id=user_id,
                filename=clean_filename(filename),
                storage_key=key,
                size_bytes=len(data),
                sha256=digest,
                page_count=pages,
            )
            db.add(document)
            db.flush()
            db.refresh(document)
    except Exception as error:
        _discard(storage, key)
        if isinstance(error, IntegrityError):
            raise AppError(
                409, "DUPLICATE_DOCUMENT", "Este arquivo já está na sua biblioteca."
            ) from error
        raise
    return document


def _discard(storage: Storage, key: str) -> None:
    try:
        storage.delete(key)
    except Exception:
        logger.exception("objeto órfão no armazenamento")


def search(db: Session, user_id, q: str | None, status: str | None, limit: int, offset: int):
    where = [Document.user_id == user_id, Document.status != "deleting"]
    if q:
        where.append(Document.filename.icontains(q, autoescape=True))
    if status:
        where.append(Document.status == status)
    total = db.scalar(select(func.count()).select_from(Document).where(*where))
    items = db.scalars(
        select(Document)
        .where(*where)
        .order_by(Document.created_at.desc(), Document.id)
        .limit(limit)
        .offset(offset)
    ).all()
    return items, total


def pages_without_text(db: Session, document: Document) -> int | None:
    if document.status != "ready":
        return None
    with_text = db.scalar(
        select(func.count(func.distinct(Chunk.page_number))).where(Chunk.document_id == document.id)
    )
    return document.page_count - with_text


def retry(db: Session, user_id, document_id) -> Document:
    document = get_owned(db, user_id, document_id, lock=True)
    if document.status != "failed":
        raise AppError(409, "INVALID_STATE", "Só é possível tentar de novo após uma falha.")
    document.status = "queued"
    document.error_code = None
    document.attempts = 0
    document.lease_until = None
    db.commit()
    db.refresh(document)
    return document


def delete_document(sessions: sessionmaker, storage: Storage | None, user_id, document_id) -> bool:
    """Devolve False quando o arquivo ainda precisa ser apagado depois."""
    with sessions.begin() as db:
        document = db.scalar(
            select(Document)
            .where(Document.id == document_id, Document.user_id == user_id)
            .with_for_update()
        )
        if document is None:
            raise not_found()
        document.status = "deleting"
        # texto, vetores e trechos citados somem na hora, mesmo que o armazenamento falhe
        db.execute(delete(Chunk).where(Chunk.document_id == document_id))
        db.execute(
            update(MessageSource)
            .where(MessageSource.document_id == document_id)
            .values(document_name=None, page_number=None, excerpt=None)
        )
    purged = _purge(sessions, storage, document_id)
    if purged:
        purge_pending(sessions, storage)
    return purged


def _purge(sessions: sessionmaker, storage: Storage | None, document_id) -> bool:
    with sessions() as db:
        key = db.scalar(select(Document.storage_key).where(Document.id == document_id))
    if key is None:
        return True
    if storage is None:
        return False
    try:
        storage.delete(key)
    except Exception:
        logger.exception("falha ao apagar do armazenamento; fica para depois")
        return False
    with sessions.begin() as db:
        db.execute(delete(Document).where(Document.id == document_id))
    return True


def purge_pending(sessions: sessionmaker, storage: Storage | None) -> None:
    with sessions() as db:
        pending = db.execute(text("select * from app_deleting_documents()")).all()
    for document_id, user_id in pending:
        _purge(for_user(sessions, user_id), storage, document_id)
