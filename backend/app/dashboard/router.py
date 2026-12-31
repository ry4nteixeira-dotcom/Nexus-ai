import uuid
from datetime import datetime

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import exists, func, select

from app.core.deps import Db, Me
from app.models import Conversation, Document, Message

router = APIRouter()
RECENT = 5


class Counts(BaseModel):
    total: int
    ready: int
    failed: int
    pending: int


class RecentConversation(BaseModel):
    id: uuid.UUID
    title: str
    updated_at: datetime


class Activity(BaseModel):
    type: str
    label: str
    target_id: uuid.UUID
    at: datetime


class Dashboard(BaseModel):
    documents: Counts
    recent_conversations: list[RecentConversation]
    recent_activity: list[Activity]


@router.get("/dashboard")
def dashboard(user: Me, db: Db) -> Dashboard:
    mine = [Document.user_id == user.id, Document.status != "deleting"]
    by_status = dict(
        db.execute(
            select(Document.status, func.count()).where(*mine).group_by(Document.status)
        ).all()
    )
    counts = Counts(
        total=sum(by_status.values()),
        ready=by_status.get("ready", 0),
        failed=by_status.get("failed", 0),
        pending=by_status.get("queued", 0) + by_status.get("processing", 0),
    )
    conversations = db.scalars(
        select(Conversation)
        .where(
            Conversation.user_id == user.id,
            exists().where(Message.conversation_id == Conversation.id),
        )
        .order_by(Conversation.updated_at.desc())
        .limit(RECENT)
    ).all()
    documents = db.scalars(
        select(Document).where(*mine).order_by(Document.updated_at.desc()).limit(RECENT)
    ).all()

    activity = [
        Activity(type="conversation_updated", label=c.title, target_id=c.id, at=c.updated_at)
        for c in conversations
    ]
    for d in documents:
        kind = {"ready": "document_ready", "failed": "document_failed"}.get(
            d.status, "document_uploaded"
        )
        at = d.processed_at if d.status == "ready" else d.updated_at
        activity.append(Activity(type=kind, label=d.filename, target_id=d.id, at=at))
    activity.sort(key=lambda a: a.at, reverse=True)
    return Dashboard(
        documents=counts,
        recent_conversations=[
            RecentConversation(id=c.id, title=c.title, updated_at=c.updated_at)
            for c in conversations
        ],
        recent_activity=activity[:RECENT],
    )
