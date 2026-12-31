from datetime import datetime

from sqlalchemy import DateTime, Engine, create_engine
from sqlalchemy.orm import DeclarativeBase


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
