import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    filename: str
    size_bytes: int
    page_count: int
    status: str
    error_code: str | None
    created_at: datetime
    processed_at: datetime | None


class DocumentDetail(DocumentOut):
    pages_without_text: int | None


class DocumentList(BaseModel):
    items: list[DocumentOut]
    total: int


class FileUrl(BaseModel):
    url: str
    expires_at: datetime
