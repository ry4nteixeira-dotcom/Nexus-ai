import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, func, select, text, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.core import quotas, security
from app.core.errors import AppError
from app.documents import service as documents
from app.models import ClosedUsage, Document, User
from app.models import Session as LoginSession
from app.providers.storage import Storage

SESSION_TTL = timedelta(days=7)


def email_taken() -> AppError:
    return AppError(409, "EMAIL_TAKEN", "Este e-mail já está cadastrado.")


def register(db: Session, name: str, email: str, password: str, max_users: int) -> User:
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
    user.password_hash = security.hash_password(new)
    db.execute(
        delete(LoginSession).where(
            LoginSession.user_id == user_id, LoginSession.id != keep_session
        )
    )
    db.commit()


def delete_account(
    sessions: sessionmaker, storage: Storage | None, user_id: uuid.UUID, password: str
) -> None:
    """Os arquivos saem antes da conta: sem ela, ninguém mais saberia o que apagar."""
    with sessions() as db:
        if not security.verify_password(password, db.get_one(User, user_id).password_hash):
            raise AppError(401, "INVALID_CREDENTIALS", "A senha está incorreta.")
        owned = db.scalars(select(Document.id).where(Document.user_id == user_id)).all()
    for document_id in owned:
        documents.delete_document(sessions, storage, user_id, document_id)

    with sessions.begin() as db:
        # a mesma trava do upload: nenhum arquivo entra entre a conferência e a exclusão
        db.execute(text("SELECT pg_advisory_xact_lock(hashtext(:key))"), {"key": str(user_id)})
        if db.scalar(select(func.count()).select_from(Document).where(Document.user_id == user_id)):
            raise AppError(
                503,
                "STORAGE_UNAVAILABLE",
                "Não deu para apagar todos os arquivos, então a conta continua. "
                "Tente de novo em instantes.",
            )
        _keep_today_total(db, user_id)
        db.execute(delete(User).where(User.id == user_id))  # o resto sai em cascata


def _keep_today_total(db: Session, user_id: uuid.UUID) -> None:
    """Sem isto, excluir e recadastrar zeraria o limite diário de perguntas do site."""
    day = quotas.today()
    asked = quotas.used(db, user_id, "questions")
    statement = insert(ClosedUsage).values(day=day, questions=asked)
    db.execute(
        statement.on_conflict_do_update(
            index_elements=["day"], set_={"questions": ClosedUsage.questions + asked}
        )
    )
