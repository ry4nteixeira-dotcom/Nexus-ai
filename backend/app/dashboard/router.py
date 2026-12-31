import uuid
from datetime import date, datetime, timedelta

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import exists, func, select

from app.core import quotas
from app.core.deps import Db, Me
from app.models import Conversation, Document, Message, UsageDaily

router = APIRouter()
RECENT = 5
DAYS = 14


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


class Answers(BaseModel):
    with_source: int
    refused: int


class Day(BaseModel):
    day: date
    questions: int
    uploads: int


class Meter(BaseModel):
    used: int
    limit: int


class Quota(BaseModel):
    questions: Meter
    uploads: Meter


class Dashboard(BaseModel):
    documents: Counts
    pages: int
    answers: Answers
    usage: list[Day]
    quota: Quota
    recent_conversations: list[RecentConversation]
    recent_activity: list[Activity]


def _usage(db, user_id) -> list[Day]:
    """Os últimos dias em ordem, com zero onde não houve uso."""
    first = quotas.today() - timedelta(days=DAYS - 1)
    rows = db.scalars(
        select(UsageDaily).where(UsageDaily.user_id == user_id, UsageDaily.day >= first)
    )
    used = {row.day: row for row in rows}
    days = []
    for offset in range(DAYS):
        day = first + timedelta(days=offset)
        row = used.get(day)
        days.append(Day(
            day=day,
            questions=row.questions if row else 0,
            uploads=row.uploads if row else 0,
        ))
    return days


def _answers(db, user_id) -> Answers:
    by_result = dict(
        db.execute(
            select(Message.answerable, func.count())
            .join(Conversation, Conversation.id == Message.conversation_id)
            .where(Conversation.user_id == user_id, Message.role == "assistant")
            .group_by(Message.answerable)
        ).all()
    )
    return Answers(with_source=by_result.get(True, 0), refused=by_result.get(False, 0))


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
    pages = db.scalar(
        select(func.coalesce(func.sum(Document.page_count), 0))
        .where(*mine, Document.status == "ready")
    )
    usage = _usage(db, user.id)
    today = usage[-1]
    return Dashboard(
        documents=counts,
        pages=pages,
        answers=_answers(db, user.id),
        usage=usage,
        quota=Quota(
            questions=Meter(used=today.questions, limit=quotas.LIMITS["questions"]),
            uploads=Meter(used=today.uploads, limit=quotas.LIMITS["uploads"]),
        ),
        recent_conversations=[
            RecentConversation(id=c.id, title=c.title, updated_at=c.updated_at)
            for c in conversations
        ],
        recent_activity=activity[:RECENT],
    )
