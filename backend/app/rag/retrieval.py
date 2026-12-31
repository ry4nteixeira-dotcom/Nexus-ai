import uuid
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Chunk, Document

TOP_K = 8


@dataclass(frozen=True)
class Retrieved:
    document_id: uuid.UUID
    filename: str
    page_number: int
    content: str


def search(
    db: Session,
    user_id: uuid.UUID,
    vector: list[float],
    model: str,
    document_ids: list[uuid.UUID] | None,
    limit: int = TOP_K,
) -> list[Retrieved]:
    """O filtro por dono fica dentro da consulta, nunca depois da busca."""
    query = (
        select(Chunk.document_id, Document.filename, Chunk.page_number, Chunk.content)
        .join(Document, Document.id == Chunk.document_id)
        .where(
            Chunk.user_id == user_id,
            Document.user_id == user_id,
            Document.status == "ready",
            Document.embedding_model == model,  # vetores de modelos diferentes não se comparam
        )
        .order_by(Chunk.embedding.cosine_distance(vector), Chunk.chunk_index)
        .limit(limit)
    )
    if document_ids is not None:
        query = query.where(Chunk.document_id.in_(document_ids))
    return [Retrieved(*row) for row in db.execute(query)]
