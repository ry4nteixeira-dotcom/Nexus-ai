import uuid
from typing import Annotated

from fastapi import APIRouter, Query, Request
from sqlalchemy import exists, func, select

from app.chat import service
from app.chat.schemas import (
    ConversationDetail,
    ConversationList,
    ConversationOut,
    Exchange,
    QuestionIn,
)
from app.core.deps import Db, Me, Sessions, forbid_demo
from app.models import Conversation, Message

router = APIRouter(prefix="/conversations")


@router.get("")
def list_conversations(
    user: Me,
    db: Db,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0, le=1_000_000)] = 0,
) -> ConversationList:
    # conversa sem pergunta respondida fica fora da lista; a criação a reaproveita
    mine = [Conversation.user_id == user.id,
            exists().where(Message.conversation_id == Conversation.id)]
    total = db.scalar(select(func.count()).select_from(Conversation).where(*mine))
    rows = db.scalars(
        select(Conversation)
        .where(*mine)
        .order_by(Conversation.updated_at.desc(), Conversation.id)
        .limit(limit)
        .offset(offset)
    )
    return ConversationList(items=[service.conversation_out(c) for c in rows], total=total)


@router.post("", status_code=201)
def create(user: Me, db: Db) -> ConversationOut:
    return service.conversation_out(service.create(db, user.id))


@router.get("/{conversation_id}")
def detail(conversation_id: uuid.UUID, user: Me, db: Db) -> ConversationDetail:
    conversation = service.owned(db, user.id, conversation_id)
    base = service.conversation_out(conversation).model_dump()
    return ConversationDetail(**base, messages=service.messages(db, conversation_id))


@router.delete("/{conversation_id}", status_code=204)
def remove(conversation_id: uuid.UUID, user: Me, db: Db) -> None:
    forbid_demo(user)  # as conversas da demonstração são de todos os visitantes
    service.remove(db, user.id, conversation_id)


@router.post("/{conversation_id}/messages", status_code=201)
def ask(
    conversation_id: uuid.UUID, body: QuestionIn, request: Request, user: Me, sessions: Sessions
) -> Exchange:
    state = request.app.state
    # teto que não é estornado: a cota diária devolve falhas, este não
    state.limiter.hit(("ask", user.id), 40, 86400)
    state.limiter.hit(("ask-all",), 300, 86400)
    question, answer = service.ask(
        sessions, state.embeddings, state.llm, user.id, conversation_id,
        body.content, body.document_ids,
    )
    return Exchange(user_message=question, assistant_message=answer)
