import uuid
from collections.abc import Iterator
from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session, sessionmaker

from app.core.errors import AppError
from app.core.security import token_hash
from app.models import Session as LoginSession
from app.models import User


@dataclass(frozen=True)
class CurrentUser:
    id: uuid.UUID
    name: str
    email: str
    is_demo: bool
    session_id: uuid.UUID


def session_cookie(env: str) -> str:
    return "session" if env == "development" else "__Host-session"


def get_sessions(request: Request) -> sessionmaker:
    sessions = request.app.state.sessions
    if sessions is None:
        raise AppError(503, "BACKEND_UNAVAILABLE", "Banco de dados não configurado.")
    return sessions


Sessions = Annotated[sessionmaker, Depends(get_sessions)]


def get_db(sessions: Sessions) -> Iterator[Session]:
    with sessions() as db:
        yield db


Db = Annotated[Session, Depends(get_db)]


def current_user(request: Request, sessions: Sessions) -> CurrentUser:
    settings = request.app.state.settings
    token = request.cookies.get(session_cookie(settings.env))
    row = None
    if token:
        with sessions() as db:  # conexão curta: não fica presa durante o resto do pedido
            row = db.execute(
                select(User, LoginSession.id)
                .join(LoginSession, LoginSession.user_id == User.id)
                .where(LoginSession.token_hash == token_hash(token))
                .where(LoginSession.expires_at > func.now())
            ).first()
    if row is None:
        raise AppError(401, "UNAUTHENTICATED", "Entre para continuar.")
    user, session_id = row
    is_demo = user.email == settings.demo_user_email
    return CurrentUser(user.id, user.name, user.email, is_demo, session_id)


Me = Annotated[CurrentUser, Depends(current_user)]


def forbid_demo(user: CurrentUser) -> None:
    if user.is_demo:
        raise AppError(403, "DEMO_READ_ONLY", "A conta de demonstração é somente leitura.")
