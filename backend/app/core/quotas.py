"""Cotas diárias (dia UTC). A reserva é atômica."""

import uuid
from datetime import UTC, date, datetime

from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import UsageDaily

LIMITS = {"questions": 20, "uploads": 5}
GLOBAL_QUESTIONS = 200


def today() -> date:
    return datetime.now(UTC).date()


def exceeded() -> AppError:
    return AppError(429, "QUOTA_EXCEEDED", "Limite diário atingido. Reinicia às 00h UTC.")


def used(db: Session, user_id: uuid.UUID, kind: str) -> int:
    column = getattr(UsageDaily, kind)
    query = select(column).where(UsageDaily.user_id == user_id, UsageDaily.day == today())
    return db.scalar(query) or 0


def reserve(db: Session, user_id: uuid.UUID, kind: str) -> date:
    """Conta um uso ou levanta QUOTA_EXCEEDED. Devolve o dia, para o estorno."""
    day = today()
    if kind == "questions":
        # soma de todas as contas: por função, porque o RLS só mostra as próprias linhas
        if db.scalar(select(func.app_questions_today(day))) >= GLOBAL_QUESTIONS:
            raise exceeded()
    column = getattr(UsageDaily, kind)
    statement = (
        insert(UsageDaily)
        .values(user_id=user_id, day=day, **{kind: 1})
        .on_conflict_do_update(
            index_elements=["user_id", "day"],
            set_={kind: column + 1},
            where=column < LIMITS[kind],
        )
        .returning(column)
    )
    if db.execute(statement).first() is None:
        raise exceeded()
    return day


def refund(db: Session, user_id: uuid.UUID, kind: str, day: date) -> None:
    column = getattr(UsageDaily, kind)
    db.execute(
        update(UsageDaily)
        .where(UsageDaily.user_id == user_id, UsageDaily.day == day, column > 0)
        .values({kind: column - 1})
    )
