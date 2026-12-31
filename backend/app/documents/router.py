import threading
import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, File, Query, Request, Response, UploadFile

from app.core.body_limit import MAX_FILE_BYTES
from app.core.deps import Db, Me, Sessions, forbid_demo
from app.core.errors import AppError
from app.documents import service
from app.documents.schemas import DocumentDetail, DocumentList, DocumentOut, FileUrl

router = APIRouter(prefix="/documents")
URL_SECONDS = 300
UPLOAD_SLOTS = threading.BoundedSemaphore(2)  # cada envio ocupa até 10 MB de memória
UPLOAD_WAIT_SECONDS = 10


@router.post("", status_code=202)
def upload(
    request: Request,
    user: Me,
    sessions: Sessions,
    file: Annotated[UploadFile, File()],
) -> DocumentOut:
    forbid_demo(user)
    state = request.app.state
    state.limiter.hit(("upload", user.id), 30, 3600)  # recusas também custam CPU e memória
    if not UPLOAD_SLOTS.acquire(timeout=UPLOAD_WAIT_SECONDS):
        raise AppError(503, "SERVER_BUSY", "Servidor ocupado. Tente de novo em instantes.", 30)
    try:
        data = file.file.read(MAX_FILE_BYTES + 1)
        document = service.create(
            sessions, state.storage, user.id, file.filename, data, state.settings.max_total_chunks
        )
    finally:
        UPLOAD_SLOTS.release()
    state.wake.set()
    return DocumentOut.model_validate(document)


@router.get("")
def list_documents(
    user: Me,
    db: Db,
    q: Annotated[str | None, Query(max_length=255, pattern=r"^[^\x00]*$")] = None,
    status: Literal["queued", "processing", "ready", "failed"] | None = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0, le=1_000_000)] = 0,
) -> DocumentList:
    items, total = service.search(db, user.id, q, status, limit, offset)
    return DocumentList(items=[DocumentOut.model_validate(d) for d in items], total=total)


@router.get("/{document_id}")
def detail(document_id: uuid.UUID, user: Me, db: Db) -> DocumentDetail:
    document = service.get_owned(db, user.id, document_id)
    base = DocumentOut.model_validate(document).model_dump()
    return DocumentDetail(**base, pages_without_text=service.pages_without_text(db, document))


@router.delete("/{document_id}", status_code=204)
def remove(
    document_id: uuid.UUID, request: Request, user: Me, sessions: Sessions
) -> Response:
    forbid_demo(user)
    purged = service.delete_document(sessions, request.app.state.storage, user.id, document_id)
    return Response(status_code=204 if purged else 202)


@router.post("/{document_id}/retry", status_code=202)
def retry(document_id: uuid.UUID, request: Request, user: Me, db: Db) -> DocumentOut:
    forbid_demo(user)
    request.app.state.limiter.hit(("retry", user.id), 5, 3600)
    document = service.retry(db, user.id, document_id)
    request.app.state.wake.set()
    return DocumentOut.model_validate(document)


@router.get("/{document_id}/file-url")
def file_url(document_id: uuid.UUID, request: Request, user: Me, db: Db) -> FileUrl:
    document = service.get_owned(db, user.id, document_id)
    storage = request.app.state.storage
    if storage is None:
        raise service.storage_unavailable()
    expires = datetime.now(UTC) + timedelta(seconds=URL_SECONDS)
    url = storage.signed_url(document.storage_key, document.filename, URL_SECONDS)
    return FileUrl(url=url, expires_at=expires)
