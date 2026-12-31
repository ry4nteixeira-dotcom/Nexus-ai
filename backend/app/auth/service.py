import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, func, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import security
from app.core.errors import AppError
from app.core.passwords import refuse_common
from app.models import Session as LoginSession
from app.models import User

SESSION_TTL = timedelta(days=7)


def email_taken() -> AppError:
    return AppError(409, "EMAIL_TAKEN", "Este e-mail já está cadastrado.")


def register(db: Session, name: str, email: str, password: str, max_users: int) -> User:
    refuse_common(password)
    password_hash = security.hash_password(password)
    db.execute(text("SELECT pg_advisory_xact_lock(hashtext('nexus:register'))"))
    if db.scalar(select(func.count()).select_from(User)) >= max_users:
        raise AppError(403, "REGISTRATION_CLOSED", "O cadastro está fechado nesta demonstração.")
    user = User(name=name, email=email, password_hash=password_hash)
    db.add(user)
    try:
        db.flush()
    except IntegrityError as error:
        raise email_taken() from error
    db.commit()
    return user


def authenticate(db: Session, email: str, password: str) -> User:
    user = db.scalar(select(User).where(User.email == email))
    stored = user.password_hash if user else security.dummy_hash()
    if not security.verify_password(password, stored) or user is None:
        raise AppError(401, "INVALID_CREDENTIALS", "E-mail ou senha incorretos.")
    return user


def open_session(db: Session, user_id: uuid.UUID) -> str:
    token = security.new_token()
    db.execute(delete(LoginSession).where(LoginSession.expires_at <= func.now()))
    db.add(
        LoginSession(
            user_id=user_id,
            token_hash=security.token_hash(token),
            expires_at=datetime.now(UTC) + SESSION_TTL,
        )
    )
    db.commit()
    return token


def close_session(db: Session, session_id: uuid.UUID) -> None:
    db.execute(delete(LoginSession).where(LoginSession.id == session_id))
    db.commit()


def change_name(db: Session, user_id: uuid.UUID, name: str) -> None:
    db.execute(update(User).where(User.id == user_id).values(name=name))
    db.commit()


def change_password(
    db: Session, user_id: uuid.UUID, keep_session: uuid.UUID, current: str, new: str
) -> None:
    user = db.get_one(User, user_id)
    if not security.verify_password(current, user.password_hash):
        raise AppError(401, "INVALID_CREDENTIALS", "A senha atual está incorreta.")
    refuse_common(new)
    user.password_hash = security.hash_password(new)
    db.execute(
        delete(LoginSession).where(
            LoginSession.user_id == user_id, LoginSession.id != keep_session
        )
    )
    db.commit()
