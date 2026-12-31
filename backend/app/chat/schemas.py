import uuid
from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from app.core.validation import no_nul


class QuestionIn(BaseModel):
    content: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=1000),
        AfterValidator(no_nul),
    ]
    document_ids: Annotated[list[uuid.UUID], Field(min_length=1, max_length=20)] | None = None


class SourceOut(BaseModel):
    position: int
    deleted: bool
    document_id: uuid.UUID | None
    document_name: str | None
    page_number: int | None
    excerpt: str | None


class MessageOut(BaseModel):
    id: uuid.UUID
    role: str
    content: str
    answerable: bool | None
    created_at: datetime
    sources: list[SourceOut]


class ConversationOut(BaseModel):
    id: uuid.UUID
    title: str
    created_at: datetime
    updated_at: datetime


class ConversationDetail(ConversationOut):
    messages: list[MessageOut]


class ConversationList(BaseModel):
    items: list[ConversationOut]
    total: int


class Exchange(BaseModel):
    user_message: MessageOut
    assistant_message: MessageOut
