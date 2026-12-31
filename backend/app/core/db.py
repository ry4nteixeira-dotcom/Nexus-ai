import uuid
from datetime import datetime
from types import SimpleNamespace

from sqlalchemy import DateTime, Engine, create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


class Base(DeclarativeBase):
    type_annotation_map = {datetime: DateTime(timezone=True)}


def sqlalchemy_url(url: str) -> str:
    """O Neon entrega postgresql://. O SQLAlchemy precisa saber que o driver é o psycopg 3."""
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url.removeprefix(prefix)
    return url


def make_engine(url: str) -> Engine:
    return create_engine(
        sqlalchemy_url(url),
        pool_pre_ping=True,  # o Neon suspende quando fica ocioso
        pool_size=5,
        max_overflow=15,  # folga sobre os pedidos simultâneos liberados pelo Gate
        pool_timeout=10,
        hide_parameters=True,  # erros no log sem perguntas, e-mails ou hashes
        connect_args={"prepare_threshold": None},  # compatível com o pooler em modo transação
    )


class AppSession(Session):
    """Informa ao banco, em cada transação, de quem é o pedido (RLS)."""


_SET_USER = text("select set_config('app.user_id', :user_id, true)")  # vale só na transação


@event.listens_for(AppSession, "after_begin")
def _set_user(session, transaction, connection) -> None:
    # "who" é lido na hora: o pedido descobre o usuário depois de criar a sessão
    user_id = getattr(session.info.get("who"), "user_id", None)
    if user_id:
        connection.execute(_SET_USER, {"user_id": str(user_id)})


def session_factory(engine: Engine, who: object = None) -> sessionmaker:
    return sessionmaker(engine, class_=AppSession, expire_on_commit=False, info={"who": who})


def for_user(sessions: sessionmaker, user_id: uuid.UUID) -> sessionmaker:
    return session_factory(sessions.kw["bind"], SimpleNamespace(user_id=user_id))


_ROLE_IS_RESTRICTED = text("""
    select not r.rolsuper and not r.rolbypassrls
           and not pg_has_role(current_user, c.relowner, 'MEMBER')
    from pg_roles r, pg_class c
    where r.rolname = current_user and c.oid = 'public.documents'::regclass
""")


def check_role(engine: Engine) -> bool:
    """False quando o papel conectado escapa do RLS."""
    with engine.connect() as connection:
        return bool(connection.execute(_ROLE_IS_RESTRICTED).scalar())
